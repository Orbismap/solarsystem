#!/usr/bin/env python3
"""
Real relief for the rocky bodies: elevation models from NASA and USGS turned into what the app draws.

  python3 scripts/fetch-relief.py [id ...]

For each body it writes
  public/textures/2k/<id>_height.webp   1024×512, 8 bit: displaces the sphere (large-scale shape)
  public/textures/2k/<id>_normal.webp   2048×1024 tangent-space normals: light and shadow of craters and ridges
  public/textures/8k/<id>_normal.webp   4096×2048, the same for the body in focus
and prints the numbers for `relief` in src/data/bodies.ts.

Heights are stored relative to the body's ellipsoid (`shape` or `flattening` in bodies.ts), which the app draws
by scaling the sphere; a model that measures absolute radius (Ceres, Mars) has that ellipsoid taken out here.
Large USGS files are uncompressed GeoTIFFs with one row per strip: only every n-th row is fetched (HTTP ranges),
so Pluto's 620 MB model costs about 100 MB of transfer. Needs numpy and Pillow; peaks at about 2 GB of memory.
"""
import io
import os
import struct
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'relief')
HI_W, HI_H = 4096, 2048
USGS = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'

# shape: equatorial radii a (towards longitude 0), b, and polar radius c, km — the same as in bodies.ts
BODIES = {
    'mercury': dict(src=('usgs', 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif'), ref=2439.4, shape=(2440.53, 2440.53, 2438.26)),
    'moon': dict(src=('url', 'https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_16.tif', 'float-km'), ref=1737.4, shape=(1737.4, 1737.4, 1737.4)),
    'mars': dict(src=('megdr', 'https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megr90n000eb.img', 5760, 2880), ref=3396.0, shape=(3396.19, 3396.19, 3376.2)),
    'ceres': dict(src=('usgs', 'Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif'), ref=None, shape=(487.3, 487.3, 446.0)),
    'pluto': dict(src=('usgs', 'Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif'), ref=1188.3, shape=(1188.3, 1188.3, 1188.3)),
    'charon': dict(src=('usgs', 'Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif'), ref=606.0, shape=(606.0, 606.0, 606.0)),
    # Mars Express HRSC (Willner et al. 2014), 100 m pixels: small enough to fetch whole
    'phobos': dict(src=('tif', 'Phobos_ME_HRSC_DEM_Global_2ppd.tif'), ref=11.1, shape=(13.0, 11.4, 9.1), grid=(1024, 512),
                   bad_edges=(3, 4)),
}

UA = {'User-Agent': 'orbis-solarsystem-relief/1.0'}


def get(url: str, start: int | None = None, end: int | None = None, tries: int = 5) -> bytes:
    headers = dict(UA)
    if start is not None:
        headers['Range'] = f'bytes={start}-{end}'
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120) as r:
                return r.read()
        except Exception as e:  # network hiccups: retry
            if k == tries - 1:
                raise
            print(f'  retry {url} ({e})', file=sys.stderr)
    raise RuntimeError(url)


def cached(url):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, url.rsplit('/', 1)[1])
    if not os.path.exists(path):
        print(f'  download {url}', file=sys.stderr)
        data = get(url)
        with open(path + '.part', 'wb') as f:
            f.write(data)
        os.replace(path + '.part', path)
    return path


@dataclass
class Layout:
    w: int
    h: int
    data: int
    bo: str
    scale: float
    offset: float
    nodata: float | None


def tiff_layout(url: str, row_strips: bool = True) -> Layout:
    """Width, height, first strip offset, scale, offset, nodata of an uncompressed int16 strip TIFF."""
    head = get(url, 0, 262143)
    bo = '<' if head[:2] == b'II' else '>'
    ifd = struct.unpack(bo + 'I', head[4:8])[0]
    n = struct.unpack(bo + 'H', head[ifd:ifd + 2])[0]
    tags: dict[int, int | str] = {}
    for i in range(n):
        e = head[ifd + 2 + 12 * i: ifd + 14 + 12 * i]
        tag, typ, cnt = struct.unpack(bo + 'HHI', e[:8])
        size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8}.get(typ, 1) * cnt
        raw = e[8:8 + size] if size <= 4 else head[struct.unpack(bo + 'I', e[8:12])[0]:][:size]
        if typ == 3 and cnt == 1:
            tags[tag] = struct.unpack(bo + 'H', raw[:2])[0]
        elif typ == 4 and cnt == 1:
            tags[tag] = struct.unpack(bo + 'I', raw[:4])[0]
        elif tag == 273:
            tags[tag] = struct.unpack(bo + 'I', raw[:4])[0] if typ == 4 else struct.unpack(bo + 'H', raw[:2])[0]
        elif typ == 2:
            tags[tag] = raw.decode(errors='replace')
    assert tags.get(259, 1) == 1 and tags[258] == 16, 'expected uncompressed int16'
    assert not row_strips or tags.get(278, 1) == 1, 'expected one row per strip'
    meta = str(tags.get(42112, ''))
    num = lambda name, d: float(meta.split(f'name="{name}"')[1].split('>')[1].split('<')[0]) if f'name="{name}"' in meta else d
    nodata = float(str(tags[42113]).strip('\x00 ')) if 42113 in tags else None
    return Layout(int(tags[256]), int(tags[257]), int(tags[273]), bo, num('SCALE', 1.0), num('OFFSET', 0.0), nodata)


def box_x(rows, w):
    """Averages rows (n × W) down to width w by area."""
    W = rows.shape[1]
    edges = np.linspace(0, W, w + 1)
    c = np.concatenate([np.zeros((rows.shape[0], 1)), np.cumsum(rows, axis=1, dtype=np.float64)], axis=1)
    lo, hi = edges[:-1], edges[1:]
    def at(x):  # cumulative sum at fractional position x
        i = np.minimum(x.astype(int), W - 1)
        f = x - i
        return c[:, i] + f * (c[:, i + 1] - c[:, i])
    return ((at(hi) - at(lo)) / (hi - lo)).astype(np.float32)


def usgs_grid(name, W, H):
    """Height in metres on a W × H grid (NaN = no data)."""
    url = USGS + name
    t = tiff_layout(url)
    row_bytes = t.w * 2
    rows = [int((i + 0.5) * t.h / H) for i in range(H)]
    dt = np.dtype(t.bo + 'i2')
    print(f'  {name}: {t.w}×{t.h}, fetching {H} rows ({H * row_bytes / 1e6:.0f} MB)', file=sys.stderr)

    def fetch(r):
        a = np.frombuffer(get(url, t.data + r * row_bytes, t.data + (r + 1) * row_bytes - 1), dtype=dt).astype(np.float32)
        bad = a == t.nodata if t.nodata is not None else np.zeros(a.shape, bool)
        a = a * t.scale + t.offset
        a[bad] = np.nan
        return a

    out = np.empty((H, W), np.float32)
    with ThreadPoolExecutor(16) as ex:
        for i, a in enumerate(ex.map(fetch, rows)):
            # area-average where there is data; a pixel with mostly gaps stays a gap
            valid = ~np.isnan(a)
            s = box_x(np.where(valid, a, 0)[None], W)[0]
            n = box_x(valid[None].astype(np.float32), W)[0]
            out[i] = np.where(n > 0.3, s / np.maximum(n, 1e-6), np.nan)
    return out


def resample(a, w, h, method=Image.BOX):
    """Resizes a global map; longitude wraps around, so 180° W and 180° E meet without a step."""
    W = a.shape[1]
    pad = max(4, W // 64)
    wide = np.concatenate([a[:, -pad:], a, a[:, :pad]], axis=1).astype(np.float32)
    out_pad = round(pad * w / W)
    big = np.asarray(Image.fromarray(wide, mode='F').resize((w + 2 * out_pad, h), method))
    return big[:, out_pad:out_pad + w]


def fill_gaps(a):
    """Push-pull fill: gaps take the smooth average of the data around them, across 180° as well."""
    if not np.isnan(a).any():
        return a
    W = a.shape[1]
    pad = W // 4  # longitude wraps: fill a wider map so both edges see the same neighbours
    wide = _fill(np.concatenate([a[:, -pad:], a, a[:, :pad]], axis=1))
    return wide[:, pad:pad + W]


def _fill(a):
    mask = ~np.isnan(a)
    levels = [(np.where(mask, a, 0).astype(np.float64), mask.astype(np.float64))]
    while min(levels[-1][0].shape) > 2:
        v, m = levels[-1]
        h, w = (v.shape[0] // 2) * 2, (v.shape[1] // 2) * 2
        vs = (v[:h:2, :w:2] + v[1:h:2, :w:2] + v[:h:2, 1:w:2] + v[1:h:2, 1:w:2])
        ms = (m[:h:2, :w:2] + m[1:h:2, :w:2] + m[:h:2, 1:w:2] + m[1:h:2, 1:w:2])
        levels.append((vs, ms))
    v, m = levels[-1]
    filled = np.where(m > 0, v / np.maximum(m, 1e-9), np.nanmean(a))
    for v, m in reversed(levels[:-1]):
        up = np.asarray(Image.fromarray(filled.astype(np.float32), mode='F').resize((v.shape[1], v.shape[0]), Image.BILINEAR))
        w = np.clip(m, 0, 1)
        filled = np.where(m > 0, w * (v / np.maximum(m, 1e-9)) + (1 - w) * up, up)
    return np.where(mask, a, filled.astype(np.float32))


def ellipsoid_radius(shape, h, w):
    a, b, c = shape
    lat = np.radians(90 - (np.arange(h) + 0.5) * 180 / h)[:, None]
    lon = np.radians(-180 + (np.arange(w) + 0.5) * 360 / w)[None, :]
    x, y, z = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat) * np.ones_like(lon)
    return 1 / np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)  # km


def small_tiff(name):
    """A whole uncompressed int16 GeoTIFF (any rows per strip), heights in metres, NaN = no data."""
    url = USGS + name
    path = cached(url)
    t = tiff_layout(url, row_strips=False)  # strips assumed contiguous, as GDAL writes them
    raw = open(path, 'rb').read()
    a = np.frombuffer(raw[t.data:t.data + t.w * t.h * 2], dtype=np.dtype(t.bo + 'i2')).reshape(t.h, t.w).astype(np.float32)
    bad = a == t.nodata if t.nodata is not None else np.zeros(a.shape, bool)
    a = a * t.scale + t.offset
    a[bad] = np.nan
    return a


def load(cfg, W, H):
    kind = cfg['src'][0]
    if kind == 'usgs':
        m = usgs_grid(cfg['src'][1], W, H)
    elif kind == 'tif':
        m = small_tiff(cfg['src'][1])
        left, right = cfg.get('bad_edges', (0, 0))  # columns at ±180° that repeat or jump: treat as gaps
        m[:, :left] = np.nan
        m[:, m.shape[1] - right:] = np.nan
        m = fill_gaps(m)
        m = resample(m, W, H, Image.BICUBIC)
    elif kind == 'url':  # Moon: float TIFF in km above 1737.4 km
        img = Image.open(cached(cfg['src'][1]))
        m = resample(np.asarray(img, dtype=np.float32) * 1000, W, H)
    elif kind == 'megdr':  # Mars: MOLA radius − 3396 km, big-endian int16, longitudes 0…360° E
        _, url, w, h = cfg['src']
        a = np.fromfile(cached(url), dtype='>i2').reshape(h, w).astype(np.float32)
        a = np.roll(a, w // 2, axis=1)
        m = resample(a, W, H)
    else:
        raise ValueError(kind)
    m = fill_gaps(m)
    # absolute radius in km, then the part the ellipsoid does not explain
    ref = cfg['ref'] if cfg['ref'] is not None else 0.0
    r = ref + m / 1000
    rel = (r - ellipsoid_radius(cfg['shape'], H, W)) * 1000  # metres
    wts = np.cos(np.radians(90 - (np.arange(H) + 0.5) * 180 / H))[:, None]
    rel -= float((rel * wts).sum() / (wts.sum() * W))
    return rel.astype(np.float32)


def normals(rel, w, h, radius_km, k):
    """Tangent-space normals (R east, G north, B up), slopes multiplied by k for precision."""
    a = resample(rel, w, h) if rel.shape != (h, w) else rel
    R = radius_km * 1000
    lat = np.radians(90 - (np.arange(h) + 0.5) * 180 / h)[:, None]
    dx = R * np.maximum(np.cos(lat), 0.02) * (2 * np.pi / w)
    dy = R * np.pi / h
    east = (np.roll(a, -1, axis=1) - np.roll(a, 1, axis=1)) / (2 * dx)
    up_row = np.vstack([a[:1], a[:-1]])
    down_row = np.vstack([a[1:], a[-1:]])
    north = (up_row - down_row) / (2 * dy)
    n = np.stack([-east * k, -north * k, np.ones_like(a)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return Image.fromarray(np.clip(np.round((n * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8), 'RGB'), east, north


def build(id):
    cfg = BODIES[id]
    print(f'{id}:', file=sys.stderr)
    W, H = cfg.get('grid', (HI_W, HI_H))
    rel = load(cfg, W, H)
    radius = sum(cfg['shape']) / 3

    # displacement: coarse, smoothed, the polar rows constant so the sphere's pole vertices stay together
    disp = resample(rel, 1024, 512)
    disp = resample(resample(disp, 512, 256), 1024, 512, Image.BILINEAR).copy()
    for r in (0, 1, -1, -2):
        disp[r] = disp[r].mean()
    lo, hi = float(disp.min()), float(disp.max())
    q = np.round((disp - lo) / (hi - lo) * 255).astype(np.uint8)
    os.makedirs(os.path.join(ROOT, 'public/textures/2k'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'public/textures/8k'), exist_ok=True)
    Image.fromarray(q, 'L').convert('RGB').save(os.path.join(ROOT, f'public/textures/2k/{id}_height.webp'), lossless=True, quality=100, method=6)

    # slope scale: the steepest 0.1 % of slopes on the fine map use most of the 8-bit range
    _, e, n = normals(rel, W, H, radius, 1)
    p = float(np.percentile(np.hypot(e, n), 99.9))
    k = float(np.clip(0.9 / max(p, 1e-4), 1, 32))
    k = float(2 ** np.floor(np.log2(k)))
    hi_img, _, _ = normals(rel, W, H, radius, k)
    hi_img.save(os.path.join(ROOT, f'public/textures/8k/{id}_normal.webp'), quality=92, method=6)
    lo_img, _, _ = normals(rel, min(W, 2048), min(H, 1024), radius, k)
    lo_img.save(os.path.join(ROOT, f'public/textures/2k/{id}_normal.webp'), quality=92, method=6)
    line = f"  {id}: relief: {{ min: {lo / 1000:.3f}, max: {hi / 1000:.3f}, slope: {k:g} }},  // km, full range {rel.min() / 1000:.2f}…{rel.max() / 1000:.2f}"
    print(line)
    return line


if __name__ == '__main__':
    ids = sys.argv[1:] or list(BODIES)
    for id in ids:
        build(id)

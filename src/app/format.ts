import { AU } from '../sim/math';

const nf = (d = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });

export const fmtInt = (n: number) => nf(0).format(n);

export function fmtDistance(km: number): string {
  if (km >= 0.1 * AU) return `${nf(km / AU >= 10 ? 1 : 2).format(km / AU)} AE`;
  if (km >= 1e6) return `${nf(1).format(km / 1e6)} Mio. km`;
  return `${fmtInt(km)} km`;
}

export function fmtDuration(hours: number): string {
  const h = Math.abs(hours);
  if (h < 1 / 60) return `${nf(1).format(h * 3600)} s`;
  if (h < 48) {
    let hh = Math.floor(h);
    let mm = Math.round((h - hh) * 60);
    if (mm === 60) (hh++, (mm = 0));
    if (!hh) return `${mm} min`;
    return mm ? `${hh} h ${mm} min` : `${hh} h`;
  }
  const d = h / 24;
  if (d < 700) return `${nf(d < 100 ? 1 : 0).format(d)} Tage`;
  return `${nf(1).format(d / 365.25)} Jahre`;
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
export const fmtDate = (ms: number) => dateFmt.format(ms);
export const fmtTime = (ms: number) => timeFmt.format(ms);

/** Time speed (sim seconds per real second) as text. */
export function fmtSpeed(s: number): string {
  const a = Math.abs(s);
  const sign = s < 0 ? '−' : '';
  if (a === 1) return s < 0 ? 'Echtzeit rückwärts' : 'Echtzeit';
  if (a < 3600) return `${sign}${fmtInt(a / 60)} min/s`;
  if (a < 86400) return `${sign}${fmtInt(a / 3600)} h/s`;
  if (a < 86400 * 365) return `${sign}${fmtInt(a / 86400)} ${a / 86400 === 1 ? 'Tag' : 'Tage'}/s`;
  return `${sign}${nf(0).format(a / (86400 * 365.25))} Jahr/s`;
}

/** Speeds the arrows step through. */
const LADDER = [1, 60, 300, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400, 172800, 345600, 604800, 1728000, 2592000, 31557600];
export const SPEEDS = [...LADDER.map((s) => -s).reverse(), ...LADDER];

export function stepSpeed(current: number, dir: 1 | -1): number {
  let k = SPEEDS.findIndex((s) => s >= current);
  if (k < 0) k = SPEEDS.length;
  // between two steps: the next step in that direction is the neighbour, not one further
  if (SPEEDS[k] !== current) return dir > 0 ? SPEEDS[Math.min(k, SPEEDS.length - 1)]! : SPEEDS[Math.max(0, k - 1)]!;
  return SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, k + dir))]!;
}

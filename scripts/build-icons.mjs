// Scales scripts/icon-master.png (512 px) into the app icons. Needs ImageMagick (`magick`).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const src = `${root}scripts/icon-master.png`;
mkdirSync(`${root}public/icons`, { recursive: true });
const out = (size, file, pad = 0) =>
  execFileSync('magick', [src, '-resize', `${size - 2 * pad}x${size - 2 * pad}`, '-background', '#05070d', '-gravity', 'center', '-extent', `${size}x${size}`, '-depth', '8', '-strip', `${root}public/${file}`]);
out(192, 'icons/icon-192.png');
out(512, 'icons/icon-512.png');
out(512, 'icons/icon-maskable-512.png', 56);
out(180, 'icons/apple-touch-icon.png');
out(64, 'favicon.png');

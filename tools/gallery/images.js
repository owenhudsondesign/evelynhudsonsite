import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const WIDTHS = [500, 800, 1080, 1600, 2000, 2600];
const LARGEST = 3000;

export const hashFile = async (file) => createHash('sha1').update(await readFile(file)).digest('hex');

// iPhone photos arrive as HEIC, which macOS can convert.
async function readable(file, folder) {
  if (!/\.hei[cf]$/i.test(file)) return file;
  const converted = path.join(folder, 'photo.jpg');
  await promisify(execFile)('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', file, '--out', converted]);
  return converted;
}

// Saves web sizes of a photo. Re-encoding drops location and camera data.
export async function makeSizes(file, root, base) {
  const folder = await mkdtemp(path.join(tmpdir(), 'gallery-'));
  try {
    const photo = sharp(await readable(file, folder)).rotate().toColourspace('srgb');
    await mkdir(path.join(root, path.dirname(base)), { recursive: true });
    const save = (width, name, quality) => photo.clone()
      .resize({ width, withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toFile(path.join(root, name));

    const src = `${base}.jpg`;
    const { width, height } = await save(LARGEST, src, 88);
    const widths = WIDTHS.filter((size) => size < width);
    await Promise.all(widths.map((size) => save(size, `${base}-${size}.jpg`, 82)));
    const srcset = [...widths.map((size) => `${base}-${size}.jpg ${size}w`), `${src} ${width}w`].join(', ');
    return { src, width, height, srcset };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

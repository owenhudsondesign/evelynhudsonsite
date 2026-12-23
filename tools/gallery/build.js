import { existsSync } from 'node:fs';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFile, makeSizes } from './images.js';
import { byOrder, parseName, uniqueSlugs } from './names.js';
import { fillPaintings, fillYears, homeItem, newYearPage, yearItem } from './pages.js';

const PHOTO = /\.(jpe?g|png|webp|tiff?|hei[cf])$/i;

async function readYear(folder, year) {
  const files = (await readdir(path.join(folder, year))).filter((file) => !file.startsWith('.'));
  files.filter((file) => !PHOTO.test(file)).forEach((file) => console.warn(`Skipped ${year}/${file}: not a photo`));
  return files.filter((file) => PHOTO.test(file)).sort(byOrder)
    .map((file) => ({ ...parseName(file, year), file: path.join(folder, year, file) }));
}

async function readPaintings(folder) {
  const entries = await readdir(folder, { withFileTypes: true });
  const years = entries.filter((entry) => entry.isDirectory() && /^\d{4}$/.test(entry.name))
    .map((entry) => entry.name).sort().reverse();
  const paintings = (await Promise.all(years.map((year) => readYear(folder, year)))).flat();
  if (!paintings.length) throw new Error('No paintings found, so nothing was changed.');
  return uniqueSlugs(paintings);
}

// images.json remembers which web images belong to which photo, so only new photos are resized.
async function addImages(paintings, root, known) {
  const results = [];
  for (const painting of paintings) {
    const hash = await hashFile(painting.file);
    const saved = known[hash];
    if (!saved) console.log(`New: ${painting.caption}`);
    const base = `images/paintings/${painting.year}/${painting.slug}-${hash.slice(0, 6)}`;
    results.push({ ...painting, hash, image: saved || await makeSizes(painting.file, root, base) });
  }
  return results;
}

async function save(file, html) {
  if (existsSync(file) && await readFile(file, 'utf8') === html) return;
  await writeFile(file, html);
  console.log(`Updated ${path.basename(file)}`);
}

export async function build(root) {
  const manifest = path.join(root, 'tools/gallery/images.json');
  const known = JSON.parse(await readFile(manifest, 'utf8'));
  const paintings = await addImages(await readPaintings(path.join(root, 'paintings')), root, known);
  const years = [...new Set(paintings.map((painting) => painting.year))];
  const pages = (await readdir(root)).filter((file) => file.endsWith('.html'));
  const template = pages.filter((file) => /^art-\d{4}\.html$/.test(file)).sort().at(-1);
  const templateHtml = await readFile(path.join(root, template), 'utf8');

  for (const year of years) {
    const file = path.join(root, `art-${year}.html`);
    const html = existsSync(file) ? await readFile(file, 'utf8') : newYearPage(templateHtml, template.slice(4, 8), year);
    const items = paintings.filter((painting) => painting.year === year).map(yearItem);
    await save(file, fillYears(fillPaintings(html, items), years, year));
  }
  const emptied = pages.filter((file) => /^art-\d{4}\.html$/.test(file) && !years.includes(file.slice(4, 8)));
  for (const page of emptied) {
    await rm(path.join(root, page));
    console.log(`Removed ${page}, its folder is empty`);
  }
  for (const page of pages.filter((file) => !/^art-\d{4}\.html$/.test(file))) {
    const html = await readFile(path.join(root, page), 'utf8');
    await save(path.join(root, page), fillYears(page === 'index.html' ? fillPaintings(html, paintings.map(homeItem)) : html, years));
  }

  const added = Object.fromEntries(paintings.map(({ hash, image }) => [hash, image]));
  await save(manifest, JSON.stringify({ ...known, ...added }, null, 2) + '\n');
  console.log(`${paintings.length} paintings, ${years.at(-1)} to ${years[0]}`);
  return paintings;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

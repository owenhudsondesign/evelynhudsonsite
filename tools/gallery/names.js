const MEDIUM = /^(oil|acrylic|watercolou?r|gouache|tempera|encaustic|graphite|pencil|charcoal|ink|pastel|chalk|crayon|marker|collage|print|monotype|etching|linocut|ceramic|clay|wood|wool|wire|mixed media|\d)/i;

const slugify = (title) => title.normalize('NFD').toLowerCase()
  .replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');

// "10x10" becomes 10"x10". Sizes that already have marks are left alone.
const addInches = (text) => text.replace(/(^|\s)(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?=,|$)/gi, '$1$2"x$3"');

// "01 - Moon Flower, oil on canvas, 10x10.jpg"
export function parseName(filename, year) {
  const name = filename.normalize('NFC').replace(/\.[^.]+$/, '').replace(/^\d{2} - /, '').trim();
  const parts = name.split(',').map((part) => part.trim()).filter(Boolean);
  const found = parts.findIndex((part, i) => i > 0 && MEDIUM.test(part));
  const split = found > 0 ? found : 1;
  const title = parts.slice(0, split).join(', ');
  const details = addInches(parts.slice(split).join(', '));
  return { title, details, year, slug: slugify(title), caption: [title, details, year].filter(Boolean).join(', ') };
}

// Paintings are listed newest first. Older ones keep the plain slug so shared links still work.
export function uniqueSlugs(paintings) {
  const seen = new Map();
  return paintings.toReversed().map((painting) => {
    const base = painting.slug || 'painting';
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return { ...painting, slug: count > 1 ? `${base}-${count}` : base };
  }).toReversed();
}

// Files without a number are new, so they go first.
export const byOrder = (a, b) => {
  const number = (file) => Number((file.match(/^(\d{2}) - /) || [0, 0])[1]);
  return number(a) - number(b) || a.localeCompare(b, 'en', { numeric: true });
};

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

const link = (painting, sizes) => {
  const { image } = painting;
  return `<a href="${image.src}" class="painting-link" data-title="${escape(painting.title)}" data-details="${escape(painting.details)}" data-year="${painting.year}" data-slug="${painting.slug}">` +
    `<img src="${image.src}" width="${image.width}" height="${image.height}" loading="lazy" sizes="${sizes}" srcset="${image.srcset}" alt="${escape(painting.caption)}"></a>`;
};

const item = (painting, className, sizes) => `        <div class="${className}">
          ${link(painting, sizes)}
          <div class="image-caption">${escape(painting.caption)}</div>
        </div>`;

export const homeItem = (painting) => item(painting, 'grid-item', '(max-width: 767px) 90vw, 35vw');
export const yearItem = (painting) => item(painting, 'w-layout-blockcontainer work-item-wrapper w-container', '(max-width: 479px) 95vw, 40vw');

export function fillPaintings(html, items) {
  const block = /<!-- paintings -->[\s\S]*?<!-- \/paintings -->/;
  if (!block.test(html)) throw new Error('This page has no <!-- paintings --> markers');
  return html.replace(block, () => `<!-- paintings -->\n${items.join('\n')}\n        <!-- /paintings -->`);
}

// Rewrites each run of year links, in both the desktop and phone menus.
export function fillYears(html, years, current) {
  return html.replace(/(?:[ \t]*<a href="art-\d{4}\.html"[^>]*>\d{4}<\/a>\n)+/g, (run) => {
    const indent = run.match(/^[ \t]*/)[0];
    const className = run.includes('nav-link-2') ? 'nav-link-2 w-nav-link' : 'nav-link';
    return years.map((year) => {
      const here = year === current;
      return `${indent}<a href="art-${year}.html"${here ? ' aria-current="page"' : ''} class="${className}${here ? ' w--current' : ''}">${year}</a>\n`;
    }).join('');
  });
}

// A new year starts as a copy of an existing year page.
export function newYearPage(html, from, to) {
  return html.split('\n').map((line) =>
    (/<title>|<meta |class="heading-2"/.test(line) ? line.replaceAll(from, to) : line)).join('\n');
}

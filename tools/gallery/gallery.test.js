import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byOrder, parseName, uniqueSlugs } from './names.js';
import { fillYears, homeItem, newYearPage } from './pages.js';

test('reads title, details and size from a filename', () => {
  assert.equal(parseName('01 - Moon Flower, oil on canvas, 10x10.jpg', '2025').caption, 'Moon Flower, oil on canvas, 10"x10", 2025');
  assert.equal(parseName('Portland, Oregon, oil on canvas, 24”x30”.jpeg', '2018').title, 'Portland, Oregon');
  assert.equal(parseName('Love (detail), 18”x30”, oil on paper.jpg', '2019').slug, 'love-detail');
  assert.equal(parseName('Womb no. 9, oil on canvas, 30”x30”.jpg', '2021').title, 'Womb no. 9');
});

test('copes with short or unusual names', () => {
  assert.equal(parseName('Untitled.jpg', '2025').caption, 'Untitled, 2025');
  assert.equal(parseName('Dusk, silver leaf on panel.jpg', '2025').title, 'Dusk');
});

test('gives repeated titles different links', () => {
  assert.deepEqual(uniqueSlugs([{ slug: 'untitled' }, { slug: 'untitled' }]).map((p) => p.slug), ['untitled-2', 'untitled']);
});

test('puts unnumbered files first', () => {
  assert.deepEqual(['02 - B.jpg', '01 - A.jpg', 'New.jpg'].sort(byOrder), ['New.jpg', '01 - A.jpg', '02 - B.jpg']);
});

test('adds a year to the menu and marks the current one', () => {
  const html = fillYears('  <a href="art-2024.html" class="nav-link">2024</a>\n', ['2025', '2024'], '2025');
  assert.equal(html, '  <a href="art-2025.html" aria-current="page" class="nav-link w--current">2025</a>\n  <a href="art-2024.html" class="nav-link">2024</a>\n');
});

test('escapes names and changes only the year text on a new page', () => {
  const image = { src: 'a.jpg', width: 1, height: 1, srcset: '' };
  assert.ok(!homeItem({ title: '<b>', details: '', year: '2025', slug: 'b', caption: '<b>, 2025', image }).includes('<b>'));
  assert.equal(newYearPage('<title>2024</title>\n<p>2024</p>', '2024', '2025'), '<title>2025</title>\n<p>2024</p>');
});

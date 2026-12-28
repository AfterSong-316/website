import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parse, parseDate, render } from './content.js';

const root = path.resolve(import.meta.dirname, '..');

// Renders a copy of the real content with extra files dropped into the shows folder.
function renderWith(files) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aftersong-'));
  try {
    fs.cpSync(path.join(root, 'content'), path.join(tmp, 'content'), { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(tmp, 'content/shows', name), text);
    return render(tmp);
  } finally {
    fs.rmSync(tmp, { recursive: true });
  }
}

test('the real content renders', () => {
  for (const [name, html] of Object.entries(render(root))) assert.doesNotMatch(html, /undefined|NaN/, name);
});

test('values can contain colons, and Windows files work', () => {
  const show = parse('\uFEFF---\r\nbands: Acoustic: A / B\r\n---\r\n\r\nHi\r\n', 'x.md', { optional: ['bands'] });
  assert.equal(show.bands, 'Acoustic: A / B');
  assert.equal(show.body, 'Hi');
});

test('dates can be written several ways', () => {
  for (const d of ['2027-01-05', '2027-1-5', '1/5/2027', 'January 5, 2027', 'Tuesday, Jan 5th 2027']) {
    assert.equal(parseDate(d, 'x.md'), '2027-01-05', d);
  }
  for (const d of ['2027-02-30', 'soon', 'Smarch 1, 2027', '2027-13-01']) assert.throws(() => parseDate(d, 'x.md'), /x\.md/, d);
});

test('a dropped-in document becomes a show, without a flyer too', () => {
  const { shows } = renderWith({ 'new one.md': '---\ndate: 2099-03-01\nvenue: Tom & Jo\'s\n---' });
  assert.match(shows, /class="show no-flyer" data-date="2099-03-01" data-place="Tom &amp; Jo's"/);
  assert.match(shows, /Sunday, March 1</);
});

test('drafts are skipped', () => {
  assert.doesNotMatch(renderWith({ '_draft.md': 'anything' }).shows, /anything/);
});

test('mistakes name the file and the problem', () => {
  const show = (extra) => `---\ndate: 2099-03-01\nvenue: X\n${extra}\n---`;
  assert.throws(() => renderWith({ 'a.md': show('flyer: nope.jpg') }), /shows\/a\.md: can't find the picture "nope\.jpg"/);
  assert.throws(() => renderWith({ 'a.md': show('fyler: a.jpg') }), /a\.md: "fyler" isn't a detail/);
  assert.throws(() => renderWith({ 'a.md': '---\ndate: 2099-03-01\n---' }), /a\.md: "venue:" is missing/);
  assert.throws(() => renderWith({ 'a.md': 'just text' }), /a\.md: the details at the top/);
  assert.throws(() => renderWith({ 'a.md': show('flyer: b#1.jpg'), 'b#1.jpg': 'x' }), /a\.md: rename the picture/);
  assert.throws(() => renderWith({ 'a.docx': 'x' }), /a\.docx: this kind of file/);
});

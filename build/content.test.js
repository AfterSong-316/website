import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { googleLink, icsFile } from './calendar.js';
import { parse, parseDate, parseTime, render } from './content.js';

const root = path.resolve(import.meta.dirname, '..');

// Renders a copy of the real content with extra files dropped into the shows folder.
function renderWith(files) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aftersong-'));
  try {
    fs.cpSync(path.join(root, 'content'), path.join(tmp, 'content'), { recursive: true });
    fs.cpSync(path.join(root, 'brand'), path.join(tmp, 'brand'), { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(tmp, 'content/shows', name), text);
    return render(tmp, '2027-01-16');
  } finally {
    fs.rmSync(tmp, { recursive: true });
  }
}

test('the real content renders', () => {
  for (const [name, html] of Object.entries(render(root).slots)) assert.doesNotMatch(html, /undefined|NaN/, name);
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
  const { shows } = renderWith({ 'new one.md': '---\ndate: 2099-03-01\nvenue: Tom & Jo\'s\n---' }).slots;
  assert.match(shows, /class="show no-flyer" data-date="2099-03-01" data-place="Tom &amp; Jo's"/);
  assert.match(shows, /Sunday, March 1</);
});

test('drafts are skipped', () => {
  assert.doesNotMatch(renderWith({ '_draft.md': 'anything' }).slots.shows, /anything/);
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

test('show times are read from the text', () => {
  const text = 'Doors 6:00, show 6:30. $10, pay what you can.';
  assert.equal(parseTime(text, 'doors'), '18:00');
  assert.equal(parseTime(text, 'show'), '18:30');
  assert.equal(parseTime('Show at 11am', 'show'), '11:00');
  assert.equal(parseTime('Show: 12 pm', 'show'), '12:00');
  assert.equal(parseTime('Show 7 p.m.', 'show'), '19:00');
  for (const t of ['A show 2027 style', 'show 1/15', 'Doors open late', 'show 18:30']) assert.equal(parseTime(t, 'show'), undefined, t);
});

test('Google gets upcoming shows that have an address', () => {
  const html = renderWith({
    'a.md': '---\ndate: 2099-03-01\nvenue: X\naddress: 1 Main\ncity: Tulsa\nstate: OK\n---\n</script><b>hi',
    'b.md': '---\ndate: 2099-03-02\nvenue: No Address\n---',
  }).slots['google-shows'];
  assert.equal(html.match(/<\/script>/g).length, 1);
  const events = JSON.parse(html.replace(/^<script[^>]*>|<\/script>$/g, ''));
  assert.deepEqual(events.map((e) => e.startDate), ['2027-01-17T18:30:00', '2099-03-01']);
  assert.equal(events[1].location.address.addressRegion, 'OK');
});

const show = { date: '2027-12-31', time: '22:30', title: 'aftersong at Tom, Dick; Jo', place: 'X, Tulsa', text: 'One\nTwo \u00e9'.padEnd(200, '\u00e9'), url: 'https://example.com/#shows' };

test('calendar files follow the format', () => {
  const ics = icsFile(show, 'nye');
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.doesNotMatch(ics.replaceAll('\r\n', ''), /[\r\n]/);
  const lines = ics.replaceAll('\r\n ', '').split('\r\n');
  assert.ok(lines.includes('DTSTART:20271231T223000'));
  assert.ok(lines.includes('DTEND:20280101T013000'));
  assert.ok(lines.includes('SUMMARY:aftersong at Tom\\, Dick\\; Jo'));
  assert.ok(lines.includes(`DESCRIPTION:${show.text.replace('\n', '\\n')}`));
});

test('a show without a time is an all-day entry', () => {
  const ics = icsFile({ ...show, time: undefined }, 'nye');
  assert.match(ics, /DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n/);
  assert.equal(new URL(googleLink({ ...show, time: undefined })).searchParams.get('dates'), '20271231/20280101');
});

test('only upcoming shows get calendar files, each its own', () => {
  const doc = '---\ndate: 2099-03-01\nvenue: X\n---\nShow 7:00 with [friends](https://example.com)';
  const { slots, files } = renderWith({ 'My Show.md': doc, 'my-show.txt': doc });
  const names = Object.keys(files).filter((name) => name.endsWith('.ics'));
  assert.deepEqual(names.sort(), ['calendar/2027-01-17-furnace-acoustic.ics', 'calendar/my-show-2.ics', 'calendar/my-show.ics']);
  for (const name of names) assert.ok(slots.shows.includes(`href="${name}"`), name);
  assert.match(files['calendar/my-show.ics'], /DTSTART:20990301T190000[\s\S]*DESCRIPTION:Show 7:00 with friends\r\n/);
});

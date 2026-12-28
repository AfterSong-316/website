// Reads the markdown in content/ and fills the {{name}} slots in index.html.
// Mistakes in a content file stop the build with a message that names the file.
import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';
import { marked } from 'marked';

const PICTURE = /\.(jpe?g|png|webp|gif|avif)$/i;
const TEXT = /\.(md|txt)$/i;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => marked.parseInline(s.trim());
const blocks = (s) => marked.parse(s).trim();

// "name: value" lines between two --- lines, then the text. Only the first colon
// on a line counts, so values can contain colons and never need quotes.
export function parse(source, file, { required = [], optional = [] } = {}) {
  const fail = (message) => { throw new Error(`${file}: ${message}`); };
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const match = text.match(/^---[ \t]*\n([\s\S]*?)\n?---[ \t]*(?:\n([\s\S]*))?$/);
  if (!match) fail('the details at the top must sit between two lines that are just ---');
  const known = [...required, ...optional];
  const data = {};
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue;
    const colon = line.indexOf(':');
    if (colon < 0) fail(`"${line.trim()}" needs a name and a colon in front, like "venue: The Furnace"`);
    const key = line.slice(0, colon).trim().toLowerCase();
    if (!known.includes(key)) fail(`"${key}" isn't a detail this file can have. Use: ${known.join(', ')}`);
    data[key] = line.slice(colon + 1).trim();
  }
  for (const key of required) if (!data[key]) fail(`"${key}:" is missing or empty`);
  return { ...data, file, body: (match[2] ?? '').trim() };
}

// Accepts 2027-01-15, 1/15/2027 and January 15, 2027. Returns 2027-01-15.
export function parseDate(value, file) {
  const fail = () => { throw new Error(`${file}: "${value}" isn't a date I can read. Write it like 2027-01-15`); };
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  let y, m, d, match;
  if ((match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = match;
  else if ((match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, m, d, y] = match;
  else if ((match = value.match(/^(?:[a-z]+day,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i))) {
    [, m, d, y] = match;
    m = months.indexOf(m.slice(0, 3).toLowerCase()) + 1;
  } else fail();
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== Number(d)) fail();
  return date.toISOString().slice(0, 10);
}

const formatDate = (iso, options) => new Date(`${iso}T00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });

export function render(root) {
  const dir = path.join(root, 'content');

  const read = (name, fields) => parse(fs.readFileSync(path.join(dir, name), 'utf8'), `content/${name}`, fields);

  // Every document in a folder, in file name order. Names starting with _ or . are skipped.
  const readFolder = (folder, fields) => fs.readdirSync(path.join(dir, folder))
    .filter((name) => !/^[_.]/.test(name) && !/^(thumbs\.db|desktop\.ini)$/i.test(name) && !PICTURE.test(name))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((name) => {
      if (!TEXT.test(name)) throw new Error(`content/${folder}/${name}: this kind of file can't be used here. Documents must end in .md, pictures in .jpg, .png, .webp, .gif or .avif`);
      return read(`${folder}/${name}`, fields);
    });

  const picture = (folder, name, alt, file, attrs = {}) => {
    const found = fs.readdirSync(path.join(dir, folder)).find((f) => f.toLowerCase() === name.toLowerCase());
    if (!found) throw new Error(`${file}: can't find the picture "${name}" in content/${folder}`);
    if (!PICTURE.test(found)) throw new Error(`${file}: "${name}" won't show in web browsers. Save it as a .jpg or .png first`);
    if (/[#?]/.test(found)) throw new Error(`${file}: rename the picture "${name}" so it has no # or ? in it`);
    let { width, height, orientation } = imageSize(fs.readFileSync(path.join(dir, folder, found)));
    if (orientation >= 5) [width, height] = [height, width]; // phone photo stored sideways
    const all = { src: `/content/${folder}/${encodeURI(found)}`, width, height, alt, ...attrs };
    if (!all.class && attrs.tallClass && height > width) all.class = attrs.tallClass;
    delete all.tallClass;
    return `<img ${Object.entries(all).map(([k, v]) => `${k}="${esc(String(v))}"`).join(' ')}>`;
  };

  const home = read('home.md', { required: ['browser title', 'search description', 'picture', 'picture description', 'when no shows are booked'] });
  const band = read('band.md', { required: ['picture', 'picture description'] });
  const words = read('words.md', { optional: ['source'] });
  const contact = read('contact.md', { required: ['title', 'picture', 'picture description'] });

  const shows = readFolder('shows', {
    required: ['date', 'venue'],
    optional: ['address', 'city', 'bands', 'flyer', 'flyer description'],
  }).map((s) => ({ ...s, date: parseDate(s.date, s.file) })).sort((a, b) => a.date.localeCompare(b.date));

  // All shows are written out as upcoming; shows.js moves finished ones to the
  // past list in the visitor's browser, so nobody has to rebuild after a show.
  const showHtml = shows.map((s) => {
    const day = formatDate(s.date, { weekday: 'long', month: 'long', day: 'numeric' });
    const place = [s.venue, s.city].filter(Boolean).join(', ');
    const flyer = s.flyer && picture('shows', s.flyer, s['flyer description'] || `Flyer for ${place}, ${day}`, s.file, { loading: 'lazy' });
    return `<article class="show${flyer ? '' : ' no-flyer'}" data-date="${s.date}" data-place="${esc(place)}">
      ${flyer || ''}
      <div>
        <h3><time datetime="${s.date}">${day}</time></h3>
        <p class="where">${esc([s.venue, s.address, s.city].filter(Boolean).join(', '))}</p>
        ${s.bands ? `<p class="bill">${inline(s.bands)}</p>` : ''}
        ${blocks(s.body)}
      </div>
    </article>`;
  }).join('\n');

  const videos = readFolder('videos', { required: ['title', 'link', 'picture'] }).map((v, i) =>
    `<a class="reel${i === 0 ? ' wide' : ''}" href="${esc(v.link)}">
      ${picture('videos', v.picture, '', v.file, { loading: 'lazy', tallClass: 'tall' })}
      <span><b>${esc(v.title)}</b>${esc(v.body)}</span>
    </a>`).join('\n');

  // "- Name: what they do" lines become the member list; the rest is the story.
  const members = [];
  const story = band.body.replace(/^[-*][ \t]+([^:\n]+):[ \t]*(.+)$/gm, (_, name, role) => {
    members.push(`<div><dt>${inline(name)}</dt><dd>${inline(role)}</dd></div>`);
    return '';
  });

  // Quotes come first, then one box per ## heading.
  const [quoteText, ...sections] = words.body.split(/^##[ \t]+/m);
  const quotes = quoteText.split(/\n\s*\n/).filter((q) => q.trim()).map((q) => {
    const lines = q.trim().split('\n').map((line) => line.replace(/^>[ \t]?/, ''));
    const by = lines.at(-1).match(/^[-–—]+[ \t]*(.+)$/);
    if (!by || lines.length < 2) throw new Error(`${words.file}: the quote "${lines[0].slice(0, 40)}..." needs a last line saying who said it, like "> - Jade"`);
    return `<blockquote><p>${inline(lines.slice(0, -1).join(' '))}</p><footer>${inline(by[1])}</footer></blockquote>`;
  }).join('\n');
  const lists = sections.map((section) => {
    const [heading, ...rest] = section.split('\n');
    return `<div><h3>${inline(heading)}</h3>${blocks(rest.join('\n'))}</div>`;
  }).join('\n');

  return {
    'browser-title': esc(home['browser title']),
    'search-description': esc(home['search description']),
    'tagline-text': esc(home.body),
    'hero-photo': picture('images', home.picture, home['picture description'], home.file, { class: 'hero-photo' }),
    tagline: inline(home.body),
    shows: showHtml,
    'no-shows': inline(home['when no shows are booked']),
    videos,
    'band-photo': picture('images', band.picture, band['picture description'], band.file, { class: 'figure', loading: 'lazy' }),
    members: members.length ? `<dl>${members.join('\n')}</dl>` : '',
    story: blocks(story),
    quotes,
    lists,
    source: words.source ? `<p class="source">${inline(words.source)}</p>` : '',
    'contact-photo': picture('images', contact.picture, contact['picture description'], contact.file, { width: 150, height: 150, loading: 'lazy' }),
    'contact-title': esc(contact.title),
    contact: blocks(contact.body),
  };
}

export function content() {
  let root;
  return {
    name: 'aftersong-content',
    configResolved(config) { root = config.root; },
    configureServer(server) {
      const dir = path.join(root, 'content');
      server.watcher.on('all', (_, file) => {
        if (path.resolve(file).startsWith(dir + path.sep)) server.ws.send({ type: 'full-reload' });
      });
    },
    // A picture Vite didn't pick up would be broken on the live site, so stop instead.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const missed = String(bundle['index.html']?.source).match(/(?:src|href)="(\/content\/[^"]*)"/);
        if (missed) this.error(`the picture ${missed[1]} was not published. Try a simpler file name`);
      },
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const slots = render(root);
        return html.replace(/\{\{([\w-]+)\}\}/g, (_, name) => {
          if (!(name in slots)) throw new Error(`index.html: unknown slot {{${name}}}`);
          return slots[name];
        });
      },
    },
  };
}

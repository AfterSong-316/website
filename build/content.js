// Reads the markdown in content/ and fills the {{name}} slots in index.html.
// Mistakes in a content file stop the build with a message that names the file.
import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';
import { marked } from 'marked';
import { googleLink, icsFile } from './calendar.js';

// Where the site lives. Link previews and Google need full addresses.
export const SITE = 'https://aftersong-316.github.io/website/';

const PICTURE = /\.(jpe?g|png|webp|gif|avif)$/i;
const TEXT = /\.(md|txt)$/i;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => marked.parseInline(s.trim());
const blocks = (s) => marked.parse(s).trim();
// Markdown as plain words, for calendars and Google.
const plain = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*_]{1,3}(\S(?:.*?\S)?)[*_]{1,3}/g, '$1').trim();

// Logos offered on the press page, from brand/.
const LOGOS = [
  { name: 'black', file: 'flourish-black' },
  { name: 'white', file: 'flourish-white', dark: true },
  { name: 'red', file: 'flourish-red' },
];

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

// Finds "show 6:30" or "doors at 7pm" in a show's text. Evening unless it says am.
// Returns 18:30, or nothing if no time is written.
export function parseTime(text, word) {
  const match = text.match(new RegExp(`\\b${word}:?\\s+(?:at\\s+)?(\\d{1,2})(?::([0-5]\\d))?(?![\\d:/])\\s*([ap])?\\.?(?:m\\b)?`, 'i'));
  if (!match || match[1] < 1 || match[1] > 12) return undefined;
  const hour = (match[1] % 12) + (match[3]?.toLowerCase() === 'a' ? 0 : 12);
  return `${String(hour).padStart(2, '0')}:${match[2] ?? '00'}`;
}

// The show in the form Google reads. Google needs an address, so shows without
// one are left out. Times carry no zone: Google then uses the venue's own.
function googleEvent(s, photo) {
  if (!s.address || !s.city) return null;
  const at = (time) => (time ? `${s.date}T${time}:00` : undefined);
  const doors = at(parseTime(s.body, 'doors'));
  return {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: `aftersong at ${s.venue}`,
    startDate: at(parseTime(s.body, 'show')) ?? doors ?? s.date,
    doorTime: doors,
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: s.venue,
      address: { '@type': 'PostalAddress', streetAddress: s.address, addressLocality: s.city, addressRegion: s.state },
    },
    description: plain([s.bands, s.body].filter(Boolean).join('. ')).replace(/\s+/g, ' ') || undefined,
    image: photo ? [photo] : undefined,
    performer: { '@type': 'MusicGroup', name: 'aftersong', url: SITE },
    url: `${SITE}#shows`,
  };
}

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });

const formatDate = (iso, options) => new Date(`${iso}T00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });

// Returns the text for every {{slot}}, and extra files to publish beside the pages.
export function render(root, now = today()) {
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

  const srcOf = (img) => img.match(/src="([^"]*)"/)[1].replace(/&amp;/g, '&');

  const home = read('home.md', { required: ['browser title', 'search description', 'picture', 'picture description', 'share picture', 'share picture description', 'when no shows are booked'] });
  const band = read('band.md', { required: ['picture', 'picture description'] });
  const words = read('words.md', { optional: ['source'] });
  const press = read('press.md', { required: ['title', 'search description'] });
  const contact = read('contact.md', { required: ['title', 'picture', 'picture description'] });

  const shows = readFolder('shows', {
    required: ['date', 'venue'],
    optional: ['address', 'city', 'state', 'bands', 'flyer', 'flyer description'],
  }).map((s) => ({ ...s, date: parseDate(s.date, s.file) })).sort((a, b) => a.date.localeCompare(b.date));

  // All shows are written out as upcoming; shows.js moves finished ones to the
  // past list in the visitor's browser, so nobody has to rebuild after a show.
  const events = shows.filter((s) => s.date >= now)
    .map((s) => googleEvent(s, s.flyer && srcOf(picture('shows', s.flyer, '', s.file)))).filter(Boolean);
  const share = picture('images', home['share picture'], home['share picture description'], home.file);
  const [, shareWidth, shareHeight] = share.match(/width="(\d+)" height="(\d+)"/);

  // Files published next to the pages, by address: calendar files and logos.
  const files = {};
  const calendar = (s, day) => {
    if (s.date < now) return '';
    const id = path.parse(s.file).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || s.date;
    let name = `calendar/${id}.ics`;
    for (let n = 2; files[name]; n++) name = `calendar/${id}-${n}.ics`;
    const show = {
      date: s.date,
      time: parseTime(s.body, 'doors') ?? parseTime(s.body, 'show'),
      title: `aftersong at ${s.venue}`,
      place: [s.venue, s.address, s.city, s.state].filter(Boolean).join(', '),
      text: plain([s.bands, s.body].filter(Boolean).join('\n\n')),
      url: `${SITE}#shows`,
    };
    files[name] = icsFile(show, path.parse(name).name);
    return `<p class="calendar">Add to calendar:
          <a href="${name}" aria-label="Apple or Outlook calendar, ${day}">Apple / Outlook</a>
          <a href="${esc(googleLink(show))}" aria-label="Google calendar, ${day}">Google</a></p>`;
  };

  const history = shows.toReversed().map((s) =>
    `<li><time datetime="${s.date}">${formatDate(s.date, { month: 'short', day: 'numeric', year: 'numeric' })}</time> ${esc([s.venue, s.city].filter(Boolean).join(', '))}</li>`).join('\n');

  const logos = LOGOS.map(({ name, file, dark }) => {
    const links = ['png', 'svg'].map((type) => {
      const address = `logos/aftersong-logo-${name}.${type}`;
      files[address] = fs.readFileSync(path.join(root, 'brand', `${file}.${type}`));
      return `<a href="../${address}" download aria-label="Download the ${name} logo, ${type.toUpperCase()}">${type.toUpperCase()}</a>`;
    });
    return `<li${dark ? ' class="dark"' : ''}><img src="/brand/${file}.svg" width="488" height="163" loading="lazy" alt="aftersong logo in ${name}"><p>${name} ${links.join(' ')}</p></li>`;
  }).join('\n');

  const [pressBio, ...pressSections] = press.body.split(/^##[ \t]+/m);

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
        ${calendar(s, day)}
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

  const slots = {
    'browser-title': esc(home['browser title']),
    'search-description': esc(home['search description']),
    'tagline-text': esc(home.body),
    'share-picture': esc(srcOf(share)),
    'share-width': shareWidth,
    'share-height': shareHeight,
    'share-description': esc(home['share picture description']),
    site: SITE,
    // < is escaped so nothing in a show's text can end the script early
    'google-shows': events.length ? `<script type="application/ld+json">${JSON.stringify(events).replace(/</g, '\\u003c')}</script>` : '',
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
    'press-title': esc(press.title),
    'press-description': esc(press['search description']),
    'press-bio': blocks(pressBio),
    'press-sections': pressSections.map((section) => {
      const [heading, ...rest] = section.split('\n');
      return `<h2>${inline(heading)}</h2>${blocks(rest.join('\n'))}`;
    }).join('\n'),
    'show-history': history,
    logos,
  };
  return { slots, files };
}

export function content() {
  let root;
  return [{
    name: 'aftersong-content',
    configResolved(config) { root = config.root; },
    configureServer(server) {
      const dir = path.join(root, 'content');
      server.watcher.on('all', (_, file) => {
        if (path.resolve(file).startsWith(dir + path.sep)) server.ws.send({ type: 'full-reload' });
      });
      // The build writes these files out; locally they are made on request.
      server.middlewares.use((req, res, next) => {
        const name = req.url.split('?')[0].slice(1);
        if (!/^(calendar|logos)\//.test(name)) return next();
        const { files } = render(root);
        if (!files[name]) return next();
        const types = { '.ics': 'text/calendar; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
        res.setHeader('Content-Type', types[path.extname(name)]);
        res.end(files[name]);
      });
    },
    // A picture Vite didn't pick up would be broken on the live site, so stop instead.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        for (const [name, page] of Object.entries(bundle)) {
          if (!name.endsWith('.html')) continue;
          const missed = String(page.source).match(/(?:src|href|content)="(\/(?:content|brand|img)\/[^"]*)"/);
          if (missed) this.error(`the picture ${missed[1]} was not published. Try a simpler file name`);
        }
        for (const [fileName, source] of Object.entries(render(root).files)) this.emitFile({ type: 'asset', fileName, source });
      },
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const { slots } = render(root);
        return html.replace(/\{\{([\w-]+)\}\}/g, (_, name) => {
          if (!(name in slots)) throw new Error(`unknown slot {{${name}}}`);
          return slots[name];
        });
      },
    },
  }, {
    // Link previews and Google need full addresses, with the published picture names.
    name: 'aftersong-full-addresses',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return html;
        const published = {};
        for (const file of Object.values(bundle)) {
          for (const from of file.originalFileNames ?? []) published[`/${from}`] = SITE + encodeURI(file.fileName);
        }
        const full = (src) => {
          const address = published[decodeURI(src)];
          if (!address) throw new Error(`the picture ${src} was not published`);
          return address;
        };
        return html
          .replace(/(<meta property="og:image" content=")[^"]*/, (_, open) => open + full(render(root).slots['share-picture'].replace(/&amp;/g, '&')))
          .replace(/(<script type="application\/ld\+json">)(.*?)(<\/script>)/s, (_, open, json, close) => {
            const events = JSON.parse(json);
            for (const event of events) {
              if (!event.image) continue;
              event.image = [full(event.image[0])];
            }
            return open + JSON.stringify(events).replace(/</g, '\\u003c') + close;
          });
      },
    },
  }];
}

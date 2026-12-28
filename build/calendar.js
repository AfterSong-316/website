// Calendar links for shows: an .ics file (Apple, Outlook and most phones) and a Google Calendar link.
// Times carry no time zone, so calendars show the time on the clock at the venue.

// Nobody writes down when a show ends, so the calendar holds this many hours.
const HOURS = 3;

const compact = (date) => date.toISOString().replace(/[-:]|\.\d+/g, '');

// show: { date: '2027-01-15', time: '18:00' or undefined, title, place, text, url }
function span({ date, time }) {
  const start = new Date(`${date}T${time ?? '00:00'}Z`);
  const end = new Date(start.getTime() + (time ? HOURS : 24) * 3600e3);
  const cut = time ? -1 : 8; // no Z, or just the day when the time isn't known
  return [compact(start).slice(0, cut), compact(end).slice(0, cut)];
}

export function googleLink(show) {
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: show.title,
    dates: span(show).join('/'),
    location: show.place,
    details: `${show.text}\n\n${show.url}`.trim(),
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

const escape = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

// The format allows 75 bytes a line; longer ones continue after a line break and a space.
function fold(line) {
  const lines = [''];
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      lines.push(' ');
      size = 1;
    }
    lines[lines.length - 1] += char;
    size += bytes;
  }
  return lines.join('\r\n');
}

export function icsFile(show, id) {
  const [start, end] = span(show);
  const type = show.time ? '' : ';VALUE=DATE';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//aftersong//shows//EN',
    'BEGIN:VEVENT',
    `UID:${id}@aftersong-316.github.io`,
    `DTSTAMP:${compact(new Date())}`,
    `DTSTART${type}:${start}`,
    `DTEND${type}:${end}`,
    `SUMMARY:${escape(show.title)}`,
    `LOCATION:${escape(show.place)}`,
    `DESCRIPTION:${escape(show.text)}`,
    `URL:${show.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}

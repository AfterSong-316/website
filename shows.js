// Moves finished shows to the past list and puts the next one in the header.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const past = document.getElementById('past');
const shows = [...document.querySelectorAll('#upcoming .show')]
  .sort((a, b) => a.dataset.date.localeCompare(b.dataset.date));

for (const show of shows.filter((s) => s.dataset.date < today)) {
  const li = document.createElement('li');
  const time = document.createElement('time');
  time.dateTime = show.dataset.date;
  time.textContent = new Date(show.dataset.date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  li.append(time, ' ' + show.dataset.place);
  past.prepend(li);
  show.remove();
}

const next = shows.find((s) => s.dataset.date >= today);
if (next) {
  const box = document.getElementById('next-show');
  box.querySelector('.next-date').textContent = next.querySelector('time').textContent;
  box.querySelector('.next-place').textContent = next.dataset.place;
  if (!next.querySelector('img')) box.querySelector('a').textContent = 'see the details';
  box.hidden = false;
} else {
  document.getElementById('no-shows').hidden = false;
}

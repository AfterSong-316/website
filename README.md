# aftersong website

**Adding a show or changing the words? See [content/README.md](content/README.md).** You don't need anything below.

## For developers

Plain HTML, CSS and a little JavaScript, built with [Vite](https://vite.dev). Needs Node 22.12 or newer.

```
npm install
npm run dev      # local site that reloads as you edit
npm test
npm run build    # writes the finished site to dist/
```

- `content/` holds the words and pictures. `build/content.js` turns them into HTML and fills the `{{slots}}` in `index.html`.
- `press/index.html` is the press and booking page, at `/press/`. Its logo downloads come from `brand/`.
- `build/calendar.js` makes the calendar file and Google Calendar link for each show.
- `shows.js` runs in the browser: it moves finished shows to "already happened" and puts the next one in the header, so the site doesn't need a rebuild after each show.
- If the site moves to its own domain, change `SITE` at the top of `build/content.js`. Link previews and the show details for Google use it.
- `.github/workflows/publish.yml` tests, builds and publishes to GitHub Pages on every push to `main`. The repository's Pages source must be set to **GitHub Actions**.
- Images come from the band's Instagram, @aftersong.316. Flyers and video stills belong to the people who made them.

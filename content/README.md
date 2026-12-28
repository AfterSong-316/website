# How to edit the site

Everything you read on the site lives in this folder. You can change it all on github.com, with nothing to install.

## Add a show

1. Open the [shows](shows) folder and click **Add file**, then **Create new file**.
2. Name it with the date and place, ending in `.md`, like `2027-02-20-furnace.md`.
3. Paste this in and change the details:

   ```
   ---
   date: 2027-02-20
   venue: The Furnace
   address: 2225 E Central
   city: Wichita
   state: KS
   bands: Aftersong / Another Band / Another Band
   flyer: 2027-02-20-furnace.jpg
   flyer description: Flyer: a few words about what it looks like
   ---

   Doors 6:00, show 6:30. $10, pay what you can.
   ```

4. Click **Commit changes**. The show is on the site a minute or two later.

Only `date` and `venue` are required. Delete any other line you don't need.

**The flyer:** upload the picture to the same [shows](shows) folder (**Add file**, then **Upload files**) *before* you add the document. The `flyer:` line has to match the picture's name. Use .jpg or .png; iPhone .heic photos don't work on websites. The flyer description is for people who can't see the picture.

The site sorts shows by date, works out the day of the week, puts the next one at the top of the page, and moves each one to "already happened" the day after. Leave old documents where they are, because they make up that list. To cancel a show, delete its document.

**Calendar links:** each upcoming show gets "Add to calendar" links by itself. The calendar entry starts at doors and lasts 3 hours, because we don't write down when shows end. Without a time in your text it becomes an all-day entry.

**Google:** upcoming shows with an `address` and `city` are also described to Google, which may list them in search. It reads the times from your text, so write them like "Doors 6:00, show 6:30". Times count as evening unless you write am.

## Change something else

Open the file, click the pencil, edit, then **Commit changes**.

| To change | Edit |
| --- | --- |
| The line about the band and the big photo at the top, or the "nothing booked" message | [home.md](home.md) |
| The picture people see when the link is shared (1200 by 630 works best) | [home.md](home.md) |
| Members and the band's story | [band.md](band.md) |
| Quotes, influences, local favorites, shoutouts | [words.md](words.md) |
| The contact section at the bottom | [contact.md](contact.md) |
| The press and booking page: bio and press links | [press.md](press.md). Its videos, shows and contact details come from the other files. |
| Videos | [videos](videos): one document each, in file name order. The first one is shown largest. |

Pictures for `home.md`, `band.md` and `contact.md` go in [images](images). Video pictures go in [videos](videos).

## Writing

- Leave a blank line between paragraphs.
- `*italic*` makes *italic*.
- `[the words people click](https://example.com)` makes a link.
- Keep the two `---` lines, and the names in front of the colons, as they are.

## If a change doesn't show up

Look at the [Actions tab](https://github.com/AfterSong-316/website/actions). A red X means something in a document couldn't be read. Click it to see which file and what to fix. The live site stays as it was until it's fixed.

A document whose name starts with `_` is never shown, which is handy for drafts.

# Changelog

## 1.1.1

- Amharic is out for now, because there's no open voice for it yet that sounds as good as the others
- A free account takes guides in English and Spanish

## 1.1.0

Almost everything from Pro is open source now.

- As many videos as you like. The limit of two is gone
- A voice for the videos, in 31 languages. It runs on your own computer
- One handover in several languages at once, from one recording
- `pdf.mjs`: a PDF of every page, with a picture of each step
- `"blur"` in a walkthrough hides private details
- `record.mjs all --new`: records every video that isn't there yet
- Amharic for the page's own words and the video cards
- `publish.mjs` asks which videos and languages go online when the account doesn't take them all. A free account now covers five clients

## 1.0.0

First public version.

- Documents for the owner, editor, support staff, marketer and next developer, plus an accounts list and a sign-off sheet
- `scan.mjs`: a short summary of the project, so the AI doesn't read every file
- `record.mjs`: two captioned videos of the real site for each client, and `inspect.mjs` to find what to click
- Pages and videos in any language, with the page's own words ready in eight
- `check.mjs`: looks at the live site for broken links, sample text, pages hidden from Google and more
- `build.mjs`: web pages that print to PDF. Stops if it finds a password or key
- `build.mjs --stale`: finds the sections that later code changes made out of date
- `publish.mjs`: puts the guide and videos on one link for the client (optional, free for two clients)

---
name: client-handover
description: Checks a finished website or app and makes the client handover for it. Writes one short document per person who needs one - business owner, content editor, support staff, marketer, next developer - plus an account ownership list, a sign-off sheet and the email to send. Films short how-to videos of the real site with a voice and captions, in one or more languages, and makes PDFs. Works from the real code and the live site. Use when the user wants to hand over, hand off or deliver a project to a client or a new developer, asks if a site is ready to deliver, wants a client guide, handover docs, a how-to or walkthrough video, a screen recording, client training, a translated guide, a how-to for staff or an accounts list, or wants to update an existing handover after changes.
license: MIT
---

# Client handover

Each reader gets a short document about their own job, based on this project. A guess in a handover becomes the
client's problem months later, so when you can't confirm something, write `[ask: who renews the domain?]`. The build
collects these into one list for the user.

`<skill>` is the folder this file is in. Run every command yourself: the user may never have used a terminal. Scripts need
Node 20.11+ and install nothing, except the recorder for the videos and PDFs. If `client-handover-pro` is installed, use that instead.

## 1. Scan

```bash
node <skill>/scripts/scan.mjs
```

This prints the stack, editors, services, setting names and gaps. Start from it instead of reading the whole project.
Then open only what a document needs, such as the admin screens for the editor guide. Never open `.env` files.

If the site is online, look at it too. This opens its pages the way a visitor would and lists broken links, missing titles,
leftover sample text, pages hidden from Google and heavy photos:

```bash
node <skill>/scripts/check.mjs https://their-site.com
```

Show the user what it found and offer to fix what's in this project before you write anything.

## 2. Agree on who it's for

Ask in one message, with your suggestion filled in from the scan:

- Who gets a document? Suggest two to four from the table.
- Client name, site address, the user's studio name, colors and logo file.
- Which language is the main one, and does anyone need it in another too? Documents work in any language. The videos speak 31 of them and have
  captions in the rest (`references/video.md`). Name who should check a translation, because the user may not read it.
- For an editor guide: which tasks will the client really do? Suggest the 3 to 6 most common. The user can add as many as they like.
- Which of those get a short video? Suggest the ones they'll do most, or could get wrong. Ask in the same line if you may install the
  recorder in this project. It's a browser and about 90 MB for the English voice, or 400 MB for the other languages:
  `npm i -D playwright ffmpeg-static kokoro-js && npx playwright install chromium`
- If they want the videos: where the site is running, and whether the editor needs a log-in. A demo account or a copy with made-up
  data is best, because recording really clicks Save.

The videos are optional. Without them, everything else still works.

| Document | For | Read before writing |
|---|---|---|
| `owner` | the person who pays for it | `references/roles/owner.md` |
| `editor` | whoever changes text, prices or photos | `references/roles/editor.md` |
| `support` | staff who answer customers or handle orders | `references/roles/support.md` |
| `marketer` | whoever runs ads, SEO or the newsletter | `references/roles/marketer.md` |
| `developer` | the next developer | `references/roles/developer.md` |
| `access` | who owns each account (private) | `references/roles/access.md` |
| `signoff` | client and user, on delivery day | `references/roles/signoff.md` |

For any other role, such as a shop manager, use the closest one and name the file after the role. If the user already
said who it's for, don't ask again.

If there's a `handover/` folder already, check that its `handover.json` names this client. A project that started as a copy
still has the old client's. Then ask, and write the new client's name and website in it first.

## 3. Write

Read `references/writing.md` and the role files you need, no others. Create:

```
handover/handover.json     {"client_name": "", "site_name": "", "site_url": "", "language": "en", "languages": ["es"],
                            "brand": {"studio": "", "primary": "#121813", "accent": "#38BDF8", "logo": "logo.png"},
                            "care_plan": {"text": "", "price": ""}}
handover/docs/<role>.md    # Title, a two-sentence intro, then ## sections
```

Leave out what you don't know or need, such as `languages` when there's only one. `logo` is a file next to `handover.json`. Under a heading that depends on code,
add a hidden line with the files behind it, starting from the repository root. Be narrow:

```markdown
## Change your opening hours
<!-- watch: src/app/admin/hours, src/lib/hours.ts; video: change-hours -->
```

`video:` is only for the tasks that get one. If the heading "Please don't change" is in another language, put `<!-- keep: yes -->` under it.

With more than about 8 tasks, group them for the client's page: add `area: Menu` to that line, with the same few short names.

Don't repeat a fact in two documents. Put it with the person who acts on it and point the others there.

**In other languages:** finish the main one first. Then write `handover/docs/<language>/<role>.md` for each document the client gets, such as
`docs/es/editor.md`. `developer` and `access` stay in one language. Keep the same sections in the same order, with the same hidden line under each
heading. Translate the meaning, the way a local would say it. Names of buttons and fields stay exactly as the screen shows them, with a short
translation after it if it helps: Haz clic en **Save** (guardar). The care plan too: `"care_plan": {"text": "", "price": "", "es": {"text": "", "price": ""}}`.

## 4. Record the videos

Skip this if they don't want any. Read `references/video.md`, write a walkthrough for each task, with its `translations` if there are more languages, then:

```bash
node <skill>/scripts/record.mjs all --new
```

Each is a 20 to 60 second MP4 with a pointer, a voice and captions, and one recording makes it in every language. `--new` skips the ones that are
already there. The voice runs on this computer, so a video costs nothing. Never record something that charges a card, emails a real customer or
deletes real data. If a recording fails, fix the step it names and run that file again. Afterwards, undo the test edits on the site. If you can't
record, finish the documents and say so.

## 5. Build and check

```bash
node <skill>/scripts/build.mjs && node <skill>/scripts/pdf.mjs
```

The build stops if it finds a password or key, and lists open questions, developer words and long sections. Fix what you can and
run it again. Client pages, videos and PDFs go to `handover/send/`, other languages to a folder there such as `send/es/`, and `developer` and `access` to
`handover/private/`. Send the whole `send` folder, because the videos are in it. `pdf.mjs` needs the recorder's browser. Without it, any page prints
to PDF from the browser.

Write `handover/message.txt`, the email that goes with it: what they're getting, the one thing to open first, and how to
ask for changes. Under 120 words, in the user's voice.

## 6. Put it online

This is optional: everything above works without an account. With one, the client gets a single link for the documents and videos, which opens in
their language. A free account covers five clients, with 5 videos each, in English, Spanish and Amharic.

If this computer is connected to the user's account, upload a draft without asking. Only the user can open it until it goes live.
`~/.client-handover/account.json` exists when it's connected. Never print what's in it.

```bash
node <skill>/scripts/publish.mjs          # add --live only when the user says so
```

If it isn't connected, ask if they want the guide online. If so, do what the script says: it opens their browser, and they press
Allow. Never ask them for a key or password in this chat. If the script stops to ask which client this is, ask the user and run it again with the option it names. Never pick
for them: the wrong one replaces another client's guide. The same goes when it asks which videos or languages go online. If the script says the guide was edited on the website, put those edits into `handover/docs` and run it with `--merged`.

## 7. Finish

Tell the user, briefly: the link to the draft if there is one, which documents exist, the open questions, and any gap from
the scan that could hurt the client, such as no backups or a domain in the wrong name. Remind them to delete `handover/.session.json` if you
saved a log-in.

## Later

- **After changes:** `node <skill>/scripts/build.mjs --stale` lists the sections whose files changed since the docs were
  last committed. Read that diff, fix only those sections, in every language, record their video again if it shows something old, and build again.
  If `handover/.hub-id` exists, run `publish.mjs` too, so the client's link is up to date.
- **"Put it live":** `node <skill>/scripts/publish.mjs --live`.
- **A small change to the online guide,** such as one step: if you have the `client-handover` MCP tools, use `get_client` and
  `save_task`. Make the same change in `handover/docs`.

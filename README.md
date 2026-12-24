<img src="docs/images/cover.png" alt="Client Handover: finish the project properly. Three sample pages for a café: the owner's page, the editor's steps and the sign-off sheet.">

# Client Handover

An open source skill for **Claude Code** and **Codex** that makes the handover when you finish a client's website or app: documents, narrated how-to videos of the real site, and PDFs, in as many languages as your client needs.

Say *"Make the client handover"*. It reads your project, looks at the live site, asks who the handover is for, and writes a short document for each person. For the tasks your client will really do, it records a video too. Everything runs on your own computer, with no account and no limits.

[![Tests](https://github.com/DEABELA/client-handover/actions/workflows/test.yml/badge.svg)](https://github.com/DEABELA/client-handover/actions/workflows/test.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-121813)](LICENSE)

## Install

**The easy way.** Open your finished project in Claude Code or Codex, paste this into the chat and send it:

```text
Set up Client Handover on this computer, then make the client handover for this project.

1. Download https://handoverhub.site/connect.php and save it as connect.mjs in a temporary folder. It's a short script, so read it first if you like.
2. Run: node connect.mjs
   It saves the skill in its own folder, .client-handover in my home folder.
3. Run: node connect.mjs --install
   It copies the skill to your skills folder, so you find it next time.
4. Do what step 2 printed.

Run the commands yourself and explain things in plain words. Only step 2 is needed: if another step is blocked, tell me and carry on. If Node is missing, help me install it first.
```

**By hand**, you need [Node](https://nodejs.org) 20.11 or newer. The documents need nothing else. For the videos and PDFs, the skill asks before it adds a recorder to your project (Playwright, ffmpeg and the voice).

**Claude Code**, as a plugin:

```bash
claude plugin marketplace add DEABELA/client-handover
claude plugin install client-handover@nirodev
```

Or as a plain skill, which gives you the short command `/client-handover`:

```bash
git clone https://github.com/DEABELA/client-handover ~/.claude/skills/client-handover
```

**Codex**:

```bash
git clone https://github.com/DEABELA/client-handover ~/.agents/skills/client-handover
```

For one project only, clone it into `.claude/skills/` or `.agents/skills/` inside that project. On Windows, `~` works in PowerShell and Git Bash.

## Use

Open the project you're delivering and say what you need:

> Make the client handover

> Is this site ready to deliver? Check https://their-site.com

> Write a handover for the café owner and for the next developer

> Make a list of every account and who owns it

> Make a video that shows how to change the opening hours

> The kitchen staff read Spanish. Make their guide and videos in Spanish too

> Update the handover after today's changes

It asks its questions in one message, then works on its own. Everything lands in a `handover/` folder in your project:

| Where | What | Who sees it |
|---|---|---|
| `handover/send/` | Web pages and PDFs with your logo and colors, with the videos next to them | Your client |
| `handover/private/` | The developer document and the accounts list | Only the people who need them |
| `handover/message.txt` | The email to send with it | You, to send |
| `handover/docs/` | The text, in Markdown. Edit it any time and build again | You |

## What it writes

| Document | What's in it |
|---|---|
| **Owner** | What they have, what renews and when, who to call |
| **Editor** | Steps for the changes they'll really make |
| **Support staff** | Where orders and messages arrive, what to reply |
| **Marketer** | What's tracked, titles and share images, campaign checks |
| **Next developer** | How to run it, settings, releases, surprises |
| **Accounts** | Who owns the domain, hosting and every service |
| **Sign-off** | What was delivered and checked |

You choose which ones. Most projects need two to four. See a finished example in [`examples/corner-oak`](examples/corner-oak).

<img src="docs/images/editor.png" alt="The editor's page for a café website, with numbered steps for changing the opening hours." width="640">

## Videos of the real site

It opens the site in a real browser, does the task with a pointer you can follow, and adds a voice and captions. No screen recorder, no editing, and as many videos as you like.

<img src="docs/images/video.gif" alt="A recorded walkthrough of a café website: opening the hours page, typing new times, saving, and the new hours on the home page." width="640">

- **A normal MP4** of 20 to 60 seconds, with a picture of every step for the PDFs.
- **The voice runs on your computer,** so a video costs nothing and nothing is sent anywhere. English is about 90 MB to download the first time, the other languages about 400 MB.
- **One recording, every language.** It speaks 31. In any other language, such as Amharic, the captions are drawn on the picture.
- **Private details can be blurred,** such as customer names and emails.

It really clicks Save, so use a test copy or a demo account.

| The voice | Made by | License |
|---|---|---|
| English | [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) | Apache 2.0 |
| 30 other languages | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) | OpenRAIL-M. It asks that people can tell the voice is computer-made, so the end card says so |

The voices aren't part of this repository. They're downloaded from their makers the first time you use them.

## It checks the site before you deliver it

```text
$ node scripts/check.mjs https://their-site.com

Checked 12 pages, 31 other links and 18 pictures on https://their-site.com
✓ wrong addresses show a 404 page, https everywhere
! Hidden from Google (noindex). Left on from testing?: /
! Sample or unfinished text: /about ("lorem ipsum")
! Broken links: /menu.pdf on /menu (404)
! Heavy pictures that slow phones down: /img/team.jpg (4.2 MB)
? Ask the client if these are right: hello@their-site.com, +1 503 555 0142
```

You can run it by itself, without an AI. It only opens pages. It never sends a form.

## Why use it

- **It doesn't guess.** Anything it can't confirm goes on a list of questions for you.
- **It keeps secrets out.** It lists the names in your settings files, never the values, and it stops if a password or key ends up in a document.
- **It stays current.** Each section remembers which files it depends on. Say "update the handover" and only the sections your latest changes affect are rewritten.
- **It uses few tokens.** A script summarizes the project first, and the instructions for each document load only when that document is needed.
- **It works offline.** The scripts are plain Node files. Only the site check, installing the recorder, the first use of a voice and the optional client link use the internet.

## Which projects

Any website or web app. It recognizes Next.js, Nuxt, Astro, SvelteKit, Remix, Vite, React, Vue, WordPress, Laravel, Django, Flask, Rails, Hugo, Jekyll and plain HTML or PHP, and editors such as Sanity, TinaCMS, Decap, Payload, Contentful and Storyblok.

## One link for your client (optional)

With a free account at [Client Handover Hub](https://handoverhub.site), the skill can put the guide and its videos on a page your client can always come back to, with your logo on it. Free covers five clients, with 5 videos each, in English, Spanish and Amharic. If you have more than that, it asks you which ones go online. Ask for it, and your browser opens so you can sign up and press Allow. You never paste a key or password into the chat. After that the skill uploads a draft by itself, and *"put it live"* or *"update the handover"* is all you say. Without it, the skill never contacts our site.

**Client Handover Pro**, on the paid plan there, adds:

- a full list of everything the project can do, so you choose what gets a video, written steps or both
- finding and recording the videos again when the site changes
- a monthly report for clients on a care plan
- 50 clients online, with every video and every language

## Questions

**Does it send my code anywhere?** The scripts don't. Your AI assistant reads the files it needs, the same as in any other session.

**Can I change the wording or the look?** Yes. Edit `handover/docs/*.md`, set your logo and color in `handover/handover.json`, and run `node <skill>/scripts/build.mjs`. To change how it writes for every project, edit [`references/writing.md`](references/writing.md).

**Can I remove "Made with Client Handover Hub"?** Yes. Put `"made_with": false` under `"brand"` in `handover.json`.

**Other languages?** Yes. Tell it which ones, and the documents, videos, captions and pages use them. The page's own words are ready in nine languages. The Amharic ones still need a check by someone who speaks it, so a correction is very welcome.

## Help and ideas

[Open an issue](https://github.com/DEABELA/client-handover/issues) if something breaks or a document is missing. To change something yourself, read [CONTRIBUTING.md](CONTRIBUTING.md).

[MIT license](LICENSE). Made by [NiroDev](https://nirodev.org).

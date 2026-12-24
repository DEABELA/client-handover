# Recording a task

One video per task, 20 to 60 seconds. Write `handover/walkthroughs/<key>.json`, with `<key>` the same as in the document's
`video:` line:

```json
{
  "key": "change-hours",
  "title": "Change your opening hours",
  "description": "Update the hours on the home page.",
  "start_url": "http://localhost:3000/admin",
  "steps": [
    { "action": "click", "selector": "role=link[name='Opening hours']", "caption": "Click Opening hours." },
    { "action": "type", "selector": "label=Monday to Friday", "text": "7:00 AM to 9:00 PM", "caption": "Type the new times." },
    { "action": "click", "selector": "role=button[name='Save']", "caption": "Click Save." },
    { "action": "goto", "url": "http://localhost:3000", "caption": "Now look at your website." },
    { "action": "hover", "selector": "text=7:00 AM to 9:00 PM", "caption": "The new hours are live." }
  ]
}
```

Actions: `click`, `type` (`"clear": false` keeps the old text), `goto` (`url`), `hover`, `scroll` (`y`), `press` (`key`), `wait`.
`"ms"` holds a step longer.

## Get the selectors from the page, not the code

```bash
node <skill>/scripts/inspect.mjs http://localhost:3000/admin --click "role=link[name='Menu']"
```

It clicks through, then prints what's on that screen as selectors to copy. Prefer `role=...[name='...']`, `label=...` and
`text=...`, because they survive a redesign. CSS works too.

## Log-ins and private data

- Behind a log-in: run `inspect.mjs <url> --login`. A window opens and the user signs in there. You never see or type the password.
- The video shows everything on the screen. Use made-up names, emails and orders, or a page without them. Watch the video, or
  look at a few frames, before you share it.

## Captions

They're drawn on the picture, so they show everywhere. One short sentence per step, under 12 words, in the same words as the document
and in its language. Start with the first action, since the title card already says what the video is. The last caption says it worked.
Each one stays up long enough to read.

The title and end cards know English, Spanish, French, German, Italian, Portuguese, Dutch and Polish. For another language, translate them in
`handover.json`: `"words": {"by": "A short guide from", "done": "That's it.", "from": "Handover by", "made": "Made with"}`. The same
`words` can hold what the pages say: `watch`, `confirm`, `title` (with `{name}`), `about` (with `{site}`).

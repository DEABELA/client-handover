# Recording a task

One video per task, 20 to 60 seconds. Write `handover/walkthroughs/<key>.json`, with `<key>` the same as in the document's
`video:` line:

```json
{
  "key": "change-hours",
  "title": "Change your opening hours",
  "description": "Update the hours on the home page.",
  "start_url": "http://localhost:3000/admin",
  "blur": [".customer-email"],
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
- `blur` hides anything matching those CSS selectors for the whole video. Use it for customer names, emails, orders and
  balances. Watch the video, or look at a few frames, before you share it.

## Captions

They're read aloud and shown as subtitles. One short sentence per step, under 12 words, in the same words as the document. Start
with the first action, since the title card already says what the video is. Write numbers and symbols the way they're spoken:
"the price in dollars". The last caption says it worked.

## Voice

It runs on this computer, so nothing is sent anywhere and a video costs nothing. `"voice"` in `handover.json` changes it, for all languages or
for each: `"voice": {"en": "am_michael", "es": "M1"}`.

- **English:** `af_heart`, `am_michael`, `bf_emma`, `bm_george`. The first video downloads about 90 MB.
- **30 more:** Arabic, Bulgarian, Croatian, Czech, Danish, Dutch, Estonian, Finnish, French, German, Greek, Hindi, Hungarian, Indonesian, Italian,
  Japanese, Korean, Latvian, Lithuanian, Polish, Portuguese, Romanian, Russian, Slovak, Slovenian, Spanish, Swedish, Turkish, Ukrainian and
  Vietnamese. Women `F1` to `F5`, men `M1` to `M5`. The first one downloads about 400 MB, once for this computer, so say so when you ask.
  It's Supertonic 3, and its license asks that people can tell the voice is computer-made. The end card says that. Leave it there.
- **Any other language, such as Amharic:** no voice. The captions are drawn on the picture instead.

You can't hear it, so ask the user to listen to one video in each language before you record the rest.

## More than one language

One recording becomes a video in every language in `"languages"`. The steps stay the same, and `translations` has the words:

```json
"translations": {
  "es": { "title": "Cambia tu horario", "description": "", "captions": ["Haz clic en Opening hours.", "Escribe el nuevo horario.", "Haz clic en Save.", "Ahora mira tu web.", "El nuevo horario ya está publicado."] }
}
```

`captions` has one for each step, in the same order, and `""` for a step without one. Button names stay the way the screen shows them. If the
site has its own version in that language, the other video still shows the one you recorded.

The cards and page texts know English, Spanish, Amharic, French, German, Italian, Portuguese, Dutch and Polish. For another language, translate them in
`handover.json`: `"words": {"sv": {"by": "A short guide from", "done": "That's it.", "from": "Handover by", "made": "Made with", "voice": "The voice in this
video is computer-generated.", "watch": "Watch the video", "pictures": "See the steps as pictures", "confirm": "To confirm", "title": "{name} handover",
"about": "Everything you need to look after {site}.", "language": "Language"}}`.

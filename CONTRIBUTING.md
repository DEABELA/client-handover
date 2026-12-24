# Contributing

Thank you for helping. Small, focused changes are the easiest to accept.

## How it's put together

| Path | What it does |
|---|---|
| `SKILL.md` | What the AI reads first. Every word costs tokens in every session, so keep it short |
| `references/roles/` | One file per document. Loaded only when that document is written |
| `references/writing.md` | How every document should sound |
| `references/video.md` | How to describe a task so it can be recorded. Loaded only for videos |
| `scripts/` | Plain Node files. Exact work belongs here, not in the instructions |
| `examples/corner-oak/` | A finished sample |

## Rules

- No dependencies for the documents. Everything runs on Node 20.11 or newer, on Windows, macOS and Linux. Only the recorder uses Playwright and ffmpeg, and the user is asked before they're installed.
- Never print a value from a settings file, and never open `.env` in the instructions.
- Write for someone who has never seen a terminal: short sentences, plain words.

## Try your change

```bash
node --test
node scripts/build.mjs examples/corner-oak/handover
claude plugin validate .
```

Then run the skill on a real project and read what it wrote. That's the test that matters most.

## Good first ideas

- A role file for a document people keep asking for
- The page's own words in another language, in `scripts/words.mjs`
- A framework, editor or service that `scan.mjs` doesn't recognize yet
- A check that would have saved you from a bad delivery day

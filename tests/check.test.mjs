import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run, serve } from './helpers.mjs';

const page = (title, body, head = '') => `<!doctype html><html lang="en"><head><title>${title}</title><meta name="viewport" content="width=device-width"><meta name="description" content="About us">${head}</head><body><h1>Hi</h1>${body}</body></html>`;

test('finds what a visitor would trip over', async () => {
  const site = await serve({
    '/': page('Vite App', '<a href="/about?from=home">About</a><a href="/gone">Menu</a><a href="/logout">Log out</a><a href="mailto:hi@example.com">Write</a><img src="/big.jpg"><img src="/lost.png" alt="Team">'),
    '/about?from=home': page('About', '<p>Lorem ipsum dolor</p>', '<meta name="robots" content="noindex">'),
    '/big.jpg': { type: 'image/jpeg', headers: { 'content-length': 3 * 1048576 } },
    '/.env': { type: 'text/plain', body: 'SECRET_KEY=very-secret-value' },
  });
  const { code, out } = await run('check.mjs', [site.url]);
  site.close();
  assert.equal(code, 0, out);
  assert.match(out, /Checked 2 pages/);
  assert.match(out, /starter one: \/ \("Vite App"\)/);
  assert.match(out, /Broken links: \/gone on \/ \(404\)/);
  assert.match(out, /Hidden from Google .*\/about/);
  assert.match(out, /unfinished text: \/about\?from=home \("Lorem ipsum"\)/);
  assert.match(out, /without a description \(alt\): \//);
  assert.match(out, /Missing pictures: \/lost\.png/);
  assert.match(out, /Heavy pictures.*\/big\.jpg \(3\.0 MB\)/);
  assert.match(out, /Anyone can download \/\.env/);
  assert.match(out, /hi@example\.com/);
  assert.doesNotMatch(out, /very-secret-value|logout/);
});

test('says so when a site is fine', async () => {
  const site = await serve({ '/': page('Corner Oak Café', '<a href="/menu">Menu</a>', '<meta property="og:image" content="/s.png"><link rel="icon" href="/i.png">'), '/menu': page('Menu, Corner Oak Café', '<p>Latte</p>') });
  const { out } = await run('check.mjs', [site.url]);
  site.close();
  assert.match(out, /Nothing to fix/);
  assert.match(out, /404 page, no broken links/);
});

test('explains an address that does not open', async () => {
  const { code, out } = await run('check.mjs', ['http://127.0.0.1:9']);
  assert.equal(code, 1);
  assert.match(out, /didn't open/);
});

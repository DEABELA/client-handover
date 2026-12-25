import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { project, run, serve } from './helpers.mjs';

// The recording itself needs a browser, so these cover what happens around it.
const info = (more = {}) => JSON.stringify({ client_name: 'Corner Oak Café', site_url: 'https://corneroak.example', ...more });
const walk = (key, more = {}) => JSON.stringify({ key, title: 'Change your opening hours', start_url: 'http://localhost:1', steps: [{ action: 'click', selector: 'text=Save', caption: 'Click Save.' }], ...more });
const doc = (title, keep, line = '') => `# ${title}\n\nPara Emma.\n\n## Cambia tu horario\n<!-- video: change-hours -->\n\n1. Haz clic en **Save**.\n\n## ${keep}\n${line}\n\n- El diseño\n`;

test('there is no limit on videos, and a missing recorder says what to install', async () => {
  const videos = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => [`handover/videos/${k}.mp4`, k]));
  const dir = project({ 'handover/handover.json': info(), 'handover/walkthroughs/refund.json': walk('refund', { blur: ['.email'] }), ...videos });
  const { code, out } = await run('record.mjs', ['handover/walkthroughs/refund.json', '--no-voice'], dir);
  assert.equal(code, 1);
  assert.match(out, /playwright/i);
  assert.doesNotMatch(out, /Pro|limit/);
  assert.equal(fs.readdirSync(path.join(dir, 'handover/videos')).filter((f) => f.endsWith('.mp4')).length, 6);
});

test('a translation needs a caption for each step', async () => {
  const dir = project({ 'handover/handover.json': info({ languages: ['es'] }), 'handover/walkthroughs/hours.json': walk('hours', { translations: { es: { title: 'Cambia tu horario', captions: [] } } }) });
  const { code, out } = await run('record.mjs', ['handover/walkthroughs/hours.json'], dir);
  assert.equal(code, 1);
  assert.match(out, /Spanish translation needs a "title" and 1 caption/);
});

test('pages speak the language of the handover and carry its video', async () => {
  const dir = project({
    'handover/handover.json': info({ language: 'es' }), 'handover/docs/editor.md': doc('La web de tu café', 'No cambies esto', '<!-- keep: yes -->'),
    'handover/videos/change-hours.mp4': 'a', 'handover/videos/videos.json': JSON.stringify({ 'change-hours': { title: 'Cambia tu horario', duration: '0:20' } }),
  });
  const { code, out } = await run('build.mjs', [], dir);
  assert.equal(code, 0, out);
  const html = fs.readFileSync(path.join(dir, 'handover/send/editor.html'), 'utf8');
  assert.match(html, /<html lang="es"/);
  assert.match(html, /change-hours\.mp4/);
  assert.doesNotMatch(html, /Watch the video|Handover by/);
  assert.ok(fs.existsSync(path.join(dir, 'handover/send/videos/change-hours.mp4')));
});

test('several languages at once: a folder for each, and links between them', async () => {
  const dir = project({ 'handover/handover.json': info({ languages: ['es', 'de'] }), 'handover/docs/editor.md': doc('Site', 'Please don\'t change'),
    'handover/docs/es/editor.md': doc('La web de tu café', 'No cambies esto', '<!-- keep: yes -->'), 'handover/docs/de/editor.md': doc('Ihre Café-Website', 'Bitte nicht ändern', '<!-- keep: yes -->') });
  const { code, out } = await run('build.mjs', [], dir);
  assert.equal(code, 0, out);
  assert.match(fs.readFileSync(path.join(dir, 'handover/send/es/editor.html'), 'utf8'), /<html lang="es"[\s\S]*Español/);
  assert.match(fs.readFileSync(path.join(dir, 'handover/send/de/editor.html'), 'utf8'), /<html lang="de"/);
  assert.match(fs.readFileSync(path.join(dir, 'handover/send/editor.html'), 'utf8'), /es\/editor\.html/);
});

test('more videos or languages than the account takes: asks, and uploads nothing', async () => {
  const keys = ['a', 'b', 'c'];
  const json = (body) => ({ type: 'application/json', body: JSON.stringify(body) });
  const server = await serve({ '/api.php/me': json({ ok: true, account: { max_video_mb: 25, limits: { videos: 2, languages: ['en', 'es'], video_mb: 25 } } }) });
  const files = { 'handover/docs/editor.md': `# Site\n\nHi.\n\n${keys.map((k) => `## Do ${k}\n<!-- video: ${k} -->\n1. Do it.\n`).join('\n')}`,
    'handover/videos/videos.json': JSON.stringify(Object.fromEntries(keys.map((k) => [k, { title: k }]))), ...Object.fromEntries(keys.map((k) => [`handover/videos/${k}.mp4`, k])) };
  const env = { HANDOFF_URL: server.url, HANDOFF_API_KEY: 'test' };
  try {
    const many = await run('publish.mjs', [], project({ ...files, 'handover/handover.json': info() }), env);
    assert.equal(many.code, 1);
    assert.match(many.out, /takes 2 videos for each client, and this handover has 3: a, b, c/);
    assert.match(many.out, /--videos a,b/);
    const french = await run('publish.mjs', [], project({ ...files, 'handover/handover.json': info({ languages: ['fr'] }), 'handover/docs/fr/editor.md': files['handover/docs/editor.md'] }), env);
    assert.equal(french.code, 1);
    assert.match(french.out, /also in French[\s\S]*--without fr/);
  } finally {
    server.close();
  }
});

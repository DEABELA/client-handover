import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { project, run } from './helpers.mjs';

// The recording itself needs a browser, so these cover what happens around it.
const info = (more = {}) => JSON.stringify({ client_name: 'Corner Oak Café', site_url: 'https://corneroak.example', ...more });
const walk = (key, more = {}) => JSON.stringify({ key, title: 'Change your opening hours', start_url: 'http://localhost:1', steps: [{ action: 'click', selector: 'text=Save', caption: 'Click Save.' }], ...more });
const doc = (title, keep, line = '') => `# ${title}\n\nPara Emma.\n\n## Cambia tu horario\n<!-- video: change-hours -->\n\n1. Haz clic en **Save**.\n\n## ${keep}\n${line}\n\n- El diseño\n`;

test('a third video explains the limit and removes nothing', async () => {
  const dir = project({ 'handover/handover.json': info(), 'handover/walkthroughs/refund.json': walk('refund'), 'handover/videos/change-hours.mp4': 'a', 'handover/videos/add-dish.mp4': 'b' });
  const { code, out } = await run('record.mjs', ['handover/walkthroughs/refund.json'], dir);
  assert.equal(code, 1);
  assert.match(out, /2 free videos already: .*add-dish.*change-hours/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'handover/videos')).sort(), ['add-dish.mp4', 'change-hours.mp4']);
});

test('blur is refused before anything private is filmed', async () => {
  const dir = project({ 'handover/handover.json': info(), 'handover/walkthroughs/hours.json': walk('hours', { blur: ['.email'] }) });
  const { code, out } = await run('record.mjs', ['handover/walkthroughs/hours.json'], dir);
  assert.equal(code, 1);
  assert.match(out, /"blur" is part of Client Handover Pro/);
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

test('several languages at once point to Pro', async () => {
  const dir = project({ 'handover/handover.json': info({ languages: ['es'] }), 'handover/docs/editor.md': doc('Site', 'Please don\'t change') });
  const { code, out } = await run('build.mjs', [], dir);
  assert.equal(code, 1);
  assert.match(out, /part of Client Handover Pro/);
  assert.match(out, /any language/);
});

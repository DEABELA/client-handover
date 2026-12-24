import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { project, run } from './helpers.mjs';

const info = JSON.stringify({ client_name: 'Corner Oak Café', site_url: 'https://corneroak.example', brand: { studio: 'Juniper' } });
const editor = '# Updating the site\n\nFor Emma.\n\n## Change the hours\n<!-- watch: src/hours.js -->\n\n1. Click **Save**.\n2. <script>alert(1)</script>\n\n## Please don\'t change\n\n- The layout\n';

test('keeps client pages and private pages apart', async () => {
  const dir = project({ 'handover/handover.json': info, 'handover/docs/editor.md': editor, 'handover/docs/access.md': '# Accounts\n\nPrivate.\n\n## Accounts\n\n| Account | Owner |\n|---|---|\n| Domain | [ask: who?] |\n' });
  const { code, out } = await run('build.mjs', [], dir);
  assert.equal(code, 0, out);
  assert.match(out, /1 open question/);
  const send = fs.readdirSync(path.join(dir, 'handover/send'));
  assert.deepEqual(send.sort(), ['editor.html', 'index.html']);
  assert.ok(fs.existsSync(path.join(dir, 'handover/private/access.html')));
  const html = fs.readFileSync(path.join(dir, 'handover/send/editor.html'), 'utf8');
  assert.match(html, /<strong>Save<\/strong>/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'handover/send/index.html'), 'utf8'), /access\.html/);
});

for (const [name, line] of Object.entries({ password: 'The password is Hunter2024!', key: `Use sk_${'live'}_abcdefgh12345678`, 'database address': 'postgres://admin:s3cretpw@db.example.com/app' })) {
  test(`stops when a ${name} is in a document`, async () => {
    const dir = project({ 'handover/handover.json': info, 'handover/docs/owner.md': `# Site\n\nIntro.\n\n## Log-in\n\n${line}\n` });
    const { code, out } = await run('build.mjs', [], dir);
    assert.equal(code, 1);
    assert.match(out, /owner\.md line 7/);
    assert.ok(!out.includes(line), 'the secret itself is never printed');
    assert.ok(!fs.existsSync(path.join(dir, 'handover/send')));
  });
}

test('saying where a password is kept is fine', async () => {
  const dir = project({ 'handover/handover.json': info, 'handover/docs/owner.md': '# Site\n\nIntro.\n\n## Log-in\n\nThe password is in your password manager.\n' });
  assert.equal((await run('build.mjs', ['--check'], dir)).code, 0);
});

test('finds only the sections a later change affects', async () => {
  const dir = project({ 'handover/handover.json': info, 'handover/docs/editor.md': editor, 'src/hours.js': '1', 'src/other.js': '1' });
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir });
  git('init'); git('add', '.'); git('commit', '-m', 'start');
  fs.writeFileSync(path.join(dir, 'src/other.js'), '2');
  assert.match((await run('build.mjs', ['--stale'], dir)).out, /none of them affect/);
  fs.writeFileSync(path.join(dir, 'src/hours.js'), '2');
  assert.match((await run('build.mjs', ['--stale'], dir)).out, /"Change the hours": src\/hours\.js changed/);
});

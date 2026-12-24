import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project, run } from './helpers.mjs';

test('describes a project without showing any secret', async () => {
  const dir = project({
    'package.json': JSON.stringify({ name: 'corner-oak', dependencies: { next: '16.0.0', stripe: '1.0.0' }, scripts: { dev: 'next dev' } }),
    '.env': 'STRIPE_SECRET_KEY=sk_test_do_not_print_me\n',
    'app/page.tsx': 'export default () => <form></form>;',
    'app/admin/hours/page.tsx': 'const key = process.env.RESEND_API_KEY;',
  });
  const { code, out } = await run('scan.mjs', [], dir);
  assert.equal(code, 0, out);
  assert.match(out, /Stack: Next\.js 16\.0/);
  assert.match(out, /Editing pages: \/admin\/hours/);
  assert.match(out, /Services seen: Stripe, Resend/);
  assert.match(out, /Settings \(names only\): RESEND_API_KEY, STRIPE_SECRET_KEY/);
  assert.match(out, /no README/);
  assert.doesNotMatch(out, /do_not_print_me/);
});

test('handles an empty folder', async () => {
  const { code, out } = await run('scan.mjs', [], project({}));
  assert.equal(code, 0, out);
  assert.match(out, /not recognized/);
});

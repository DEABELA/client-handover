#!/usr/bin/env node
// Prints a short summary of a project: stack, how it's edited, services, settings names, deploys, gaps.
// It reads names only. Values in .env files are never printed.
//
//   node scan.mjs [project folder]

import fs from 'node:fs';
import path from 'node:path';
import { adminish, git, pagesOf, projectFiles } from './lib.mjs';

const root = path.resolve(process.argv[2] || '.');
const files = projectFiles(root);
const has = (re) => files.filter((f) => re.test(f));
const read = (f) => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } };
const json = (f) => { try { return JSON.parse(read(f)); } catch { return {}; } };
const cap = (list, n = 12) => (list.length > n ? `${list.slice(0, n).join(', ')} and ${list.length - n} more` : list.join(', '));
const out = [];
const say = (label, value) => { if (Array.isArray(value) ? value.length : value) out.push(`${label}: ${Array.isArray(value) ? cap(value) : value}`); };

// ---------- Stack ----------
const manifests = has(/(^|\/)package\.json$/).slice(0, 12);
const pkg = json('package.json');
const deps = Object.assign({}, ...manifests.map((m) => { const p = json(m); return { ...p.dependencies, ...p.devDependencies }; }));
const composer = read('composer.json');
const python = read('requirements.txt') + read('pyproject.toml');
const known = {
  next: 'Next.js', nuxt: 'Nuxt', astro: 'Astro', '@sveltejs/kit': 'SvelteKit', '@remix-run/react': 'Remix', gatsby: 'Gatsby', '@angular/core': 'Angular', '@11ty/eleventy': 'Eleventy',
  vite: 'Vite', react: 'React', vue: 'Vue', express: 'Express', hono: 'Hono', fastify: 'Fastify', tailwindcss: 'Tailwind', typescript: 'TypeScript',
};
const stack = Object.keys(known).filter((k) => deps[k]).map((k) => `${known[k]} ${(String(deps[k]).match(/\d+(\.\d+)?/) || [''])[0]}`.trim());
if (/laravel\/framework/.test(composer) || files.includes('artisan')) stack.push('Laravel');
if (has(/(^|\/)wp-(config|content)/).length) stack.push('WordPress');
if (files.includes('manage.py') || /django/i.test(python)) stack.push('Django');
if (/flask/i.test(python)) stack.push('Flask');
if (/fastapi/i.test(python)) stack.push('FastAPI');
if (/rails/.test(read('Gemfile'))) stack.push('Rails');
if (has(/^(hugo\.(toml|yaml)|config\.toml)$/).length && has(/^layouts\//).length) stack.push('Hugo');
if (has(/^_config\.yml$/).length) stack.push('Jekyll');
if (!stack.length) stack.push(has(/\.php$/).length ? 'plain PHP' : has(/\.html$/).length ? 'plain HTML' : has(/\.py$/).length ? 'Python' : 'not recognized');

say('Project', pkg.name || path.basename(root));
say('Stack', stack.join(', '));
const lock = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun', 'package-lock.json': 'npm' };
say('Package manager', files.filter((f) => lock[f]).map((f) => lock[f]));
say('Runtime', [read('.nvmrc').trim() && `Node ${read('.nvmrc').trim()}`, pkg.engines?.node && `Node ${pkg.engines.node}`, (composer.match(/"php":\s*"([^"]+)"/) || [])[1] && `PHP ${composer.match(/"php":\s*"([^"]+)"/)[1]}`].filter(Boolean));
say('Commands', Object.entries(pkg.scripts || {}).filter(([k]) => /^(dev|start|build|test|lint|deploy|db|seed|migrate|preview)/.test(k)).map(([k, v]) => `${k} = ${String(v).slice(0, 70)}`));

// ---------- How it's edited ----------
const editors = [
  [/^tina\//, 'TinaCMS'], [/(^|\/)admin\/config\.yml$/, 'Decap CMS'], [/sanity\.config\.\w+$/, 'Sanity'], [/payload\.config\.\w+$/, 'Payload'], [/keystatic\.config\.\w+$/, 'Keystatic'], [/(^|\/)wp-content\//, 'WordPress'],
].filter(([re]) => has(re).length).map(([re, n]) => `${n} (${has(re)[0]})`);
for (const [d, n] of Object.entries({ contentful: 'Contentful', '@prismicio/client': 'Prismic', '@storyblok/react': 'Storyblok', '@strapi/strapi': 'Strapi', 'datocms-client': 'DatoCMS', '@builder.io/react': 'Builder.io' })) if (deps[d]) editors.push(n);
say('Editors', editors);

const pages = pagesOf(files);
const adminPages = pages.filter(([u]) => adminish.test(u));
say('Editing pages', adminPages.map(([u, f]) => `${u || '/'} (${f})`));
say('Public pages', pages.filter(([u]) => !adminish.test(u)).map(([u]) => u || '/'));
const content = {};
for (const f of has(/\.(mdx?|ya?ml|json)$/i)) {
  const m = f.match(/^((?:.*\/)?(?:content|contents|posts|blog|_posts|data|articles)(?:\/[^/]+)?)\/[^/]+$/);
  if (m && !/package|tsconfig/.test(f)) content[m[1]] = (content[m[1]] || 0) + 1;
}
say('Content files', Object.entries(content).map(([d, n]) => `${d} (${n})`));

// ---------- Services and settings (names only) ----------
const source = has(/\.(m?[jt]sx?|vue|svelte|astro|php|py|rb|html)$/).filter((f) => !/\.min\.|\.d\.ts$|(^|\/)(tests?|__tests__)\//.test(f)).slice(0, 2500);
const env = new Map();
const note = (name, file) => { if (!env.has(name) && !/^(NODE_ENV|PATH|HOME|CI|PORT|DEV|PROD|MODE|SSR|BASE_URL|HTTP_\w+|REQUEST_\w+|REMOTE_\w+)$/.test(name)) env.set(name, file); };
let forms = [];
const hosts = new Set();
for (const f of source) {
  let size = 0;
  try { size = fs.statSync(path.join(root, f)).size; } catch { continue; }
  if (size > 400_000) continue;
  const text = read(f);
  for (const m of text.matchAll(/(?:process\.env\.|import\.meta\.env\.|(?:getenv|env|os\.getenv|os\.environ\.get)\(\s*['"]|(?:process\.env|os\.environ|ENV|\$_ENV)\[\s*['"])([A-Z][A-Z0-9_]{2,})/g)) note(m[1], f);
  if (/<form[\s>]/i.test(text)) forms.push(f);
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.add(m[1].toLowerCase());
}
const envFiles = has(/(^|\/)\.env[\w.-]*$/);
for (const f of envFiles) for (const m of read(f).matchAll(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]+)\s*=/gm)) note(m[1], f);
const clues = [...Object.keys(deps), ...env.keys(), ...hosts, composer, python].join('\n').toLowerCase();
const services = Object.entries({
  Stripe: 'stripe', 'Dodo Payments': 'dodo', PayPal: 'paypal', Paddle: 'paddle', 'Lemon Squeezy': 'lemonsqueezy', Shopify: 'shopify', Supabase: 'supabase', Firebase: 'firebase', MongoDB: 'mongo', Neon: 'neon\\b', Prisma: 'prisma', Upstash: 'upstash',
  Clerk: 'clerk', Auth0: 'auth0', 'Auth.js': 'next-auth|authjs', Resend: 'resend', SendGrid: 'sendgrid', Mailgun: 'mailgun', Mailchimp: 'mailchimp', Postmark: 'postmark', Twilio: 'twilio', Telegram: 'telegram',
  'Google Analytics or Tag Manager': 'googletagmanager|google-analytics|ga_measurement|gtag', PostHog: 'posthog', Plausible: 'plausible', 'Meta Pixel': 'connect\\.facebook\\.net|fb_pixel', Hotjar: 'hotjar', Sentry: 'sentry', Cloudinary: 'cloudinary',
  'AWS S3': 'client-s3|s3_bucket|aws_', 'Google Maps': 'maps\\.googleapis|google_maps|react-google-maps', Calendly: 'calendly', Formspree: 'formspree', OpenAI: 'openai', Anthropic: 'anthropic', Algolia: 'algolia',
}).filter(([, re]) => new RegExp(re).test(clues)).map(([n]) => n);
say('Services seen', services);
if (env.size) out.push(`Settings (names only): ${cap([...env.keys()].sort(), 40)}`);
say('Forms', forms);
say('Database', [has(/schema\.prisma$/)[0], has(/drizzle\.config\.\w+$/)[0], has(/(^|\/)migrations\//).length && `${has(/(^|\/)migrations\//).length} migration files in ${path.posix.dirname(has(/(^|\/)migrations\//)[0])}`, ...has(/\.sql$/).filter((f) => !/migrations\//.test(f)).slice(0, 3)].filter(Boolean));

// ---------- Hosting, history, gaps ----------
const deploy = [[/^vercel\.json$|^\.vercel\//, 'Vercel'], [/^netlify\.toml$/, 'Netlify'], [/^wrangler\.(toml|jsonc?)$/, 'Cloudflare'], [/^fly\.toml$/, 'Fly.io'], [/^render\.yaml$/, 'Render'], [/^railway\.(json|toml)$/, 'Railway'], [/^Procfile$/, 'Heroku-style'], [/(^|\/)Dockerfile$/, 'Docker'], [/^firebase\.json$/, 'Firebase Hosting'], [/^\.htaccess$/, 'Apache or shared hosting']]
  .filter(([re]) => has(re).length || (re.source.includes('vercel') && fs.existsSync(path.join(root, '.vercel')))).map(([, n]) => n);
say('Hosting clues', deploy);
say('Automation', has(/^\.github\/workflows\/.*\.ya?ml$/));
say('Scheduled jobs', [json('vercel.json').crons?.length && `${json('vercel.json').crons.length} Vercel cron(s)`, ...has(/^\.github\/workflows\//).filter((f) => /\bschedule:/.test(read(f)))].filter(Boolean));
const remote = git(root, 'remote', 'get-url', 'origin');
if (remote) say('Repository', remote.replace(/\/\/[^@/]+@/, '//'));
const last = git(root, 'log', '-1', '--format=%h, %cs');
if (last) say('Last commit', `${last}, on ${git(root, 'rev-parse', '--abbrev-ref', 'HEAD')}`);

const tracked = git(root, 'ls-files', '--', '.env', '.env.*', '**/.env', '**/.env.*');
const gaps = [
  tracked && tracked.split('\n').filter((f) => !/example|sample|template/.test(f)).map((f) => `${f} is committed to git: move its values out and change them`).join('; '),
  last === null && 'not a git repository',
  last && !remote && 'no git remote, so the code may only exist on this computer',
  !has(/^readme/i).length && 'no README',
  env.size > 0 && !envFiles.some((f) => /example|sample|template/.test(f)) && !has(/config\.(sample|example)/).length && 'no example settings file (.env.example)',
  manifests.length > 0 && !files.some((f) => lock[f]) && 'no lockfile',
  !has(/(\.|_|\/)(test|spec)s?[./_]/i).length && 'no tests found',
  !editors.length && !adminPages.length && 'no editor or admin page found: check how the client changes text',
].filter(Boolean);
if (gaps.length) out.push(`Gaps:\n${gaps.map((g) => `  - ${g}`).join('\n')}`);
console.log(out.join('\n'));

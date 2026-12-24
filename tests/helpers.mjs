import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const scripts = path.join(import.meta.dirname, '..', 'scripts');

/** Writes files into a new temporary folder and returns its path. */
export function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-test-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

/** Runs a script the way the skill does. Doesn't block, so a test server in this process can answer it. */
export function run(script, args = [], cwd = process.cwd(), env = {}) {
  return new Promise((done) => {
    const p = spawn(process.execPath, [path.join(scripts, script), ...args], { cwd, env: { ...process.env, ...env } });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => done({ code, out }));
  });
}

/** Serves { '/path': 'html' or { status, type, body, headers } } on a free port. */
export function serve(routes) {
  return new Promise((done) => {
    const server = http.createServer((req, res) => {
      const r = routes[req.url] ?? { status: 404, body: '<h1>Not found</h1>' };
      const { status = 200, type = 'text/html', body = '', headers = {} } = typeof r === 'string' ? { body: r } : r;
      res.writeHead(status, { 'content-type': type, ...headers });
      res.end(req.method === 'HEAD' ? '' : body);
    }).listen(0, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } }));
  });
}

'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const root = args.includes('--dist') ? path.join(__dirname, 'dist') : __dirname;
const requestedPort = process.env.PORT || args.find(arg => !arg.startsWith('--')) || '4173';
const shouldOpen = args.includes('--open');
const port = Number(requestedPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error('Invalid port.'); process.exit(1); }
const allowed = new Set(['index.html', 'styles.css', 'app.js', 'archive.js', 'demo.js', 'storage.js', 'icon.svg', 'neon-art.svg']);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  let name;
  try { name = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname).slice(1) || 'index.html'; }
  catch { response.writeHead(400).end('Bad request'); return; }
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cache-Control', 'no-cache');
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  if (!allowed.has(name)) { response.writeHead(404).end('Not found'); return; }
  const file = path.join(root, name);
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { response.writeHead(404).end('Not found'); return; }
    response.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Content-Length': stat.size });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
});
server.on('error', error => {
  if (error.code === 'EADDRINUSE') console.error(`Port ${port} is already in use. Open http://127.0.0.1:${port} if Moye is already running, or use: node server.cjs 4174`);
  else console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${port}`;
  console.log(`Moye Reader: ${url}\nLocal files only. Press Ctrl+C to stop.`);
  if (shouldOpen) {
    const { spawn } = require('node:child_process');
    const command = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const openArgs = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url];
    const child = spawn(command, openArgs, { stdio: 'ignore', windowsHide: true, detached: true });
    child.on('error', () => console.log(`Open ${url} in your browser.`));
    child.unref();
  }
});

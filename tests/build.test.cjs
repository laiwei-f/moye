'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { ASSETS, build } = require('../scripts/build.cjs');
const project = path.resolve(__dirname, '..');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'moye-build-'));
  for (const name of ASSETS) fs.copyFileSync(path.join(project, name), path.join(root, name));
  t.after(() => {
    assert.equal(path.dirname(root), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('moye-build-'));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

test('build emits only website assets, preserves bytes, and works under a repository path', t => {
  const root = fixture(t);
  const { output, manifest } = build(root);
  assert.deepEqual(fs.readdirSync(output).sort(), [...ASSETS, '.nojekyll', 'build-manifest.json'].sort());
  for (const name of ASSETS) {
    const bytes = fs.readFileSync(path.join(output, name));
    assert.deepEqual(bytes, fs.readFileSync(path.join(root, name)));
    assert.equal(manifest.files[name].sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
  }
  const html = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
  for (const [, reference] of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    if (reference.startsWith('#')) continue;
    const url = new URL(reference, 'https://example.github.io/comic-reader/');
    assert.equal(url.origin, 'https://example.github.io');
    assert.ok(url.pathname.startsWith('/comic-reader/'), reference);
    assert.ok(ASSETS.includes(url.pathname.slice('/comic-reader/'.length)), reference);
  }
  assert.ok(html.includes('styles.css?v=neon-4'));
  assert.ok(fs.readFileSync(path.join(output, 'styles.css'), 'utf8').includes('--accent: #bed9ff;'));
});

test('rebuilding removes stale files without publishing source or test data', t => {
  const root = fixture(t);
  const { output } = build(root);
  fs.writeFileSync(path.join(output, 'old-debug.txt'), 'stale');
  fs.writeFileSync(path.join(root, 'private-note.txt'), 'must not be published');
  build(root);
  assert.equal(fs.existsSync(path.join(output, 'old-debug.txt')), false);
  assert.equal(fs.existsSync(path.join(output, 'private-note.txt')), false);
  assert.equal(fs.existsSync(path.join(output, 'server.cjs')), false);
});

test('a missing asset reference fails the build before replacing a good output', t => {
  const root = fixture(t);
  const { output } = build(root);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(root, 'index.html'), html.replace('icon.svg?v=neon-4', 'missing.svg'));
  assert.throws(() => build(root), /relative, included path: missing.svg/);
  assert.equal(fs.readFileSync(path.join(output, 'index.html'), 'utf8'), html);
});

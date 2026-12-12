'use strict';
// Dependency-free build for GitHub Pages and other static hosting services.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ASSETS = Object.freeze([
  'index.html', 'styles.css', 'app.js', 'archive.js',
  'demo.js', 'storage.js', 'icon.svg', 'neon-art.svg'
]);

function localReferences(content, pattern) {
  return [...content.matchAll(pattern)].map(match => match[1].trim())
    .filter(value => value && !value.startsWith('#') && !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value));
}

function build(sourceRoot = path.resolve(__dirname, '..')) {
  const root = fs.realpathSync(sourceRoot);
  const output = path.resolve(root, 'dist');
  const bytes = new Map();
  // Read and validate every source before replacing an existing build.
  for (const name of ASSETS) {
    const file = path.join(root, name);
    if (!fs.lstatSync(file).isFile()) throw new Error(`Expected a regular source file: ${name}`);
    bytes.set(name, fs.readFileSync(file));
    if (name.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`JavaScript syntax check failed: ${name}`);
    }
  }
  const references = [
    ...localReferences(bytes.get('index.html').toString('utf8'), /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi),
    ...localReferences(bytes.get('styles.css').toString('utf8'), /url\(\s*["']?([^\s"')]+)["']?\s*\)/gi)
  ];
  for (const reference of references) {
    const name = decodeURIComponent(reference.split(/[?#]/)[0]);
    if (name.startsWith('/') || !ASSETS.includes(name.replace(/^\.\//, ''))) {
      throw new Error(`Asset must use a relative, included path: ${reference}`);
    }
  }
  // Confine cleanup to this project's literal dist directory; never follow a link.
  if (path.dirname(output) !== root || path.basename(output) !== 'dist') throw new Error('Invalid build output');
  if (fs.existsSync(output) && (!fs.lstatSync(output).isDirectory() || fs.lstatSync(output).isSymbolicLink())) {
    throw new Error('Build output must be a regular directory, not a file or symbolic link');
  }
  console.log(`Building static site: ${output}`);
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output);
  const manifest = { name: 'moye-reader', files: {} };
  for (const [name, content] of bytes) {
    fs.writeFileSync(path.join(output, name), content);
    manifest.files[name] = { bytes: content.length, sha256: crypto.createHash('sha256').update(content).digest('hex') };
  }
  fs.writeFileSync(path.join(output, '.nojekyll'), '');
  fs.writeFileSync(path.join(output, 'build-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Built ${ASSETS.length} website assets. Ready for GitHub Pages; no server required.`);
  return { output, manifest };
}

if (require.main === module) {
  try { build(); }
  catch (error) { console.error(`Build failed: ${error.message}`); process.exitCode = 1; }
}
module.exports = { ASSETS, build };

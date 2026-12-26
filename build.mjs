import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Build the single-file learning Wiki from the source fragments in src/.
// The fragments are already complete HTML; this script only assembles them
// in reading order so the published page stays fully self-contained.
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const fragments = [
  'head.html',
  'ch01-02.html',
  'ch03-04.html',
  'ch05.html',
  'ch06-07.html',
  'ch08-tail.html',
];

let html = '';
for (const name of fragments) {
  const file = path.join(ROOT, 'src', name);
  html += fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

if (!html.startsWith('<!doctype html>') || !html.trimEnd().endsWith('</html>')) {
  throw new Error('The assembled Wiki is missing its document boundary.');
}

const out = path.join(ROOT, 'index.html');
fs.writeFileSync(out, html, 'utf8');
console.log(`Built index.html (${Buffer.byteLength(html, 'utf8')} bytes, ${fragments.length} fragments)`);

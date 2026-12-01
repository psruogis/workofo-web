import sharp from 'sharp';
import { writeFileSync } from 'fs';

const r = await fetch('https://cdn.worldvectorlogo.com/logos/decathlon-2.svg');
let svg = await r.text();
svg = svg
  .replace(/<path d="M0 \.324v248[^>]+fill="#1482c2"\/>/, '')
  .replace(/fill="#fff"/g, 'fill="#2a2a2a"')
  .replace(/height="623" width="2500"/, 'height="372" width="2464"');
writeFileSync('public/logos/decathlon-logo.svg', svg);
await sharp(Buffer.from(svg), { density: 300 })
  .resize(2464, 372, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile('public/logos/decathlon-logo.png');
console.log('wrote public/logos/decathlon-logo.png');

#!/usr/bin/env node
// Run the game's scripted session in the brs-cli simulator with shots=1 and save every staged frame it prints
// ("SHOT name base64png") as a PNG. The frames come from the real BrightScript renderer.
//   node scripts/shots.mjs [outDir]       default outDir: ../../shots/roku (next to the clone)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync, inflateSync, deflateSync } from 'node:zlib';
import { build } from './build.mjs';
import { crc32 } from './zip.mjs';

// brs-cli writes the IDAT as raw deflate (no zlib header), which strict decoders reject: re-wrap it.
function fixPng(buf) {
  const out = [buf.subarray(0, 8)];
  let p = 8;
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8);
    let data = buf.subarray(p + 8, p + 8 + n);
    if (type === 'IDAT') {
      let raw;
      try { raw = inflateSync(data); } catch { raw = inflateRawSync(data); }
      data = deflateSync(raw);
    }
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1');
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    out.push(head, data, crc);
    p += 12 + n;
  }
  return Buffer.concat(out);
}

const ROKU = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(ROKU, '../../shots/roku'));
mkdirSync(out, { recursive: true });
const zip = build();
const text = process.env.SHOTS_FROM ? readFileSync(process.env.SHOTS_FROM, 'utf8') : execFileSync(join(ROKU, 'node_modules/.bin/brs-cli'), ['-n', '-k', 'shots=1', zip], { cwd: ROKU, encoding: 'utf8', maxBuffer: 1 << 30, timeout: 600_000 });
let n = 0;
for (const line of text.split('\n')) {
  const m = line.match(/^SHOT (\S+) (\S+)/);
  if (!m) continue;
  writeFileSync(join(out, `${m[1]}.png`), fixPng(Buffer.from(m[2], 'base64')));
  n++;
}
console.log(text.split('\n').filter((l) => l.startsWith('AUTOTEST')).join('\n'));
console.log(`saved ${n} shots to ${out}`);

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ctrlDir = path.resolve(__dirname, '../../main/resources/controller');
const html = fs.readFileSync(path.join(ctrlDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ctrlDir, 'style.css'), 'utf8');

test('R3 CTRL-1: 5-option Guess screen compacts quote, Golden Owl bet, and option buttons to fit 360x640 above the fold', () => {
  assert.match(css, /#view-guess\s+\.metaphor-quote/, 'style.css must compact #view-guess .metaphor-quote so 5 options fit 360x640');
  assert.match(css, /#view-guess\s+\.option-btn/, 'style.css must compact #view-guess .option-btn height/padding so 5 options fit 360x640');
});

test('R3 CTRL-2: Host Match Options disclosure sits cleanly above reveal banner so sticky Next Round dock never overlaps it', () => {
  const optIdx = html.indexOf('id="reveal-host-options"');
  const bannerIdx = html.indexOf('id="reveal-banner"');
  assert.ok(optIdx > 0 && bannerIdx > 0);
  assert.ok(optIdx < bannerIdx,
    '#reveal-host-options must be placed above #reveal-banner so sticky .host-next-dock at bottom never overlaps or clips it');
});

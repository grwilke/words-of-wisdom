import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ctrlDir = path.resolve(__dirname, '../../main/resources/controller');
const html = fs.readFileSync(path.join(ctrlDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ctrlDir, 'style.css'), 'utf8');

test('R5 CTRL-1: style.css never uses invalid font: ... inherit shorthand so inputs, textareas, and buttons retain proper typography', () => {
  assert.doesNotMatch(css, /font:\s*[^;]*\binherit\b/, 'CSS font shorthand cannot contain CSS-wide keyword inherit');
});

test('R5 CTRL-2: #view-guess .metaphor-quote is never line-clamped or overflow-clipped so full 180-char metaphors remain readable', () => {
  const block = css.slice(css.indexOf('#view-guess .metaphor-quote'));
  const rule = block.slice(0, block.indexOf('}') + 1);
  assert.doesNotMatch(rule, /-webkit-line-clamp|line-clamp/, '#view-guess .metaphor-quote must not hard-clamp long metaphors');
});

test('R5 CTRL-3 & CTRL-4: #reveal-host-options lives in .topbar (not above #reveal-banner inside #view-reveal) and lobby .seg-btn meets >=44px touch height', () => {
  const topbarEnd = html.indexOf('</header>');
  const optIdx = html.indexOf('id="reveal-host-options"');
  assert.ok(optIdx > 0 && optIdx < topbarEnd, '#reveal-host-options must live in .topbar so Reveal leads with the player result');
  assert.match(css, /\.seg-btn\s*\{[\s\S]*?min-height:\s*44px/, '.seg-btn must meet 44px touch target height');
});

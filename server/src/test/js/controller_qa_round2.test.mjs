import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ctrlDir = path.resolve(__dirname, '../../main/resources/controller');
const html = fs.readFileSync(path.join(ctrlDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ctrlDir, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(ctrlDir, 'controller.js'), 'utf8');

test('R2 CTRL-1: Host lobby puts Start Game above a collapsed Customize Rules & Bots disclosure', () => {
  const startIdx = html.indexOf('id="btn-start"');
  const drawerIdx = html.indexOf('id="lobby-settings-drawer"');
  assert.ok(startIdx > 0 && drawerIdx > 0, '#btn-start and <details id="lobby-settings-drawer"> must exist');
  assert.ok(startIdx < drawerIdx, '#btn-start must appear above #lobby-settings-drawer so Host never scrolls to start');
  assert.match(html, /<details[^>]*id="lobby-settings-drawer"/, 'lobby settings must be wrapped in <details id="lobby-settings-drawer">');
});

test('R2 CTRL-2 & CTRL-3: Reveal Next Round is sticky at bottom and End Game is tucked inside a separated host disclosure', () => {
  assert.match(css, /\.host-next-dock\s*\{[^}]*position:\s*sticky/s, '.host-next-dock must be position: sticky so Next Round never scrolls off-screen');
  assert.match(html, /<details[^>]*id="reveal-host-options"/, '#btn-end-early must be tucked inside <details id="reveal-host-options"> away from Next Round');
});

test('R2 CTRL-4: Panic Draft (when input non-empty) and Swap Lesson require 2-step confirmation', () => {
  assert.match(js, /swapArmedUntilMs|rerollArmedUntilMs/, 'Swap Lesson must require 2-tap confirmation');
  assert.match(js, /panicArmedUntilMs/, 'Panic Draft must require 2-tap confirmation before overwriting typed text');
});

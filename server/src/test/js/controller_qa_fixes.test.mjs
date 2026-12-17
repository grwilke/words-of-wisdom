import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as wow from '../../main/resources/controller/controller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ctrlDir = path.resolve(__dirname, '../../main/resources/controller');
const html = fs.readFileSync(path.join(ctrlDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ctrlDir, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(ctrlDir, 'controller.js'), 'utf8');

test('CTRL-1: offline reconnect banner, boolean send(), and immediate optimistic vote/submit lock', () => {
  assert.match(html, /id="offline-banner"/, 'index.html must include #offline-banner for disconnected state');
  assert.match(js, /function send\s*\([^)]*\)[\s\S]*?return true[\s\S]*?return false/, 'send() must return boolean true/false');
  assert.match(js, /optimisticVoteId|votePending/, 'vote click must apply immediate local optimistic lock');
});

test('CTRL-2: End Game uses 2-tap armed confirmation and view transitions guard against tap-through', () => {
  assert.equal(typeof wow.advanceEndGameTap, 'function', 'must export advanceEndGameTap');
  assert.equal(typeof wow.isViewTapGuarded, 'function', 'must export isViewTapGuarded');

  const s1 = wow.advanceEndGameTap({ armedUntilMs: 0 }, 1000, 3500);
  assert.equal(s1.confirmed, false);
  assert.equal(s1.armedUntilMs, 4500);

  const s2 = wow.advanceEndGameTap(s1, 2500, 3500);
  assert.equal(s2.confirmed, true);
  assert.equal(s2.armedUntilMs, 0);

  const expired = wow.advanceEndGameTap(s1, 5000, 3500);
  assert.equal(expired.confirmed, false);
  assert.equal(expired.armedUntilMs, 8500);

  assert.equal(wow.isViewTapGuarded(1000, 1250, 400), true);
  assert.equal(wow.isViewTapGuarded(1000, 1450, 400), false);
});

test('CTRL-3: wait-view side-quests and sage-write helpers are collapsed in disclosures and Cast Metaphor is sticky', () => {
  assert.match(html, /<details[^>]*id="wait-activities-drawer"/, 'wait-write side-quests must be collapsed inside <details id="wait-activities-drawer">');
  assert.match(html, /<details[^>]*id="sage-helpers-drawer"/, 'sage-write helpers must be collapsed inside <details id="sage-helpers-drawer">');
  assert.match(css, /\.action-stack\s*\{[^}]*position:\s*sticky/s, '.action-stack must be sticky so Cast Metaphor stays visible');
});

test('CTRL-4: wakeLock + overscroll/touch-action/user-select mobile webview hardening', () => {
  assert.match(js, /wakeLock/, 'controller.js must request navigator.wakeLock');
  assert.match(css, /overscroll-behavior:\s*none/, 'style.css must disable pull-to-refresh overscroll');
  assert.match(css, /touch-action:\s*manipulation/, 'style.css must set touch-action: manipulation');
  assert.match(css, /user-select:\s*none/, 'style.css must prevent accidental text selection on controls');
});

test('CTRL-5: touch targets meet 44x44px minimum on emoji chips and compact buttons', () => {
  assert.match(css, /\.emoji-chip\s*\{[^}]*min-height:\s*44px/s, '.emoji-chip must have min-height: 44px');
  assert.match(css, /\.emoji-chip\s*\{[^}]*min-width:\s*44px/s, '.emoji-chip must have min-width: 44px');
  assert.match(css, /\.btn-sm\s*\{[^}]*min-height:\s*44px/s, '.btn-sm must have min-height: 44px');
});

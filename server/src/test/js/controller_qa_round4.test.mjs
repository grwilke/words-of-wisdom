import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ctrlDir = path.resolve(__dirname, '../../main/resources/controller');
const css = fs.readFileSync(path.join(ctrlDir, 'style.css'), 'utf8');

test('R4 CTRL-1: #reveal-host-footer itself is position: sticky at bottom: 0 so Next Round stays pinned on 360x640 even when Host Match Options is open', () => {
  assert.match(css, /#reveal-host-footer\s*\{[\s\S]*?position:\s*sticky/, '#reveal-host-footer must be position: sticky so Next Round stays visible on 360x640');
});

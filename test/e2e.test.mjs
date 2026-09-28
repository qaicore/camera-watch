// Runs the real `node watch.mjs now` against fixture pages (no internet) and checks what it alerts on.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('a full sweep alerts on the right listings and writes the pages', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camera-watch-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({
    notify: { ntfy: { topic: 'camwatch-test' } },
    ebay: { clientId: 'id', clientSecret: 'secret', delayMs: 0 },
    craigslist: { sites: ['newyork'], delayMs: 0 },
  }));
  const run = spawnSync(process.execPath, ['--import', './test/helpers/fake-web.mjs', 'watch.mjs', 'now'], {
    cwd: ROOT,
    env: { ...process.env, CAMERA_WATCH_DIR: dir },
    encoding: 'utf8',
    timeout: 120_000,
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);

  const { sent } = JSON.parse(fs.readFileSync(path.join(dir, 'fake-web.json'), 'utf8'));
  const titles = sent.map((a) => a.title);
  const has = (s) => titles.some((t) => t.includes(s));

  // Craigslist
  assert.ok(has('$725 Ricoh GR III'), titles.join('\n'));
  assert.ok(has('$1,100 Contax T2'), titles.join('\n'));
  assert.ok(has('$850 Canon EF 70-200mm f/2.8L IS II'));
  assert.ok(has('$180 Olympus mju-II'));
  assert.ok(sent.some((a) => a.title.includes('$600 Fujifilm X100VI') && a.message.includes('likely scam')));
  assert.ok(sent.some((a) => a.title.startsWith('👀 $1,650 Fujifilm X100VI')), 'negotiable listing near max buy');
  assert.ok(!has('AE-1'), 'AE-1 Program at $250 is above max buy');
  assert.ok(!has('Leica M6 - cash'), 'wanted ads never alert');
  // r/photomarket
  assert.ok(has('$1,050 Fujifilm X100V'));
  assert.ok(has('$800 Canon EF 70-200mm f/2.8L IS II'));
  assert.ok(!has('Ricoh GR IIIx'), '$1,150 GR IIIx is above max buy');
  // eBay
  assert.ok(has('$800 Canon PowerShot G7 X Mark III'));
  assert.ok(sent.some((a) => a.title.includes('Leica M6') && a.message.includes('ends in')), 'auction ending soon');
  assert.ok(!sent.some((a) => a.title.includes('Sony a7 III')), 'for-parts listing never alerts');
  // Each listing alerts once even though the fake eBay returns it for every search.
  assert.equal(new Set(sent.map((a) => a.click)).size, sent.filter((a) => a.click).length);

  const deals = fs.readFileSync(path.join(dir, 'deals.html'), 'utf8');
  assert.match(deals, /Ricoh GR III/);
  const watchlist = fs.readFileSync(path.join(dir, 'watchlist.html'), 'utf8');
  assert.match(watchlist, /facebook\.com\/marketplace\/nyc\/search\?query=fujifilm%20x100vi&amp;maxPrice=\d+/);
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  assert.ok(Object.keys(state.alerted).length >= 10);
  assert.ok(fs.readFileSync(path.join(dir, 'alerts.csv'), 'utf8').startsWith('time,tier,source'));

  // A second sweep finds the same listings and must not alert again.
  const again = spawnSync(process.execPath, ['--import', './test/helpers/fake-web.mjs', 'watch.mjs', 'now'], {
    cwd: ROOT, env: { ...process.env, CAMERA_WATCH_DIR: dir }, encoding: 'utf8', timeout: 120_000,
  });
  assert.equal(again.status, 0, again.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'fake-web.json'), 'utf8')).sent.length, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

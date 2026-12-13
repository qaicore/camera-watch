// Everything the watcher keeps on disk: state.json (listings already alerted on, eBay calibration,
// recent deals), alerts.csv (a log of every alert) and debug/ (copies of pages a source couldn't read).

import fs from 'node:fs';
import path from 'node:path';

const HOUR = 3600_000;
export const RECENT_HOURS = 72; // how far back deals.html goes
const FORGET_ALERTED_DAYS = 45;
const CSV_HEADER = 'time,tier,source,model,price,cost,resale,max_buy,profit_local,profit_photomarket,profit_ebay,flags,title,url\n';

// Quote every cell, and defuse text a spreadsheet would run as a formula (a title starting with "=").
// Numbers stay numbers, so negative profits still sum.
const csvCell = (v) => {
  const s = String(v ?? '');
  const safe = typeof v !== 'number' && /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

const newer = (a, b) => (!a || (b && b.at > a.at) ? b : a);

export function createStore(dir) {
  const file = (name) => path.join(dir, name);
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(file('state.json'), 'utf8'));
    } catch {
      return {}; // first run, or an unreadable file: start fresh
    }
  };

  const state = { alerted: {}, calibration: {}, recent: [], lastSweepAt: 0, ebayCalls: null, ...read() };

  // Folds in whatever another camera-watch process saved since we loaded (say, `now` while `run` is going),
  // so neither one forgets the other's alerts.
  function mergeFromDisk() {
    const disk = read();
    for (const [id, a] of Object.entries(disk.alerted ?? {})) state.alerted[id] = newer(state.alerted[id], a);
    for (const [id, c] of Object.entries(disk.calibration ?? {})) state.calibration[id] = newer(state.calibration[id], c);
    const known = new Set(state.recent.map((d) => `${d.id}@${d.at}`));
    state.recent.push(...(disk.recent ?? []).filter((d) => !known.has(`${d.id}@${d.at}`)));
    state.recent.sort((a, b) => b.at - a.at);
    state.lastSweepAt = Math.max(state.lastSweepAt ?? 0, disk.lastSweepAt ?? 0);
    const calls = disk.ebayCalls;
    if (calls && (!state.ebayCalls || calls.day > state.ebayCalls.day)) state.ebayCalls = calls;
    else if (calls && calls.day === state.ebayCalls.day) state.ebayCalls.count = Math.max(state.ebayCalls.count, calls.count);
  }

  function save() {
    mergeFromDisk();
    const now = Date.now();
    for (const [id, a] of Object.entries(state.alerted)) {
      if (a.at < now - FORGET_ALERTED_DAYS * 24 * HOUR) delete state.alerted[id];
    }
    state.recent = state.recent.filter((d) => d.at > now - RECENT_HOURS * HOUR).slice(0, 500);
    const json = JSON.stringify(state);
    const tmp = file('state.json.tmp');
    fs.writeFileSync(tmp, json);
    try {
      fs.renameSync(tmp, file('state.json'));
    } catch {
      // Windows can refuse the rename while antivirus or a sync tool holds the file; write in place instead.
      fs.writeFileSync(file('state.json'), json);
      fs.rmSync(tmp, { force: true });
    }
  }

  // Marks a deal as alerted (so no other pass alerts it again) and logs it to deals.html and alerts.csv.
  function recordAlert(d) {
    const at = Date.now();
    state.alerted[d.id] = { cost: d.cost, at };
    state.recent.unshift({
      at, id: d.id, tier: d.tier, auction: Boolean(d.auction), name: d.name, title: d.title, url: d.url, source: d.source,
      location: d.location, cost: d.cost, value: d.value, maxBuy: d.maxBuy, profit: d.profit, flags: d.flags,
    });
    const csv = file('alerts.csv');
    if (!fs.existsSync(csv)) fs.writeFileSync(csv, CSV_HEADER);
    const row = [new Date(at).toISOString(), d.tier, d.source, d.name, d.price, d.cost, d.value, d.maxBuy, d.profit.local, d.profit.photomarket, d.profit.ebay, d.flags.join('; '), d.title, d.url];
    fs.appendFileSync(csv, `${row.map(csvCell).join(',')}\n`);
  }

  // Keeps a copy of a response so a parsing problem can be diagnosed from the file. Returns its path.
  function saveDebug(name, url, res, body) {
    fs.mkdirSync(file('debug'), { recursive: true });
    const p = file(path.join('debug', `${name}.txt`));
    const head = [
      `URL: ${url}`,
      `Final URL: ${res.url}`,
      `Status: ${res.status}`,
      `Content-Type: ${res.headers.get('content-type') ?? ''}`,
      `Saved: ${new Date().toISOString()}`,
    ].join('\n');
    fs.writeFileSync(p, `${head}\n\n${body.slice(0, 200_000)}`);
    return path.relative(process.cwd(), p) || p;
  }

  return { file, state, save, recordAlert, saveDebug };
}

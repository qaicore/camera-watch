// Settings: defaults, config.json on first run, and sanity checks on what the user edited.

import fs from 'node:fs';
import crypto from 'node:crypto';
import { SELL_CHANNELS } from './match.mjs';

export const DEFAULT_CONFIG = {
  notify: {
    ntfy: { server: 'https://ntfy.sh', topic: '' },
    discordWebhook: '',
    telegram: { botToken: '', chatId: '' },
    maxAlertsPerPass: 12,
  },
  // sellVia: how you usually resell: "photomarket" (PayPal G&S fees + insured shipping), "local", "ebay" or "mercari".
  profit: { sellVia: 'photomarket', minProfit: 35, minProfitPct: 0.1, nearPct: 0.1 },
  ebay: { clientId: '', clientSecret: '', zip: '10001', newListingsEveryMin: 3, sweepEveryHours: 12, auctions: true, dailyCallLimit: 4500, delayMs: 300 },
  craigslist: { enabled: true, sites: ['newyork', 'longisland', 'newjersey'], everyMin: 10, delayMs: 2000 },
  reddit: { enabled: true, everyMin: 5 },
  userAgent: 'node:camera-watch:1.1 (+https://github.com/qaicore/camera-watch)',
};

// Allowed range for each number, so a typo can't hammer a site, burn eBay's daily quota, or overflow the
// timer (Node runs an interval longer than about 24 days immediately, over and over).
const NUMBER_RANGES = {
  'reddit.everyMin': [2, 1440],
  'craigslist.everyMin': [5, 1440],
  'craigslist.delayMs': [0, 60_000],
  'ebay.newListingsEveryMin': [1, 1440],
  'ebay.sweepEveryHours': [1, 168],
  'ebay.dailyCallLimit': [0, 100_000],
  'ebay.delayMs': [0, 60_000],
  'notify.maxAlertsPerPass': [1, 100],
  'profit.minProfit': [0, 100_000],
  'profit.minProfitPct': [0, 100], // above 1 is read as a percent, below
  'profit.nearPct': [0, 100],
};

function deepMerge(base, over) {
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over ?? {})) out[k] = k in base ? deepMerge(base[k], v) : v;
  return out;
}

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

// Settings that don't exist ("everymin" for "everyMin") would be silently ignored, so name them.
function unknownKeys(user, defaults, prefix = '') {
  if (!isPlainObject(user)) return [];
  return Object.entries(user).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (!(k in defaults)) return [key];
    return isPlainObject(defaults[k]) ? unknownKeys(v, defaults[k], key) : [];
  });
}

// Fixes what it can in place and returns a warning for each fix.
export function validateConfig(config) {
  const warnings = [];
  for (const [path, [min, max]] of Object.entries(NUMBER_RANGES)) {
    const keys = path.split('.');
    const parent = getPath(config, keys.slice(0, -1).join('.'));
    const key = keys.at(-1);
    const value = Number(parent[key]);
    if (!Number.isFinite(value)) {
      const fallback = getPath(DEFAULT_CONFIG, path);
      warnings.push(`${path} is not a number; using ${fallback}`);
      parent[key] = fallback;
    } else if (value < min || value > max) {
      const clamped = Math.min(max, Math.max(min, value));
      warnings.push(`${path} must be between ${min} and ${max}; using ${clamped}`);
      parent[key] = clamped;
    } else {
      parent[key] = value;
    }
  }

  // "10" almost certainly means 10%, not 1000%.
  for (const key of ['minProfitPct', 'nearPct']) {
    if (config.profit[key] > 1) {
      warnings.push(`profit.${key} is a fraction (0.1 = 10%); reading ${config.profit[key]} as ${config.profit[key]}%`);
      config.profit[key] /= 100;
    }
  }

  if (!SELL_CHANNELS.includes(config.profit.sellVia)) {
    warnings.push(`profit.sellVia must be one of ${SELL_CHANNELS.join(', ')}; using photomarket`);
    config.profit.sellVia = 'photomarket';
  }

  const sites = Array.isArray(config.craigslist.sites) ? config.craigslist.sites : [];
  const badSites = sites.filter((s) => !/^[a-z]+$/.test(s));
  if (badSites.length) warnings.push(`ignoring Craigslist sites that aren't plain names like "newyork": ${badSites.join(', ')}`);
  config.craigslist.sites = sites.filter((s) => /^[a-z]+$/.test(s));

  if (!/^\d{5}$/.test(String(config.ebay.zip))) {
    warnings.push('ebay.zip should be a 5-digit ZIP code; using 10001');
    config.ebay.zip = '10001';
  }
  return warnings;
}

// Creates config.json with a private ntfy topic on first run; otherwise merges it over the defaults.
export function loadConfig(filePath) {
  if (!fs.existsSync(filePath)) {
    const config = structuredClone(DEFAULT_CONFIG);
    config.notify.ntfy.topic = `camwatch-${crypto.randomBytes(6).toString('hex')}`;
    fs.writeFileSync(filePath, `${JSON.stringify(config, null, 2)}\n`);
    return { config, created: true, warnings: [] };
  }
  let user;
  try {
    // Windows Notepad can save a byte-order mark, which JSON.parse rejects.
    user = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    throw new Error(`config.json is not valid JSON: ${err.message}\nFix it, or delete it to start over.`);
  }
  const config = deepMerge(DEFAULT_CONFIG, user);
  const unknown = unknownKeys(user, DEFAULT_CONFIG).map((k) => `unknown setting "${k}" is ignored (check the spelling)`);
  return { config, created: false, warnings: [...unknown, ...validateConfig(config)] };
}

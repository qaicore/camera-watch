import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WATCHLIST } from '../lib/watchlist.mjs';
import { normalize, matchTitle, evaluate, maxBuyFor, firstPrice, effectiveValue } from '../lib/match.mjs';

const ids = (title) => matchTitle(title, WATCHLIST).hits.map((h) => h.e.id).sort();

// title -> expected watchlist ids ([] = must not match anything)
const CASES = [
  // compacts
  ['Fujifilm X100VI Silver Digital Camera', ['fuji-x100vi']],
  ['Fujifilm X100V Black - Mint, Box', ['fuji-x100v']],
  ['Fuji X100 V silver', ['fuji-x100v']],
  ['FUJIFILM X100F 24.3MP', ['fuji-x100f']],
  ['Fujifilm FinePix X100 12.3MP', ['fuji-x100']],
  ['Leather Half Case for Fujifilm X100V', []],
  ['Fujifilm X100VI lens hood and filter adapter', []],
  ['Fujifilm X100V with case and 3 batteries', ['fuji-x100v']],
  ['Fujifilm XF10 compact', ['fuji-xf10']],
  ['Ricoh GR IIIx Urban Edition', ['ricoh-gr3x']],
  ['Ricoh GR III HDF', ['ricoh-gr3']],
  ['Ricoh GR3x', ['ricoh-gr3x']],
  ['Ricoh GR Digital III 10MP', ['ricoh-grd3']],
  ['Ricoh GR IV Monochrome', ['ricoh-gr4']],
  ['Ricoh GR II 16MP APS-C', ['ricoh-gr2']],
  ['Battery for Ricoh GR III', []],
  ['Canon PowerShot G7 X Mark III - Black', ['canon-g7x3']],
  ['Canon G7X Mark II vlogging camera', ['canon-g7x2']],
  ['Canon G7X MKIII', ['canon-g7x3']],
  ['Sony RX100 VII', ['sony-rx100m7']],
  ['Sony DSC-RX100M5A', ['sony-rx100m5']],
  ['Sony ZV-1 II', ['sony-zv1m2']],
  ['Sony ZV-1 vlog camera', ['sony-zv1']],
  ['Leica Q2 28mm', ['leica-q2']],
  ['Leica Q (Typ 116)', ['leica-q']],
  ['Panasonic Lumix LX100 II', ['pana-lx100m2']],
  // digicams
  ['Canon PowerShot SD1000 Digital ELPH', ['canon-elph']],
  ['Canon IXUS 130 silver', ['canon-elph']],
  ['Sony Cyber-shot DSC-T77', ['sony-cybershot']],
  ['Fujifilm FinePix F31fd', ['fuji-f31fd']],
  // mirrorless
  ['Sony a7 III body', ['sony-a7m3']],
  ['Sony Alpha a7R IIIa', ['sony-a7r3']],
  ['Sony ILCE-7M3 with FE 28-70', ['sony-a7m3']],
  ['Sony α7 IV Mirrorless', ['sony-a7m4']],
  ['Sony A7 IV + Sony FE 24-70mm f/2.8 GM II', ['sony-2470gm2', 'sony-a7m4']],
  ['Sony a7C II', ['sony-a7c2']],
  ['Sony a6400 with 16-50 kit lens', ['sony-a6400']],
  ['Battery grip for Sony a7 III', []],
  ['Fujifilm X-T5 with XF 18-55mm', ['fuji-xf1855', 'fuji-xt5']],
  ['Fujifilm X-T30 II', ['fuji-xt30m2']],
  ['Fuji X-E4 body', ['fuji-xe4']],
  ['Fujifilm X-H2S', ['fuji-xh2s']],
  ['Canon EOS R6 Mark II', ['canon-r6m2']],
  ['Canon EOS R6 body', ['canon-r6']],
  ['Canon EOS R mirrorless', ['canon-r']],
  ['Canon EOS RP', ['canon-rp']],
  ['Nikon Z f mirrorless camera', ['nikon-zf']],
  ['Nikon Zfc with 16-50', ['nikon-zfc']],
  ['Nikon Z6 II', ['nikon-z6m2']],
  ['Nikon Z6', ['nikon-z6']],
  ['Panasonic Lumix S5 II', ['pana-s5m2']],
  ['Panasonic Lumix S5IIX', ['pana-s5m2x']],
  ['OM System OM-1 Mirrorless Micro Four Thirds', ['om-om1']],
  ['Leica M10-R black', ['leica-m10r']],
  // lenses
  ['Canon EF 70-200mm f/2.8L IS II USM', ['canon-ef70200-2']],
  ['Canon EF 70-200mm f/2.8L IS III USM', ['canon-ef70200-3']],
  ['Canon EF 70-200mm f/2.8L IS II USM Lens for Canon 5D Mark IV', ['canon-ef70200-2']],
  ['Canon EF 70-200mm f2.8L IS II lens hood ET-87', []],
  ['Canon EF 70-200 f/2.8L IS II USM, hood, caps', ['canon-ef70200-2']],
  ['Canon 5D Mark IV with EF 24-70 f/2.8L II', ['canon-5d4', 'canon-ef2470-2']],
  ['Canon RF 24-105mm f/4L IS USM', ['canon-rf24105l']],
  ['Canon RF 24-105mm f/4-7.1 IS STM', []],
  ['Nikon NIKKOR Z 50mm f/1.8 S', ['nikon-z50s18']],
  ['Nikon AF-S 24-70mm f/2.8E ED VR', ['nikon-f2470e']],
  ['Sony FE 85mm f/1.8', ['sony-85f18']],
  ['Sony FE 24-70mm f/2.8 GM', ['sony-2470gm']],
  ['Sigma 24-70mm f/2.8 DG DN Art for Sony E', ['sigma-2470dgdn']],
  ['Sigma 24-70mm f/2.8 DG DN II Art', ['sigma-2470dgdn2']],
  ['Tamron 28-75mm f/2.8 Di III VXD G2 Sony E', ['tamron-2875g2']],
  ['Fujifilm XF 56mm f/1.2 R', ['fuji-xf56-12']],
  ['Viltrox 56mm f/1.2 for Fuji X', []],
  ['Leica Summicron-M 35mm f/2 ASPH', ['leica-35cron']],
  // film compacts
  ['Contax T2 Titanium', ['contax-t2']],
  ['Contax T3 Black 35mm film camera', ['contax-t3']],
  ['Contax TVS III', ['contax-tvs3']],
  ['Contax G2 with Planar 45mm f/2', ['contax-g2', 'contax-g45']],
  ['Olympus mju II 35mm', ['oly-mju2']],
  ['Olympus μ[mju:]-II', ['oly-mju2']],
  ['Olympus Stylus Epic DLX', ['oly-mju2']],
  ['Olympus Stylus Epic Zoom 80', []],
  ['Olympus Stylus 35mm film camera', ['oly-mju1']],
  ['Olympus XA2', ['oly-xa2']],
  ['Olympus XA rangefinder', ['oly-xa']],
  ['Yashica T4 Super D', ['yashica-t5']],
  ['Kyocera Slim T', ['yashica-t4']],
  ['Yashica T4 35mm point and shoot', ['yashica-t4']],
  ['Nikon 28Ti', ['nikon-28ti']],
  ['Ricoh GR1v', ['ricoh-gr1v']],
  ['Ricoh GR1s', ['ricoh-gr1s']],
  ['Ricoh GR1 35mm', ['ricoh-gr1']],
  ['Ricoh GR 21', ['ricoh-gr21']],
  ['Konica Big Mini BM-301', ['konica-bigmini']],
  ['Minolta TC-1', ['minolta-tc1']],
  ['Contax T2 camera strap', []],
  ['Kodak Portra 400 film for Contax T2', []],
  // film SLRs, rangefinders, medium format
  ['Canon AE-1 Program with 50mm f/1.8', ['canon-ae1p']],
  ['Canon AE-1 35mm SLR', ['canon-ae1']],
  ['Canon A-1 35mm', ['canon-a1']],
  ['Nikon FM2n body', ['nikon-fm2']],
  ['Nikon F3HP', ['nikon-f3']],
  ['Pentax K1000 with 50mm', ['pentax-k1000']],
  ['Olympus OM-1 35mm Film Camera with 50mm f1.8', ['oly-om1']],
  ['Leica M6 TTL 0.72', ['leica-m6']],
  ['Hasselblad XPan II', ['hasselblad-xpan']],
  ['Mamiya 7 II with 80mm f/4 N', ['mamiya7-2', 'mamiya7-80']],
  ['Mamiya N 80mm f/4 L lens for Mamiya 7 II', ['mamiya7-80']],
  ['Mamiya 7 80mm f4 lens', ['mamiya7-80']],
  ['Hasselblad 500C/M with 80mm f/2.8 CF Planar and A12 back', ['hassy-500cm', 'hassy-a12', 'hassy-cf80']],
  ['SMC Pentax 67 105mm f/2.4', ['pentax67-105']],
  ['Pentax 6x7 camera with 105mm f/2.4', ['pentax-67', 'pentax67-105']],
  ['Pentax 67II body', ['pentax-67-2']],
  ['Pentax 67 TTL prism finder', []],
  // drones
  ['DJI Osmo Pocket 3 Creator Combo', ['dji-pocket3']],
  ['DJI Mini 4 Pro Fly More Combo', ['dji-mini4pro']],
  ['DJI Air 3S', ['dji-air3s']],
  // never
  ['WTB Fujifilm X100V', []],
  ['Fujifilm X100V for parts', []],
  ['Sony a7 III - not working', []],
  ['Camera repair service NYC', []],
  ['Leica M6 rental $50/day', []],
  ['Fujifilm X100V box only', []],
];

for (const [title, expected] of CASES) {
  test(`matches: ${title}`, () => {
    assert.deepEqual(ids(title), [...expected].sort());
  });
}

test('normalize unifies how sellers write model names', () => {
  assert.equal(normalize('Canon G7X Mark III'), 'canon g7x mk3');
  assert.equal(normalize('EF 70-200mm F/2.8L IS II'), 'ef 70-200mm f2.8l is ii');
  assert.equal(normalize('Sony α7 IV'), 'sony a7 iv');
  assert.equal(normalize('Zeiss 1:2.8 80mm'), 'zeiss f2.8 80mm');
  assert.equal(normalize('24 – 70mm'), '24-70mm');
});

test('every watchlist entry has a unique id, a positive value and a valid size', () => {
  const seen = new Set();
  for (const e of WATCHLIST) {
    assert.ok(!seen.has(e.id), `duplicate id ${e.id}`);
    seen.add(e.id);
    assert.ok(e.value > 0, e.id);
    assert.ok(['s', 'm', 'l'].includes(e.size), e.id);
    assert.ok(['research', 'estimate'].includes(e.src), e.id);
    assert.ok(e.all.length > 0 && e.all.every((re) => re instanceof RegExp && !re.global), e.id);
  }
});

test('every entry matches its own name', () => {
  const misses = WATCHLIST.filter((e) => !matchTitle(e.name.replace(/\(.*?\)/g, ''), WATCHLIST).hits.some((h) => h.e.id === e.id));
  // Names like "Canon PowerShot S95/S100/S110/S120" describe families; check those via CASES instead.
  const allowed = new Set(['canon-s-series', 'canon-g12-16', 'canon-elph', 'sony-cybershot', 'casio-exilim', 'sony-rx1', 'leica-q', 'fuji-x100', 'canon-g7x', 'canon-5d-classic', 'hassy-cf80', 'mamiya-rb-lens', 'om-om1', 'leica-m240', 'contax-g28', 'contax-g90', 'fuji-xf1855', 'fuji-natura', 'rolleiflex-28', 'rolleiflex-35', 'mamiya7-43', 'mamiya7-65', 'mamiya7-80', 'fuji-tx', 'pentax-67', 'fuji-gw690', 'oly-mju1', 'oly-pen-f', 'oly-pen-ee', 'yashica-t5', 'yashica-t4', 'oly-mju2', 'leica-cl', 'contax-t', 'nikon-f3', 'nikon-f2', 'canon-f1', 'minolta-xd', 'pentax-espio-mini', 'polaroid-slr680', 'hasselblad-xpan', 'dji-pocket3', 'leica-minilux', 'rollei-35', 'fuji-klasse', 'tamron-2875']);
  const unexpected = misses.map((e) => e.id).filter((id) => !allowed.has(id));
  assert.deepEqual(unexpected, []);
});

const SETTINGS = { sellVia: 'photomarket', minProfit: 35, minProfitPct: 0.1, nearPct: 0.1 };

test('max buy leaves at least the minimum profit after fees and insured shipping', () => {
  // GR III at $950 resale: sell via PayPal G&S (~$29) + insured shipping (~$26) - 10% profit ($95)
  assert.equal(maxBuyFor(950, 's', SETTINGS), 799);
  assert.equal(maxBuyFor(1800, 's', SETTINGS), 1524);
  assert.equal(maxBuyFor(150, 'm', SETTINGS), 91);
  assert.ok(maxBuyFor(1800, 's', { ...SETTINGS, sellVia: 'local' }) > maxBuyFor(1800, 's', SETTINGS));
  assert.ok(maxBuyFor(1800, 's', { ...SETTINGS, sellVia: 'ebay' }) < maxBuyFor(1800, 's', SETTINGS));
});

test('evaluate: a GR III at $750 local is a deal, at $900 it is not', () => {
  const base = { source: 'craigslist', id: 'cl:1', url: 'u', local: true, negotiable: false, flags: [] };
  const deal = evaluate({ ...base, title: 'Ricoh GR III', price: 750 }, WATCHLIST, SETTINGS);
  assert.equal(deal.tier, 'deal');
  assert.equal(deal.value, 950);
  assert.ok(deal.profit.local >= 190);
  assert.equal(evaluate({ ...base, title: 'Ricoh GR III', price: 900 }, WATCHLIST, SETTINGS), null);
});

test('evaluate: negotiable listings slightly above max buy come through as "near"', () => {
  const l = { source: 'craigslist', id: 'cl:2', url: 'u', local: true, negotiable: true, flags: [], title: 'Ricoh GR III', price: 860 };
  assert.equal(evaluate(l, WATCHLIST, SETTINGS).tier, 'near');
});

test('evaluate: modern gear far below market is flagged as a likely scam; absurd prices are dropped', () => {
  const base = { source: 'craigslist', id: 'cl:3', url: 'u', local: true, negotiable: false, flags: [] };
  const scam = evaluate({ ...base, title: 'Fujifilm X100VI brand new', price: 700 }, WATCHLIST, SETTINGS);
  assert.ok(scam.flags.some((f) => f.includes('scam')));
  assert.equal(evaluate({ ...base, title: 'Fujifilm X100VI', price: 150 }, WATCHLIST, SETTINGS), null);
});

test('evaluate: untested film cameras are allowed but flagged; untested digital is dropped', () => {
  const base = { source: 'ebay', id: 'e:1', url: 'u', shipping: 0, negotiable: false, flags: [] };
  const film = evaluate({ ...base, title: 'Olympus mju II untested', price: 120 }, WATCHLIST, SETTINGS);
  assert.ok(film.flags.includes('untested'));
  assert.equal(evaluate({ ...base, title: 'Sony a7 III untested', price: 500 }, WATCHLIST, SETTINGS), null);
});

test('evaluate: kits are valued as the sum of body and lens', () => {
  const l = { source: 'craigslist', id: 'cl:4', url: 'u', local: true, negotiable: false, flags: [], title: 'Canon 5D Mark IV with EF 24-70 f/2.8L II', price: 1500 };
  const d = evaluate(l, WATCHLIST, SETTINGS);
  assert.equal(d.value, 1150 + 1000);
  assert.equal(d.tier, 'deal');
});

test('evaluate: shipping is added to the cost when buying remotely', () => {
  const l = { source: 'ebay', id: 'e:2', url: 'u', shipping: 25, negotiable: false, flags: [], title: 'Ricoh GR III', price: 780 };
  assert.equal(evaluate(l, WATCHLIST, SETTINGS), null); // 805 > 799
});

test('calibration can only lower a value', () => {
  const e = WATCHLIST.find((x) => x.id === 'ricoh-gr3');
  assert.equal(effectiveValue(e, { 'ricoh-gr3': { median: 900, n: 12 } }), 810);
  assert.equal(effectiveValue(e, { 'ricoh-gr3': { median: 1400, n: 12 } }), 950);
  assert.equal(effectiveValue(e, { 'ricoh-gr3': { median: 500, n: 3 } }), 950); // too few samples
});

test('firstPrice reads dollar amounts', () => {
  assert.equal(firstPrice('Fujifilm X100V - $1,150 shipped'), 1150);
  assert.equal(firstPrice('Contax T2 $900'), 900);
  assert.equal(firstPrice('no price here'), null);
});

// The watchlist: every model worth flipping, what it resells for, and how to recognize it in a title.
//
// value = typical private-sale price (USD) for a working copy in good condition, body only unless
//         the name says otherwise. Max buy prices are computed from this (see lib/match.mjs).
// src   = 'research' -> backed by the September 2026 research (GearFocus/MPB/UsedCameraTracker etc.)
//         'estimate' -> my estimate; eBay calibration caps it at 90% of the live median asking price,
//                       but check eBay *sold* listings before trusting it for big purchases.
// size  = shipping class: s (compact/small lens), m (body/SLR/mid lens), l (medium format/telephoto)
// hot   = in the shortlist for manual saved searches (Facebook, Mercari, OfferUp) and eBay auction checks
// mount = the model name is also a lens-mount name ("Mamiya 7 80mm lens" is a lens, not a Mamiya 7)
// all   = regexes that must ALL match the normalized title (see normalize()); the FIRST one should be
//         the model's distinctive token. none = regexes that must NOT match.
//
// Edit freely: change a value, add an entry, set hot: true. Run `npm test` after editing regexes.

const DIGITAL = '31388';
const FILM = '15230';
const LENSES = '3323';
const DRONES = '179697';

const CATEGORY_FOR = {
  compact: DIGITAL, mirrorless: DIGITAL, dslr: DIGITAL, digicam: DIGITAL,
  lens: LENSES, vlens: LENSES, part: FILM,
  'film-compact': FILM, 'film-slr': FILM, 'film-rangefinder': FILM, 'medium-format': FILM, instant: FILM,
  drone: DRONES,
};

// eBay requires every search word to appear, so keep brand + model and drop apertures, "/ alternatives"
// and suffixes sellers often leave out: "Fujifilm XF 23mm f/1.4 R LM WR" -> "fujifilm xf 23mm r".
function defaultQuery(name) {
  return name
    .replace(/\(.*?\)/g, ' ')
    .split(' / ')[0]
    .replace(/\bf\/[\d.]+(?:-[\d.]+)?[a-z]*/gi, ' ')
    .replace(/\b(?:af-s|lm|wr|asph|dg|dn|dc|art)\b/gi, ' ')
    .replace(/-m\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function w(id, name, cat, value, src, size, all, opts = {}) {
  return {
    id, name, cat, value, src, size, all,
    none: opts.none ?? [],
    hot: opts.hot ?? false,
    mount: opts.mount ?? false,
    q: opts.q ?? defaultQuery(name),
    ebayCat: 'ebayCat' in opts ? opts.ebayCat : CATEGORY_FOR[cat],
  };
}

const R = 'research';
const E = 'estimate';

const FUJI = /\bfuji(?:film)?\b/;
const CANON = /\bcanon\b|\beos\b|\bpowershot\b/;
const NIKON = /\bnikon\b|\bnikkor\b/;
const LEICA = /\bleica\b/;
const PANA = /\bpanasonic\b|\blumix\b/;
const OLY = /\bolympus\b/;
const PENTAX = /\bpentax\b|\basahi\b/;
const RICOH = /\bricoh\b/;
const SONY_LENS = /\bsony\b|\bfe\b|\bsel\d/;
const NOT_THIRD_PARTY = /\b(?:sigma|tamron|viltrox|ttartisan|7artisans|meike|samyang|rokinon|mitakon|zhongyi|laowa|kamlan|brightin|pergear|yongnuo|venus|irix|tokina)\b/;
const MK2 = String.raw`(?:ii|mk2|m2)`;
const MK3 = String.raw`(?:iii|mk3|m3)`;
const MK4 = String.raw`(?:iv|mk4|m4)`;
const sony = (model) => new RegExp(String.raw`(?:\ba|\balpha\s?|\bilce-?)${model}\b`);
const F28 = /\bf?2\.8(?!\d)/;
const DIGITAL_WORDS = /\bdigital\b|\bmirrorless\b|\bmicro\s?four|\bm43\b|\bmft\b|\bom\s?system\b|\b\d{2}\s?mp\b|\bmegapixels?\b/;

export const WATCHLIST = [
  // ---------------------------------------------------------------- Premium digital compacts
  w('fuji-x100vi', 'Fujifilm X100VI', 'compact', 1800, R, 's', [/\bx-?100\s?vi\b/], { hot: true }),
  w('fuji-x100v', 'Fujifilm X100V', 'compact', 1350, E, 's', [/\bx-?100\s?v\b/], { hot: true }),
  w('fuji-x100f', 'Fujifilm X100F', 'compact', 900, E, 's', [/\bx-?100\s?f\b/], { hot: true }),
  w('fuji-x100t', 'Fujifilm X100T', 'compact', 575, E, 's', [/\bx-?100\s?t\b/]),
  w('fuji-x100s', 'Fujifilm X100S', 'compact', 475, E, 's', [/\bx-?100\s?s\b/]),
  w('fuji-x100', 'Fujifilm X100 (original)', 'compact', 500, R, 's', [/\bx-?100\b(?!\s?(?:vi|v|f|t|s)\b)/], { q: 'fujifilm x100 original' }),
  w('fuji-x70', 'Fujifilm X70', 'compact', 750, E, 's', [/\bx-?70\b/, FUJI]),
  w('fuji-xf10', 'Fujifilm XF10', 'compact', 450, E, 's', [/\bxf\s?10\b(?!-)/, FUJI]),
  w('fuji-x30', 'Fujifilm X30', 'compact', 325, E, 's', [/\bx-?30\b/, FUJI]),
  w('fuji-x20', 'Fujifilm X20', 'compact', 275, E, 's', [/\bx-?20\b/, FUJI]),
  w('fuji-x10', 'Fujifilm X10', 'compact', 225, E, 's', [/\bx-?10\b/, FUJI], { none: [/\bxf\s?10\b/] }),
  w('ricoh-gr4', 'Ricoh GR IV', 'compact', 1500, E, 's', [/\bgr\s?(?:iv|4)\b/], { hot: true, none: [/\bgr\s?d(?:igital)?\s?(?:iv|4)\b|\bgrd\s?(?:iv|4)\b/] }),
  w('ricoh-gr3x', 'Ricoh GR IIIx', 'compact', 1100, R, 's', [/\bgr\s?(?:iii|3)\s?x\b/], { hot: true }),
  w('ricoh-gr3', 'Ricoh GR III', 'compact', 950, R, 's', [/\bgr\s?(?:iii|3)\b/], { hot: true, none: [/\bgr\s?d(?:igital)?\s?(?:iii|3)\b|\bgrd\s?(?:iii|3)\b/] }),
  w('ricoh-gr2', 'Ricoh GR II', 'compact', 550, E, 's', [/\bgr\s?(?:ii|2)\b/, RICOH], { none: [/\bgr\s?d(?:igital)?\s?(?:ii|2)\b|\bgrd\s?(?:ii|2)\b/] }),
  w('ricoh-grd4', 'Ricoh GR Digital IV', 'compact', 425, E, 's', [/\bgr\s?d(?:igital)?\s?(?:iv|4)\b|\bgrd\s?(?:iv|4)\b/]),
  w('ricoh-grd3', 'Ricoh GR Digital III', 'compact', 400, R, 's', [/\bgr\s?d(?:igital)?\s?(?:iii|3)\b|\bgrd\s?(?:iii|3)\b/]),
  w('canon-g7x3', 'Canon PowerShot G7 X Mark III', 'compact', 1050, R, 's', [/\bg7\s?x\s?(?:mk3|iii|m3)\b/], { hot: true }),
  w('canon-g7x2', 'Canon PowerShot G7 X Mark II', 'compact', 600, E, 's', [/\bg7\s?x\s?(?:mk2|ii|m2)\b/], { hot: true }),
  w('canon-g7x', 'Canon PowerShot G7 X (original)', 'compact', 400, E, 's', [/\bg7\s?x\b(?!\s?(?:mk\d|ii|iii|m2|m3)\b)/], { q: 'canon powershot g7 x' }),
  w('canon-g5x2', 'Canon PowerShot G5 X Mark II', 'compact', 650, E, 's', [/\bg5\s?x\s?(?:mk2|ii|m2)\b/]),
  w('canon-g9x2', 'Canon PowerShot G9 X Mark II', 'compact', 375, E, 's', [/\bg9\s?x\s?(?:mk2|ii|m2)\b/]),
  w('sony-rx100m7', 'Sony RX100 VII', 'compact', 1100, R, 's', [/\brx\s?100\s?(?:vii|mk7|m7)\b/]),
  w('sony-rx100m6', 'Sony RX100 VI', 'compact', 700, E, 's', [/\brx\s?100\s?(?:vi|mk6|m6)\b/]),
  w('sony-rx100m5', 'Sony RX100 V', 'compact', 550, E, 's', [/\brx\s?100\s?(?:va?|mk5|m5a?)\b/]),
  w('sony-rx100m4', 'Sony RX100 IV', 'compact', 400, E, 's', [/\brx\s?100\s?(?:iv|mk4|m4)\b/]),
  w('sony-rx100m3', 'Sony RX100 III', 'compact', 325, E, 's', [/\brx\s?100\s?(?:iii|mk3|m3)\b/]),
  w('sony-zv1', 'Sony ZV-1', 'compact', 525, E, 's', [/\bzv-?1\b/], { hot: true, none: [new RegExp(String.raw`\bzv-?1\s?${MK2}\b`)] }),
  w('sony-zv1m2', 'Sony ZV-1 II', 'compact', 650, E, 's', [new RegExp(String.raw`\bzv-?1\s?${MK2}\b`)]),
  w('sony-rx1r2', 'Sony RX1R II', 'compact', 2000, E, 's', [new RegExp(String.raw`\brx\s?1\s?r\s?${MK2}\b`)]),
  w('sony-rx1', 'Sony RX1 / RX1R (original)', 'compact', 950, E, 's', [/\brx\s?1\s?r?\b/], { none: [/\b(?:ii|iii|mk2|mk3|m2|m3)\b/], q: 'sony rx1r' }),
  w('leica-q', 'Leica Q (Typ 116)', 'compact', 2300, E, 's', [/\bleica\s+q\b|\btyp\s?116\b/, LEICA], { none: [/\bq-?(?:2|3)\b|\bq\s?(?:ii|iii)\b|\b[dcv]-?lux\b/], q: 'leica q typ 116' }),
  w('leica-q2', 'Leica Q2', 'compact', 3900, E, 's', [/\bq-?2\b/, LEICA], { hot: true }),
  w('leica-q3', 'Leica Q3', 'compact', 5000, E, 's', [/\bq-?3\b/, LEICA]),
  w('leica-dlux7', 'Leica D-Lux 7', 'compact', 800, E, 's', [/\bd-?lux\s?7\b/]),
  w('pana-lx100m2', 'Panasonic LX100 II', 'compact', 750, E, 's', [new RegExp(String.raw`\blx\s?100\s?(?:${MK2}|2)\b`)]),
  w('pana-lx100', 'Panasonic LX100', 'compact', 425, E, 's', [/\blx\s?100\b/], { none: [new RegExp(String.raw`\blx\s?100\s?(?:${MK2}|2)\b`)] }),
  w('pana-lx7', 'Panasonic Lumix LX7', 'compact', 225, E, 's', [/\blx-?7\b/, PANA]),
  w('oly-stylus1', 'Olympus Stylus 1', 'compact', 325, E, 's', [/\bstylus\s?1s?\b/, OLY]),
  w('canon-s-series', 'Canon PowerShot S95/S100/S110/S120', 'compact', 150, E, 's', [/\b(?:powershot|canon)\s+s\s?(?:90|95|100|110|120)\b/], { q: 'canon powershot s100' }),
  w('canon-g12-16', 'Canon PowerShot G12/G15/G16', 'compact', 180, E, 's', [/\b(?:powershot|canon)\s+g\s?(?:12|15|16)\b/], { q: 'canon powershot g16' }),
  w('nikon-coolpix-a', 'Nikon Coolpix A', 'compact', 450, E, 's', [/\bcoolpix\s+a\b(?!\s?\d)/]),

  // ---------------------------------------------------------------- Y2K "digicams" (volume play)
  w('canon-elph', 'Canon PowerShot ELPH / SD / IXUS (Y2K)', 'digicam', 95, R, 's', [/\b(?:sd\s?\d{3,4}|elph\s?\d{2,3}|ixus\s?\d{2,3}|ixy\s?\d{2,3})\b/, /\bcanon\b|\bpowershot\b|\bixus\b|\bixy\b|\belph\b/], { q: 'canon powershot elph' }),
  w('sony-cybershot', 'Sony Cyber-shot DSC-T / DSC-W (Y2K)', 'digicam', 75, E, 's', [/\bdsc-?[tw]\s?\d{1,3}\b|\bcyber-?\s?shot\s+(?:dsc-?)?[tw]\s?\d{1,3}\b/], { q: 'sony cyber-shot dsc-t' }),
  w('fuji-f31fd', 'Fujifilm FinePix F31fd / F30', 'digicam', 175, E, 's', [/\bf\s?3[01]\s?(?:fd)?\b/, /\bfinepix\b|\bfuji(?:film)?\b/], { q: 'fujifilm finepix f31fd' }),
  w('casio-exilim', 'Casio Exilim EX-Z / EX-S (Y2K)', 'digicam', 70, E, 's', [/\bex-?[zs]\s?\d{1,4}\b/, /\bexilim\b|\bcasio\b/], { q: 'casio exilim ex-z' }),
  w('nikon-d40', 'Nikon D40 (CCD)', 'digicam', 130, E, 'm', [/\bd40x?\b/, NIKON]),
  w('nikon-d200', 'Nikon D200 (CCD)', 'digicam', 150, E, 'm', [/\bd200\b/, NIKON]),
  w('canon-5d-classic', 'Canon EOS 5D (original "classic")', 'digicam', 325, E, 'm', [/\b5d\b(?!\s?(?:ii|iii|iv|mk\d|m\d|s|sr)\b)/, CANON], { q: 'canon eos 5d classic' }),

  // ---------------------------------------------------------------- Mirrorless: Sony
  w('sony-a7m3', 'Sony a7 III', 'mirrorless', 1050, R, 'm', [sony(String.raw`7\s?${MK3}`)], { hot: true }),
  w('sony-a7m4', 'Sony a7 IV', 'mirrorless', 1550, E, 'm', [sony(String.raw`7\s?${MK4}`)], { hot: true }),
  w('sony-a7m2', 'Sony a7 II', 'mirrorless', 500, E, 'm', [sony(String.raw`7\s?${MK2}`)]),
  w('sony-a7c', 'Sony a7C', 'mirrorless', 1000, E, 'm', [sony(String.raw`7\s?c`)], { none: [new RegExp(String.raw`7\s?c\s?${MK2}\b`)] }),
  w('sony-a7c2', 'Sony a7C II', 'mirrorless', 1650, E, 'm', [sony(String.raw`7\s?c\s?${MK2}`)]),
  w('sony-a7cr', 'Sony a7CR', 'mirrorless', 2200, E, 'm', [sony(String.raw`7\s?cr`)]),
  w('sony-a7r3', 'Sony a7R III', 'mirrorless', 1150, E, 'm', [sony(String.raw`7\s?r\s?${MK3}a?`)]),
  w('sony-a7r4', 'Sony a7R IV', 'mirrorless', 1750, E, 'm', [sony(String.raw`7\s?r\s?${MK4}a?`)]),
  w('sony-a7r5', 'Sony a7R V', 'mirrorless', 2900, E, 'm', [sony(String.raw`7\s?r\s?(?:v|mk5|m5)`)]),
  w('sony-a7s3', 'Sony a7S III', 'mirrorless', 2300, E, 'm', [sony(String.raw`7\s?s\s?${MK3}`)]),
  w('sony-a7s2', 'Sony a7S II', 'mirrorless', 800, E, 'm', [sony(String.raw`7\s?s\s?${MK2}`)]),
  w('sony-a1', 'Sony a1', 'mirrorless', 3900, E, 'm', [/\bsony\s+(?:alpha\s?)?a?1\b|\balpha\s?1\b|\bilce-?1\b/], { none: [new RegExp(String.raw`\ba?1\s?${MK2}\b`), /\ba1\s+(?:condition|cond|shape|quality|seller)\b/] }),
  w('sony-a6000', 'Sony a6000', 'mirrorless', 325, E, 'm', [sony('6000')]),
  w('sony-a6100', 'Sony a6100', 'mirrorless', 450, E, 'm', [sony('6100')]),
  w('sony-a6300', 'Sony a6300', 'mirrorless', 425, E, 'm', [sony('6300')]),
  w('sony-a6400', 'Sony a6400', 'mirrorless', 750, R, 'm', [sony('6400')], { hot: true }),
  w('sony-a6500', 'Sony a6500', 'mirrorless', 550, E, 'm', [sony('6500')]),
  w('sony-a6600', 'Sony a6600', 'mirrorless', 850, E, 'm', [sony('6600')]),
  w('sony-a6700', 'Sony a6700', 'mirrorless', 1100, E, 'm', [sony('6700')]),
  w('sony-zve10', 'Sony ZV-E10', 'mirrorless', 475, E, 'm', [/\bzv-?e10\b/], { none: [new RegExp(String.raw`\bzv-?e10\s?${MK2}\b`)] }),
  w('sony-zve10m2', 'Sony ZV-E10 II', 'mirrorless', 725, E, 'm', [new RegExp(String.raw`\bzv-?e10\s?${MK2}\b`)]),
  w('sony-zve1', 'Sony ZV-E1', 'mirrorless', 1550, E, 'm', [/\bzv-?e1\b/]),
  w('sony-fx30', 'Sony FX30', 'mirrorless', 1300, E, 'm', [/\bfx\s?30\b/, /\bsony\b|\bilme\b/]),
  w('sony-fx3', 'Sony FX3', 'mirrorless', 3000, E, 'm', [/\bfx\s?3\b/, /\bsony\b|\bilme\b/]),

  // ---------------------------------------------------------------- Mirrorless: Fujifilm
  w('fuji-xt5', 'Fujifilm X-T5', 'mirrorless', 1400, R, 'm', [/\bx-?t\s?5\b/, FUJI], { hot: true }),
  w('fuji-xt4', 'Fujifilm X-T4', 'mirrorless', 1000, E, 'm', [/\bx-?t\s?4\b/, FUJI], { hot: true }),
  w('fuji-xt3', 'Fujifilm X-T3', 'mirrorless', 650, E, 'm', [/\bx-?t\s?3\b/, FUJI]),
  w('fuji-xt2', 'Fujifilm X-T2', 'mirrorless', 425, E, 'm', [/\bx-?t\s?2\b/, FUJI]),
  w('fuji-xt50', 'Fujifilm X-T50', 'mirrorless', 1200, E, 'm', [/\bx-?t\s?50\b/, FUJI]),
  w('fuji-xt30m2', 'Fujifilm X-T30 II', 'mirrorless', 750, E, 'm', [new RegExp(String.raw`\bx-?t\s?30\s?${MK2}\b`), FUJI]),
  w('fuji-xt30', 'Fujifilm X-T30', 'mirrorless', 575, E, 'm', [/\bx-?t\s?30\b/, FUJI], { none: [new RegExp(String.raw`\bx-?t\s?30\s?${MK2}\b`)] }),
  w('fuji-xt20', 'Fujifilm X-T20', 'mirrorless', 425, E, 'm', [/\bx-?t\s?20\b/, FUJI]),
  w('fuji-xs10', 'Fujifilm X-S10', 'mirrorless', 650, E, 'm', [/\bx-?s\s?10\b/, FUJI]),
  w('fuji-xs20', 'Fujifilm X-S20', 'mirrorless', 1000, E, 'm', [/\bx-?s\s?20\b/, FUJI]),
  w('fuji-xe5', 'Fujifilm X-E5', 'mirrorless', 1450, E, 'm', [/\bx-?e\s?5\b/, FUJI]),
  w('fuji-xe4', 'Fujifilm X-E4', 'mirrorless', 950, E, 'm', [/\bx-?e\s?4\b/, FUJI], { hot: true }),
  w('fuji-xe3', 'Fujifilm X-E3', 'mirrorless', 575, E, 'm', [/\bx-?e\s?3\b/, FUJI]),
  w('fuji-xe2', 'Fujifilm X-E2 / X-E2S', 'mirrorless', 325, E, 'm', [/\bx-?e\s?2s?\b/, FUJI]),
  w('fuji-xpro3', 'Fujifilm X-Pro3', 'mirrorless', 1400, E, 'm', [/\bx-?pro\s?3\b/, FUJI], { hot: true }),
  w('fuji-xpro2', 'Fujifilm X-Pro2', 'mirrorless', 650, E, 'm', [/\bx-?pro\s?2\b/, FUJI]),
  w('fuji-xpro1', 'Fujifilm X-Pro1', 'mirrorless', 325, E, 'm', [/\bx-?pro\s?1\b/, FUJI]),
  w('fuji-xh2s', 'Fujifilm X-H2S', 'mirrorless', 1650, E, 'm', [/\bx-?h\s?2\s?s\b/, FUJI]),
  w('fuji-xh2', 'Fujifilm X-H2', 'mirrorless', 1350, E, 'm', [/\bx-?h\s?2\b/, FUJI]),
  w('fuji-gfx50s2', 'Fujifilm GFX 50S II', 'mirrorless', 2500, E, 'm', [new RegExp(String.raw`\bgfx\s?50\s?s\s?${MK2}\b`)]),
  w('fuji-gfx50r', 'Fujifilm GFX 50R', 'mirrorless', 2000, E, 'm', [/\bgfx\s?50\s?r\b/]),
  w('fuji-gfx100s', 'Fujifilm GFX 100S', 'mirrorless', 3800, E, 'm', [/\bgfx\s?100\s?s\b/], { none: [new RegExp(String.raw`\bgfx\s?100\s?s\s?${MK2}\b`)] }),

  // ---------------------------------------------------------------- Mirrorless: Canon
  w('canon-r6', 'Canon EOS R6', 'mirrorless', 1300, R, 'm', [/\br6\b/, CANON], { hot: true, none: [/\br6\s?(?:ii|iii|mk2|mk3|m2|m3)\b/] }),
  w('canon-r6m2', 'Canon EOS R6 Mark II', 'mirrorless', 1600, R, 'm', [/\br6\s?(?:ii|mk2|m2)\b/, CANON]),
  w('canon-r5', 'Canon EOS R5', 'mirrorless', 2300, E, 'm', [/\br5\b/, CANON], { none: [/\br5\s?(?:ii|mk2|m2|c)\b/] }),
  w('canon-r5m2', 'Canon EOS R5 Mark II', 'mirrorless', 3500, E, 'm', [/\br5\s?(?:ii|mk2|m2)\b/, CANON]),
  w('canon-r8', 'Canon EOS R8', 'mirrorless', 900, R, 'm', [/\br8\b/, CANON]),
  w('canon-r7', 'Canon EOS R7', 'mirrorless', 1100, E, 'm', [/\br7\b/, CANON]),
  w('canon-r10', 'Canon EOS R10', 'mirrorless', 650, E, 'm', [/\br10\b/, CANON]),
  w('canon-r50', 'Canon EOS R50', 'mirrorless', 550, E, 'm', [/\br50\b/, CANON]),
  w('canon-r100', 'Canon EOS R100', 'mirrorless', 375, E, 'm', [/\br100\b/, CANON]),
  w('canon-rp', 'Canon EOS RP', 'mirrorless', 575, E, 'm', [/\brp\b/, CANON]),
  w('canon-r', 'Canon EOS R', 'mirrorless', 950, E, 'm', [/\beos\s?r\b(?!\s?\d)/]),
  w('canon-m50m2', 'Canon EOS M50 Mark II', 'mirrorless', 500, E, 'm', [/\bm50\s?(?:ii|mk2|m2)\b/, CANON]),
  w('canon-m50', 'Canon EOS M50', 'mirrorless', 425, E, 'm', [/\bm50\b/, CANON], { none: [/\bm50\s?(?:ii|mk2|m2)\b/] }),
  w('canon-m6m2', 'Canon EOS M6 Mark II', 'mirrorless', 550, E, 'm', [/\bm6\s?(?:ii|mk2|m2)\b/, CANON]),

  // ---------------------------------------------------------------- Mirrorless: Nikon
  w('nikon-zf', 'Nikon Z f', 'mirrorless', 1650, E, 'm', [/\bz\s?-?f\b/, NIKON], { hot: true }),
  w('nikon-zfc', 'Nikon Z fc', 'mirrorless', 725, E, 'm', [/\bz\s?-?fc\b/, NIKON]),
  w('nikon-z6m2', 'Nikon Z6 II', 'mirrorless', 1100, R, 'm', [new RegExp(String.raw`\bz\s?-?6\s?${MK2}\b`), NIKON], { hot: true }),
  w('nikon-z6m3', 'Nikon Z6 III', 'mirrorless', 1950, E, 'm', [new RegExp(String.raw`\bz\s?-?6\s?${MK3}\b`), NIKON]),
  w('nikon-z6', 'Nikon Z6', 'mirrorless', 750, E, 'm', [/\bz\s?-?6\b/, NIKON], { none: [/\bz\s?-?6\s?(?:ii|iii|mk2|mk3|m2|m3)\b/] }),
  w('nikon-z7m2', 'Nikon Z7 II', 'mirrorless', 1650, E, 'm', [new RegExp(String.raw`\bz\s?-?7\s?${MK2}\b`), NIKON]),
  w('nikon-z7', 'Nikon Z7', 'mirrorless', 1050, E, 'm', [/\bz\s?-?7\b/, NIKON], { none: [new RegExp(String.raw`\bz\s?-?7\s?${MK2}\b`)] }),
  w('nikon-z5m2', 'Nikon Z5 II', 'mirrorless', 1350, E, 'm', [new RegExp(String.raw`\bz\s?-?5\s?${MK2}\b`), NIKON]),
  w('nikon-z5', 'Nikon Z5', 'mirrorless', 775, E, 'm', [/\bz\s?-?5\b/, NIKON], { none: [new RegExp(String.raw`\bz\s?-?5\s?${MK2}\b`)] }),
  w('nikon-z8', 'Nikon Z8', 'mirrorless', 3200, E, 'm', [/\bz\s?-?8\b/, NIKON]),
  w('nikon-z50', 'Nikon Z50', 'mirrorless', 525, E, 'm', [/\bz\s?-?50\b/, NIKON], { none: [new RegExp(String.raw`\bz\s?-?50\s?${MK2}\b`)] }),
  w('nikon-z30', 'Nikon Z30', 'mirrorless', 425, E, 'm', [/\bz\s?-?30\b/, NIKON]),

  // ---------------------------------------------------------------- Mirrorless: Panasonic, OM System, Leica, Pentax
  w('pana-s5m2x', 'Panasonic Lumix S5 IIX', 'mirrorless', 1550, E, 'm', [/\bs5\s?(?:ii|mk2|m2)\s?x\b|\bs5iix\b/, PANA]),
  w('pana-s5m2', 'Panasonic Lumix S5 II', 'mirrorless', 1350, E, 'm', [/\bs5\s?(?:ii|mk2|m2)\b/, PANA], { none: [/\bs5\s?(?:ii|mk2|m2)\s?x\b/] }),
  w('pana-s5', 'Panasonic Lumix S5', 'mirrorless', 875, E, 'm', [/\bs5\b/, PANA], { none: [/\bs5\s?(?:ii|mk2|m2)\b/] }),
  w('pana-s9', 'Panasonic Lumix S9', 'mirrorless', 950, E, 'm', [/\bs9\b/, PANA]),
  w('pana-gh5', 'Panasonic Lumix GH5', 'mirrorless', 500, E, 'm', [/\bgh\s?5\b/], { none: [/\bgh\s?5\s?(?:ii|s|mk2|m2)\b/] }),
  w('pana-gh6', 'Panasonic Lumix GH6', 'mirrorless', 950, E, 'm', [/\bgh\s?6\b/]),
  w('pana-g9m2', 'Panasonic Lumix G9 II', 'mirrorless', 1250, E, 'm', [/\bg9\s?(?:ii|mk2|m2)\b/, PANA]),
  w('om-om1', 'OM System OM-1 (digital)', 'mirrorless', 1250, E, 'm', [/\bom-?1\b/, DIGITAL_WORDS], { none: [new RegExp(String.raw`\bom-?1\s?${MK2}\b`), /\bfilm\b/], q: 'om system om-1 mirrorless' }),
  w('om-om1m2', 'OM System OM-1 Mark II', 'mirrorless', 1800, E, 'm', [new RegExp(String.raw`\bom-?1\s?${MK2}\b`)]),
  w('oly-em10m4', 'Olympus OM-D E-M10 IV', 'mirrorless', 500, E, 'm', [/\be-?m10\s?(?:iv|mk4|m4)\b/]),
  w('oly-em1m3', 'Olympus OM-D E-M1 III', 'mirrorless', 800, E, 'm', [/\be-?m1\s?(?:iii|mk3|m3)\b/]),
  w('oly-em5m3', 'Olympus OM-D E-M5 III', 'mirrorless', 600, E, 'm', [/\be-?m5\s?(?:iii|mk3|m3)\b/]),
  w('leica-m11', 'Leica M11', 'mirrorless', 6500, E, 's', [/\bm-?11\b/, LEICA]),
  w('leica-m10r', 'Leica M10-R', 'mirrorless', 5300, E, 's', [/\bm-?10\s?-?r\b/, LEICA]),
  w('leica-m10p', 'Leica M10-P', 'mirrorless', 4600, E, 's', [/\bm-?10\s?-?p\b/, LEICA]),
  w('leica-m10', 'Leica M10', 'mirrorless', 4000, E, 's', [/\bm-?10\b/, LEICA], { none: [/\bm-?10\s?-?(?:r|p|d|m)\b|\bmonochrom\b/] }),
  w('leica-m240', 'Leica M (Typ 240)', 'mirrorless', 2400, E, 's', [/\btyp\s?240\b|\bm\s?240\b/, LEICA], { q: 'leica m typ 240' }),
  w('leica-m9', 'Leica M9', 'mirrorless', 1900, E, 's', [/\bm-?9\b/, LEICA]),
  w('pentax-k3m3', 'Pentax K-3 III', 'dslr', 1300, E, 'm', [/\bk-?3\s?(?:iii|mk3|m3)\b/, PENTAX]),
  w('pentax-k1m2', 'Pentax K-1 II', 'dslr', 1350, E, 'm', [/\bk-?1\s?(?:ii|mk2|m2)\b/, PENTAX]),

  // ---------------------------------------------------------------- DSLRs (bodies hold value better than expected in 2026)
  w('canon-5d4', 'Canon EOS 5D Mark IV', 'dslr', 1150, E, 'm', [/\b5d\s?(?:iv|mk4|m4)\b/, CANON]),
  w('canon-5d3', 'Canon EOS 5D Mark III', 'dslr', 475, E, 'm', [/\b5d\s?(?:iii|mk3|m3)\b/, CANON]),
  w('canon-6d2', 'Canon EOS 6D Mark II', 'dslr', 650, E, 'm', [/\b6d\s?(?:ii|mk2|m2)\b/, CANON]),
  w('canon-6d', 'Canon EOS 6D', 'dslr', 400, E, 'm', [/\b6d\b/, CANON], { none: [/\b6d\s?(?:ii|mk2|m2)\b/] }),
  w('canon-90d', 'Canon EOS 90D', 'dslr', 725, E, 'm', [/\b90d\b/, CANON]),
  w('canon-80d', 'Canon EOS 80D', 'dslr', 425, E, 'm', [/\b80d\b/, CANON]),
  w('nikon-d850', 'Nikon D850', 'dslr', 1550, E, 'm', [/\bd850\b/, NIKON]),
  w('nikon-d780', 'Nikon D780', 'dslr', 1100, E, 'm', [/\bd780\b/, NIKON]),
  w('nikon-d810', 'Nikon D810', 'dslr', 725, E, 'm', [/\bd810a?\b/, NIKON]),
  w('nikon-d750', 'Nikon D750', 'dslr', 575, E, 'm', [/\bd750\b/, NIKON]),
  w('nikon-d500', 'Nikon D500', 'dslr', 700, E, 'm', [/\bd500\b/, NIKON]),
  w('nikon-d7500', 'Nikon D7500', 'dslr', 500, E, 'm', [/\bd7500\b/, NIKON]),

  // ---------------------------------------------------------------- Lenses: Sony E / FE and third-party E-mount
  w('sony-2470gm2', 'Sony FE 24-70mm f/2.8 GM II', 'lens', 1800, R, 'm', [/\b24-70(?!\d)/, /\bgm\s?(?:ii|mk2|m2)\b|\bgm2\b|\bsel2470gm2\b/]),
  w('sony-2470gm', 'Sony FE 24-70mm f/2.8 GM', 'lens', 1000, R, 'm', [/\b24-70(?!\d)/, F28, /\bgm\b|\bg\s?master\b|\bsel2470gm\b/], { hot: true, none: [/\bgm\s?(?:ii|mk2|m2)\b|\bgm2\b/, NOT_THIRD_PARTY] }),
  w('sony-70200gm2', 'Sony FE 70-200mm f/2.8 GM II', 'lens', 2300, E, 'l', [/\b70-200(?!\d)/, /\bgm\s?(?:ii|mk2|m2)\b|\bgm2\b|\bsel70200gm2\b/]),
  w('sony-70200gm', 'Sony FE 70-200mm f/2.8 GM', 'lens', 1500, E, 'l', [/\b70-200(?!\d)/, F28, /\bgm\b|\bg\s?master\b|\bsel70200gm\b/], { none: [/\bgm\s?(?:ii|mk2|m2)\b|\bgm2\b/, NOT_THIRD_PARTY] }),
  w('sony-1635gm', 'Sony FE 16-35mm f/2.8 GM', 'lens', 1300, E, 'm', [/\b16-35(?!\d)/, F28, /\bgm\b|\bsel1635gm\b/], { none: [/\bgm\s?(?:ii|mk2|m2)\b|\bgm2\b/, NOT_THIRD_PARTY] }),
  w('sony-24105g', 'Sony FE 24-105mm f/4 G', 'lens', 850, E, 'm', [/\b24-105(?!\d)/, SONY_LENS, /\bf4\b/], { none: [NOT_THIRD_PARTY, /\bcanon\b|\bnikon\b|\bfuji/] }),
  w('sony-50gm', 'Sony FE 50mm f/1.2 GM', 'lens', 1650, E, 's', [/\b50\s?mm\b/, SONY_LENS, /\bf1\.2\b/, /\bgm\b/]),
  w('sony-35gm', 'Sony FE 35mm f/1.4 GM', 'lens', 1150, E, 's', [/\b35\s?mm\b/, SONY_LENS, /\bf1\.4\b/, /\bgm\b/]),
  w('sony-85gm', 'Sony FE 85mm f/1.4 GM', 'lens', 1100, E, 's', [/\b85\s?mm\b/, SONY_LENS, /\bf1\.4\b/, /\bgm\b/]),
  w('sony-85f18', 'Sony FE 85mm f/1.8', 'lens', 450, E, 's', [/\b85\s?mm\b/, SONY_LENS, /\bf1\.8\b/], { none: [NOT_THIRD_PARTY, /\bcanon\b|\bnikon\b|\bfuji/] }),
  w('sony-35f18', 'Sony FE 35mm f/1.8', 'lens', 500, E, 's', [/\b35\s?mm\b/, /\bfe\b|\bsel35f18f\b/, /\bf1\.8\b/], { none: [NOT_THIRD_PARTY] }),
  w('sony-100400gm', 'Sony FE 100-400mm GM', 'lens', 1900, E, 'l', [/\b100-400(?!\d)/, SONY_LENS, /\bgm\b/]),
  w('sony-200600g', 'Sony FE 200-600mm G', 'lens', 1450, E, 'l', [/\b200-600(?!\d)/, SONY_LENS], { none: [NOT_THIRD_PARTY] }),
  w('tamron-2875g2', 'Tamron 28-75mm f/2.8 G2 (E-mount)', 'lens', 650, E, 's', [/\b28-75(?!\d)/, /\btamron\b/, /\bg2\b|\bii\b|\bmk2\b|\bvxd\b|\ba063\b/]),
  w('tamron-2875', 'Tamron 28-75mm f/2.8 Di III RXD (E-mount)', 'lens', 450, E, 's', [/\b28-75(?!\d)/, /\btamron\b/, /\brxd\b|\bdi\s?iii\b|\ba036\b|\be-?mount\b|\bsony\b/], { none: [/\bg2\b|\bii\b|\bmk2\b|\bvxd\b|\ba063\b/] }),
  w('tamron-70180', 'Tamron 70-180mm f/2.8', 'lens', 800, E, 'm', [/\b70-180(?!\d)/, /\btamron\b/]),
  w('tamron-1728', 'Tamron 17-28mm f/2.8', 'lens', 550, E, 's', [/\b17-28(?!\d)/, /\btamron\b/]),
  w('sigma-2470dgdn2', 'Sigma 24-70mm f/2.8 DG DN II Art', 'lens', 1050, E, 'm', [/\b24-70(?!\d)/, /\bsigma\b/, /\bdg\s?dn\b/, /\bii\b|\bmk2\b/]),
  w('sigma-2470dgdn', 'Sigma 24-70mm f/2.8 DG DN Art', 'lens', 800, E, 'm', [/\b24-70(?!\d)/, /\bsigma\b/, /\bdg\s?dn\b/], { none: [/\bii\b|\bmk2\b/] }),
  w('sigma-1850', 'Sigma 18-50mm f/2.8 DC DN', 'lens', 450, E, 's', [/\b18-50(?!\d)/, /\bsigma\b/, /\bdc\s?dn\b/]),
  w('sigma-35dgdn', 'Sigma 35mm f/1.4 DG DN Art', 'lens', 650, E, 's', [/\b35\s?mm\b/, /\bsigma\b/, /\bf1\.4\b/, /\bdg\s?dn\b/]),
  w('sigma-85dgdn', 'Sigma 85mm f/1.4 DG DN Art', 'lens', 850, E, 's', [/\b85\s?mm\b/, /\bsigma\b/, /\bf1\.4\b/, /\bdg\s?dn\b/]),
  w('sigma-56', 'Sigma 56mm f/1.4 DC DN', 'lens', 350, E, 's', [/\b56\s?mm\b/, /\bsigma\b/, /\bf1\.4\b/]),

  // ---------------------------------------------------------------- Lenses: Canon EF / RF
  w('canon-ef70200-3', 'Canon EF 70-200mm f/2.8L IS III', 'lens', 1450, E, 'l', [/\b70-200(?!\d)/, /\bef\b|\bcanon\b/, F28, /\bis\s?(?:iii|mk3)\b|\bmk3\b|\biii\s?usm\b/], { none: [/\brf\b/, NOT_THIRD_PARTY] }),
  w('canon-ef70200-2', 'Canon EF 70-200mm f/2.8L IS II', 'lens', 1050, R, 'l', [/\b70-200(?!\d)/, /\bef\b|\bcanon\b/, F28, /\bis\s?(?:ii|mk2)\b|\bmk2\b|\bii\s?usm\b/], { hot: true, none: [/\biii\b|\bmk3\b/, /\brf\b/, /\bnon-?\s?is\b/, NOT_THIRD_PARTY, /\bnikon\b|\bsony\b/] }),
  w('canon-ef70200-f4', 'Canon EF 70-200mm f/4L IS', 'lens', 575, E, 'm', [/\b70-200(?!\d)/, /\bef\b|\bcanon\b/, /\bf4l?\b/, /\bis\b/], { none: [/\bf2\.8/, /\brf\b/, /\bnon-?\s?is\b/, NOT_THIRD_PARTY] }),
  w('canon-ef2470-2', 'Canon EF 24-70mm f/2.8L II', 'lens', 1000, E, 'm', [/\b24-70(?!\d)/, /\bef\b|\bcanon\b/, F28, /\bii\b|\bmk2\b/], { hot: true, none: [/\brf\b/, NOT_THIRD_PARTY, /\bnikon\b|\bsony\b/] }),
  w('canon-ef2470', 'Canon EF 24-70mm f/2.8L (I)', 'lens', 500, E, 'm', [/\b24-70(?!\d)/, /\bef\b|\bcanon\b/, F28], { none: [/\bii\b|\bmk2\b/, /\brf\b/, NOT_THIRD_PARTY, /\bnikon\b|\bsony\b/] }),
  w('canon-ef24105-2', 'Canon EF 24-105mm f/4L IS II', 'lens', 650, E, 'm', [/\b24-105(?!\d)/, /\bef\b|\bcanon\b/, /\bf4l?\b/, /\bii\b|\bmk2\b/], { none: [/\brf\b/, /\bstm\b/] }),
  w('canon-ef1635-3', 'Canon EF 16-35mm f/2.8L III', 'lens', 1200, E, 'm', [/\b16-35(?!\d)/, /\bef\b|\bcanon\b/, F28, /\biii\b|\bmk3\b/], { none: [/\brf\b/] }),
  w('canon-ef1635-f4', 'Canon EF 16-35mm f/4L IS', 'lens', 650, E, 'm', [/\b16-35(?!\d)/, /\bef\b|\bcanon\b/, /\bf4l?\b/, /\bis\b/], { none: [/\brf\b/, NOT_THIRD_PARTY] }),
  w('canon-ef100macro', 'Canon EF 100mm f/2.8L Macro IS', 'lens', 650, E, 's', [/\b100\s?mm\b/, /\bef\b|\bcanon\b/, /\bf2\.8l\b|\bl\s?(?:macro\s?)?is\b/, /\bmacro\b/], { none: [/\brf\b/] }),
  w('canon-ef85-12', 'Canon EF 85mm f/1.2L II', 'lens', 1100, E, 's', [/\b85\s?mm\b/, /\bef\b|\bcanon\b/, /\bf1\.2l?\b/, /\bii\b|\bmk2\b/], { none: [/\brf\b/, NOT_THIRD_PARTY] }),
  w('canon-ef35-14l2', 'Canon EF 35mm f/1.4L II', 'lens', 1300, E, 's', [/\b35\s?mm\b/, /\bef\b|\bcanon\b/, /\bf1\.4l?\b/, /\bii\b|\bmk2\b/], { none: [/\brf\b/, NOT_THIRD_PARTY] }),
  w('canon-ef100400-2', 'Canon EF 100-400mm f/4.5-5.6L IS II', 'lens', 1300, E, 'l', [/\b100-400(?!\d)/, /\bef\b|\bcanon\b/, /\bii\b|\bmk2\b/], { none: [/\brf\b/, NOT_THIRD_PARTY] }),
  w('canon-rf2470', 'Canon RF 24-70mm f/2.8L IS', 'lens', 1700, E, 'm', [/\b24-70(?!\d)/, /\brf\b/, F28]),
  w('canon-rf70200', 'Canon RF 70-200mm f/2.8L IS', 'lens', 2000, E, 'm', [/\b70-200(?!\d)/, /\brf\b/, F28]),
  w('canon-rf1535', 'Canon RF 15-35mm f/2.8L IS', 'lens', 1600, E, 'm', [/\b15-35(?!\d)/, /\brf\b/, F28]),
  w('canon-rf24105l', 'Canon RF 24-105mm f/4L IS', 'lens', 800, E, 'm', [/\b24-105(?!\d)/, /\brf\b/, /\bf4l?\b/], { none: [/\bstm\b|\b4-7\.1\b|\bf4-7\.1\b/] }),
  w('canon-rf50-12', 'Canon RF 50mm f/1.2L', 'lens', 1600, E, 's', [/\b50\s?mm\b/, /\brf\b/, /\bf1\.2l?\b/]),
  w('canon-rf85-12', 'Canon RF 85mm f/1.2L', 'lens', 2000, E, 's', [/\b85\s?mm\b/, /\brf\b/, /\bf1\.2l?\b/]),
  w('canon-rf100500', 'Canon RF 100-500mm L', 'lens', 2300, E, 'l', [/\b100-500(?!\d)/, /\brf\b/]),
  w('canon-rf100macro', 'Canon RF 100mm f/2.8L Macro', 'lens', 1000, E, 's', [/\b100\s?mm\b/, /\brf\b/, F28, /\bmacro\b/]),

  // ---------------------------------------------------------------- Lenses: Nikon Z / F
  w('nikon-z2470s', 'Nikon Z 24-70mm f/2.8 S', 'lens', 1500, E, 'm', [/\b24-70(?!\d)/, /\bz\b|\bnikkor\s?z\b/, F28, NIKON]),
  w('nikon-z2470f4', 'Nikon Z 24-70mm f/4 S', 'lens', 450, E, 'm', [/\b24-70(?!\d)/, /\bz\b/, /\bf4\b/, NIKON]),
  w('nikon-z70200', 'Nikon Z 70-200mm f/2.8 S', 'lens', 1900, E, 'l', [/\b70-200(?!\d)/, /\bz\b/, F28, NIKON]),
  w('nikon-z1424', 'Nikon Z 14-24mm f/2.8 S', 'lens', 1800, E, 'm', [/\b14-24(?!\d)/, /\bz\b/, F28, NIKON]),
  w('nikon-z24120', 'Nikon Z 24-120mm f/4 S', 'lens', 800, E, 'm', [/\b24-120(?!\d)/, /\bz\b/, /\bf4\b/, NIKON]),
  w('nikon-z50s18', 'Nikon Z 50mm f/1.8 S', 'lens', 450, E, 's', [/\b50\s?mm\b/, /\bz\b/, /\bf1\.8\b/, NIKON]),
  w('nikon-z85s18', 'Nikon Z 85mm f/1.8 S', 'lens', 600, E, 's', [/\b85\s?mm\b/, /\bz\b/, /\bf1\.8\b/, NIKON]),
  w('nikon-f2470e', 'Nikon AF-S 24-70mm f/2.8E VR', 'lens', 1100, E, 'm', [/\b24-70(?!\d)/, NIKON, F28, /\bvr\b|\bf2\.8e\b/], { none: [/\bz\b/] }),
  w('nikon-f2470g', 'Nikon AF-S 24-70mm f/2.8G', 'lens', 650, E, 'm', [/\b24-70(?!\d)/, NIKON, F28], { none: [/\bvr\b|\bf2\.8e\b/, /\bz\b/, NOT_THIRD_PARTY] }),
  w('nikon-f70200fl', 'Nikon AF-S 70-200mm f/2.8E FL', 'lens', 1500, E, 'l', [/\b70-200(?!\d)/, NIKON, F28, /\bfl\b/], { none: [/\bz\b/] }),
  w('nikon-f70200vr2', 'Nikon AF-S 70-200mm f/2.8G VR II', 'lens', 900, E, 'l', [/\b70-200(?!\d)/, NIKON, F28, /\bvr\s?(?:ii|2)\b|\bvrii\b/], { none: [/\bz\b/, /\bfl\b/] }),
  w('nikon-f1424', 'Nikon AF-S 14-24mm f/2.8G', 'lens', 750, E, 'm', [/\b14-24(?!\d)/, NIKON, F28], { none: [/\bz\b/] }),
  w('nikon-f85-14g', 'Nikon AF-S 85mm f/1.4G', 'lens', 800, E, 's', [/\b85\s?mm\b/, NIKON, /\bf1\.4g?\b/, /\baf-?s\b|\bf1\.4g\b/], { none: [/\bz\b/] }),
  w('nikon-f200500', 'Nikon AF-S 200-500mm f/5.6E', 'lens', 900, E, 'l', [/\b200-500(?!\d)/, NIKON]),

  // ---------------------------------------------------------------- Lenses: Fujifilm XF
  w('fuji-xf56-12', 'Fujifilm XF 56mm f/1.2 R', 'lens', 600, E, 's', [/\b56\s?mm\b/, /\bxf\b|\bfuji(?:film|non)?\b/, /\bf1\.2\b/], { hot: true, none: [NOT_THIRD_PARTY] }),
  w('fuji-xf23-14wr', 'Fujifilm XF 23mm f/1.4 R LM WR', 'lens', 800, E, 's', [/\b23\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/, /\blm\b|\bwr\b/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf23-14', 'Fujifilm XF 23mm f/1.4 R', 'lens', 550, E, 's', [/\b23\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/], { none: [/\blm\b|\bwr\b/, NOT_THIRD_PARTY] }),
  w('fuji-xf33-14', 'Fujifilm XF 33mm f/1.4 R LM WR', 'lens', 650, E, 's', [/\b33\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf16-55-2', 'Fujifilm XF 16-55mm f/2.8 II', 'lens', 1100, E, 'm', [/\b16-55(?!\d)/, /\bxf\b|\bfuji/, /\bii\b|\bmk2\b/]),
  w('fuji-xf16-55', 'Fujifilm XF 16-55mm f/2.8', 'lens', 750, E, 'm', [/\b16-55(?!\d)/, /\bxf\b|\bfuji/, F28], { none: [/\bii\b|\bmk2\b/, NOT_THIRD_PARTY] }),
  w('fuji-xf50140', 'Fujifilm XF 50-140mm f/2.8', 'lens', 1000, E, 'l', [/\b50-140(?!\d)/, /\bxf\b|\bfuji/]),
  w('fuji-xf1855', 'Fujifilm XF 18-55mm f/2.8-4 (kit)', 'lens', 350, E, 's', [/\b18-55(?!\d)/, /\bxf\b|\bfuji/], { none: [/\bxc\b/, NOT_THIRD_PARTY, /\bcanon\b|\bnikon\b|\bsony\b/] }),
  w('fuji-xf1680', 'Fujifilm XF 16-80mm f/4', 'lens', 500, E, 's', [/\b16-80(?!\d)/, /\bxf\b|\bfuji/]),
  w('fuji-xf18-14', 'Fujifilm XF 18mm f/1.4', 'lens', 700, E, 's', [/\b18\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf16-14', 'Fujifilm XF 16mm f/1.4', 'lens', 650, E, 's', [/\b16\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf35-14', 'Fujifilm XF 35mm f/1.4', 'lens', 400, E, 's', [/\b35\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.4\b/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf35-2', 'Fujifilm XF 35mm f/2', 'lens', 300, E, 's', [/\b35\s?mm\b/, /\bxf\b|\bfuji/, /\bf2(?![.\d])/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf23-2', 'Fujifilm XF 23mm f/2', 'lens', 320, E, 's', [/\b23\s?mm\b/, /\bxf\b|\bfuji/, /\bf2(?![.\d])/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf90', 'Fujifilm XF 90mm f/2', 'lens', 650, E, 's', [/\b90\s?mm\b/, /\bxf\b|\bfuji/, /\bf2(?![.\d])/], { none: [NOT_THIRD_PARTY] }),
  w('fuji-xf1024', 'Fujifilm XF 10-24mm f/4', 'lens', 600, E, 's', [/\b10-24(?!\d)/, /\bxf\b|\bfuji/]),
  w('fuji-xf816', 'Fujifilm XF 8-16mm f/2.8', 'lens', 1300, E, 'm', [/\b8-16(?!\d)/, /\bxf\b|\bfuji/]),
  w('fuji-xf100400', 'Fujifilm XF 100-400mm', 'lens', 1200, E, 'l', [/\b100-400(?!\d)/, /\bxf\b|\bfuji/]),
  w('fuji-xf50-10', 'Fujifilm XF 50mm f/1.0', 'lens', 1100, E, 's', [/\b50\s?mm\b/, /\bxf\b|\bfuji/, /\bf1\.0\b|\bf1(?![.\d])/]),

  // ---------------------------------------------------------------- Lenses: Leica M, Contax G, medium format, vintage manual
  w('leica-35lux', 'Leica Summilux-M 35mm f/1.4 ASPH', 'lens', 3800, E, 's', [/\bsummilux\b/, /\b35(?!\d)/, /\basph/]),
  w('leica-35cron', 'Leica Summicron-M 35mm f/2 ASPH', 'lens', 2500, E, 's', [/\bsummicron\b/, /\b35(?!\d)/, /\basph/]),
  w('leica-50lux', 'Leica Summilux-M 50mm f/1.4 ASPH', 'lens', 3300, E, 's', [/\bsummilux\b/, /\b50(?!\d)/, /\basph/]),
  w('leica-50cron', 'Leica Summicron-M 50mm f/2', 'lens', 1600, E, 's', [/\bsummicron\b/, /\b50(?!\d)/], { none: [/\bcollaps/, /\bleica\s?r\b|\br\s?mount\b|\b3-?cam\b/] }),
  w('leica-28elmarit', 'Leica Elmarit-M 28mm f/2.8 ASPH', 'lens', 1700, E, 's', [/\belmarit\b/, /\b28(?!\d)/, /\basph/]),
  w('contax-g45', 'Contax G Planar 45mm f/2', 'vlens', 375, E, 's', [/\b45\s?mm\b/, /\bcontax\b|\bg\s?planar\b/, /\bf2(?![.\d])|\bplanar\b/]),
  w('contax-g28', 'Contax G Biogon 28mm f/2.8', 'vlens', 425, E, 's', [/\b28\s?mm\b/, /\bcontax\b/, /\bbiogon\b|\bcontax\s+g\b/]),
  w('contax-g35', 'Contax G Planar 35mm f/2', 'vlens', 750, E, 's', [/\b35\s?mm\b/, /\bcontax\b/, /\bplanar\b|\bcontax\s+g\b/, /\bf2(?![.\d])/]),
  w('contax-g90', 'Contax G Sonnar 90mm f/2.8', 'vlens', 325, E, 's', [/\b90\s?mm\b/, /\bcontax\b/, /\bsonnar\b|\bcontax\s+g\b/]),
  w('contax-zeiss-85', 'Contax Zeiss Planar 85mm f/1.4 (C/Y)', 'vlens', 575, E, 's', [/\b85\s?mm\b/, /\bcontax\b|\bc\/y\b|\byashica\b/, /\bplanar\b/, /\bf1\.4\b/]),
  w('contax-zeiss-50', 'Contax Zeiss Planar 50mm f/1.4 (C/Y)', 'vlens', 250, E, 's', [/\b50\s?mm\b/, /\bcontax\b|\bc\/y\b|\byashica\b/, /\bplanar\b/, /\bf1\.4\b/]),
  w('canon-fd55-12', 'Canon FD 55mm f/1.2', 'vlens', 275, E, 's', [/\b55\s?mm\b/, /\bfd\b|\bcanon\b/, /\bf1\.2\b/]),
  w('canon-fd85-12l', 'Canon FD 85mm f/1.2L', 'vlens', 1000, E, 's', [/\b85\s?mm\b/, /\bfd\b/, /\bf1\.2l?\b/]),
  w('minolta-58-12', 'Minolta Rokkor 58mm f/1.2', 'vlens', 375, E, 's', [/\b58\s?mm\b/, /\bminolta\b|\brokkor\b/, /\bf1\.2\b/]),
  w('takumar-50-14', 'Takumar 50mm f/1.4', 'vlens', 110, E, 's', [/\b50\s?mm\b/, /\btakumar\b/, /\bf1\.4\b/]),
  w('nikon-105-25', 'Nikon Nikkor 105mm f/2.5 AI/AI-S', 'vlens', 175, E, 's', [/\b105\s?mm\b/, NIKON, /\bf2\.5\b/], { q: 'nikon nikkor 105mm 2.5' }),
  w('mamiya7-43', 'Mamiya 7 N 43mm f/4.5', 'vlens', 1400, E, 's', [/\b43\s?mm\b/, /\bmamiya\b/], { none: [/\bsekor\b|\brz\b|\brb\b|\b645\b/] }),
  w('mamiya7-65', 'Mamiya 7 N 65mm f/4', 'vlens', 800, E, 's', [/\b65\s?mm\b/, /\bmamiya\b/, /\bf4\b/], { none: [/\bsekor\b|\brz\b|\brb\b|\b645\b/] }),
  w('mamiya7-80', 'Mamiya 7 N 80mm f/4', 'vlens', 650, E, 's', [/\b80\s?mm\b/, /\bmamiya\b/, /\bf4\b/], { none: [/\bsekor\b|\brz\b|\brb\b|\b645\b/] }),
  w('mamiya-rb-lens', 'Mamiya Sekor C 90mm/127mm (RB67)', 'vlens', 150, E, 'm', [/\b(?:90|127)\s?mm\b/, /\bmamiya\b|\bsekor\b/, /\brb\s?-?67\b|\bsekor\s?c\b/], { q: 'mamiya sekor c rb67' }),
  w('hassy-cf80', 'Hasselblad Zeiss Planar 80mm f/2.8 (C/CF)', 'vlens', 450, E, 's', [/\b80\s?mm\b/, /\bhasselblad\b|\bzeiss\b/, F28, /\bplanar\b|\bcf\b|\bcfe\b|\bcb\b|\bhasselblad\b/], { none: [/\bmamiya\b|\bpentax\b|\bbronica\b|\brollei/] }),
  w('hassy-a12', 'Hasselblad A12 film back', 'part', 200, E, 's', [/\ba-?12\b/, /\bhasselblad\b/]),
  w('pentax67-105', 'Pentax 67 105mm f/2.4', 'vlens', 350, E, 'm', [/\b105\s?mm\b/, PENTAX, /\bf2\.4\b/]),

  // ---------------------------------------------------------------- Film point-and-shoots (the NYC sweet spot)
  w('contax-t2', 'Contax T2', 'film-compact', 1500, R, 's', [/\bcontax\s+t-?2\b/], { hot: true }),
  w('contax-t3', 'Contax T3', 'film-compact', 1800, E, 's', [/\bcontax\s+t-?3\b/], { hot: true }),
  w('contax-t', 'Contax T (original)', 'film-compact', 700, E, 's', [/\bcontax\s+t\b(?!\s?-?(?:2|3|vs)\b)/], { q: 'contax t rangefinder' }),
  w('contax-tvs3', 'Contax TVS III', 'film-compact', 950, E, 's', [/\bcontax\s+tvs\s?(?:iii|3)\b/]),
  w('contax-tvs2', 'Contax TVS II', 'film-compact', 425, E, 's', [/\bcontax\s+tvs\s?(?:ii|2)\b/]),
  w('oly-mju2', 'Olympus mju-II / Stylus Epic', 'film-compact', 400, R, 's', [/\b(?:mju|mu)\s?-?\s?(?:ii|2)\b|\bstylus\s+epic\b/], { hot: true, none: [/\bzoom\b/], q: 'olympus mju ii' }),
  w('oly-mju1', 'Olympus mju-I / Infinity Stylus', 'film-compact', 175, E, 's', [/\b(?:mju|mu)\s?-?\s?(?:i|1)\b|\binfinity\s+stylus\b|\bolympus\s+stylus\b(?!\s?(?:epic|zoom|1\b|tough|\d{3}|verve|sh|sp|sz|xz|tg))/], { none: [/\bzoom\b/, DIGITAL_WORDS], q: 'olympus mju' }),
  w('oly-xa', 'Olympus XA', 'film-compact', 225, E, 's', [/\bolympus\s+xa\b(?!\s?-?\d)/]),
  w('oly-xa2', 'Olympus XA2', 'film-compact', 150, E, 's', [/\bolympus\s+xa\s?-?2\b/]),
  w('oly-xa4', 'Olympus XA4', 'film-compact', 250, E, 's', [/\bolympus\s+xa\s?-?4\b/]),
  w('oly-trip35', 'Olympus Trip 35', 'film-compact', 75, R, 's', [/\btrip\s?35\b/, OLY]),
  w('yashica-t5', 'Yashica T5 / Kyocera T Proof', 'film-compact', 525, E, 's', [/\byashica\s+t-?5\b|\bkyocera\s+t\s?proof\b|\bt4\s?super\s?d\b/]),
  w('yashica-t4', 'Yashica T4 / Kyocera Slim T', 'film-compact', 500, R, 's', [/\byashica\s+t-?4\b|\bkyocera\s+slim\s?t\b|\bt4\s?super\b/], { hot: true, none: [/\bzoom\b/, /\bt4\s?super\s?d\b/] }),
  w('yashica-t3', 'Yashica T3', 'film-compact', 300, E, 's', [/\byashica\s+t-?3\b|\bkyocera\s+t\s?scope\b/]),
  w('yashica-t2', 'Yashica T2', 'film-compact', 225, E, 's', [/\byashica\s+t-?2\b/]),
  w('yashica-electro35', 'Yashica Electro 35', 'film-rangefinder', 110, E, 's', [/\belectro\s?35\b/]),
  w('nikon-28ti', 'Nikon 28Ti', 'film-compact', 1000, E, 's', [/\b28\s?ti\b/, NIKON]),
  w('nikon-35ti', 'Nikon 35Ti', 'film-compact', 750, E, 's', [/\b35\s?ti\b/, NIKON]),
  w('nikon-l35af', 'Nikon L35AF', 'film-compact', 140, E, 's', [/\bl35\s?af\b|\bpikaichi\b/]),
  w('ricoh-gr1v', 'Ricoh GR1v', 'film-compact', 1100, E, 's', [/\bgr\s?-?1\s?v\b/], { hot: true }),
  w('ricoh-gr1s', 'Ricoh GR1s', 'film-compact', 700, R, 's', [/\bgr\s?-?1\s?s\b/]),
  w('ricoh-gr1', 'Ricoh GR1', 'film-compact', 650, E, 's', [/\bgr\s?-?1\b(?!\s[vs]\b)/, RICOH]),
  w('ricoh-gr21', 'Ricoh GR21', 'film-compact', 1500, E, 's', [/\bgr\s?-?21\b/, RICOH]),
  w('ricoh-gr10', 'Ricoh GR10', 'film-compact', 375, E, 's', [/\bgr\s?-?10\b/, RICOH]),
  w('konica-bigmini', 'Konica Big Mini', 'film-compact', 170, R, 's', [/\bbig\s?mini\b/]),
  w('konica-hexar-af', 'Konica Hexar AF', 'film-compact', 750, E, 's', [/\bhexar\s?af\b/]),
  w('konica-hexar-rf', 'Konica Hexar RF', 'film-rangefinder', 950, E, 's', [/\bhexar\s?rf\b/]),
  w('minolta-tc1', 'Minolta TC-1', 'film-compact', 1050, E, 's', [/\btc-?1\b/, /\bminolta\b/]),
  w('fuji-klasse', 'Fujifilm Klasse / Klasse S / W', 'film-compact', 850, E, 's', [/\bklasse\b/, /\bfuji(?:film)?\b/]),
  w('fuji-natura', 'Fujifilm Natura Classica / Black', 'film-compact', 550, E, 's', [/\bnatura\s?(?:classica|black)\b/]),
  w('leica-minilux', 'Leica Minilux', 'film-compact', 500, E, 's', [/\bminilux\b/], { none: [/\bzoom\b/, DIGITAL_WORDS] }),
  w('leica-cm', 'Leica CM', 'film-compact', 1600, E, 's', [/\bleica\s+cm\b/], { none: [/\bzoom\b/] }),
  w('rollei-35', 'Rollei 35 / 35S / 35SE', 'film-compact', 325, E, 's', [/\brollei\s?35\b/], { none: [/\bled\b|\bb35\b|\bxf\s?35\b|\bc35\b/] }),
  w('canonet-ql17', 'Canon Canonet QL17 GIII', 'film-rangefinder', 150, E, 's', [/\bql\s?-?17\b/, /\bcanonet\b|\bcanon\b/]),
  w('pentax-espio-mini', 'Pentax Espio Mini / UC-1', 'film-compact', 175, E, 's', [/\bespio\s?mini\b|\buc-?1\b/, PENTAX]),
  w('oly-pen-ee', 'Olympus Pen EE (half-frame)', 'film-compact', 90, E, 's', [/\bpen\s?ee-?[23s]?\b/, OLY]),
  w('oly-pen-f', 'Olympus Pen F / FT (half-frame SLR)', 'film-slr', 375, E, 's', [/\bpen[\s-]?ft?\b/, OLY], { none: [DIGITAL_WORDS] }),

  // ---------------------------------------------------------------- Film SLRs & rangefinders
  w('canon-ae1p', 'Canon AE-1 Program', 'film-slr', 200, E, 'm', [/\bae-?1\s?p(?:rogram)?\b/], { hot: true }),
  w('canon-ae1', 'Canon AE-1', 'film-slr', 150, R, 'm', [/\bae-?1\b(?!\s?p)/, /\bcanon\b/]),
  w('canon-a1', 'Canon A-1', 'film-slr', 200, E, 'm', [/\bcanon\s+a-?1\b/]),
  w('canon-f1', 'Canon F-1 / New F-1', 'film-slr', 350, E, 'm', [/\bcanon\s+(?:new\s+)?f-?1n?\b/]),
  w('canon-eos1v', 'Canon EOS-1V', 'film-slr', 550, E, 'm', [/\beos\s?-?1\s?v\b/]),
  w('nikon-fm2', 'Nikon FM2 / FM2n', 'film-slr', 350, E, 'm', [/\bfm-?2n?\b/, NIKON], { hot: true }),
  w('nikon-fm3a', 'Nikon FM3A', 'film-slr', 850, E, 'm', [/\bfm-?3a\b/]),
  w('nikon-fm', 'Nikon FM', 'film-slr', 160, E, 'm', [/\bnikon\s+fm\b(?!\s?-?\d)/]),
  w('nikon-fe2', 'Nikon FE2', 'film-slr', 300, E, 'm', [/\bfe-?2\b/, NIKON]),
  w('nikon-fe', 'Nikon FE', 'film-slr', 140, E, 'm', [/\bnikon\s+fe\b(?!\s?-?\d)/]),
  w('nikon-f3', 'Nikon F3 / F3HP', 'film-slr', 275, E, 'm', [/\bnikon\s+f-?3(?:\s?(?:hp|t|p))?\b/]),
  w('nikon-f2', 'Nikon F2', 'film-slr', 325, E, 'm', [/\bnikon\s+f-?2(?:\s?(?:as|a|s|sb|photomic))?\b/]),
  w('nikon-f100', 'Nikon F100', 'film-slr', 250, E, 'm', [/\bnikon\s+f-?100\b/]),
  w('nikon-f6', 'Nikon F6', 'film-slr', 1500, E, 'm', [/\bnikon\s+f-?6\b/]),
  w('nikonos-v', 'Nikonos V', 'film-slr', 250, E, 'm', [/\bnikonos\s?(?:v|5)\b/]),
  w('pentax-k1000', 'Pentax K1000', 'film-slr', 150, R, 'm', [/\bk-?1000\b/, PENTAX], { hot: true }),
  w('pentax-mx', 'Pentax MX', 'film-slr', 200, E, 'm', [/\bpentax\s+mx\b/]),
  w('pentax-lx', 'Pentax LX', 'film-slr', 425, E, 'm', [/\bpentax\s+lx\b/]),
  w('pentax-mesuper', 'Pentax ME Super', 'film-slr', 130, E, 'm', [/\bme\s?super\b/, PENTAX]),
  w('pentax-spotmatic', 'Pentax Spotmatic', 'film-slr', 110, E, 'm', [/\bspotmatic\b/]),
  w('oly-om1', 'Olympus OM-1 (film)', 'film-slr', 160, R, 'm', [/\bom-?1n?\b/, OLY], { none: [DIGITAL_WORDS, new RegExp(String.raw`\bom-?1\s?${MK2}\b`)], q: 'olympus om-1 film camera' }),
  w('oly-om2', 'Olympus OM-2 (film)', 'film-slr', 140, E, 'm', [/\bom-?2n?\b|\bom-?2\s?sp\b/, OLY], { none: [DIGITAL_WORDS] }),
  w('oly-om4ti', 'Olympus OM-4Ti', 'film-slr', 325, E, 'm', [/\bom-?4\s?ti?\b/, OLY]),
  w('minolta-x700', 'Minolta X-700', 'film-slr', 140, E, 'm', [/\bx-?700\b/, /\bminolta\b/]),
  w('minolta-xd', 'Minolta XD / XD-11', 'film-slr', 170, E, 'm', [/\bminolta\s+xd(?:-?(?:11|7|5))?\b/]),
  w('leica-m6', 'Leica M6', 'film-rangefinder', 3300, R, 's', [/\bleica\s+m-?6\b/], { hot: true }),
  w('leica-m7', 'Leica M7', 'film-rangefinder', 3400, E, 's', [/\bleica\s+m-?7\b/]),
  w('leica-mp', 'Leica MP (film)', 'film-rangefinder', 4000, E, 's', [/\bleica\s+mp\b/]),
  w('leica-m4', 'Leica M4', 'film-rangefinder', 1900, E, 's', [/\bleica\s+m-?4\b(?!\s?-?(?:p|2)\b)/]),
  w('leica-m4p', 'Leica M4-P', 'film-rangefinder', 1200, E, 's', [/\bleica\s+m-?4\s?-?p\b/]),
  w('leica-m3', 'Leica M3', 'film-rangefinder', 1600, E, 's', [/\bleica\s+m-?3\b/]),
  w('leica-m2', 'Leica M2', 'film-rangefinder', 1500, E, 's', [/\bleica\s+m-?2\b/]),
  w('leica-m5', 'Leica M5', 'film-rangefinder', 1100, E, 's', [/\bleica\s+m-?5\b/]),
  w('leica-cl', 'Leica CL (film)', 'film-rangefinder', 650, E, 's', [/\bleica\s+cl\b/], { none: [DIGITAL_WORDS, /\btyp\s?7323\b|\baps-?c\b/] }),
  w('minolta-cle', 'Minolta CLE', 'film-rangefinder', 750, E, 's', [/\bminolta\s+cle\b/]),
  w('contax-g2', 'Contax G2 (body)', 'film-rangefinder', 1300, E, 's', [/\bcontax\s+g-?2\b/], { hot: true, q: 'contax g2' }),
  w('contax-g1', 'Contax G1 (body)', 'film-rangefinder', 500, E, 's', [/\bcontax\s+g-?1\b/], { q: 'contax g1' }),
  w('hasselblad-xpan', 'Hasselblad XPan / XPan II', 'film-rangefinder', 3800, E, 's', [/\bxpan\b/]),
  w('fuji-tx', 'Fujifilm TX-1 / TX-2', 'film-rangefinder', 3300, E, 's', [/\btx-?[12]\b/, /\bfuji(?:film)?\b/]),

  // ---------------------------------------------------------------- Medium format (ship insured; better bought and sold locally)
  w('mamiya7-2', 'Mamiya 7 II (body)', 'medium-format', 2700, E, 'l', [/\bmamiya\s+7\s?(?:ii|mk2|2)\b/], { hot: true, q: 'mamiya 7 ii' }),
  w('mamiya7', 'Mamiya 7 (body)', 'medium-format', 2200, E, 'l', [/\bmamiya\s+7\b(?!\s?(?:ii|mk2|2)\b)/], { mount: true, q: 'mamiya 7 rangefinder' }),
  w('mamiya-rz67', 'Mamiya RZ67 (body)', 'medium-format', 700, E, 'l', [/\brz\s?-?67\b/], { mount: true }),
  w('mamiya-rb67', 'Mamiya RB67 (body)', 'medium-format', 300, E, 'l', [/\brb\s?-?67\b/], { mount: true }),
  w('mamiya-c330', 'Mamiya C330', 'medium-format', 400, E, 'l', [/\bc-?330\b/, /\bmamiya\b/]),
  w('pentax-67-2', 'Pentax 67II (body)', 'medium-format', 1500, E, 'l', [/\bpentax\s+67\s?(?:ii|mk2|2)\b/]),
  w('pentax-67', 'Pentax 67 / 6x7 (body)', 'medium-format', 700, E, 'l', [/\bpentax\s+(?:67|6x7)\b(?!\s?(?:ii|mk2|2)\b)/], { hot: true, mount: true, q: 'pentax 67 camera' }),
  w('pentax-645n', 'Pentax 645N', 'medium-format', 575, E, 'l', [/\bpentax\s+645\s?n\b/]),
  w('hassy-503cw', 'Hasselblad 503CW (body)', 'medium-format', 1100, E, 'l', [/\b503\s?cw\b/, /\bhasselblad\b/]),
  w('hassy-500cm', 'Hasselblad 500C/M (body)', 'medium-format', 600, E, 'l', [/\b500\s?c\s?\/?\s?m\b/, /\bhasselblad\b/], { hot: true, q: 'hasselblad 500c/m' }),
  w('hassy-501cm', 'Hasselblad 501C/M (body)', 'medium-format', 700, E, 'l', [/\b501\s?c\s?\/?\s?m\b/, /\bhasselblad\b/]),
  w('fuji-ga645', 'Fujifilm GA645 / GA645i / Zi', 'medium-format', 1100, E, 'm', [/\bga\s?-?645\b/]),
  w('fuji-gw690', 'Fujifilm GW690 / GSW690', 'medium-format', 850, E, 'l', [/\bg[sw]\s?-?690(?:\s?(?:ii|iii|mk2|mk3))?\b/]),
  w('fuji-gf670', 'Fujifilm GF670', 'medium-format', 2600, E, 'l', [/\bgf\s?-?670\b/]),
  w('rolleiflex-28', 'Rolleiflex 2.8 (C/D/E/F)', 'medium-format', 2000, E, 'l', [/\brolleiflex\s+2\.8\s?[a-g]?\b/]),
  w('rolleiflex-35', 'Rolleiflex 3.5 (E/F)', 'medium-format', 1000, E, 'l', [/\brolleiflex\s+3\.5\s?[a-f]?\b/]),
  w('rolleicord', 'Rolleicord', 'medium-format', 300, E, 'l', [/\brolleicord\b/]),
  w('yashica-mat124g', 'Yashica Mat-124 G', 'medium-format', 400, E, 'l', [/\bmat\s?-?124\s?g?\b/]),
  w('plaubel-makina67', 'Plaubel Makina 67', 'medium-format', 2100, E, 'l', [/\bmakina\s?67\b/]),
  w('bronica-sqa', 'Bronica SQ-A (body)', 'medium-format', 400, E, 'l', [/\bsq-?a[im]?\b/, /\bbronica\b/], { mount: true }),

  // ---------------------------------------------------------------- Instant
  w('polaroid-sx70', 'Polaroid SX-70 (folding)', 'instant', 175, E, 'm', [/\bsx-?70\b/]),
  w('polaroid-slr680', 'Polaroid SLR 680 / 690', 'instant', 350, E, 'm', [/\bslr\s?-?6[89]0\b/]),

  // ---------------------------------------------------------------- DJI (scam-heavy on Facebook; FCC rules block only new models)
  w('dji-pocket3', 'DJI Osmo Pocket 3', 'drone', 330, R, 'm', [/\bpocket\s?3\b/, /\bdji\b|\bosmo\b/], { hot: true, ebayCat: null }),
  w('dji-mini4pro', 'DJI Mini 4 Pro', 'drone', 600, R, 'm', [/\bmini\s?4\s?pro\b/, /\bdji\b/], { hot: true }),
  w('dji-mini3pro', 'DJI Mini 3 Pro', 'drone', 425, E, 'm', [/\bmini\s?3\s?pro\b/, /\bdji\b/]),
  w('dji-air3s', 'DJI Air 3S', 'drone', 950, E, 'm', [/\bair\s?3\s?s\b/, /\bdji\b/]),
  w('dji-air3', 'DJI Air 3', 'drone', 800, E, 'm', [/\bair\s?3\b(?!\s?s\b)/, /\bdji\b/]),
  w('dji-mavic3pro', 'DJI Mavic 3 Pro', 'drone', 1700, E, 'l', [/\bmavic\s?3\s?pro\b/]),
  w('dji-mavic3classic', 'DJI Mavic 3 Classic', 'drone', 1100, E, 'l', [/\bmavic\s?3\s?classic\b/]),
  w('dji-avata2', 'DJI Avata 2', 'drone', 600, E, 'm', [/\bavata\s?2\b/]),
];

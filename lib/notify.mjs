// Push alerts to your phone. ntfy needs no account: install the app and subscribe to your topic.
// Discord (webhook) and Telegram (bot) work too; fill in whichever you use in config.json.

const SOURCE_LABEL = { ebay: 'eBay', craigslist: 'Craigslist', reddit: 'r/photomarket' };

function timeLeft(iso) {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  if (!Number.isFinite(mins)) return '';
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}

const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;

export function formatAlert(d) {
  const scam = d.flags.some((f) => f.includes('scam'));
  const icon = d.tier === 'deal' ? (scam ? '⚠️' : '🔥') : '👀';
  const kind = d.auction ? 'auction' : d.tier === 'near' ? 'close, try an offer' : d.negotiable ? 'deal, offers ok' : 'deal';
  const lines = [
    `${SOURCE_LABEL[d.source] ?? d.source} · ${kind}${d.location ? ` · ${d.location}` : ''}`,
    `Cost ${money(d.cost)} (incl. shipping) · resale ~${money(d.value)} · max buy ${money(d.maxBuy)}${d.unverified ? ' (value unverified)' : ''}`,
    `Profit ≈ ${money(d.profit.local)} local · ${money(d.profit.photomarket)} r/photomarket · ${money(d.profit.ebay)} eBay`,
    d.auction ? `Current bid, ${d.auction.bids} bids, ends in ${timeLeft(d.auction.endsAt)}. Bid at most ${money(d.maxBuy - (d.cost - d.price))}.` : null,
    d.flags.length ? `⚠ ${d.flags.join(' · ')}` : null,
    `“${d.title.slice(0, 140)}”`,
  ].filter(Boolean);
  return {
    title: `${icon} ${money(d.price)} ${d.name}`,
    message: lines.join('\n'),
    url: d.url,
    priority: d.tier === 'deal' && !scam ? 4 : 3,
    tags: [d.tier === 'deal' ? 'moneybag' : 'eyes', d.source],
  };
}

export function createNotifier(cfg, http, log) {
  const channels = [];
  if (cfg.ntfy?.topic) {
    channels.push({
      name: 'ntfy',
      send: (a) => http(cfg.ntfy.server || 'https://ntfy.sh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: cfg.ntfy.topic, title: a.title, message: a.message, click: a.url, priority: a.priority, tags: a.tags }),
      }),
    });
  }
  if (cfg.discordWebhook) {
    channels.push({
      name: 'discord',
      send: (a) => http(cfg.discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: `**${a.title}**\n${a.message}${a.url ? `\n${a.url}` : ''}`.slice(0, 1990) }),
      }),
    });
  }
  if (cfg.telegram?.botToken && cfg.telegram?.chatId) {
    channels.push({
      name: 'telegram',
      send: (a) => http(`https://api.telegram.org/bot${cfg.telegram.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: cfg.telegram.chatId, text: `${a.title}\n${a.message}${a.url ? `\n${a.url}` : ''}` }),
      }),
    });
  }

  async function send(alert) {
    const results = await Promise.allSettled(channels.map((c) => c.send(alert)));
    results.forEach((r, i) => {
      const bad = r.status === 'rejected' ? r.reason?.message : !r.value.ok ? `HTTP ${r.value.status}` : null;
      if (bad) log(`  ! ${channels[i].name} alert failed: ${bad}`);
    });
  }

  return { send, names: channels.map((c) => c.name) };
}

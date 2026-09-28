// fetch() with a timeout, an honest User-Agent, and a couple of retries on rate limits / server errors.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createHttp(userAgent) {
  return async function http(url, opts = {}) {
    const headers = { 'User-Agent': userAgent, ...opts.headers };
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { ...opts, headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000) });
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          await sleep(3_000 * 2 ** attempt);
          continue;
        }
        return res;
      } catch (err) {
        if (attempt < 2) {
          await sleep(3_000 * 2 ** attempt);
          continue;
        }
        throw err;
      }
    }
  };
}

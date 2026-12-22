// Read the whole chain from the public API. Read-only, no key, no account.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch((e) => ({ ok: false, status: 0, error: e }));
    if (r.ok) return r.json();
    if (i === 4 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(`${url} answered ${r.status || r.error?.message}`);
    await wait(Math.min(30, Number(r.headers?.get("retry-after")) || 2 ** i) * 1000);
  }
}

export async function fetchChain(base, onProgress = () => {}) {
  const api = base.replace(/\/+$/, "") + "/api/chain";
  const { block: tip } = await get(`${api}/head`);
  // Everything up to `tip`, in pages of 100. Four at a time keeps it light on the server.
  const pages = [];
  for (let before = tip.height + 1; before > 0; before -= 100) pages.push(before);
  const blocks = []; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < pages.length) {
      const before = pages[next++];
      blocks.push(...(await get(`${api}/blocks?limit=100&before=${before}`)).blocks.filter((b) => b.height >= before - 100));
      onProgress(blocks.length, tip.height + 1);
    }
  }));
  blocks.sort((a, b) => a.height - b.height);
  const txs = [];
  for (let before = ""; ;) {
    const page = (await get(`${api}/txs?limit=500${before && `&before=${before}`}`)).txs;
    txs.push(...page);
    if (page.length < 500) break;
    before = page.at(-1).id;
  }
  // Records sealed after `tip`, or not sealed yet, belong to the next run.
  return { source: base, blocks, txs: txs.filter((t) => t.block != null && t.block <= tip.height) };
}

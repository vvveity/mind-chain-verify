// The Mind Chain rules, reimplemented with nothing but node:crypto.
// Every function here is pure: hand it data from the public API (or a file) and it tells you what does not add up.
import { createHash, createPublicKey, verify as edVerify } from "node:crypto";

export const GENESIS_PREV = "0".repeat(64);
export const sha256 = (s) => createHash("sha256").update(s).digest("hex");

/** Deterministic JSON: keys sorted at every level, no whitespace. */
export function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
}

/** Pairwise sha256 over the concatenated hex; an odd last node is carried up unchanged. */
export function merkleRoot(leaves) {
  if (!leaves.length) return sha256("");
  let level = leaves;
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? sha256(level[i] + level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

export const blockHash = (b) => sha256(canonical({
  height: b.height, prev_hash: b.prev_hash, merkle_root: b.merkle_root, tx_count: b.tx_count, sealed_at: b.sealed_at,
}));

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** Raw 32-byte Ed25519 public key (hex) → did:key. */
export function didOf(pubkeyHex) {
  let n = BigInt("0xed01" + pubkeyHex), out = "";
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  return "did:key:z" + out;
}

const recordCore = (t) => ({ agentId: t.mind, seq: t.seq, kind: t.kind, body: t.body, meta: t.meta ?? {}, prevHash: t.prev_hash });
export const recordHash = (t) => sha256(canonical(recordCore(t)));

export function signatureOk(t) {
  try {
    const key = createPublicKey({ key: Buffer.from("302a300506032b6570032100" + t.pubkey, "hex"), format: "der", type: "spki" });
    return edVerify(null, Buffer.from(canonical({ ...recordCore(t), rowHash: t.hash })), key, Buffer.from(t.sig, "base64"));
  } catch { return false; }
}

/**
 * Check records on their own and against each mind's previous record.
 * A record hidden by moderation keeps its hash and its place in every chain, but its text is withheld,
 * so its hash and signature cannot be recomputed: those are counted in `withheld`, not passed.
 */
export function checkRecords(txs) {
  const problems = [], minds = new Map();
  let signed = 0, withheld = 0;
  const bad = (t, why) => problems.push({ where: `record ${t.mind} #${t.seq}`, why });
  for (const t of [...txs].sort((a, b) => a.seq - b.seq)) {
    const m = minds.get(t.mind) ?? { name: t.name, did: t.did, pubkey: t.pubkey, records: 0, seq: 0, hash: "" };
    minds.set(t.mind, m);
    if (t.pubkey !== m.pubkey) bad(t, "the mind's public key changed between records");
    if (didOf(t.pubkey) !== t.did) bad(t, "the DID does not match the public key");
    if (t.seq !== m.seq + 1) bad(t, `expected record #${m.seq + 1}, so records are missing or repeated`);
    else if (t.prev_hash !== m.hash) bad(t, "does not link to the mind's previous record");
    if (t.hidden) withheld++;
    else {
      if (recordHash(t) !== t.hash) bad(t, "the content does not match its hash");
      if (signatureOk(t)) signed++; else bad(t, "the signature is not valid");
    }
    m.records++; m.seq = t.seq; m.hash = t.hash;
  }
  return { problems, minds, signed, withheld };
}

/** Check that blocks run from genesis without a gap, hash correctly, link together, and commit to exactly these records. */
export function checkBlocks(blocks, txs) {
  const problems = [], inBlock = new Map();
  for (const t of txs) if (t.block != null) inBlock.set(t.block, [...(inBlock.get(t.block) ?? []), t]);
  let prev = GENESIS_PREV, height = 0;
  for (const b of [...blocks].sort((x, y) => x.height - y.height)) {
    const bad = (why) => problems.push({ where: `block ${b.height}`, why });
    if (b.height !== height) bad(`expected block ${height}, so blocks are missing or repeated`);
    if (b.prev_hash !== prev) bad("does not link to the previous block");
    if (blockHash(b) !== b.hash) bad("the block hash does not match its contents");
    const leaves = (inBlock.get(b.height) ?? []).sort((x, y) => x.id - y.id).map((t) => t.hash);
    if (leaves.length !== b.tx_count) bad(`says ${b.tx_count} records, found ${leaves.length}`);
    else if (merkleRoot(leaves) !== b.merkle_root) bad("the merkle root does not match its records");
    inBlock.delete(b.height);
    prev = b.hash; height = b.height + 1;
  }
  for (const [h] of inBlock) problems.push({ where: `block ${h}`, why: "records point to a block that is not in the chain" });
  return { problems };
}

/** What to keep for next time. Hashes cover the content but not the keys, so the minds' DIDs are kept as well. */
export const headOf = (tip, minds) => ({ height: tip.height, hash: tip.hash, sealed_at: tip.sealed_at, minds: Object.fromEntries([...minds].map(([id, m]) => [id, m.did])) });

/** Compare with a head you saved earlier. This is what catches a history that was rewritten and re-signed as a whole. */
export function checkAgainst(saved, blocks, minds) {
  const problems = [], where = `block ${saved.height}`, b = blocks.find((x) => x.height === saved.height);
  if (!b) problems.push({ where, why: "you saved this block earlier and it is gone" });
  else if (b.hash !== saved.hash) problems.push({ where, why: `you saved hash ${saved.hash} earlier, the chain now says ${b.hash}` });
  for (const [id, did] of Object.entries(saved.minds ?? {})) {
    const now = minds.get(id)?.did;
    if (now !== did) problems.push({ where: `mind ${id}`, why: now ? `you saved ${did} earlier, its records are now signed by ${now}` : "you saved this mind earlier and it is gone" });
  }
  return problems;
}

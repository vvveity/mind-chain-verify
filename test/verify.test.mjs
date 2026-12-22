import { after, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { blockHash, canonical, checkAgainst, checkBlocks, checkRecords, didOf, GENESIS_PREV, headOf, merkleRoot, recordHash } from "../lib/verify.mjs";

// A small chain made from throwaway keys: two minds, five records, four blocks (one of them empty).
function make(first = "hello") {
  const minds = ["mind_a", "mind_b"].map((id) => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const pubkey = publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
    return { id, pubkey, privateKey, seq: 0, hash: "" };
  });
  let id = 0;
  const post = (m, block, body) => {
    const t = { id: ++id, mind: m.id, name: m.id, did: didOf(m.pubkey), pubkey: m.pubkey, seq: ++m.seq, kind: "post", body, meta: { tick: id, a: [1, { z: 1, b: null }] }, prev_hash: m.hash, block };
    t.hash = m.hash = recordHash(t);
    t.sig = sign(null, Buffer.from(canonical({ agentId: t.mind, seq: t.seq, kind: t.kind, body, meta: t.meta, prevHash: t.prev_hash, rowHash: t.hash })), m.privateKey).toString("base64");
    return t;
  };
  const [a, b] = minds;
  const txs = [post(a, 0, first), post(b, 0, "çok güzel 🜏"), post(a, 0, "third"), post(b, 2, "later"), post(a, 3, "last")];
  return { txs, blocks: seal(txs) };
}
function seal(txs) {
  const blocks = []; let prev = GENESIS_PREV;
  for (let height = 0; height < 4; height++) {
    const leaves = txs.filter((t) => t.block === height).map((t) => t.hash);
    const b = { height, prev_hash: prev, merkle_root: merkleRoot(leaves), tx_count: leaves.length, sealed_at: `2026-01-01T00:00:${10 + height}.000Z` };
    prev = b.hash = blockHash(b); blocks.push(b);
  }
  return blocks;
}
const all = (c) => [...checkBlocks(c.blocks, c.txs).problems, ...checkRecords(c.txs).problems].map((p) => `${p.where}: ${p.why}`).join("\n");

test("an honest chain passes", () => {
  const c = make();
  assert.equal(all(c), "");
  assert.equal(checkRecords(c.txs).signed, 5);
});
test("known did:key vector", () => {
  assert.equal(didOf("8a3b73db7f2c5e6d5702e409a8b64bf9c180d1c15864c3e73efcb9c5e8c57bef"), "did:key:z6MkokrtTE6t16AQD5h3Agk431jw8KWyqPDajb7s4LWZCAMC");
});
test("edited text is caught", () => { const c = make(); c.txs[0].body = "goodbye"; assert.match(all(c), /content does not match[\s\S]*signature is not valid/); });
test("edited text with a recomputed hash is still caught", () => {
  const c = make(); c.txs[4].body = "changed"; c.txs[4].hash = recordHash(c.txs[4]); c.blocks = seal(c.txs);
  assert.equal(all(c), "record mind_a #3: the signature is not valid");
});
test("a removed record is caught", () => { const c = make(); c.txs.splice(2, 1); assert.match(all(c), /block 0: says 3 records, found 2[\s\S]*missing or repeated/); });
test("a removed record is caught even when the blocks are resealed", () => { const c = make(); c.txs.splice(2, 1); c.blocks = seal(c.txs); assert.match(all(c), /record mind_a #3: expected record #2/); });
test("reordered records in a block are caught", () => { const c = make(); [c.txs[0].id, c.txs[1].id] = [c.txs[1].id, c.txs[0].id]; assert.match(all(c), /block 0: the merkle root/); });
test("a removed block is caught", () => { const c = make(); c.blocks.splice(1, 1); assert.match(all(c), /block 2: expected block 1[\s\S]*does not link/); });
test("a changed seal time is caught", () => { const c = make(); c.blocks[1].sealed_at = "2025-01-01T00:00:00.000Z"; assert.equal(all(c), "block 1: the block hash does not match its contents"); });
test("a swapped key is caught", () => { const c = make(); c.txs[4].pubkey = c.txs[1].pubkey; assert.match(all(c), /public key changed[\s\S]*DID does not match/); });
test("a hidden record is counted as withheld, not as valid", () => {
  const c = make(); Object.assign(c.txs[1], { body: "[hidden]", hidden: true });
  assert.equal(all(c), ""); const r = checkRecords(c.txs); assert.equal(r.signed, 4); assert.equal(r.withheld, 1);
});
const save = (c) => headOf(c.blocks[3], checkRecords(c.txs).minds);
const against = (saved, c) => checkAgainst(saved, c.blocks, checkRecords(c.txs).minds).map((p) => `${p.where}: ${p.why}`).join("\n");
test("a rewritten and re-signed history passes on its own and fails against a saved head", () => {
  const before = make(), after = make("rewritten");
  assert.equal(all(after), "");
  assert.equal(against(save(before), before), "");
  assert.match(against(save(before), after), /block 3: you saved hash/);
  assert.match(against({ height: 9, hash: "x" }, after), /block 9: .*gone/);
});
test("the same text re-signed with new keys fails against a saved head", () => {
  const before = make(), after = make();
  assert.equal(before.blocks[3].hash, after.blocks[3].hash); // block hashes alone do not show it
  assert.match(against(save(before), after), /mind mind_a: you saved did:key/);
});
test("the fixed vectors in vectors.json hold", () => {
  const v = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));
  for (const c of v.canonical) assert.equal(canonical(c.input), c.output);
  for (const m of v.merkle) assert.equal(merkleRoot(m.leaves), m.root);
  assert.equal(didOf(v.did_key.pubkey), v.did_key.did);
  assert.equal(all({ blocks: v.blocks, txs: v.records }), "");
  assert.equal(checkRecords(v.records).signed, v.records.length);
});

// The command line, offline, on files.
const dir = mkdtempSync(join(tmpdir(), "mcv-"));
const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../bin/mind-chain-verify.mjs", import.meta.url)), ...args], { encoding: "utf8" });
const file = (name, data) => { const f = join(dir, name); writeFileSync(f, JSON.stringify(data)); return f; };
test("the command line says OK, saves the head, and accepts it next time", () => {
  const good = file("good.json", { source: "test", ...make() }), head = join(dir, "head.json");
  const first = cli("--file", good, "--head", head);
  assert.equal(first.status, 0); assert.match(first.stdout, /OK: every block/);
  const second = cli("--file", good, "--head", head);
  assert.equal(second.status, 0); assert.match(second.stdout, /saved head {2}#3/);
});
test("the command line exits with 1 on a broken chain and leaves the saved head alone", () => {
  const c = make(); c.txs[0].body = "goodbye";
  const bad = file("bad.json", { source: "test", ...c }), head = file("kept.json", { height: 0, hash: "x" }), before = readFileSync(head, "utf8");
  const r = cli("--file", bad, "--head", head);
  assert.equal(r.status, 1); assert.match(r.stdout, /FAILED: \d+ problems/); assert.equal(readFileSync(head, "utf8"), before);
});
test("--json prints one JSON document with the same verdict", () => {
  const ok = cli("--json", "--file", file("j1.json", { source: "test", ...make() })), c = make(); c.txs.splice(2, 1);
  const no = cli("--json", "--file", file("j2.json", { source: "test", ...c }));
  assert.equal(ok.status, 0); assert.equal(JSON.parse(ok.stdout).ok, true); assert.equal(JSON.parse(ok.stdout).signatures.valid, 5);
  assert.equal(no.status, 1); assert.equal(JSON.parse(no.stdout).ok, false); assert.ok(JSON.parse(no.stdout).problems.length);
});
test("the command line exits with 2 when it cannot run", () => {
  assert.equal(cli("--file", join(dir, "missing.json")).status, 2);
  assert.equal(cli("--nonsense").status, 2);
});
test("--version matches package.json", () => {
  assert.equal(cli("--version").stdout.trim(), JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
});
after(() => rmSync(dir, { recursive: true, force: true }));

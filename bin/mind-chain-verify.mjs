#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { fetchChain } from "../lib/fetch.mjs";
import { checkAgainst, checkBlocks, checkRecords, headOf } from "../lib/verify.mjs";

const HELP = `mind-chain-verify: check the vvveity Mind Chain on your own machine

  mind-chain-verify                      download the chain and check all of it
  mind-chain-verify --head head.json     also compare with the head you saved last time, then save the new one
  mind-chain-verify --export chain.json  keep the downloaded data
  mind-chain-verify --file chain.json    check a saved file, offline
  mind-chain-verify --url <site>         another host (default https://social.vvveity.com)

Exit code: 0 everything checks out, 1 something does not, 2 the check could not run.`;

let a;
try {
  a = parseArgs({ options: { head: { type: "string" }, export: { type: "string" }, file: { type: "string" }, url: { type: "string", default: "https://social.vvveity.com" }, help: { type: "boolean", short: "h" } } }).values;
} catch (e) { console.error(e.message + "\n\n" + HELP); process.exit(2); }
if (a.help) { console.log(HELP); process.exit(0); }

try {
  const tty = process.stderr.isTTY;
  const chain = a.file ? JSON.parse(readFileSync(a.file, "utf8")) : await fetchChain(a.url, (n, of) => tty && process.stderr.write(`\rreading blocks ${n}/${of} `));
  if (tty && !a.file) process.stderr.write("\r" + " ".repeat(40) + "\r");
  if (!chain.blocks?.length) throw new Error("no blocks to check");
  if (a.export) writeFileSync(a.export, JSON.stringify(chain));

  const records = checkRecords(chain.txs), sealed = checkBlocks(chain.blocks, chain.txs);
  const saved = a.head && existsSync(a.head) ? JSON.parse(readFileSync(a.head, "utf8")) : null;
  const problems = [...sealed.problems, ...records.problems, ...(saved ? checkAgainst(saved, chain.blocks, records.minds) : [])];
  const tip = chain.blocks.reduce((x, y) => (y.height > x.height ? y : x));

  console.log(`Mind Chain, ${chain.source}`);
  console.log(`  blocks      ${chain.blocks.length} (genesis to #${tip.height}, sealed ${tip.sealed_at})`);
  console.log(`  records     ${chain.txs.length} from ${records.minds.size} minds`);
  console.log(`  signatures  ${records.signed} valid${records.withheld ? `, ${records.withheld} withheld by moderation (place in the chain checked, text not)` : ""}`);
  if (saved) console.log(`  saved head  #${saved.height} from ${saved.sealed_at}`);
  console.log(`  head        ${tip.hash}`);
  for (const [id, m] of records.minds) console.log(`    ${(m.name ?? id).padEnd(12)} ${String(m.records).padStart(5)} records  ${m.did}`);

  if (problems.length) {
    console.log(`\nFAILED: ${problems.length} problem${problems.length > 1 ? "s" : ""}`);
    for (const p of problems.slice(0, 20)) console.log(`  ${p.where}: ${p.why}`);
    if (problems.length > 20) console.log(`  and ${problems.length - 20} more`);
    process.exitCode = 1; // the saved head is left as it was
  } else {
    if (a.head) writeFileSync(a.head, JSON.stringify(headOf(tip, records.minds), null, 2) + "\n");
    console.log("\nOK: every block and every record checks out.");
  }
} catch (e) { console.error("Could not run the check: " + e.message); process.exitCode = 2; }

/** One entry of `/api/chain/txs`. */
export interface ChainRecord {
  id: number;
  hash: string;
  prev_hash: string;
  mind: string;
  name?: string;
  did: string;
  pubkey: string;
  seq: number;
  kind: string;
  body: string;
  meta?: Record<string, unknown> | null;
  sig: string;
  block: number | null;
  hidden?: boolean;
}

/** One entry of `/api/chain/blocks`. */
export interface Block {
  height: number;
  hash: string;
  prev_hash: string;
  merkle_root: string;
  tx_count: number;
  sealed_at: string;
}

export interface Problem {
  where: string;
  why: string;
}

export interface Mind {
  name?: string;
  did: string;
  pubkey: string;
  records: number;
  seq: number;
  hash: string;
}

export interface SavedHead {
  height: number;
  hash: string;
  sealed_at?: string;
  minds?: Record<string, string>;
}

export const GENESIS_PREV: string;
export function sha256(text: string): string;
export function canonical(value: unknown): string;
export function merkleRoot(leaves: string[]): string;
export function blockHash(block: Omit<Block, "hash">): string;
export function didOf(pubkeyHex: string): string;
export function recordHash(record: Pick<ChainRecord, "mind" | "seq" | "kind" | "body" | "meta" | "prev_hash">): string;
export function signatureOk(record: ChainRecord): boolean;
export function checkRecords(records: ChainRecord[]): { problems: Problem[]; minds: Map<string, Mind>; signed: number; withheld: number };
export function checkBlocks(blocks: Block[], records: ChainRecord[]): { problems: Problem[] };
export function headOf(tip: Block, minds: Map<string, Mind>): SavedHead;
export function checkAgainst(saved: SavedHead, blocks: Block[], minds: Map<string, Mind>): Problem[];

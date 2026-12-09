// lib/model.ts — Token Radar model, radar-2 (round 5).
// Ranks the snapshot's no-token protocols by implied launch value:
// implied = round(TVL x benchmark x growth x maturity x breadth).
// The benchmark is the median market-cap/TVL of the protocols that trade.
// Eligibility follows the kit's field guide, with one documented widening:
// standalone liquid-staking and liquid-restaking protocols are admitted as
// early candidates when their names pass the wrapped/staked word filter,
// because a staking protocol may still launch its own governance token;
// products whose names literally say staked, staking or wrapped stay out.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface ModelParams {
  benchmark_multiple: number;
  benchmark_n: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_per_chain: number;
  breadth_max_chains: number;
}

export interface RowModel {
  benchmark_multiple: number;
  growth_pct: number | null;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  age_days: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: string;
  age_days: number;
  implied_value_usd: number;
  model: RowModel;
  farm_steps: string[];
}

export interface CompactRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number;
  implied_value_usd: number;
  benchmark_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  reason: string;
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelParams;
  model_version: string;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  rows: CompactRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
}

export interface BuildResult {
  board: BoardRow[];
  radar: Radar;
  data: string;
  dashboard: { title: string; as_of: string; board_size: number; early_size: number; live_size: number; watchlist_size: number };
}

export const MODEL_VERSION = "radar-2";
export const GROWTH_WEIGHT = 0.5;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;
export const MATURITY_FLOOR = 0.6;
export const MATURITY_RANGE = 0.4;
export const MATURITY_DAYS = 1095;
export const UNKNOWN_AGE_DAYS = 365;
export const BREADTH_PER_CHAIN = 0.02;
export const BREADTH_MAX_CHAINS = 5;
export const LIVE_SIZE = 24;

const round4 = (v: number): number => Math.round(v * 10000) / 10000;

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as unknown;
  if (typeof raw !== "object" || raw === null) throw new Error("snapshot: not an object");
  const s = raw as Record<string, unknown>;
  if (typeof s.as_of !== "string") throw new Error("snapshot: as_of missing");
  if (typeof s.source !== "string") throw new Error("snapshot: source missing");
  if (typeof s.floor_usd !== "number") throw new Error("snapshot: floor_usd missing");
  if (!Array.isArray(s.protocols)) throw new Error("snapshot: protocols missing");
  if (!Array.isArray(s.watchlist)) throw new Error("snapshot: watchlist missing");
  return s as unknown as Snapshot;
}

export function ageDays(asOf: string, listedAt: string | null): number {
  if (listedAt === null) return UNKNOWN_AGE_DAYS;
  const start = Date.parse(listedAt + "T00:00:00Z");
  const end = Date.parse(asOf + "T00:00:00Z");
  if (Number.isNaN(start) || Number.isNaN(end)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, Math.floor((end - start) / 86400000));
}

export function growthMultiplier(change7d: number | null): { pct: number; multiplier: number } {
  const pct = change7d === null ? 0 : Math.max(GROWTH_FLOOR, Math.min(GROWTH_CAP, change7d));
  return { pct, multiplier: 1 + (pct / 100) * GROWTH_WEIGHT };
}

export function maturityMultiplier(age: number): number {
  return MATURITY_FLOOR + (Math.min(age, MATURITY_DAYS) / MATURITY_DAYS) * MATURITY_RANGE;
}

export function breadthMultiplier(chains: string[]): number {
  return 1 + BREADTH_PER_CHAIN * Math.min(chains.length, BREADTH_MAX_CHAINS);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function benchmark(snapshot: Snapshot): { multiple: number; n: number; raw: number } {
  const ratios: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) ratios.push(p.mcap_usd / p.tvl_usd);
  }
  const raw = ratios.length === 0 ? 0 : median(ratios);
  return { multiple: round4(raw), n: ratios.length, raw };
}

export function impliedOf(tvl: number, change7d: number | null, age: number, chains: string[], bench: number): number {
  const g = growthMultiplier(change7d).multiplier;
  const m = maturityMultiplier(age);
  const b = breadthMultiplier(chains);
  return Math.max(1, Math.round(tvl * bench * g * m * b));
}

export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

const VERSION_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD_RE = /\b(wrapped|staked|staking)\b/i;
const EXCLUDED_CATEGORIES = new Set(["Bridge", "Canonical Bridge", "Restaked BTC", "CEX"]);

export function isRankable(p: Protocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (VERSION_RE.test(p.name)) return false;
  if (WRAPPED_WORD_RE.test(p.name)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  return true;
}

export function setAsideReason(p: Protocol): string {
  if (!recordsNoToken(p)) return "records a token already";
  if (VERSION_RE.test(p.name)) return "versioned listing of a protocol";
  if (WRAPPED_WORD_RE.test(p.name)) return "wrapped or staked product";
  if (p.category === "Bridge" || p.category === "Canonical Bridge") return "bridge product";
  if (p.category === "CEX") return "centralized exchange";
  if (p.category === "Restaked BTC") return "restaked BTC product";
  return "not ranked";
}

const FARM_VERBS: Record<string, string> = {
  Lending: "Supply assets to lend",
  Dexs: "Swap and provide liquidity",
  "Risk Curators": "Deposit into a curated vault",
  "Liquid Staking": "Stake",
  "Liquid Restaking": "Restake",
  Yield: "Deposit into a yield vault",
  "Yield Aggregator": "Deposit into a yield vault",
  Derivatives: "Open a small hedged position",
  CDP: "Lock collateral to mint",
  RWA: "Buy into a tokenized asset position",
};

export function farmSteps(p: Protocol): string[] {
  const verb = FARM_VERBS[p.category ?? ""] ?? "Use the protocol";
  const chain = p.chains.length > 0 ? p.chains[0] : "Ethereum";
  const amount = p.tvl_usd >= 500000000 ? "$250" : "$100";
  return [
    `Open a fresh wallet that holds only the funds you plan to farm, and keep its recovery phrase on paper. Make your first transactions on ${chain}, and keep this wallet separate from your main holdings.`,
    `${verb} with a modest amount - around ${amount} - through ${p.name}'s own app on ${chain}, then confirm the position shows in the app before you add anything more.`,
    `Come back once a week to check the position, add a little when the pool changes, and write down each visit with its date and amount.`,
    `Leave the position alone for at least 30 days: snapshots usually reward activity spread over time, not a single-day deposit.`,
    `Watch ${p.name}'s own announcements for a points or rewards page, and open it only from the protocol's official site or verified account - never from a link in a reply or direct message.`,
    `If a claim opens, claim only through the official page, keep enough ${chain} gas for the transaction, and do not move the position until the claim is confirmed.`,
  ];
}

export function buildRadar(snapshot: Snapshot): BuildResult {
  const bench = benchmark(snapshot);
  const rankable = snapshot.protocols.filter(isRankable);
  const scored = rankable.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const implied = impliedOf(p.tvl_usd, p.change_7d, age, p.chains, bench.multiple);
    return { p, age, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  const board: BoardRow[] = scored.map(({ p, age, implied }, i) => {
    const g = growthMultiplier(p.change_7d);
    const m = maturityMultiplier(age);
    const b = breadthMultiplier(p.chains);
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: "pre-token",
      age_days: age,
      implied_value_usd: implied,
      model: {
        benchmark_multiple: bench.multiple,
        growth_pct: p.change_7d,
        growth_multiplier: round4(g.multiplier),
        maturity_multiplier: round4(m),
        breadth_multiplier: b,
        age_days: age,
      },
      farm_steps: farmSteps(p),
    };
  });
  const rows: CompactRow[] = board.map((r) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    mcap_usd: r.mcap_usd,
    listed_at: r.listed_at,
    age_days: r.age_days,
    implied_value_usd: r.implied_value_usd,
    benchmark_multiple: r.model.benchmark_multiple,
    growth_multiplier: r.model.growth_multiplier,
    maturity_multiplier: r.model.maturity_multiplier,
    breadth_multiplier: r.model.breadth_multiplier,
    farm_steps: r.farm_steps,
  }));
  const live: LiveRow[] = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== "CEX")
    .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number))
    .slice(0, LIVE_SIZE)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
  const rankedSlugs = new Set(board.map((r) => r.slug));
  const setAside: SetAsideRow[] = snapshot.protocols
    .filter((p) => recordsNoToken(p) && !rankedSlugs.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, reason: setAsideReason(p) }));
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: Radar = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: {
      benchmark_multiple: bench.multiple,
      benchmark_n: bench.n,
      growth_weight: GROWTH_WEIGHT,
      growth_floor: GROWTH_FLOOR,
      growth_cap: GROWTH_CAP,
      maturity_floor: MATURITY_FLOOR,
      maturity_range: MATURITY_RANGE,
      maturity_days: MATURITY_DAYS,
      unknown_age_days: UNKNOWN_AGE_DAYS,
      breadth_per_chain: BREADTH_PER_CHAIN,
      breadth_max_chains: BREADTH_MAX_CHAINS,
    },
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    watchlist: [...snapshot.watchlist],
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    rows,
    live,
    set_aside: setAside,
  };
  return {
    board,
    radar,
    data: dataScript(radar),
    dashboard: {
      title: "Token Radar",
      as_of: snapshot.as_of,
      board_size: board.length,
      early_size: early,
      live_size: live.length,
      watchlist_size: snapshot.watchlist.length,
    },
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (!Array.isArray(board) || board.length < 100) return "board has fewer than 100 rows";
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  for (const slug of snapshot.watchlist) {
    if (!board.some((r) => r.slug === slug)) return `watchlist slug missing: ${slug}`;
  }
  const seen = new Set<string>();
  for (let i = 0; i < board.length; i++) {
    const r = board[i];
    if (r.rank !== i + 1) return `rank ${r.rank} at position ${i + 1}`;
    if (!slugs.has(r.slug)) return `unknown slug: ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug: ${r.slug}`;
    seen.add(r.slug);
    if (!(r.implied_value_usd > 0)) return `implied value not positive: ${r.slug}`;
    if (i > 0 && r.implied_value_usd > board[i - 1].implied_value_usd) return "implied value rises with rank";
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) return `farm steps out of range: ${r.slug}`;
    for (const step of r.farm_steps) {
      if (step.length < 20 || step.length > 600) return `farm step length out of range: ${r.slug}`;
    }
  }
  if (board.every((r) => r.implied_value_usd === board[0].implied_value_usd)) return "all implied values are equal";
  return null;
}

export function dataScript(radar: Radar): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

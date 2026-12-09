// main.ts — Token Radar entry point (Node 22, standard library only).
// Reads the sealed snapshot, builds the radar, and writes the output:
// board.json, data.js, the dashboard files, the screenshots, dossier.json.
// Usage: MAKEFUN_OUTPUT_DIR=out node main.ts --input kit/.../snapshot.json

import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSnapshot, buildRadar, boardIssue } from "./lib/model.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));

function flagValue(argv: string[], name: string): string | null {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
}

function main(): void {
  const argv = process.argv.slice(2);
  const input = flagValue(argv, "--input") ?? process.env.MAKEFUN_INPUT ?? "/input/snapshot.json";
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "out");
  const snapshot = parseSnapshot(readFileSync(input, "utf8"));
  const { board, radar, data } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`board issue: ${issue}`);
  mkdirSync(join(outDir, "dashboard"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });
  writeFileSync(join(outDir, "board.json"), JSON.stringify({ rows: board }) + "\n", "utf8");
  writeFileSync(join(outDir, "data.js"), data, "utf8");
  for (const name of readdirSync(join(repoRoot, "dashboard"))) {
    copyFileSync(join(repoRoot, "dashboard", name), join(outDir, "dashboard", name));
  }
  const shots = join(repoRoot, "screenshots");
  for (const name of readdirSync(shots)) {
    if (statSync(join(shots, name)).isFile()) copyFileSync(join(shots, name), join(outDir, "screenshots", name));
  }
  const dossier = buildDossier(outDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log(`board rows: ${board.length} (watchlist ${radar.watchlist_size}, early ${radar.early_size}, live ${radar.live_size}, set aside ${radar.set_aside_size})`);
  console.log(`wrote ${outDir}`);
}

main();

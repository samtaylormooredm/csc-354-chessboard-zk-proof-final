/**
 * Verify a submitted Groth16 proof using the same puzzle catalog as the leaderboard.
 * Exit code: 0 = valid, 1 = failed verification, 2 = rejected input or error.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Puzzle } from "../src/game/types";

const USAGE = "pnpm verify-proof --puzzle <id> --proof <path> [--json]";

type VerificationResult =
  | { ok: true; puzzleId: string }
  | { ok: false; status: number; error: string };

interface Verifier {
  checkSubmission(puzzles: readonly Puzzle[], key: unknown, puzzleId: string, proof: unknown): Promise<VerificationResult>;
}

async function loadJson(path: string | URL): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8")) as unknown;
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    // pnpm may forward a literal "--" before the script's own arguments.
    args: process.argv.slice(2).filter((arg) => arg !== "--"),
    options: { puzzle: { type: "string" }, proof: { type: "string" }, json: { type: "boolean" } },
  });
  if (!values.puzzle || !values.proof) throw new Error("Both --puzzle and --proof are required.");

  const [puzzles, key, proof] = await Promise.all([
    loadJson(new URL("../public/puzzles/easy.json", import.meta.url)),
    loadJson(new URL("../public/circuits/mate1-w-v1/verification_key.json", import.meta.url)),
    loadJson(resolve(values.proof)),
  ]);
  // Resolve the Deno module at runtime, as the shared tests do, so the frontend
  // typecheck does not require Deno's explicit .ts import specifiers.
  const verifierModule = new URL("../supabase/functions/_shared/submission.ts", import.meta.url).href;
  const { checkSubmission } = (await import(verifierModule)) as Verifier;
  const result = await checkSubmission(puzzles as Puzzle[], key, values.puzzle, proof);
  if (!result.ok && result.status !== 422) throw new Error(result.error);

  console.log(values.json
    ? JSON.stringify({ puzzleId: values.puzzle, valid: result.ok })
    : `${values.puzzle}: ${result.ok ? "valid" : "INVALID"}`);
  return result.ok ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(USAGE);
    process.exit(2);
  },
);

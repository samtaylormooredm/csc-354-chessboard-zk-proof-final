/**
 * Guards the copies in supabase/functions/_shared/ (used by the submit-proof Edge Function)
 * and tests its decision logic.
 *
 * Deno needs explicit ".ts" import specifiers, so the team's files are copied there with only
 * their relative import specifiers changed and a 2-line header added. If this test fails,
 * re-copy the source file; never edit the copy.
 *
 * The _shared modules are imported dynamically through a path variable: their ".ts"
 * specifiers would fail `tsc` (no allowImportingTsExtensions), and supabase/ is outside the
 * tsconfig include on purpose. Vitest resolves them fine. Their API is typed locally below.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { publicSignals, puzzlePublicInputs } from "./crypto/mate-in-one";
import { publicMateInputs } from "./crypto/mate-inputs";
import type { Puzzle } from "./game/types";

const ROOT = resolve(import.meta.dirname, "..");
const SHARED = resolve(ROOT, "supabase/functions/_shared");

const COPIED_SOURCES: Array<[source: string, copy: string]> = [
  ["src/crypto/mate-inputs.ts", "crypto/mate-inputs.ts"],
  ["src/crypto/mate-in-one.ts", "crypto/mate-in-one.ts"],
  ["src/game/moves.ts", "game/moves.ts"],
  ["src/game/types.ts", "game/types.ts"],
  ["src/engine/types.ts", "engine/types.ts"],
];

const COPIED_JSON: Array<[source: string, copy: string]> = [
  ["public/puzzles/easy.json", "puzzles/easy.json"],
  ["src/game/multi-proof-positions.json", "puzzles/multi-proof-positions.json"],
  ["public/circuits/mate1-w-v1/verification_key.json", "circuits/mate1-w-v1/verification_key.json"],
];

/** Undo the only allowed change: ".ts" on relative import specifiers. */
function normalizeSpecifiers(code: string): string {
  return code.replace(/(from\s*["'])(\.\.?\/[^"']+)\.ts(["'])/g, "$1$2$3");
}

describe("supabase/functions/_shared copies", () => {
  for (const [source, copy] of COPIED_SOURCES) {
    it(`${copy} matches ${source}`, () => {
      const lines = readFileSync(resolve(SHARED, copy), "utf8").split("\n");
      expect(lines[0]).toBe(
        `// Copied from ${source}. Do not edit here; edit the source and re-copy.`,
      );
      expect(lines[1]).toBe("// Kept identical by src/supabase-shared.test.ts.");
      const body = lines.slice(2).join("\n");
      expect(normalizeSpecifiers(body)).toBe(readFileSync(resolve(ROOT, source), "utf8"));
    });
  }

  for (const [source, copy] of COPIED_JSON) {
    it(`${copy} is byte-identical to ${source}`, () => {
      expect(readFileSync(resolve(SHARED, copy)).equals(readFileSync(resolve(ROOT, source)))).toBe(true);
    });
  }
});

it("binds the proof-supported puzzle IDs to distinct public inputs", () => {
  const easy = JSON.parse(readFileSync(resolve(ROOT, "public/puzzles/easy.json"), "utf8")) as Puzzle[];
  const multi = JSON.parse(readFileSync(resolve(ROOT, "src/game/multi-proof-positions.json"), "utf8")) as Array<{
    puzzle: Puzzle;
    preMateFen: string;
  }>;

  const bindings = easy.flatMap((puzzle) => {
    try {
      return [{ id: puzzle.id, signals: publicSignals(puzzlePublicInputs(puzzle)).join(",") }];
    } catch {
      return [];
    }
  });
  for (const { puzzle, preMateFen } of multi) {
    bindings.push({ id: puzzle.id, signals: publicSignals(publicMateInputs(preMateFen)).join(",") });
  }

  expect(new Set(bindings.map(({ id }) => id)).size).toBe(bindings.length);
  expect(new Set(bindings.map(({ signals }) => signals)).size).toBe(bindings.length);
});

type SubmissionResult =
  | { ok: true; puzzleId: string; proof: unknown }
  | { ok: false; status: number; error: string };

interface SubmissionModule {
  checkSubmission(
    puzzles: readonly Puzzle[],
    vkey: unknown,
    puzzleId: unknown,
    proof: unknown,
  ): Promise<SubmissionResult>;
}

describe("checkSubmission", () => {
  const fixtures = resolve(ROOT, "supabase/functions/verify-test/fixtures");
  const proof001cr = JSON.parse(readFileSync(resolve(fixtures, "proof.json"), "utf8")) as unknown;
  const puzzles = JSON.parse(readFileSync(resolve(SHARED, "puzzles/easy.json"), "utf8")) as Puzzle[];
  const vkey = JSON.parse(
    readFileSync(resolve(SHARED, "circuits/mate1-w-v1/verification_key.json"), "utf8"),
  ) as unknown;

  let check: SubmissionModule["checkSubmission"];

  beforeAll(async () => {
    const modulePath = pathToFileURL(resolve(SHARED, "submission.ts")).href;
    ({ checkSubmission: check } = (await import(/* @vite-ignore */ modulePath)) as SubmissionModule);

    // Same as the Edge Function: a single-threaded curve, so snarkjs starts no worker threads
    // and the test process can exit. Set after snarkjs is loaded (loading ffjavascript resets
    // the global). ffjavascript is snarkjs's dependency, so resolve it from there.
    const fromSnarkjs = createRequire(createRequire(import.meta.url).resolve("snarkjs"));
    const { buildBn128 } = fromSnarkjs("ffjavascript") as {
      buildBn128(singleThread: boolean): Promise<unknown>;
    };
    (globalThis as { curve_bn128?: unknown }).curve_bn128 = await buildBn128(true);
  });

  it("accepts the 001cr proof for 001cr", async () => {
    const result = await check(puzzles, vkey, "001cr", proof001cr);
    expect(result.ok).toBe(true);
  });

  it("ignores extra fields on the proof", async () => {
    const withExtras = { ...(proof001cr as object), publicSignals: ["1"], extra: true };
    const result = await check(puzzles, vkey, "001cr", withExtras);
    expect(result).toMatchObject({ ok: true, puzzleId: "001cr" });
    if (result.ok) expect(Object.keys(result.proof as object).sort()).toEqual(["curve", "pi_a", "pi_b", "pi_c", "protocol"]);
  });

  it("rejects the 001cr proof for another puzzle (003AX)", async () => {
    const result = await check(puzzles, vkey, "003AX", proof001cr);
    expect(result).toEqual({ ok: false, status: 422, error: "proof did not verify" });
  });

  it.each(["000hf", "001wR"])("rejects an Easy proof for catalog puzzle %s", async (puzzleId) => {
    const result = await check(puzzles, vkey, puzzleId, proof001cr);
    expect(result).toEqual({ ok: false, status: 422, error: "proof did not verify" });
  });

  it("rejects a Black-to-move puzzle (000rZ) as unsupported", async () => {
    const result = await check(puzzles, vkey, "000rZ", proof001cr);
    expect(result).toEqual({ ok: false, status: 400, error: "puzzle not supported by this circuit" });
  });

  it("returns not found for an unknown id", async () => {
    const result = await check(puzzles, vkey, "zzzzz", proof001cr);
    expect(result).toEqual({ ok: false, status: 404, error: "unknown puzzle" });
  });

  it("rejects malformed puzzle ids", async () => {
    for (const id of ["", "001cr ", "../x", "a".repeat(17), 5, null]) {
      const result = await check(puzzles, vkey, id, proof001cr);
      expect(result).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("rejects a garbage proof object", async () => {
    for (const garbage of [null, "proof", [], { foo: 1 }, { ...(proof001cr as object), curve: "bls12381" }]) {
      const result = await check(puzzles, vkey, "001cr", garbage);
      expect(result).toEqual({ ok: false, status: 400, error: "invalid proof format" });
    }
  });

  it("rejects a well-shaped proof whose points are not on the curve", async () => {
    const junk = {
      pi_a: ["1", "2", "1"],
      pi_b: [["1", "2"], ["3", "4"], ["1", "0"]],
      pi_c: ["5", "6", "1"],
      protocol: "groth16",
      curve: "bn128",
    };
    const result = await check(puzzles, vkey, "001cr", junk);
    expect(result.ok).toBe(false);
    if (!result.ok) expect([400, 422]).toContain(result.status);
  });
});

import { groth16 } from "snarkjs";
import { publicMateInputs } from "./crypto/mate-inputs.ts";
import { publicSignals, puzzlePublicInputs } from "./crypto/mate-in-one.ts";
import type { Puzzle } from "./game/types.ts";
import multiProofPositions from "./puzzles/multi-proof-positions.json" with { type: "json" };

export interface Groth16ProofShape {
  pi_a: [string, string, string];
  pi_b: [[string, string], [string, string], [string, string]];
  pi_c: [string, string, string];
  protocol: "groth16";
  curve: "bn128";
}

export type SubmissionResult =
  | { ok: true; puzzleId: string; proof: Groth16ProofShape }
  | { ok: false; status: 400 | 404 | 422; error: string };

function isDecimal(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !/[^0-9]/.test(value);
}

function isPair(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2
    && isDecimal(value[0]) && isDecimal(value[1]);
}

function isTriple(value: unknown): value is [string, string, string] {
  return Array.isArray(value) && value.length === 3
    && isDecimal(value[0]) && isDecimal(value[1]) && isDecimal(value[2]);
}

function parseProof(value: unknown): Groth16ProofShape | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const { pi_a, pi_b, pi_c, protocol, curve } = value as Record<string, unknown>;
  if (protocol !== "groth16" || curve !== "bn128"
    || !isTriple(pi_a) || !isTriple(pi_c)
    || !Array.isArray(pi_b) || pi_b.length !== 3
    || !isPair(pi_b[0]) || !isPair(pi_b[1]) || !isPair(pi_b[2])) {
    return null;
  }

  return { pi_a, pi_b: [pi_b[0], pi_b[1], pi_b[2]], pi_c, protocol, curve };
}

export async function checkSubmission(
  puzzles: readonly Puzzle[],
  vkey: unknown,
  puzzleId: unknown,
  proof: unknown,
): Promise<SubmissionResult> {
  if (typeof puzzleId !== "string" || puzzleId.length < 1
    || puzzleId.length > 16 || /[^A-Za-z0-9]/.test(puzzleId)) {
    return { ok: false, status: 400, error: "invalid puzzle id" };
  }

  const entry = puzzles.find((puzzle) => puzzle.id === puzzleId)
    ?? multiProofPositions.find((position) => position.puzzle.id === puzzleId);
  if (!entry) {
    return { ok: false, status: 404, error: "unknown puzzle" };
  }

  const cleanProof = parseProof(proof);
  if (!cleanProof) {
    return { ok: false, status: 400, error: "invalid proof format" };
  }

  let signals: string[];
  try {
    // The caller supplies a puzzle ID. Only the server catalog determines the
    // starting position or Stockfish-reachable pre-mate position for that ID.
    const inputs = "preMateFen" in entry ? publicMateInputs(entry.preMateFen) : puzzlePublicInputs(entry);
    signals = publicSignals(inputs);
  } catch {
    return { ok: false, status: 400, error: "puzzle not supported by this circuit" };
  }

  let verified: boolean;
  try {
    verified = await groth16.verify(vkey, signals, cleanProof);
  } catch {
    return { ok: false, status: 400, error: "invalid proof" };
  }

  if (!verified) {
    return { ok: false, status: 422, error: "proof did not verify" };
  }

  return { ok: true, puzzleId, proof: cleanProof };
}
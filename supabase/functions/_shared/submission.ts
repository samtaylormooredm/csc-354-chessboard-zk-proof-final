// Decision logic for the submit-proof Edge Function. No Deno, Supabase or HTTP APIs here, so
// it also runs in Node (tested by src/supabase-shared.test.ts).
//
// STUB, to be written by the team. Until then it fails closed: every submission is rejected
// with 501, so nothing can reach public.solves.
//
// What checkSubmission must do (the skipped "checkSubmission" tests in
// src/supabase-shared.test.ts are the spec):
//   * Validate puzzleId (400 if malformed) and look it up in the bundled easy-tier puzzles
//     (404 if unknown).
//   * Validate that proof has the Groth16 shape: protocol "groth16", curve "bn128", pi_a/pi_c
//     3 decimal strings, pi_b 3 pairs of decimal strings (400 if not). Keep only those fields.
//   * Rebuild the public signals on the server with the copied puzzlePublicInputs +
//     publicSignals (./crypto/mate-in-one.ts). Never take signals from the client.
//     400 "puzzle not supported by this circuit" if building the inputs throws.
//   * groth16.verify (snarkjs) with the bundled verification key: 400 if it throws,
//     422 "proof did not verify" if it returns false.
//   * Return { ok: true, puzzleId, proof: <cleaned proof> } ONLY when verify returned true.

import type { Puzzle } from "./game/types.ts";

/** The Groth16 proof fields snarkjs reads. */
export interface Groth16ProofShape {
  pi_a: [string, string, string];
  pi_b: [[string, string], [string, string], [string, string]];
  pi_c: [string, string, string];
  protocol: "groth16";
  curve: "bn128";
}

export type SubmissionResult =
  | { ok: true; puzzleId: string; proof: Groth16ProofShape }
  | { ok: false; status: 400 | 404 | 422 | 501; error: string };

/**
 * Decides whether `proof` proves a mate-in-1 for `puzzleId`. Not implemented yet: always
 * rejects.
 *
 * @param puzzles the server's bundled easy-tier puzzles (the only tier the circuit covers)
 * @param vkey    the bundled verification key for mate1-w-v1
 */
export function checkSubmission(
  puzzles: readonly Puzzle[],
  vkey: unknown,
  puzzleId: unknown,
  proof: unknown,
): Promise<SubmissionResult> {
  void puzzles;
  void vkey;
  void puzzleId;
  void proof;
  return Promise.resolve({ ok: false, status: 501, error: "proof verification not implemented yet" });
}

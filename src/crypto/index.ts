/**
 * Cryptography interfaces (team-owned, see README.md).
 *
 * Commitment functions are still stubs that throw "NotImplemented".
 * Mate-in-1 proof functions use snarkjs and the keys in public/circuits/mate1-w-v1/.
 */

import { groth16, type Groth16Proof } from "snarkjs";
import type { Puzzle } from "../game/types";
import type { ProveRequest, ProveResponse } from "./prove-worker";
import { publicMateInputs } from "./mate-inputs";
import { publicSignals, puzzlePublicInputs } from "./mate-in-one";


/** Result of a commitment: the public commitment and whatever is needed to open it later. */
export interface Commitment {
  /** Public value that can be published without revealing what was committed to. */
  commitment: string;
  /** Private opening information, kept by the committer. Its shape is up to the team. */
  opening: unknown;
}

/** The message every stub throws. Callers compare against this to detect a stub. */
export const NOT_IMPLEMENTED = "NotImplemented";

export function isNotImplemented(err: unknown): boolean {
  return err instanceof Error && err.message === NOT_IMPLEMENTED;
}

/**
 * Commits a player to a solution without revealing it.
 *
 * @param canonical the exact string from canonicalSolution() in src/game/canonical.ts
 *                  ("v1|<puzzleId>|<engineVersion>|<nodes>|<move1> <move2> ...")
 * @param playerId  identifies the committing player, so a commitment cannot be copied by
 *                  another player
 * @returns the public commitment and the private opening
 */
export function commitSolution(canonical: string, playerId: string): Promise<Commitment> {
  void canonical;
  void playerId;
  return Promise.reject(new Error(NOT_IMPLEMENTED));
}

/**
 * Checks that `opening` opens `commitment` to exactly this canonical solution for this player.
 *
 * @returns true if the opening is valid, false otherwise
 */
export function verifyOpening(
  commitment: string,
  canonical: string,
  playerId: string,
  opening: unknown,
): boolean {
  void commitment;
  void canonical;
  void playerId;
  void opening;
  throw new Error(NOT_IMPLEMENTED);
}

/**
 * Commits to a move count k (the number of player moves used), for later zero-knowledge
 * comparison of scores without revealing k.
 *
 * @param k number of player moves in the solution
 */
export function commitMoveCount(k: number): Promise<Commitment> {
  void k;
  return Promise.reject(new Error(NOT_IMPLEMENTED));
}

export function proveMateInOne(puzzle: Puzzle, move: string, preMateFen?: string): Promise<Groth16Proof> {
  const worker = new Worker(new URL("./prove-worker.ts", import.meta.url), { type: "module" });
  return new Promise<Groth16Proof>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<ProveResponse>) => {
      worker.terminate();
      const reply = event.data;
      if (reply.ok) resolve(reply.proof);
      else reject(new Error(reply.error));
    };

    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Prover worker crashed"));
    };

    const request: ProveRequest = { puzzle, move, preMateFen };
    worker.postMessage(request);
  });
}

let vkeyPromise: Promise<unknown> | undefined;

function loadVerificationKey(): Promise<unknown> {
  vkeyPromise ??= fetch(`${import.meta.env.BASE_URL}circuits/mate1-w-v1/verification_key.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load verification key (HTTP ${r.status})`);
        return r.json();
      });
  return vkeyPromise;
}

export async function verifyMateInOne(puzzle: Puzzle, proof: Groth16Proof, preMateFen?: string): Promise<boolean> {
  const vkey = await loadVerificationKey();
  const inputs = preMateFen ? publicMateInputs(preMateFen) : puzzlePublicInputs(puzzle);
  return groth16.verify(vkey, publicSignals(inputs), proof);
}

export function canProveMateInOne(puzzle: Puzzle): boolean{
  if (puzzle.tier !== "easy"){
    return false;
  }
  try {
    puzzlePublicInputs(puzzle);
    return true;
  } catch {
    return false;
  }
}
/// Runs mate-in-1 prover off the main thread, so the UI stays responsive.
/// receives { puzzle, move }. Replies with a proof or a error.

import { groth16, type Groth16Proof } from "snarkjs";
import type { Puzzle } from "../game/types";
import { moveToCircuitInput, puzzlePublicInputs } from "./mate-in-one";

// so index.ts can use the same types.
export type ProveRequest = { puzzle: Puzzle; move: string };
export type ProveResponse =
    | { ok: true; proof: Groth16Proof; ms: number }
    | { ok: false; error: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

const BASE = `${import.meta.env.BASE_URL}circuits/mate1-w-v1/`;
const WASM_URL = `${BASE}mate-in-one.wasm`;
const ZKEY_URL = `${BASE}mate-in-one_final.zkey`;

ctx.onmessage = async (event: MessageEvent<ProveRequest>) => {
    const startTime = performance.now();
    try {
        const input = { ...puzzlePublicInputs(event.data.puzzle), ...moveToCircuitInput(event.data.move) };
        const { proof } = await groth16.fullProve(input, WASM_URL, ZKEY_URL);

        let ms = performance.now() - startTime;
        const reply: ProveResponse = { ok: true, proof, ms };
        ctx.postMessage(reply);
    } catch (err) {
        const reply: ProveResponse = { ok: false, error: err instanceof Error ? err.message : String(err) };
        ctx.postMessage(reply);
    }
};
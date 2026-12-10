/// Runs mate-in-1 prover off the main thread, so the UI stays responsive.
/// Receives a puzzle, mating move, and optional catalog position.

import { groth16, type Groth16Proof } from "snarkjs";
import type { Puzzle } from "../game/types";
import { publicMateInputs } from "./mate-inputs";
import { moveToCircuitInput, puzzlePublicInputs } from "./mate-in-one";

// so index.ts can use the same types.
export type ProveRequest = { puzzle: Puzzle; move: string; preMateFen?: string };
export type ProveResponse =
    | { ok: true; proof: Groth16Proof; ms: number }
    | { ok: false; error: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

const BASE = `${import.meta.env.BASE_URL}circuits/mate1-w-v1/`;
const WASM_URL = `${BASE}mate-in-one.wasm`;

const ZKEY_URL = `${BASE}mate-in-one_final.zkey`;
// Comma-separated part URLs, in order. Unset = use the local single file (dev). Supabase limits
// so zkey gets split
const ZKEY_PARTS: string[] = ((import.meta.env.VITE_ZKEY_PARTS as string | undefined) ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean);

async function loadZkey(): Promise<string | Uint8Array> {
    if (ZKEY_PARTS.length === 0) return ZKEY_URL;
    const parts = await Promise.all(ZKEY_PARTS.map(async (url) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`Could not load proving key part (HTTP ${r.status})`);
        return new Uint8Array(await r.arrayBuffer());
    }));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of parts) { out.set(p, offset); offset += p.length; }
    return out;
}

ctx.onmessage = async (event: MessageEvent<ProveRequest>) => {
    const startTime = performance.now();
    try {
        const { puzzle, move, preMateFen } = event.data;
        const inputs = preMateFen ? publicMateInputs(preMateFen) : puzzlePublicInputs(puzzle);
        const input = { ...inputs, ...moveToCircuitInput(move) };
        const { proof } = await groth16.fullProve(input, WASM_URL, await loadZkey());

        let ms = performance.now() - startTime;
        const reply: ProveResponse = { ok: true, proof, ms };
        ctx.postMessage(reply);
    } catch (err) {
        const reply: ProveResponse = { ok: false, error: err instanceof Error ? err.message : String(err) };
        ctx.postMessage(reply);
    }
};
// Copied from src/crypto/mate-in-one.ts. Do not edit here; edit the source and re-copy.
// Kept identical by src/supabase-shared.test.ts.
import { Chess, type Square}from "chess.js"
import {applyUciMove} from "../game/moves.ts";
import type {Puzzle} from "../game/types.ts";
import { publicMateInputs, squareIndex } from "./mate-inputs.ts";

export type MatePublicInputs = { board: number[]; replySources: number[]; replyDestinations: number[] };
export type MatePrivateInputs = { source: number; destination: number };
export type MateCircuitInput = MatePublicInputs & MatePrivateInputs;

export function puzzlePublicInputs(puzzle: Puzzle): MatePublicInputs {
    let chess = new Chess(puzzle.startFen);
    applyUciMove(chess, puzzle.setupMove);
    return publicMateInputs(chess.fen())
}

export function moveToCircuitInput(uci: string): MatePrivateInputs {
    if (!/^[a-h][1-8][a-h][1-8]$/.test(uci)) {
        throw new Error(`Cannot move circuit: ${uci} (needs plain 4-character UCI, no promotion)`);
    }
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    return { source: squareIndex(from as Square), destination: squareIndex(to as Square) };
}

export function publicSignals(inputs: MatePublicInputs): string[]{
    return [...inputs.board, ...inputs.replySources, ...inputs.replyDestinations].map(String);
}
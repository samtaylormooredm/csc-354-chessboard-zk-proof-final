import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Puzzle } from "../game/types";
import { moveToCircuitInput, publicSignals, puzzlePublicInputs, type MatePublicInputs } from "./mate-in-one";

/**
 * PINNED. The proving key and every proof depend on this exact signal order and format.
 * If one of these expectations has to change, the circuit changed: recompile, redo the
 * setup and bump the circuit version. Don't just edit the expectation.
 */

const easy = JSON.parse(readFileSync("public/puzzles/easy.json", "utf8")) as Puzzle[];

function puzzle(id: string): Puzzle {
    const p = easy.find((x) => x.id === id);
    if (!p) throw new Error(`test puzzle ${id} not found`);
    return p;
}

describe("publicSignals", () => {
    it("orders signals board, replySources, replyDestinations", () => {
        const inputs: MatePublicInputs = {
            board: new Array<number>(64).fill(7),
            replySources: new Array<number>(8).fill(8),
            replyDestinations: new Array<number>(8).fill(9),
        };
        const signals = publicSignals(inputs);

        expect(signals).toHaveLength(80);
        expect(signals.slice(0, 64)).toEqual(new Array(64).fill("7"));
        expect(signals.slice(64, 72)).toEqual(new Array(8).fill("8"));
        expect(signals.slice(72, 80)).toEqual(new Array(8).fill("9"));
    });

    it("every entry is string", () => {
        const inputs: MatePublicInputs = {
            board: new Array<number>(64).fill(7),
            replySources: new Array<number>(8).fill(8),
            replyDestinations: new Array<number>(8).fill(9),
        };
        const signals = publicSignals(inputs);

        expect(signals.every((s) => typeof s === "string")).toEqual(true);
    });
});

describe("moveToCircuitInput", () => {
    it("d7 to e8 goes from 51 to 60", () => {
        expect(moveToCircuitInput("d7e8")).toEqual({ source: 51, destination: 60 });
    });

    it("a1 to h8 goes from 0 to 63", () => {
        expect(moveToCircuitInput("a1h8")).toEqual({ source: 0, destination: 63 });
    });

    it("reject moves circuit cant express", () => {
        const moves: string[] = ["e7e8q", "E2E4", "e2e4 ", "e9e4", "e2", ""];
        for (const move of moves) {
            expect(() => moveToCircuitInput(move)).toThrow();
        }
    });
});

describe("puzzlePublicInputs", () => {
    it("builds the pinned reply list for 001cr", () => {
        const inputs = puzzlePublicInputs(puzzle("001cr"));

        expect(inputs.board).toHaveLength(64);
        expect(inputs.replySources).toEqual([46, 46, 0, 0, 0, 0, 0, 0]);
        expect(inputs.replyDestinations).toEqual([39, 53, 0, 0, 0, 0, 0, 0]);
    });

    it("000rz throws, black to move", () => {
        expect(() => puzzlePublicInputs(puzzle("000rZ"))).toThrow(/White to move/);
    });

    it("00j1r throws, black to move", () => {
        expect(() => puzzlePublicInputs(puzzle("00j1r"))).toThrow(/12 reply slots/);
    });
});
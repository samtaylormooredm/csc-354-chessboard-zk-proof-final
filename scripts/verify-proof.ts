/**
 * Verifier CLI: replays a submitted solution against the deterministic Stockfish defender.
 *
 *   pnpm verify --puzzle <id> --moves "e2e4 d1h5 ..."   [--json]
 *
 * Uses the same replay() as the UI and the Node Stockfish adapter.
 * Exit code: 0 = mate, 1 = not a mate (failed or incomplete), 2 = invalid input or error.
 */
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { IllegalMoveError } from "../src/game/moves";
import { TIERS, type Puzzle } from "../src/game/types";
import { publicSignals, puzzlePublicInputs } from "../src/crypto/mate-in-one";
import { groth16, type Groth16Proof } from "snarkjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = 'pnpm verify-proof --puzzle <id> --proof <path>';

class UsageError extends Error {}

async function findPuzzle(id: string): Promise<Puzzle> {
    for (const tier of TIERS) {
        const puzzles = JSON.parse(await readFile(resolve(ROOT, `public/puzzles/${tier}.json`), "utf8")) as Puzzle[];
        const puzzle = puzzles.find((p) => p.id === id);
        if (puzzle) return puzzle;
    }
    throw new UsageError(`Unknown puzzle id "${id}" (ids are case-sensitive).`);
}

async function main(): Promise<number> {
    let values: { puzzle?: string; proof?: string; json?: boolean };
    try {
        ({ values } = parseArgs({
            // pnpm may forward a literal "--" before the script's own arguments.
            args: process.argv.slice(2).filter((arg) => arg !== "--"),
            options: { puzzle: { type: "string" }, proof: { type: "string" }, json: { type: "boolean" } },
        }));
    } catch (err) {
        throw new UsageError(err instanceof Error ? err.message : String(err));
    }

    if (!values.puzzle || !values.proof) {
        throw new UsageError("Both --puzzle and --proof are required.");
    }

    const puzzle = await findPuzzle(values.puzzle);

    let proof: Groth16Proof, vkey: unknown;
    try {
        proof = JSON.parse(await readFile(resolve(values.proof), "utf8")) as Groth16Proof;
        vkey = JSON.parse(await readFile(resolve(ROOT, "build/keys/verification_key.json"), "utf8"));
    } catch (err) {
        throw new UsageError(`Could not read proof or verification key: ${err instanceof Error ? err.message : String(err)}`);
    }

    let signals: string[];
    try {
        signals = publicSignals(puzzlePublicInputs(puzzle));
    } catch (err) {
        throw new UsageError(`Puzzle ${puzzle.id} isn't supported by this circuit: ${err instanceof Error ? err.message : String(err)}`);
    }

    const ok = await groth16.verify(vkey, signals, proof);

    console.log(values.json ? JSON.stringify({ puzzleId: puzzle.id, valid: ok }) : `${puzzle.id}: ${ok ? "valid" : "INVALID"}`);
    if (ok) return 0;

    return 1;
}

main().then(
    (code) => process.exit(code),
    (err: unknown) => {
        if (err instanceof UsageError) console.error(`${err.message}\n${USAGE}`);
        else console.error(err);
        process.exit(2);
    },
);

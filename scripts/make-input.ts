// Usage: node scripts/make-input.mjs <puzzleId> [uciMove]
// Writes build/proofs/<puzzleId>/expected-public.json (what a verifier rebuilds from the puzzle id alone)
// and, if a move is given, input.json (the prover's full input, including the private move).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {Chess, type Square} from "chess.js";
import { publicMateInputs, squareIndex } from "../src/crypto/mate-inputs";

const ROOT = new URL("../", import.meta.url);
const [puzzleId, move] = process.argv.slice(2);
if (!puzzleId) { console.error("usage: make-input.mjs <puzzleId> [uciMove]"); process.exit(2); }

const puzzle = ["easy", "medium", "hard"]
    .flatMap((t) => JSON.parse(readFileSync(new URL(`public/puzzles/${t}.json`, ROOT), "utf8")))
    .find((p) => p.id === puzzleId);
if (!puzzle) { console.error(`unknown puzzle ${puzzleId}`); process.exit(2); }

const game = new Chess(puzzle.startFen);
const s = puzzle.setupMove;
game.move({ from: s.slice(0, 2), to: s.slice(2, 4), promotion: s[4] });
const pub = publicMateInputs(game.fen());

const dir = new URL(`build/proofs/${puzzleId}/`, ROOT);
mkdirSync(dir, { recursive: true });
// Public signal order = declaration order in MateInOne: board, replySources, replyDestinations.
const expected = [...pub.board, ...pub.replySources, ...pub.replyDestinations].map(String);
writeFileSync(new URL("expected-public.json", dir), JSON.stringify(expected) + "\n");

if (move) {
    if (!/^[a-h][1-8][a-h][1-8]$/.test(move)) { console.error("move must be plain lowercase UCI like d1h5"); process.exit(2); }
    const input = { ...pub, source: squareIndex(move.slice(0, 2) as Square), destination: squareIndex(move.slice(2, 4) as Square) };
    writeFileSync(new URL("input.json", dir), JSON.stringify(input) + "\n");
}
console.log(`wrote ${new URL(".", dir).pathname}`);
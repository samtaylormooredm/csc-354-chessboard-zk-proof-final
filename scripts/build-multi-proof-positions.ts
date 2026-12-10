/** Curate finale positions reached by replaying Lichess lines against the pinned defender. */
import { readFileSync, writeFileSync } from "node:fs";
import { Chess, type Move } from "chess.js";
import { publicMateInputs } from "../src/crypto/mate-inputs";
import { createNodeDefender } from "../src/engine/stockfish-node";
import { applyUciMove } from "../src/game/moves";
import type { Puzzle } from "../src/game/types";

const lines = JSON.parse(readFileSync("data/lichess-lines.json", "utf8")) as Record<string, string>;

function ordinary(move: Move): boolean {
  return !move.isPromotion() && !move.isEnPassant() && !move.isKingsideCastle() && !move.isQueensideCastle();
}

const catalog: Array<{ puzzle: Puzzle; preMateFen: string }> = [];
for (const tier of ["medium", "hard"] as const) {
  const puzzles = JSON.parse(readFileSync(`public/puzzles/${tier}.json`, "utf8")) as Puzzle[];
  for (const puzzle of puzzles) {
    const board = new Chess(puzzle.startFen);
    applyUciMove(board, puzzle.setupMove);
    if (board.turn() !== "w") continue;

    const line = lines[puzzle.id]?.split(" ");
    const prefixPlies = 2 * (puzzle.par - 1);
    if (!line || line[0] !== puzzle.setupMove || line.length !== prefixPlies + 2) continue;

    const engine = createNodeDefender(puzzle.engine);
    let followed = 0;
    try {
      for (let ply = 1; ply <= prefixPlies; ply++) {
        const move = ply % 2 === 1 ? line[ply] : await engine.reply(board.fen());
        if (!move || (ply < prefixPlies && move !== line[ply])) break;
        if (!ordinary(applyUciMove(board, move)) || board.isGameOver()) break;
        followed++;
      }
    } finally {
      engine.terminate();
    }

    if (followed !== prefixPlies || !board.moves({ verbose: true }).some(
      (move) => ordinary(move) && move.san.endsWith("#"),
    )) continue;

    const preMateFen = board.fen();
    try {
      publicMateInputs(preMateFen);
    } catch {
      continue;
    }

    catalog.push({ puzzle, preMateFen });
  }
}

const json = JSON.stringify(catalog, null, 2) + "\n";
writeFileSync("src/game/multi-proof-positions.json", json);
writeFileSync("supabase/functions/_shared/puzzles/multi-proof-positions.json", json);

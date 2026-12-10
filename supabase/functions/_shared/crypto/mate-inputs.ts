// Copied from src/crypto/mate-inputs.ts. Do not edit here; edit the source and re-copy.
// Kept identical by src/supabase-shared.test.ts.
import { Chess, type Move, type Square } from "chess.js";

const MAX_REPLIES = 8; // Must match MateInOne(0, 8).
const pieceCodes = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

export function squareIndex(square: Square) {
  return (Number(square[1]) - 1) * 8 + square.charCodeAt(0) - "a".charCodeAt(0);
}

function isSpecialMove(move: Move) {
  return move.isPromotion() || move.isEnPassant()
    || move.isKingsideCastle() || move.isQueensideCastle();
}

export function encodeBoard(chess: Chess): number[] {
  const board = new Array(64).fill(0);
  for (const piece of chess.board().flat()) {
    if (piece) {
      board[squareIndex(piece.square)] =
        pieceCodes[piece.type] + (piece.color === "b" ? 6 : 0);
    }
  }
  return board;
}

export function publicMateInputs(fen: string) {
  const start = new Chess(fen);
  if (start.turn() !== "w") {
    throw new Error("This circuit expects White to move.");
  }

  const board = encodeBoard(start);

  const replies = new Map<number, [number, number]>();

  for (const move of start.moves({ verbose: true })) {
    if (isSpecialMove(move)) continue;

    const next = new Chess(move.after);
    if (!next.isCheck()) continue;

    for (const reply of next.moves({ verbose: true })) {
      if (isSpecialMove(reply)) {
        throw new Error("This puzzle has a special-move defense the circuit doesn't support.");
      }

      const from = squareIndex(reply.from);
      const to = squareIndex(reply.to);
      replies.set(64 * from + to, [from, to]);
    }
  }

  const moves = [...replies.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, move]) => move);

  if (moves.length > MAX_REPLIES) {
    throw new Error(`Puzzle needs ${moves.length} reply slots. This circuit has ${MAX_REPLIES}.`);
  }

  // a1 → a1 always returns legal=0, so it is safe padding.
  while (moves.length < MAX_REPLIES) moves.push([0, 0]);

  return {
    board,
    replySources: moves.map(([from]) => from),
    replyDestinations: moves.map(([, to]) => to),
  };
}

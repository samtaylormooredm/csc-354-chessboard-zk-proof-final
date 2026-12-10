/** Replays each catalog puzzle against Stockfish and checks the old and extended circuits. */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { moveToCircuitInput } from "../src/crypto/mate-in-one";
import { encodeBoard, publicMateInputs } from "../src/crypto/mate-inputs";
import { createNodeDefender } from "../src/engine/stockfish-node";
import multiProofPositions from "../src/game/multi-proof-positions.json";
import { applyUciMove, moveToUci } from "../src/game/moves";
import { replay } from "../src/game/replay";
import type { Puzzle } from "../src/game/types";

type Witness = { calculateWitness(input: object, sanityCheck: boolean): Promise<unknown> };
type WitnessFactory = (wasm: Uint8Array) => Promise<Witness>;

const require = createRequire(import.meta.url);
const lines = JSON.parse(readFileSync("data/lichess-lines.json", "utf8")) as Record<string, string>;
const calculators = new Map<string, Witness>();
const negativeCasesRun = new Set<string>();
const countedSignals = new Set<string>();

async function calculator(circuit: string): Promise<Witness> {
  const existing = calculators.get(circuit);
  if (existing) return existing;

  const dir = `../build/circuits/${circuit}_js`;
  // Circom generates CommonJS. The compile instructions add its package boundary.
  const build = require(`${dir}/witness_calculator.js`) as WitnessFactory;
  const artifact = circuit === "mate-in-one" ? "public/circuits/mate1-w-v1/mate-in-one.wasm" :
    `build/circuits/${circuit}_js/${circuit}.wasm`;
  const witness = await build(readFileSync(artifact));
  calculators.set(circuit, witness);
  return witness;
}

async function rejects(witness: Witness, input: object, label: string): Promise<void> {
  try {
    await witness.calculateWitness(input, true);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Assert Failed")) return;
    throw error;
  }
  throw new Error(`Unexpectedly accepted ${label}`);
}

for (const entry of multiProofPositions) {
  const { puzzle, preMateFen } = entry as { puzzle: Puzzle; preMateFen: string };
  const circuit = puzzle.tier === "medium" ? "mate-in-two" : "mate-in-three";
  const starting = new Chess(puzzle.startFen);
  applyUciMove(starting, puzzle.setupMove);
  const playerPrefix = lines[puzzle.id]?.split(" ").slice(1, -1).filter((_, i) => i % 2 === 0);
  if (!playerPrefix || playerPrefix.length !== puzzle.par - 1) throw new Error(`Missing prefix for ${puzzle.id}`);

  const engine = createNodeDefender(puzzle.engine);
  let replayed: Awaited<ReturnType<typeof replay>>;
  try {
    replayed = await replay(puzzle, playerPrefix, engine);
  } finally {
    engine.terminate();
  }
  if (replayed.result !== "incomplete") throw new Error(`Invalid prefix for ${puzzle.id}`);

  const prefix = replayed.fullLineUci.slice(1);
  const beforeMate = new Chess(starting.fen());
  for (const move of prefix) applyUciMove(beforeMate, move);
  if (beforeMate.fen() !== preMateFen) throw new Error(`Catalog mismatch for ${puzzle.id}`);

  const ordinaryMoves = beforeMate.moves({ verbose: true }).filter((move) =>
    !move.isPromotion() && !move.isEnPassant() && !move.isKingsideCastle() && !move.isQueensideCastle(),
  );
  const mate = ordinaryMoves.find((move) => move.san.endsWith("#"));
  if (!mate) throw new Error(`No supported checkmate for ${puzzle.id}`);

  const inputs = publicMateInputs(preMateFen);
  const signalKey = JSON.stringify(inputs);
  if (countedSignals.has(signalKey)) throw new Error(`Duplicate public proof position for ${puzzle.id}`);
  countedSignals.add(signalKey);

  const finalMove = moveToCircuitInput(moveToUci(mate));
  await (await calculator("mate-in-one")).calculateWitness({ ...inputs, ...finalMove }, true);

  const moves = [...prefix.map(moveToCircuitInput), finalMove];
  const multiInputs = {
    startingBoard: encodeBoard(starting),
    catalogBoard: inputs.board,
    replySources: inputs.replySources,
    replyDestinations: inputs.replyDestinations,
    sources: moves.map(({ source }) => source),
    destinations: moves.map(({ destination }) => destination),
  };
  const witness = await calculator(circuit);
  await witness.calculateWitness(multiInputs, true);

  if (negativeCasesRun.has(circuit)) continue;
  negativeCasesRun.add(circuit);
  await rejects(witness, {
    ...multiInputs,
    destinations: [multiInputs.sources[0], ...multiInputs.destinations.slice(1)],
  }, `${circuit} illegal prefix move`);
  await rejects(witness, {
    ...multiInputs,
    catalogBoard: multiInputs.startingBoard,
  }, `${circuit} wrong catalog board`);
  const nonMate = ordinaryMoves.find((move) => !move.san.endsWith("#"));
  if (!nonMate) throw new Error(`Missing negative final move for ${puzzle.id}`);
  const badFinale = moveToCircuitInput(moveToUci(nonMate));
  await rejects(witness, {
    ...multiInputs,
    sources: [...multiInputs.sources.slice(0, -1), badFinale.source],
    destinations: [...multiInputs.destinations.slice(0, -1), badFinale.destination],
  }, `${circuit} legal move that does not mate`);
  writeFileSync(`build/circuits/${circuit}-sample-input.json`, JSON.stringify(multiInputs) + "\n");
}

if (negativeCasesRun.size !== 2) throw new Error("Both extended circuits must have catalog positions");
console.log(`Checked ${countedSignals.size} catalog puzzles and both extended circuits.`);

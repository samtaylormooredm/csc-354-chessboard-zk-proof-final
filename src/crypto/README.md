# src/crypto: hand-written by the team

**This folder is written by hand by the project team, including the Circom circuits
(`*.circom`). Claude (and any other AI assistant) must not implement it.**

The commitment functions are still stubs. Each throws `new Error("NotImplemented")`:

| Function | Purpose |
| --- | --- |
| `commitSolution(canonical, playerId)` | Commit to a solution without revealing it |
| `verifyOpening(commitment, canonical, playerId, opening)` | Check an opening against a commitment |
| `commitMoveCount(k)` | Commit to the number of moves used |

The mate-in-1 proof functions in `index.ts` are real (see below):

| Function | Purpose |
| --- | --- |
| `proveMateInOne(puzzle, move)` | Groth16 proof that `move` mates, made in a Web Worker |
| `verifyMateInOne(puzzle, proof)` | Verify a proof against public inputs rebuilt from `puzzle` |
| `canProveMateInOne(puzzle)` | Easy-tier puzzle the circuit supports |

Rules for AI assistants working in this repository:

- Do not fill in the stubs or add new cryptographic code here or anywhere else.
- Do not add cryptography libraries to the project on your own. The team approved `snarkjs`
  (0.7.6, plus `@types/snarkjs`) for Groth16 proving and verifying; nothing else.
- Do not generate salts, hashes, nonces, or keys anywhere (including tests and the UI), and do
  not rerun the trusted setup.
- Changing the signatures is the team's call; ask first.

What the rest of the app provides to this folder:

- `canonicalSolution(puzzle, playerMovesUci)` in `src/game/canonical.ts` produces the exact
  string to commit to: `v1|<puzzleId>|<engineVersion>|<nodes>|<move1> <move2> ...`.
  Its format is pinned by tests in `src/game/canonical.test.ts`.
- `replay(puzzle, playerMovesUci, defender)` in `src/game/replay.ts` deterministically
  re-plays a solution; `pnpm verify` wraps it as a CLI.
- The UI calls `commitSolution(...)` from the "Submit solution" button. While the stub throws
  `NotImplemented`, the UI shows the canonical string instead.

## Mate-in-1 proof

The player proves they know a mating move without revealing it.

- Circuit: `MateInOne(0, 8)` in `mate-in-one.circom`, built from the templates in
  `apply-move.circom`, `is-square-attacked.circom`, `king-safety.circom` and
  `piece-movement.circom` (each has a `*-test.circom`). White to move only, up to 8 defender
  reply slots, no promotion, en passant or castling. Covers 47 of the 100 easy puzzles.
- Public inputs (80 signals, order pinned by `mate-in-one.test.ts`): `board[64]`,
  `replySources[8]`, `replyDestinations[8]`. Private: `source`, `destination` (the player's
  move).
- `mate-inputs.ts`: FEN to public inputs. Throws for positions the circuit can't express.
- `mate-in-one.ts` (browser and Node): `puzzlePublicInputs`, `moveToCircuitInput`,
  `publicSignals`.
- `prove-worker.ts`: Web Worker running `groth16.fullProve`.
- **The verifier always rebuilds the public inputs from the puzzle and never trusts
  prover-supplied ones.** The leaderboard uses the original Easy starting board or the
  pre-mate position from its bundled Medium/Hard catalog. The terminal `pnpm verify-proof`
  command verifies Easy proofs.

Artifacts live in `public/circuits/mate1-w-v1/`: `mate-in-one.wasm`, `verification_key.json`
and `mate-in-one_final.zkey`. The zkey (83 MB) is gitignored; get it from the team, don't
regenerate it. A fresh setup produces different keys and invalidates every proof. Changing the
circuit means a recompile, a new setup and a new version folder (`mate1-w-v2`).

Rebuilding (team only; build output goes in gitignored `build/`):

```bash
mkdir -p build/circuits
circom src/crypto/mate-in-one.circom --r1cs --wasm --sym -o build/circuits
# The repo is "type": "module"; the generated witness code is CommonJS.
echo '{"type":"commonjs"}' > build/circuits/mate-in-one_js/package.json
```

Then the Groth16 setup with the PSE Perpetual Powers of Tau file `ppot_0080_18.ptau`
(`https://pse-trusted-setup-ppot.s3.eu-central-1.amazonaws.com/pot28_0080/ppot_0080_18.ptau`;
the old Hermez URL is dead): `snarkjs groth16 setup`, `snarkjs zkey contribute`,
`snarkjs zkey verify`, `snarkjs zkey export verificationkey`.

Dev checks: `pnpm tsx scripts/witness-test.ts` (circuit vs chess.js on every supported easy
puzzle and legal move; needs `build/circuits`) and `pnpm tsx scripts/make-input.ts <puzzleId>
[uciMove]` (writes `build/proofs/<id>/expected-public.json`, plus `input.json` with a move).

## Medium and Hard catalog

The app uses the same deployed mate-in-one keys for all tiers. For Medium and Hard, the
browser checks that the successful line reached the catalog position and proves the final
move from that position. The leaderboard looks up the same position from the original puzzle
ID. The catalog positions are public and may reveal the earlier moves by inference. For
each puzzle, the catalog records one position that the pinned Stockfish defender reaches
along a supported line. Build the catalog with
`node --import tsx scripts/build-multi-proof-positions.ts` and copy the result to
`supabase/functions/_shared/puzzles/multi-proof-positions.json`.

## Full-line circuit extension

`mate-in-two.circom` checks three half-moves and `mate-in-three.circom` checks five. The
source and destination of each move are private inputs. The verifier supplies the public
starting board after the setup move, the trusted pre-mate catalog board, and the eight pairs
of candidate replies. The circuit checks legal ordinary moves for alternating sides, ties
the replay to the catalog board, and applies the original checkmate constraints to the
last move. Intermediate boards are computed inside the proof. Stockfish reachability is
established by the catalog builder. The circuit checks the legality of the private line,
and the public catalog board may reveal parts of that line by inference.

Compile and check the extension locally:

```bash
mkdir -p build/circuits
for name in mate-in-one mate-in-two mate-in-three; do
  circom "src/crypto/${name}.circom" --r1cs --wasm --sym -o build/circuits
  printf '{"type":"commonjs"}\n' > "build/circuits/${name}_js/package.json"
done
node --import tsx scripts/check-multi-circuits.ts
```

The script checks the current catalog and writes one sample input per new circuit to
gitignored `build/circuits/`. The extension is ready for a circuit-specific Groth16
phase 2 setup for each circuit. Deploying those circuits also requires versioned proving
and verification artifacts and selecting the corresponding version in the app and
leaderboard. The current deployed format remains `mate1-w-v1`.

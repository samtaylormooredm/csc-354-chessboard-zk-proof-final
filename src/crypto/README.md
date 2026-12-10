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
| `proveMateInOne(puzzle, move, preMateFen?)` | Generate a mating-move proof in a Web Worker from the Easy start or catalog position |
| `verifyMateInOne(puzzle, proof, preMateFen?)` | Verify a proof in the browser against the same position used to generate it |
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
- The leaderboard and the CLI share `checkSubmission`. It rebuilds public inputs from the
  bundled Easy starting board or from the cataloged position for a Medium or Hard puzzle.
  The client supplies the puzzle ID and proof.

## Medium and Hard catalog

`src/game/multi-proof-positions.json` records one reachable pre-mate position per puzzle,
along with the original puzzle and engine settings. The same catalog is bundled with
`submit-proof`. Build both copies with
`node --import tsx scripts/build-multi-proof-positions.ts`.
The catalog position is public. The proof covers the final mating move from that
position, and earlier moves can sometimes be inferred from the public board.

## Proof artifacts

The compiled WASM and verification key are in `public/circuits/mate1-w-v1/`. The browser
loads the matching proving key from the public URLs in `VITE_ZKEY_PARTS`, or uses the local
`mate-in-one_final.zkey` fallback. A new circuit version needs its own keys and artifact folder.
Keep the existing key pair together for this deployment.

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

# csc-354-chessboard-zk-proof-final

Chess puzzle competition for CSC 354. Players solve "mate in N" puzzles against a
deterministic Stockfish defender; fewest moves to checkmate wins. Tiers: easy = mate in 1,
medium = mate in 2, hard = mate in 3. The cryptography (commitments, zero-knowledge proofs) is
written by hand by the team in `src/crypto`. The commitments are still stubbed out; a Groth16
proof (Circom + snarkjs) checks the mating move. Easy proofs use the starting
position. Medium and Hard proofs use a position reached by replaying a curated line against
Stockfish. The leaderboard verifier picks that position from its own catalog using the
original puzzle ID. The final move stays private.

The picker shows 47 Easy, 45 Medium, and 47 Hard puzzles. Each Medium or Hard puzzle has one
catalog position before mate. A different line can checkmate and still fall outside that
catalog. See [the circuit notes](src/crypto/README.md) for the full-line circuit extension.

The proving key `public/circuits/mate1-w-v1/mate-in-one_final.zkey` (83 MB) is not in git;
get a copy from the team. Don't regenerate it: new keys invalidate existing proofs.

## Run it

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `pnpm test` | Fast unit tests (game logic, canonical format, all 300 puzzles with ScriptedDefender) |
| `pnpm test:engine` | Slow tests: real Stockfish determinism in Node |
| `pnpm typecheck` / `pnpm build` | Type check / production build into `dist/` |
| `pnpm build-puzzles` | Rebuild `public/puzzles/*.json` from the Lichess database (downloads ~310 MB into `.cache/`) |
| `pnpm verify --puzzle <id> --moves "e8e1 e1f1"` | Replay a solution; prints result, move count, full line, canonical string |
| `pnpm engine:node-results` | Record Node engine moves for 20 positions; then open `/engine-compare.html` in `pnpm dev` to compare with the browser |
| `pnpm verify-proof --puzzle <id> --proof <path>` | Verify a mate-in-1 proof (public inputs rebuilt from the puzzle) |
| `pnpm tsx scripts/witness-test.ts` | Check the compiled circuit (in `build/`) against chess.js on every supported easy puzzle |
| `pnpm tsx scripts/make-input.ts <id> [uciMove]` | Write `build/proofs/<id>/expected-public.json` (and `input.json` with a move) |

`pnpm verify` exits 0 for a mate, 1 for failed/incomplete, 2 for rejected input (illegal move,
unknown puzzle, moves after the game ended). `pnpm verify-proof` exits 0 for a valid proof,
1 for invalid, 2 for rejected input or an unsupported puzzle. Add `--json` to either for
machine-readable output.

## How it fits together

- `src/game` — pure TypeScript rules: attempt state machine, `replay()`, `canonicalSolution()`.
- `src/engine` — `Defender` interface, shared UCI driver, Stockfish adapters (browser Web
  Worker, Node child process), `ScriptedDefender` for tests.
- `src/crypto` — team-owned. Commitment stubs (throw `NotImplemented`), the mate-in-1 Circom
  circuit, its input builder, prover Web Worker and snarkjs proof functions. See
  `src/crypto/README.md`.
- `src/ui` — React app.
- `scripts` — puzzle builder, verifier CLIs (replay and proof), engine comparison, circuit dev.
- `public/circuits/mate1-w-v1` — compiled circuit and Groth16 keys.

The canonical solution string the crypto commits to is

```
v1|<puzzleId>|<engineVersion>|<nodes>|<move1> <move2> ...
```

See `CLAUDE.md` for the project rules (no AI-written crypto, determinism, canonical format).

## Credits and licenses

- Puzzles: [Lichess puzzle database](https://database.lichess.org/#puzzles), CC0.
- Engine: [stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.1 (lite, single-threaded), GPL-3.0.
  A deployed build ships the engine files, so GPL terms apply to distribution.
- Board and pieces: [react-chessboard](https://github.com/Clariity/react-chessboard) default pieces, MIT.
  Rules: [chess.js](https://github.com/jhlywa/chess.js), BSD-2-Clause.
- Proofs: [snarkjs](https://github.com/iden3/snarkjs) 0.7.6, GPL-3.0; circuits compiled with
  [Circom](https://github.com/iden3/circom). Setup uses PSE Perpetual Powers of Tau.

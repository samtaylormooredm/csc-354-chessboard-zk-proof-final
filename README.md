# Zero-Knowledge Mate

[Play the live demo](https://crypto-chess-amber.vercel.app/)

Zero-Knowledge Mate is a CSC 354 project that lets players solve chess puzzles against
deterministic Stockfish and submit a proof without sending the mating move. The leaderboard
counts distinct verified puzzles for each signed-in player.

## How proofs work

The picker includes 47 Easy, 45 Medium, and 47 Hard puzzles. All three tiers use the same
Groth16 mate-in-one circuit.

- Easy proofs use the starting position after the setup move.
- For Medium and Hard, the catalog records one position before mate per puzzle. The builder
  reaches it from the starting position by replaying one or two rounds against the pinned
  Stockfish defender. The browser offers a proof when the player reaches that position.
- The browser sends the original puzzle ID and proof. The server looks up the trusted
  position for that ID and rebuilds the public inputs before recording the solve.

The proof leaves the final move out of the submission. The catalog position is public, so
earlier moves may be inferred, and alternate winning lines can fall outside the catalog.
The proof is bound to the puzzle position. The signed-in account determines where a solve
is recorded. The proof itself carries no account identity.

## Run it

```bash
npx --yes pnpm@11 install --frozen-lockfile
npx --yes pnpm@11 dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. Add these values to
`.env.local` in the project root for the full demo. Use the same values when configuring the
frontend deployment.

| Variable | Value |
| --- | --- |
| `VITE_ZKEY_PARTS` | Ordered, comma-separated public URLs for the proving-key parts |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable key or legacy anon key |

For local proof generation, a matching `mate-in-one_final.zkey` in
`public/circuits/mate1-w-v1/` is the fallback when `VITE_ZKEY_PARTS` is unset.
The shared leaderboard needs the migration in `supabase/migrations/` and the
`submit-proof` Edge Function deployed to the same Supabase project.

| Command | What it does |
| --- | --- |
| `pnpm test` | Fast unit tests (game logic, canonical format, all 300 puzzles with ScriptedDefender) |
| `pnpm test:engine` | Slow tests: real Stockfish determinism in Node |
| `pnpm typecheck` / `pnpm build` | Type check / production build into `dist/` |
| `pnpm build-puzzles` | Rebuild `public/puzzles/*.json` from the Lichess database (downloads ~310 MB into `.cache/`) |
| `node --import tsx scripts/build-multi-proof-positions.ts` | Rebuild the Medium and Hard proof catalog for the browser and Supabase |
| `pnpm verify --puzzle <id> --moves "e8e1 e1f1"` | Replay a solution; prints result, move count, full line, canonical string |
| `pnpm engine:node-results` | Record Node engine moves for 20 positions; then open `/engine-compare.html` in `pnpm dev` to compare with the browser |
| `pnpm verify-proof --puzzle <id> --proof <path>` | Verify a proof with the same puzzle catalog and verification key as the leaderboard |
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
- `supabase/` — sign-in-backed leaderboard storage, its database migration, and the
  `submit-proof` Edge Function.
- `scripts` — puzzle builder, verifier CLIs (replay and proof), engine comparison, circuit dev.
- `public/circuits/mate1-w-v1` — compiled circuit and Groth16 keys.

The commitment stubs are reserved for this canonical solution format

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

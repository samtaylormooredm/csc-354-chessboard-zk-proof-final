# Chess Puzzle Competition (CSC 354 final project)

Players solve "mate in N" puzzles against a deterministic chess engine; fewest moves to
checkmate wins. The team hand-writes the cryptography (commitments, zero-knowledge proofs) so
solutions stay secret.

## Hard rules

### 1. No AI-written crypto. Ever.
- `src/crypto/` is **hand-written by the team**, including the Circom circuits
  (`src/crypto/*.circom`). Claude must NOT implement it.
- Do not implement any cryptography anywhere, do not add crypto libraries on your own, and do
  not generate salts, hashes, or keys (no `crypto.subtle`, `node:crypto`, `randomBytes`, hashing
  packages...).
- The team approved `snarkjs` (0.7.6, plus `@types/snarkjs`) for Groth16 proving/verifying.
  That approval covers nothing else.
- The commitment functions (`commitSolution`, `verifyOpening`, `commitMoveCount`) are stubs that
  `throw new Error("NotImplemented")`. Leave them. The UI uses the mate-in-one proof flow.
- The mate-in-1 proof functions (`proveMateInOne`, `verifyMateInOne`, `canProveMateInOne`) are
  real. See `src/crypto/README.md`. The verifier rebuilds public inputs from the Easy starting
  board or the bundled Medium/Hard catalog position.
- Proving keys in `public/circuits/<version>/` are shared by the team; never rerun the setup.
  Changing a circuit needs a recompile, a new setup and a new version folder.

### 2. Defender determinism
The defender's replies must be bit-for-bit reproducible on any machine (a verifier replays
solutions).
- Stockfish WASM, **single-threaded** build, `Threads = 1`. Same build + same NNUE net in the
  browser (Web Worker) and Node. The build and net are recorded in `EngineConfig`
  (`engineVersion`, `netFile`) and stored on every puzzle record.
- For **every** reply: `ucinewgame` -> set options (`Threads`, `Hash`) -> `position fen ...` ->
  `go nodes N`. Default `nodes = 1_000_000`, `hashMb = 16`.
- NEVER use `movetime`, `wtime/btime`, depth-by-time, `Skill Level`, or `UCI_LimitStrength`.
- Changing the engine build, net, nodes, or hash changes replies: it invalidates recorded
  solutions and requires a new `engineVersion`.

### 3. Canonical solution format (the crypto commits to this; it must never drift)
```
v1|<puzzleId>|<engineVersion>|<nodes>|<move1> <move2> ...
```
- Player moves only, UCI, lowercase, single spaces, no trailing whitespace.
- Exact outputs are pinned in `src/game/canonical.test.ts`. Do not change the format without a
  new version prefix and the team's agreement.

## Stack
Vite + React + TypeScript (strict), single package, pnpm. chess.js for rules, react-chessboard
(v5 API: single `options` prop) for the board, Vitest for tests, tsx for scripts.

## Layout
```
src/game/     pure TS, no React/DOM: puzzle types, attempt state machine, replay, canonical encoding
src/engine/   Defender interface, UCI protocol helper, Stockfish adapters (browser worker, Node), ScriptedDefender
src/crypto/   TEAM-OWNED: commitment stubs (throw "NotImplemented"), mate-in-1 Circom circuit,
              its input builder, prover worker and snarkjs proof functions
src/ui/       React components
scripts/      build-puzzles.ts, verify.ts, verify-proof.ts, engine comparison, circuit dev scripts
public/puzzles/  generated easy.json, medium.json, hard.json
public/circuits/ compiled circuit + Groth16 keys per version (mate1-w-v1/); .zkey is gitignored
```
`src/game` and `src/engine` must run identically in the browser and Node. Environment-specific
code lives only in `src/engine/stockfish-browser.ts` and `src/engine/stockfish-node.ts`.

## Puzzle data
- Source: Lichess puzzle DB (CC0), `lichess_db_puzzle.csv.zst`, streamed + decompressed
  (multi-frame zstd, see `scripts/zstd-frames.ts`). `data/lichess-lines.json` holds the Lichess
  solution lines for tests and catalog generation. Keep this file out of the browser build.
- Don't name files `*.node.ts`: tsx treats `.node` as a native-addon extension.
- The CSV `FEN` is the position BEFORE the opponent's first move; `Moves[0]` is the opponent's
  move. Player starts from FEN + Moves[0].
- Tiers by theme, not rating: easy (mateIn1, par 1), medium (mateIn2, par 2), hard (mateIn3,
  par 3). Filter: RatingDeviation < 100, Popularity > 80, NbPlays > 500. First 100 per tier by
  PuzzleId (code-unit order); puzzles whose Lichess line isn't exactly the tier's par are skipped.
- `par` = player moves in the Lichess solution. Move cap = par + 3 player moves.

## Game rules
- States: Loading -> SetupMove -> PlayerToMove -> DefenderThinking -> ... -> Ended(result).
- Results: `mate` (player checkmates) or `failed` (stalemate, draw, player mated, move cap).
- `replay()` in `src/game/replay.ts` is the single source of truth, shared by UI and verifier.
  It also returns `incomplete` when the moves are legal but the game has not ended.
- Moves are matched strictly: lowercase UCI, promotion piece required, no extra suffixes
  (`applyUciMove` in `src/game/moves.ts`). Never normalise submitted moves.

## Commands
- `pnpm dev` / `pnpm build` / `pnpm test` / `pnpm typecheck`
- `pnpm test:engine` (slow: real Stockfish determinism tests)
- `pnpm build-puzzles` (downloads the Lichess DB into `.cache/`)
- `pnpm verify --puzzle <id> --moves "e2e4 d1h5"` (exit 0 mate, 1 failed/incomplete, 2 rejected)
- `pnpm engine:node-results` and the `/engine-compare.html` dev page compare browser vs Node.
- `pnpm verify-proof --puzzle <id> --proof <path>` (exit 0 valid, 1 invalid, 2 rejected
  input/unsupported puzzle)
- Circuit dev: `pnpm tsx scripts/witness-test.ts` (circuit vs chess.js on all supported easy
  puzzles; needs the compiled circuit in `build/`), `pnpm tsx scripts/make-input.ts <puzzleId>
  [uciMove]` (writes `build/proofs/<id>/expected-public.json`, plus `input.json` with a move)

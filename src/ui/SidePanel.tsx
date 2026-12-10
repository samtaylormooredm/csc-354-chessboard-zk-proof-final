import { useState } from "react";
import { canProveMateInOne, proveMateInOne, verifyMateInOne } from "../crypto";
import { chessOf, type ActiveAttemptState, type AttemptState, type FailReason } from "../game/attempt";
import multiProofPositions from "../game/multi-proof-positions.json";
import { moveCap, TIERS, type Puzzle, type Tier } from "../game/types";
import { SubmitToLeaderboard, type LeaderboardSubmitProps } from "./SubmitToLeaderboard";

const TIER_LABEL: Record<Tier, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

const FAIL_TEXT: Record<FailReason, string> = {
  stalemate: "Stalemate. The defender has no legal move but is not in check.",
  draw: "Draw. The position can no longer be won.",
  "player-mated": "You were checkmated.",
  "move-cap": "You reached the move limit.",
};

interface SidePanelProps {
  tier: Tier;
  onTier: (tier: Tier) => void;
  puzzle: Puzzle | null;
  puzzleNumber: number;
  puzzleCount: number | null;
  state: AttemptState;
  attemptKey: string;
  loadError: string | null;
  engineError: string | null;
  onRetry: () => void;
  onNext: () => void;
  /** Null when Supabase is not configured: no leaderboard submit button. */
  leaderboard?: LeaderboardSubmitProps | null;
}

export function SidePanel(props: SidePanelProps) {
  const { tier, onTier, puzzle, puzzleCount, state, loadError, engineError, onRetry, onNext } = props;
  const active = state.phase === "Loading" ? null : state;
  const used = active?.playerMovesUci.length ?? 0;

  return (
    <aside className="panel">
      <div className="tiers" role="tablist" aria-label="Difficulty">
        {TIERS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tier} className="tier" onClick={() => onTier(t)}>
            {TIER_LABEL[t]}
          </button>
        ))}
      </div>

      <div className="puzzle-id">
        {puzzle
          ? `Puzzle ${props.puzzleNumber} of ${puzzleCount}`
          : puzzleCount === 0 ? "No puzzles available" : "Loading puzzles…"}
      </div>

      {puzzleCount !== 0 && <Status state={state} loadError={loadError} engineError={engineError} />}

      {puzzle && (
        <div className="move-summary">
          Your moves: <span data-testid="move-counter">{used}</span>
          {" · "}
          <span data-testid="par">Target: {puzzle.par}</span>
          {" · "}
          Limit: {moveCap(puzzle)}
        </div>
      )}

      {active?.phase === "Ended" && (
        <Outcome key={`outcome:${props.attemptKey}`} state={active} leaderboard={props.leaderboard ?? null} />
      )}

      <div className="actions">
        <button type="button" className="btn" onClick={onRetry} disabled={!puzzle}>
          Retry
        </button>
        <button type="button" className="btn btn-primary" onClick={onNext} disabled={!puzzle}>
          Next puzzle
        </button>
      </div>
      <details className="move-history" key={`history:${props.attemptKey}`}>
        <summary>Move history</summary>
        <MoveList state={active} />
      </details>
    </aside>
  );
}

function Status({ state, loadError, engineError }: Pick<SidePanelProps, "state" | "loadError" | "engineError">) {
  if (loadError) return <div className="status status-error">Could not load puzzles: {loadError}</div>;
  if (engineError) return <div className="status status-error">Engine error: {engineError}. Press Retry.</div>;
  switch (state.phase) {
    case "Loading":
      return <div className="status">Loading…</div>;
    case "SetupMove":
      return <div className="status">Opponent is moving…</div>;
    case "PlayerToMove":
      return (
        <div className="status status-turn">
          <span className={`turn-dot ${state.playerColor === "w" ? "white" : "black"}`} />
          {state.playerColor === "w" ? "White" : "Black"} to move and checkmate
        </div>
      );
    case "DefenderThinking":
      return (
        <div className="status status-thinking" role="status">
          <span className="spinner" aria-hidden="true" />
          Defender thinking...
        </div>
      );
    case "Ended":
      return (
        <div className={`status ${state.result === "mate" ? "status-win" : "status-fail"}`}>
          {state.result === "mate" ? "Checkmate!" : "Puzzle failed"}
        </div>
      );
  }
}

interface MoveRow {
  number: number;
  white?: { san: string; ply: number };
  black?: { san: string; ply: number };
}

function moveRows(state: ActiveAttemptState): MoveRow[] {
  const fields = state.puzzle.startFen.split(" ");
  let number = Number(fields[5]) || 1;
  let whiteToMove = fields[1] === "w";
  const rows: MoveRow[] = [];
  state.lineSan.forEach((san, ply) => {
    let row = rows[rows.length - 1];
    if (!row || whiteToMove) {
      row = { number };
      rows.push(row);
    }
    if (whiteToMove) row.white = { san, ply };
    else {
      row.black = { san, ply };
      number++;
    }
    whiteToMove = !whiteToMove;
  });
  return rows;
}

function MoveList({ state }: { state: ActiveAttemptState | null }) {
  const rows = state ? moveRows(state) : [];
  const last = state ? state.lineSan.length - 1 : -1;
  // Ply 0 is the opponent's setup move; after that the player has the odd plies.
  const cell = (m: MoveRow["white"]) =>
    m ? (
      <span className={`san ${m.ply % 2 === 1 ? "san-player" : "san-defender"} ${m.ply === last ? "san-last" : ""}`}>
        {m.san}
      </span>
    ) : (
      <span className="san san-empty">…</span>
    );
  return (
    <div className="moves" aria-label="Moves">
      {rows.length === 0 ? (
        <div className="moves-empty">No moves yet</div>
      ) : (
        <ol className="moves-list">
          {rows.map((row) => (
            <li key={row.number} className="moves-row">
              <span className="moves-number">{row.number}.</span>
              {cell(row.white)}
              {row.black || row.white?.ply !== last ? cell(row.black) : <span className="san" />}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

type EndedAttempt = Extract<ActiveAttemptState, { phase: "Ended" }>;

function Outcome({ state, leaderboard }: { state: EndedAttempt; leaderboard: LeaderboardSubmitProps | null }) {
  const { puzzle } = state;
  const used = state.playerMovesUci.length;

  if (state.result === "failed") {
    return (
      <div className="outcome outcome-fail">
        <p>{state.failReason ? FAIL_TEXT[state.failReason] : "The attempt failed."}</p>
        <p className="outcome-sub">Press Retry to try again.</p>
      </div>
    );
  }

  const diff = used - puzzle.par;
  const target = proofTarget(state);
  return (
    <div className="outcome outcome-win">
      <p className="outcome-score" data-testid="score">
        Solved in <strong>{used}</strong> {used === 1 ? "move" : "moves"} · par {puzzle.par}
        <span className={`badge ${diff <= 0 ? "badge-good" : "badge-over"}`}>
          {diff === 0 ? "On par" : diff < 0 ? `${-diff} under par` : `${diff} over par`}
        </span>
      </p>

      {target ? (
        <ProofPanel puzzle={puzzle} target={target} leaderboard={leaderboard} />
      ) : (
        <p className="outcome-sub">This line is outside the proof catalog. Retry for a supported solution.</p>
      )}
    </div>
  );
}

type ProofState =
  | { kind: "idle" }
  | { kind: "proving" }
  | { kind: "verifying"; proof: string; ms: number }
  | { kind: "done"; proof: string; ms: number; ok: boolean }
  | { kind: "error"; message: string };

interface ProofTarget {
  move: string;
  preMateFen?: string;
}

function proofTarget(state: EndedAttempt): ProofTarget | null {
  const { puzzle, playerMovesUci } = state;
  if (state.result !== "mate" || playerMovesUci.length !== puzzle.par) return null;

  const move = playerMovesUci.at(-1);
  if (!move) return null;

  const board = chessOf(state);
  const last = board.undo();
  if (!last || last.isPromotion() || last.isEnPassant() || last.isKingsideCastle() || last.isQueensideCastle()) return null;

  if (puzzle.tier === "easy") return canProveMateInOne(puzzle) ? { move } : null;

  const supported = multiProofPositions.find((entry) => entry.puzzle.id === puzzle.id);
  return supported?.preMateFen === board.fen() ? { move, preMateFen: supported.preMateFen } : null;
}

function ProofPanel({
  puzzle,
  target,
  leaderboard,
}: {
  puzzle: Puzzle;
  target: ProofTarget;
  leaderboard: LeaderboardSubmitProps | null;
}) {
  const [proofState, setProofState] = useState<ProofState>({ kind: "idle" });
  const [copied, setCopied] = useState(false);

  async function generate() {
    setProofState({ kind: "proving" });
    try {
      const start = performance.now();
      const proof = await proveMateInOne(puzzle, target.move, target.preMateFen);
      const ms = Math.round(performance.now() - start);
      const json = JSON.stringify(proof, null, 2);
      setProofState({ kind: "verifying", proof: json, ms });
      const ok = await verifyMateInOne(puzzle, proof, target.preMateFen);
      setProofState({ kind: "done", proof: json, ms, ok });
    } catch (err) {
      setProofState({ kind: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="canonical proof-panel" data-testid="proof-panel">
      <p className="outcome-sub">
        {target.preMateFen
          ? "The verifier checks the position reached before mate. The final move stays private."
          : "Prove you know the mating move without revealing it."}
      </p>

      {(proofState.kind === "idle" || proofState.kind === "proving" || proofState.kind === "error") && (
        <button type="button" className="btn btn-wide" onClick={generate} disabled={proofState.kind === "proving"}>
          {proofState.kind === "proving" ? "Generating proof…" : "Generate proof"}
        </button>
      )}
      {proofState.kind === "proving" && (
        <p className="outcome-sub">The first proof downloads about 83 MB of proving key, so it can take a while.</p>
      )}
      {proofState.kind === "error" && <p className="outcome-error">Proof failed: {proofState.message}</p>}

      {(proofState.kind === "verifying" || proofState.kind === "done") && (
        <>
          <p className="outcome-sub" data-testid="proof-result">
            {proofState.kind === "verifying"
              ? "Verifying proof…"
              : proofState.ok
                ? "Proof verified ✓"
                : "Verification failed ✗"}
            {` · generated in ${(proofState.ms / 1000).toFixed(1)} s`}
          </p>
          <textarea readOnly rows={6} value={proofState.proof} onFocus={(e) => e.currentTarget.select()} aria-label="Proof" />
          <button type="button" className="btn btn-wide" onClick={() => copy(proofState.proof)}>
            {copied ? "Copied" : "Copy"}
          </button>
          {proofState.kind === "done" && proofState.ok && leaderboard && (
            <SubmitToLeaderboard puzzleId={puzzle.id} proofJson={proofState.proof} {...leaderboard} />
          )}
        </>
      )}
    </div>
  );
}

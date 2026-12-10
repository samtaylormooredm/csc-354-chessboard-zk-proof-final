import { useEffect, useState } from "react";
import { canProveMateInOne } from "../crypto";
import multiProofPositions from "../game/multi-proof-positions.json";
import type { Puzzle, Tier } from "../game/types";
import { AuthPanel } from "./AuthPanel";
import { Board } from "./Board";
import { LeaderboardButton } from "./Leaderboard";
import { SidePanel } from "./SidePanel";
import { supabase } from "./supabase";
import { useAttempt } from "./useAttempt";
import { useAuth } from "./useAuth";
import { usePlayer } from "./usePlayer";
import { YourStanding } from "./YourStanding";

const multiPuzzles: Record<"medium" | "hard", Puzzle[]> = { medium: [], hard: [] };
for (const entry of multiProofPositions) {
  const puzzle = entry.puzzle as Puzzle;
  if (puzzle.tier !== "easy") multiPuzzles[puzzle.tier].push(puzzle);
}

export function App() {
  const [tier, setTier] = useState<Tier>("easy");
  const [easyPuzzles, setEasyPuzzles] = useState<Puzzle[]>();
  const [indexByTier, setIndexByTier] = useState<Record<Tier, number>>({ easy: 0, medium: 0, hard: 0 });
  const [easyLoadError, setEasyLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}puzzles/easy.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Puzzle[]>;
      })
      .then(
        (list) => {
          if (!cancelled) setEasyPuzzles(list.filter(canProveMateInOne));
        },
        (err: unknown) => {
          if (!cancelled) setEasyLoadError(err instanceof Error ? err.message : String(err));
        },
      );
    return () => {
      cancelled = true;
    };
  }, []);

  const puzzles = tier === "easy" ? easyPuzzles : multiPuzzles[tier];
  const puzzleCount = puzzles?.length ?? null;
  const loadError = tier === "easy" ? easyLoadError : null;
  const index = indexByTier[tier];
  const puzzle = puzzles?.[index] ?? null;
  const { state, move, retry, engineError, attemptNumber } = useAttempt(puzzle);
  const { session, user } = useAuth();
  const player = usePlayer(user?.id ?? null);
  // Bumped after a leaderboard submit so the standing chip and overlay refetch.
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const myName = player.player?.display_name ?? null;

  // While a new puzzle is loading, `state` can briefly still belong to the previous one.
  const current = state.phase !== "Loading" && state.puzzle === puzzle ? state : null;

  function nextPuzzle() {
    if (!puzzleCount) return;
    setIndexByTier((prev) => ({ ...prev, [tier]: (prev[tier] + 1) % puzzleCount }));
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">♞</span>
          Zero-Knowledge Mate
        </div>
        {supabase && (
          <div className={user ? "lb-bar" : "lb-bar lb-bar-signed-out"}>
            <YourStanding signedIn={user !== null} player={player} version={leaderboardVersion} />
            <LeaderboardButton version={leaderboardVersion} myName={myName} />
            <AuthPanel session={session} />
          </div>
        )}
      </header>

      <main className="layout">
        <section className="board-area">
          {current ? (
            <Board
              fen={current.fen}
              orientation={current.playerColor === "w" ? "white" : "black"}
              lastMove={current.lineUci[current.lineUci.length - 1] ?? null}
              interactive={current.phase === "PlayerToMove" && !engineError}
              onMove={move}
            />
          ) : (
            <div className="board board-placeholder">
              {loadError ? "Could not load puzzles" : puzzleCount === 0 ? "No puzzles available" : "Loading…"}
            </div>
          )}
        </section>

        <SidePanel
          tier={tier}
          onTier={setTier}
          puzzle={puzzle}
          puzzleNumber={index + 1}
          puzzleCount={puzzleCount}
          state={current ?? { phase: "Loading" }}
          attemptKey={`${puzzle?.id ?? ""}:${attemptNumber}`}
          loadError={loadError}
          engineError={engineError}
          onRetry={retry}
          leaderboard={
            supabase
              ? { canSubmit: user !== null && myName !== null, onSubmitted: () => setLeaderboardVersion((v) => v + 1) }
              : null
          }
          onNext={nextPuzzle}
        />
      </main>
    </div>
  );
}

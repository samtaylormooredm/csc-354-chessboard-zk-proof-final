import { useEffect, useMemo, useState } from "react";
import { canProveMateInOne } from "../crypto";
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

const PLAYER_ID = "player1";

export function App() {
  const [practice, setPractice] = useState(false);
  const [practiceTier, setPracticeTier] = useState<Tier>("easy");
  const [verifiedIndex, setVerifiedIndex] = useState(0);
  const [puzzlesByTier, setPuzzlesByTier] = useState<Partial<Record<Tier, Puzzle[]>>>({});
  const [indexByTier, setIndexByTier] = useState<Record<Tier, number>>({ easy: 0, medium: 0, hard: 0 });
  const [loadError, setLoadError] = useState<string | null>(null);

  const tier = practice ? practiceTier : "easy";
  const tierPuzzles = puzzlesByTier[tier];
  const easyPuzzles = puzzlesByTier.easy;
  const verifiedPuzzles = useMemo(() => easyPuzzles?.filter(canProveMateInOne), [easyPuzzles]);
  const puzzles = practice ? tierPuzzles : verifiedPuzzles;
  const puzzleCount = puzzles?.length ?? null;
  useEffect(() => {
    setLoadError(null);
    if (tierPuzzles) return;
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}puzzles/${tier}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Puzzle[]>;
      })
      .then(
        (list) => {
          if (!cancelled) setPuzzlesByTier((prev) => ({ ...prev, [tier]: list }));
        },
        (err: unknown) => {
          if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
        },
      );
    return () => {
      cancelled = true;
    };
  }, [tier, tierPuzzles]);

  const index = practice ? indexByTier[tier] : verifiedIndex;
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
    if (practice) {
      setIndexByTier((prev) => ({ ...prev, [tier]: (prev[tier] + 1) % puzzleCount }));
    } else {
      setVerifiedIndex((prev) => (prev + 1) % puzzleCount);
    }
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
          onTier={setPracticeTier}
          practice={practice}
          onPractice={setPractice}
          puzzle={puzzle}
          puzzleNumber={index + 1}
          puzzleCount={puzzleCount}
          state={current ?? { phase: "Loading" }}
          attemptKey={`${puzzle?.id ?? ""}:${attemptNumber}`}
          playerId={PLAYER_ID}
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

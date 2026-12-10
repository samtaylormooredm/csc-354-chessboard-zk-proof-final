import { useEffect, useState } from "react";
import { fetchLeaderboard, type LeaderboardRow } from "./leaderboard-api";
import { supabase } from "./supabase";

export type LeaderboardState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; rows: LeaderboardRow[] };

/**
 * Fetches the leaderboard on mount and again whenever `version` changes (bumped after a
 * successful submit, or any other key that should trigger a refetch). Pass `enabled = false` to skip fetching.
 */
export function useLeaderboard(version: number | string, enabled = true, limit?: number): LeaderboardState {
  const [state, setState] = useState<LeaderboardState>({ kind: "loading" });

  useEffect(() => {
    if (!supabase || !enabled) return;
    let cancelled = false;
    // Keep showing the previous rows while refreshing; only show "loading" the first time.
    setState((prev) => (prev.kind === "ready" ? prev : { kind: "loading" }));
    fetchLeaderboard(limit).then(
      (rows) => {
        if (!cancelled) setState({ kind: "ready", rows });
      },
      (err: unknown) => {
        if (!cancelled) setState({ kind: "error", message: err instanceof Error ? err.message : String(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [version, enabled, limit]);

  return state;
}

import { useCallback, useEffect, useState } from "react";
import { displayNameError, playerWriteMessage, type PlayerRow } from "./leaderboard-api";
import { supabase } from "./supabase";

export interface PlayerState {
  /** The signed-in user's players row, or null when there is none (or no one is signed in). */
  player: PlayerRow | null;
  loading: boolean;
  error: string | null;
  /** Creates the player row, or renames it if it exists. Resolves to an error message or null. */
  saveName: (name: string) => Promise<string | null>;
}

/** The players row for `userId`. Always empty when Supabase is not configured. */
export function usePlayer(userId: string | null): PlayerState {
  const [player, setPlayer] = useState<PlayerRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlayer(null);
    setError(null);
    if (!supabase || !userId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    supabase
      .from("players")
      .select("id, display_name")
      .eq("id", userId)
      .maybeSingle()
      .then(
        ({ data, error }) => {
          if (cancelled) return;
          if (error) setError(error.message);
          else setPlayer((data as PlayerRow | null) ?? null);
          setLoading(false);
        },
        (err: unknown) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        },
      );
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const saveName = useCallback(
    async (raw: string): Promise<string | null> => {
      if (!supabase || !userId) return "Sign in first.";
      const name = raw.trim();
      const invalid = displayNameError(name);
      if (invalid) return invalid;
      try {
        const { data, error } = player
          ? await supabase.from("players").update({ display_name: name }).eq("id", userId).select("id, display_name").single()
          : await supabase.from("players").insert({ id: userId, display_name: name }).select("id, display_name").single();
        if (error) return playerWriteMessage(error);
        setPlayer(data as PlayerRow);
        setError(null);
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
    },
    [player, userId],
  );

  return { player, loading, error, saveName };
}

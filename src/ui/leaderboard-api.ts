import { FunctionsHttpError, type PostgrestError } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/** A row of the `leaderboard` view. */
export interface LeaderboardRow {
  display_name: string;
  solved: number;
  last_solved_at: string;
}

/** A row of the `players` table (the columns browsers use). */
export interface PlayerRow {
  id: string;
  display_name: string;
}

export type SubmitStatus = "recorded" | "already_recorded";

/** Rows shown in the overlay. The standing panel uses the whole (class-sized) board to rank. */
export const LEADERBOARD_TOP = 50;

/**
 * The leaderboard, best first. Ordered here rather than relying on the view's ORDER BY, which
 * PostgREST does not guarantee to preserve.
 */
export async function fetchLeaderboard(limit?: number): Promise<LeaderboardRow[]> {
  if (!supabase) return [];
  let query = supabase
    .from("leaderboard")
    .select("display_name, solved, last_solved_at")
    .order("solved", { ascending: false })
    .order("last_solved_at", { ascending: true })
    .order("display_name", { ascending: true });
  if (limit !== undefined) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as LeaderboardRow[];
}

/** Same rule as the players_display_name_check constraint. Returns an error message or null. */
export function displayNameError(name: string): string | null {
  if (name !== name.trim()) return "Remove leading and trailing spaces.";
  if (name.length < 3 || name.length > 24) return "Use 3 to 24 characters.";
  if (!/^[A-Za-z0-9 _-]+$/.test(name)) return "Use only letters, digits, spaces, _ and -.";
  return null;
}

/** A friendly message for a failed insert/update on players. */
export function playerWriteMessage(error: PostgrestError): string {
  if (error.code === "23505") return "That name is taken.";
  if (error.code === "23514") return "That name is not allowed. Use 3 to 24 letters, digits, spaces, _ or -.";
  return error.message;
}

/** Sends a verified proof to the submit-proof Edge Function. Throws with the server's message. */
export async function submitProof(puzzleId: string, proof: unknown): Promise<SubmitStatus> {
  if (!supabase) throw new Error("Leaderboard is not configured.");
  const { data, error } = await supabase.functions.invoke<{ status?: unknown }>("submit-proof", {
    body: { puzzleId, proof },
  });
  if (error) throw new Error(await functionErrorMessage(error));
  if (data?.status === "recorded" || data?.status === "already_recorded") return data.status;
  throw new Error("Unexpected response from the server.");
}

async function functionErrorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const context: unknown = error.context;
    if (context instanceof Response) {
      try {
        const body: unknown = await context.json();
        if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
          return body.error;
        }
      } catch {
        // Not JSON: fall through to the status line.
      }
      return `Server error (HTTP ${context.status})`;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/** "just now", "5 min ago", "3 days ago"; falls back to a short date after a month. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((then - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "short" });
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 30 * 86400) return rtf.format(Math.round(seconds / 86400), "day");
  return new Date(then).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

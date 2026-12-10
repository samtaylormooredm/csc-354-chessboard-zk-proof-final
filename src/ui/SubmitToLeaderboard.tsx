import { useState } from "react";
import { submitProof } from "./leaderboard-api";

/** What SidePanel needs to offer "Submit to leaderboard". Null when Supabase is not configured. */
export interface LeaderboardSubmitProps {
  /** Signed in and has a display name. */
  canSubmit: boolean;
  /** Called after the server recorded (or had already recorded) the solve. */
  onSubmitted: () => void;
}

type SubmitState =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "recorded" }
  | { kind: "already" }
  | { kind: "error"; message: string };

/** Sends an already-verified proof (the JSON ProofPanel shows) to the submit-proof Edge Function. Never sends the move. */
export function SubmitToLeaderboard({ puzzleId, proofJson, canSubmit, onSubmitted }: LeaderboardSubmitProps & { puzzleId: string; proofJson: string }) {
  const [state, setState] = useState<SubmitState>({ kind: "idle" });

  if (!canSubmit && state.kind === "idle") {
    return <p className="outcome-sub">Sign in and pick a display name to submit.</p>;
  }

  async function submit() {
    setState({ kind: "submitting" });
    try {
      const status = await submitProof(puzzleId, JSON.parse(proofJson) as unknown);
      setState({ kind: status === "recorded" ? "recorded" : "already" });
      onSubmitted();
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }

  if (state.kind === "recorded") return <p className="outcome-sub lb-submit-ok" role="status">Added to the leaderboard ✓</p>;
  if (state.kind === "already") return <p className="outcome-sub" role="status">Already on the leaderboard for this puzzle</p>;

  return (
    <>
      <button type="button" className="btn btn-primary btn-wide" onClick={submit} disabled={state.kind === "submitting" || !canSubmit}>
        {state.kind === "submitting" ? "Submitting…" : "Submit to leaderboard"}
      </button>
      {state.kind === "error" && <p className="outcome-error">Leaderboard submit failed: {state.message}</p>}
    </>
  );
}

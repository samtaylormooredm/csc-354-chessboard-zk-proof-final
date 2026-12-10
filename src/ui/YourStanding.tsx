import { useState, type FormEvent } from "react";
import type { PlayerState } from "./usePlayer";
import { useLeaderboard } from "./useLeaderboard";

/**
 * Compact "your standing" chip for the top bar. Renders nothing when signed out; shows the
 * display-name form when the signed-in user has no player row yet.
 */
export function YourStanding({ signedIn, player, version }: { signedIn: boolean; player: PlayerState; version: number }) {
  const [renaming, setRenaming] = useState(false);
  const name = player.player?.display_name ?? null;
  // Whole (class-sized) board, so the rank can be "#k of n".
  // Keyed on the name too, so a rename refetches.
  const board = useLeaderboard(`${version}:${name ?? ""}`, name !== null);

  if (!signedIn) return null;
  if (player.loading) return <div className="lb-standing lb-standing-muted">Loading player…</div>;
  if (player.error) return <div className="lb-standing lb-error">Could not load your player: {player.error}</div>;
  if (name === null || renaming) {
    return (
      <DisplayNameForm
        initial={name ?? ""}
        onSave={player.saveName}
        onDone={() => setRenaming(false)}
        onCancel={name !== null ? () => setRenaming(false) : undefined}
      />
    );
  }

  let detail: string;
  if (board.kind === "loading") detail = "…";
  else if (board.kind === "error") detail = "Standing unavailable";
  else {
    const index = board.rows.findIndex((r) => r.display_name === name);
    const row = board.rows[index];
    detail = row
      ? `#${index + 1} of ${board.rows.length} · ${row.solved} solved`
      : "Not ranked yet: solve an easy puzzle and submit your proof";
  }

  return (
    <div className="lb-standing" aria-live="polite">
      <button type="button" className="lb-standing-name" title="Change display name" onClick={() => setRenaming(true)}>
        {name}
      </button>
      <span className="lb-standing-detail" title={board.kind === "error" ? board.message : undefined}>
        {detail}
      </span>
    </div>
  );
}

function DisplayNameForm({
  initial,
  onSave,
  onDone,
  onCancel,
}: {
  initial: string;
  onSave: (name: string) => Promise<string | null>;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const message = await onSave(value);
    setBusy(false);
    if (message) setError(message);
    else onDone();
  };

  return (
    <form className="lb-name-form" onSubmit={onSubmit}>
      <label className="auth-field">
        Display name
        <input
          type="text"
          required
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9 _\-]+"
          title="3 to 24 letters, digits, spaces, _ or -"
          autoComplete="nickname"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </button>
      {onCancel && (
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      )}
      <p className="auth-error" aria-live="polite">
        {error}
      </p>
    </form>
  );
}

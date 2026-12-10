import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { LEADERBOARD_TOP, relativeTime } from "./leaderboard-api";
import { useLeaderboard } from "./useLeaderboard";

function TrophyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M17 5h3v2a4 4 0 0 1-4 4" />
      <path d="M7 5H4v2a4 4 0 0 0 4 4" />
    </svg>
  );
}

/** Trophy button in the top bar that opens the leaderboard overlay. */
export function LeaderboardButton({ version, myName }: { version: number; myName: string | null }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn lb-icon-btn"
        aria-label="Leaderboard"
        title="Leaderboard"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <TrophyIcon />
      </button>
      {open && (
        <LeaderboardDialog
          version={version}
          myName={myName}
          onClose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
      )}
    </>
  );
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Modal overlay. Mounted only while open, so every open fetches a fresh leaderboard. */
function LeaderboardDialog({ version, myName, onClose }: { version: number; myName: string | null; onClose: () => void }) {
  const board = useLeaderboard(version, true, LEADERBOARD_TOP);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Focus the close button on open; lock page scroll while open.
  useEffect(() => {
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    // Keep Tab focus inside the dialog.
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="lb-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className="lb-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown}>
        <div className="lb-header">
          <h2 id={titleId} className="lb-title">
            Leaderboard
          </h2>
          <button ref={closeRef} type="button" className="lb-close" aria-label="Close leaderboard" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="lb-body">
          {board.kind === "loading" && (
            <p className="lb-message" role="status">
              <span className="spinner" aria-hidden="true" /> Loading…
            </p>
          )}
          {board.kind === "error" && <p className="lb-message lb-error">Could not load the leaderboard: {board.message}</p>}
          {board.kind === "ready" && board.rows.length === 0 && <p className="lb-message">No solves yet</p>}
          {board.kind === "ready" && board.rows.length > 0 && (
            <table className="lb-table">
              <thead>
                <tr>
                  <th scope="col" className="lb-rank">#</th>
                  <th scope="col">Player</th>
                  <th scope="col" className="lb-num">Solved</th>
                  <th scope="col" className="lb-when">Last solved</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row, i) => {
                  const mine = row.display_name === myName;
                  return (
                    <tr key={row.display_name} className={mine ? "lb-me" : undefined} aria-current={mine ? "true" : undefined}>
                      <td className="lb-rank">{i + 1}</td>
                      <td className="lb-name">
                        {row.display_name}
                        {mine && <span className="lb-you"> (you)</span>}
                      </td>
                      <td className="lb-num">{row.solved}</td>
                      <td className="lb-when">
                        <time dateTime={row.last_solved_at} title={new Date(row.last_solved_at).toLocaleString()}>
                          {relativeTime(row.last_solved_at)}
                        </time>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

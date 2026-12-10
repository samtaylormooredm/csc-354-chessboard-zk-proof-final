import { useId, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Mode = "sign-in" | "sign-up";

/** Email + password sign-in. The session comes from useAuth() in the parent; nothing is stored here. */
export function AuthPanel({ session }: { session: Session | null }) {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationNeeded, setConfirmationNeeded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  if (!supabase) return null;
  const client = supabase;

  if (session) {
    const signOut = async () => {
      setBusy(true);
      setError(null);
      try {
        const { error } = await client.auth.signOut();
        if (error) setError(error.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    };
    return (
      <div className="auth auth-signed-in">
        <span className="auth-user">Signed in as {session.user.email ?? "unknown"}</span>
        <button type="button" className="btn" onClick={signOut} disabled={busy}>
          Sign out
        </button>
        <p className="auth-error" aria-live="polite">
          {error}
        </p>
      </div>
    );
  }

  const signingIn = mode === "sign-in";
  const title = signingIn ? "Sign in" : "Create account";

  function changeMode(nextMode: Mode) {
    setMode(nextMode);
    setPassword("");
    setError(null);
    setConfirmationNeeded(false);
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);
    try {
      const { data, error } = signingIn
        ? await client.auth.signInWithPassword({ email, password })
        : await client.auth.signUp({ email, password });
      if (error) {
        setError(error.message);
      } else {
        setPassword("");
        setConfirmationNeeded(!signingIn && data.session === null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-primary auth-trigger"
        aria-haspopup="dialog"
        disabled={busy}
        onClick={() => {
          changeMode("sign-in");
          dialogRef.current?.showModal();
          emailRef.current?.focus();
        }}
      >
        Sign in
      </button>

      <dialog
        ref={dialogRef}
        className="auth-dialog"
        aria-labelledby={titleId}
        onClose={() => setPassword("")}
      >
        <div className="lb-header">
          <h2 id={titleId} className="lb-title">{title}</h2>
          <button
            type="button"
            className="lb-close"
            aria-label="Close account dialog"
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </div>

        <div className="auth-dialog-body">
          {confirmationNeeded ? (
            <p className="auth-confirmation" role="status">Check your email to confirm your account.</p>
          ) : (
            <form className="auth-form" onSubmit={onSubmit}>
              <label className="auth-field">
                Email
                <input
                  ref={emailRef}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="auth-field">
                Password
                <input
                  type="password"
                  autoComplete={signingIn ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <p className="auth-error" aria-live="polite">{error}</p>
              <button type="submit" className="btn btn-primary btn-wide" disabled={busy}>
                {busy ? (signingIn ? "Signing in…" : "Creating account…") : title}
              </button>
            </form>
          )}
          <div className="auth-switch">
            {!signingIn && !confirmationNeeded && <span>Already have an account?</span>}
            <button
              type="button"
              className="auth-switch-button"
              disabled={busy}
              onClick={() => changeMode(signingIn ? "sign-up" : "sign-in")}
            >
              {signingIn ? "Create account" : "Sign in"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

import { useState, type FormEvent } from "react";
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

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error } =
        mode === "sign-in"
          ? await client.auth.signInWithPassword({ email, password })
          : await client.auth.signUp({ email, password });
      if (error) setError(error.message);
      else setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth auth-form" onSubmit={onSubmit}>
      <label className="auth-field">
        Email
        <input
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
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setMode(mode === "sign-in" ? "sign-up" : "sign-in");
          setError(null);
        }}
        disabled={busy}
      >
        {mode === "sign-in" ? "Create account instead" : "Sign in instead"}
      </button>
      <p className="auth-error" aria-live="polite">
        {error}
      </p>
    </form>
  );
}

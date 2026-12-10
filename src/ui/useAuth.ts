import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/**
 * The current Supabase Auth session, kept up to date through onAuthStateChange. When Supabase
 * is not configured this is always signed out and never loading.
 */
export function useAuth(): { session: Session | null; user: User | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabase !== null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getSession().then(
      ({ data }) => {
        if (cancelled) return;
        setSession(data.session);
        setLoading(false);
      },
      () => {
        if (!cancelled) setLoading(false);
      },
    );
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!cancelled) setSession(s);
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  if (!supabase) return { session: null, user: null, loading: false };
  return { session, user: session?.user ?? null, loading };
}

import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Only the publishable (anon) key belongs in browser code. Never use the service-role key here.
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// null (not a throw) when unconfigured: puzzles and proofs must keep working without Supabase.
export const supabase = url && key ? createClient(url, key) : null;

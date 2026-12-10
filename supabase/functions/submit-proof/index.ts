// submit-proof: records a solve whose final move is proved on the leaderboard.
//
// This is the ONLY path by which rows get into public.solves (browsers have no write grant).
//
//   POST /functions/v1/submit-proof
//   Authorization: Bearer <user access token>
//   { "puzzleId": "001cr", "proof": { pi_a, pi_b, pi_c, protocol, curve } }
//
//   200 { status: "recorded" | "already_recorded" }
//   400 bad input / unsupported puzzle / malformed proof   401 not signed in
//   404 unknown puzzle   409 no player row   413 body too large   422 proof did not verify
//
// Security notes:
//   * The user id comes ONLY from the access token, validated by Supabase Auth (getUser).
//   * Public signals come from the bundled puzzle or its catalog position (checkSubmission);
//     the client never supplies them.
//   * The insert happens only after groth16.verify returned true.
//   * Tokens and proofs are never logged.

import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { buildBn128 } from "ffjavascript";

import { checkSubmission } from "../_shared/submission.ts";
import type { Puzzle } from "../_shared/game/types.ts";
import easyPuzzles from "../_shared/puzzles/easy.json" with { type: "json" };
import verificationKey from "../_shared/circuits/mate1-w-v1/verification_key.json" with { type: "json" };

// Supabase Edge Functions can't start worker threads, and snarkjs's default curve uses them.
// Pre-build a single-threaded curve: snarkjs's verify reuses globalThis.curve_bn128 when it is
// set (ffjavascript 0.3.1 behaviour). Same fix as verify-test. Must run before any verify.
type CurveGlobal = { curve_bn128?: unknown };
(globalThis as CurveGlobal).curve_bn128 = await buildBn128(true);

const EASY_PUZZLES = easyPuzzles as Puzzle[];
const MAX_BODY_BYTES = 16 * 1024;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function fail(status: number, error: string): Response {
  return json({ error }, status);
}

class BodyTooLarge extends Error {}

/** Reads the body as text, aborting once it exceeds `max` bytes (Content-Length can lie). */
async function readLimited(req: Request, max: number): Promise<string> {
  const declared = req.headers.get("content-length");
  if (declared !== null && Number(declared) > max) throw new BodyTooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new BodyTooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1]! : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return fail(405, "method not allowed");

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return fail(500, "server misconfigured");

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // 1. Who is this? Only the validated token decides; the body is never consulted.
    const jwt = bearerToken(req);
    if (!jwt) return fail(401, "not signed in");
    const { data: userData, error: userError } = await admin.auth.getUser(jwt);
    const userId = userData?.user?.id;
    if (userError || !userId) return fail(401, "not signed in");

    // 2. Body: only puzzleId and proof are read. Public signals from the client are ignored.
    let body: unknown;
    try {
      body = JSON.parse(await readLimited(req, MAX_BODY_BYTES));
    } catch (err) {
      if (err instanceof BodyTooLarge) return fail(413, "request body too large");
      return fail(400, "body must be JSON");
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return fail(400, "body must be a JSON object");
    }
    const { puzzleId, proof } = body as { puzzleId?: unknown; proof?: unknown };

    // 3. Verify. Signals are rebuilt from the bundled puzzle inside checkSubmission.
    const result = await checkSubmission(EASY_PUZZLES, verificationKey, puzzleId, proof);
    if (!result.ok) return fail(result.status, result.error);
    // From here on the proof verified (groth16.verify returned true).

    // 4. The player row must exist (solves.player_id references players.id).
    const { data: player, error: playerError } = await admin
      .from("players")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (playerError) {
      console.error("players lookup failed:", playerError.code);
      return fail(500, "internal error");
    }
    if (!player) return fail(409, "set a display name first");

    // 5. Record. ON CONFLICT DO NOTHING: a repeat returns no row instead of an error.
    const { data: inserted, error: insertError } = await admin
      .from("solves")
      .upsert(
        { player_id: userId, puzzle_id: result.puzzleId, proof: result.proof },
        { onConflict: "player_id,puzzle_id", ignoreDuplicates: true },
      )
      .select("id");
    if (insertError) {
      // 23503: the player row was deleted between the lookup and the insert.
      if (insertError.code === "23503") return fail(409, "set a display name first");
      console.error("solves insert failed:", insertError.code);
      return fail(500, "internal error");
    }

    return json({ status: inserted && inserted.length > 0 ? "recorded" : "already_recorded" });
  } catch (err) {
    console.error("submit-proof error:", err instanceof Error ? err.name : "unknown");
    return fail(500, "internal error");
  }
});

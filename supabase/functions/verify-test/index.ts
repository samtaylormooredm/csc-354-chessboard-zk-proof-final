// Throwaway test: can snarkjs verify a Groth16 proof inside a Supabase Edge Function?
// Not the real leaderboard function. The only crypto call is snarkjs groth16.verify.
//
//   GET /functions/v1/verify-test            -> { ok: true,  tampered: false, ms }
//   GET /functions/v1/verify-test?tamper=1   -> { ok: false, tampered: true,  ms }

import "@supabase/functions-js/edge-runtime.d.ts";
import { groth16 } from "npm:snarkjs@0.7.6";
import { buildBn128 } from "npm:ffjavascript@0.3.1";

import verificationKey from "./fixtures/verification_key.json" with { type: "json" };
import publicSignals from "./fixtures/public.json" with { type: "json" };
import proof from "./fixtures/proof.json" with { type: "json" };

// Supabase Edge Functions can't start worker threads, so pre-build a single-threaded curve.
// snarkjs's verify reuses globalThis.curve_bn128 when it's set (ffjavascript 0.3.1 behaviour).
type CurveGlobal = { curve_bn128?: { tm?: { singleThread?: boolean } } };
(globalThis as CurveGlobal).curve_bn128 = await buildBn128(true);

// Index 72 is one of the reply slots in the 80 public signals (board, replySources, replyDestinations).
const TAMPER_INDEX = 72;

function tamperedSignals(signals: string[]): string[] {
  const copy = [...signals];
  copy[TAMPER_INDEX] = (BigInt(copy[TAMPER_INDEX]) + 1n).toString();
  return copy;
}

Deno.serve(async (req: Request) => {
  try {
    const tampered = new URL(req.url).searchParams.get("tamper") === "1";
    const signals = tampered ? tamperedSignals(publicSignals as string[]) : (publicSignals as string[]);

    const start = performance.now();
    const ok = await groth16.verify(verificationKey, signals, proof);
    const ms = Math.round((performance.now() - start) * 100) / 100;

    const singleThread = (globalThis as CurveGlobal).curve_bn128?.tm?.singleThread === true;

    return Response.json({ ok, tampered, ms, singleThread });
  } catch (err) {
    const message = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ""}` : String(err);
    console.error(message);
    return Response.json({ error: message }, { status: 500 });
  }
});

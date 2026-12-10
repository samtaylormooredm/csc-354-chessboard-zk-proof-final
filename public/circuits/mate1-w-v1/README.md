# mate1-w-v1

Compiled circuit and keys for the mate-in-1 proof (White to move).

| File | What |
| --- | --- |
| `mate-in-one.wasm` | Witness generator (used by the browser prover) |
| `mate-in-one_final.zkey` | Groth16 proving key, 83 MB, **not in git** (ask the team for a copy) |
| `verification_key.json` | Groth16 verification key |

- Circuit: `src/crypto/mate-in-one.circom`, `MateInOne(0, 8)`, commit `5db5107`
- Powers of Tau: PSE Perpetual Powers of Tau, `ppot_0080_18.ptau`
- Setup: snarkjs 0.7.6, contributors: `Tyler`, 2026-12-09
- Public signals (80): `board[64]`, `replySources[8]`, `replyDestinations[8]`

Changing any `.circom` file means a new compile, a new setup and a new folder (`mate1-w-v2`). Old proofs won't verify with new keys.
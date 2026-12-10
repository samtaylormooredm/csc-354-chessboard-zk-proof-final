# mate1-w-v1

Compiled circuit and keys for the mate-in-1 proof (White to move).

| File | What |
| --- | --- |
| `mate-in-one.wasm` | Witness generator (used by the browser prover) |
| `mate-in-one_final.zkey` | Local fallback for the 83 MB Groth16 proving key (gitignored) |
| `verification_key.json` | Groth16 verification key |

- Circuit: `src/crypto/mate-in-one.circom`, `MateInOne(0, 8)`, commit `5db5107`
- Powers of Tau: PSE Perpetual Powers of Tau, `ppot_0080_18.ptau`
- Setup: snarkjs 0.7.6, contributors: `Tyler`, 2026-12-09
- Public signals (80): `board[64]`, `replySources[8]`, `replyDestinations[8]`

The deployed browser reads the matching proving key from the ordered URLs in
`VITE_ZKEY_PARTS`. Easy, Medium, and Hard all use this artifact version. Any circuit
change requires a new compile, setup, and version folder.

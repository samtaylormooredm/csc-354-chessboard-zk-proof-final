// For every easy puzzle the circuit supports, try every legal move:
// the witness must succeed exactly when chess.js says the move is checkmate.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { publicMateInputs, squareIndex } from "../src/crypto/mate-inputs";

const require = createRequire(import.meta.url);
const builder = require("../build/circuits/mate-in-one_js/witness_calculator.js");
const wc = await builder(readFileSync(new URL("../build/circuits/mate-in-one_js/mate-in-one.wasm", import.meta.url)));
const lines = JSON.parse(readFileSync(new URL("../data/lichess-lines.json", import.meta.url), "utf8"));
const puzzles = JSON.parse(readFileSync(new URL("../public/puzzles/easy.json", import.meta.url), "utf8"));

const res = { provable: 0, skipped: 0, solutionOk: 0, mateOk: 0, nonMateRejected: 0, BAD: [] as string[], };
for (const p of puzzles) {
    const g = new Chess(p.startFen);
    g.move({ from: p.setupMove.slice(0, 2), to: p.setupMove.slice(2, 4), promotion: p.setupMove[4] });
    let pub;
    try { pub = publicMateInputs(g.fen()); } catch { res.skipped++; continue; }
    res.provable++;
    const solution = lines[p.id].split(" ")[1];
    for (const m of g.moves({ verbose: true })) {
        if (m.isPromotion() || m.isEnPassant() || m.isKingsideCastle() || m.isQueensideCastle()) continue;
        const isMate = new Chess(m.after).isCheckmate();
        let ok = true;
        try { await wc.calculateWitness({ ...pub, source: squareIndex(m.from), destination: squareIndex(m.to) }, true); }
        catch { ok = false; }
        if (ok !== isMate) res.BAD.push(`${p.id} ${m.lan} circuit=${ok} chessjs=${isMate}`);
        else if (isMate) { res.mateOk++; if (m.lan === solution) res.solutionOk++; }
        else res.nonMateRejected++;
    }
}
console.log(res);
process.exit(res.BAD.length ? 1 : 0);
pragma circom 2.1.0;

include "./apply-move.circom";

template AttackFromSquare(sourceFile, sourceRank, attackerColor) {
    signal input piece;
    signal input empty[64];
    signal input target[64];
    signal output hits;

    // attackerColor: 0 = White, 1 = Black
    var offset = 6 * attackerColor;
    var pawnForward = 1 - 2 * attackerColor;

    component kind[6];
    for (var k = 0; k < 6; k++) {
        kind[k] = IsZero();
        kind[k].value <== piece - (offset + k + 1);
    }

    // Knights jump, so intervening squares don't matter.
    var knightTargets = 0;
    for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
            var df = f - sourceFile;
            var dr = r - sourceRank;
            if (df * df + dr * dr == 5) {
                knightTargets += target[8 * r + f];
            }
        }
    }
    signal knightHit <== kind[1].out * knightTargets;

    // First four directions are straight. Last four are diagonal.
    var dx[8] = [1, -1, 0, 0, 1, -1, 1, -1];
    var dy[8] = [0, 0, 1, -1, 1, 1, -1, -1];
    signal clear[8][8];
    signal onTarget[8][7];
    signal rayHit[8][7];
    var hitSum = knightHit;

    for (var d = 0; d < 8; d++) {
        clear[d][0] <== 1;

        var slider = kind[4].out; // Queen
        if (d < 4) {
            slider += kind[3].out; // Rook
        } else {
            slider += kind[2].out; // Bishop
        }

        for (var step = 1; step <= 7; step++) {
            var f = sourceFile + step * dx[d];
            var r = sourceRank + step * dy[d];

            if (f >= 0 && f < 8 && r >= 0 && r < 8) {
                var square = 8 * r + f;
                var attacks = slider;

                if (step == 1) {
                    attacks += kind[5].out; // King
                    if (d >= 4 && dy[d] == pawnForward) {
                        attacks += kind[0].out; // Pawn attack
                    }
                }

                onTarget[d][step - 1] <== clear[d][step - 1] * target[square];
                rayHit[d][step - 1] <== onTarget[d][step - 1] * attacks;
                clear[d][step] <== clear[d][step - 1] * empty[square];
            } else {
                onTarget[d][step - 1] <== 0;
                rayHit[d][step - 1] <== 0;
                clear[d][step] <== 0;
            }

            hitSum += rayHit[d][step - 1];
        }
    }

    hits <== hitSum;
}

template IsSquareAttacked(attackerColor) {
    signal input board[64];
    signal input targetSquare;
    signal output attacked;

    component isEmpty[64];
    component isTarget[64];
    var targetMatches = 0;

    for (var i = 0; i < 64; i++) {
        isEmpty[i] = IsZero();
        isEmpty[i].value <== board[i];
        isTarget[i] = IsZero();
        isTarget[i].value <== targetSquare - i;
        targetMatches += isTarget[i].out;
    }
    targetMatches === 1;

    component fromSquare[64];
    var totalHits = 0;

    for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
            var source = 8 * r + f;
            fromSquare[source] = AttackFromSquare(f, r, attackerColor);
            fromSquare[source].piece <== board[source];

            for (var i = 0; i < 64; i++) {
                fromSquare[source].empty[i] <== isEmpty[i].out;
                fromSquare[source].target[i] <== isTarget[i].out;
            }
            totalHits += fromSquare[source].hits;
        }
    }

    component noAttack = IsZero();
    noAttack.value <== totalHits;
    attacked <== 1 - noAttack.out;
}
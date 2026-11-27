pragma circom 2.1.0;

include "./king-safety.circom";

template IsPseudoLegalMove(color) {
    signal input board[64];
    signal input source;
    signal input destination;
    signal output allowed;

    var ownOffset = 6 * color;
    var enemyOffset = 6 * (1 - color);
    var forward = 1 - 2 * color; // White: +1 rank. Black: -1 rank.
    var startRank = 1 + 5 * color;
    var promotionRank = 7 * (1 - color);

    component isSource[64];
    component isDestination[64];
    component isEmpty[64];
    signal sourcePieceAt[64];
    signal targetPieceAt[64];

    var sourcePiece = 0;
    var targetPiece = 0;
    var landsOnPromotionRank = 0;

    for (var i = 0; i < 64; i++) {
        isSource[i] = IsZero();
        isSource[i].value <== source - i;

        isDestination[i] = IsZero();
        isDestination[i].value <== destination - i;

        isEmpty[i] = IsZero();
        isEmpty[i].value <== board[i];

        sourcePieceAt[i] <== board[i] * isSource[i].out;
        targetPieceAt[i] <== board[i] * isDestination[i].out;
        sourcePiece += sourcePieceAt[i];
        targetPiece += targetPieceAt[i];

        if (i >= 8 * promotionRank && i < 8 * (promotionRank + 1)) {
            landsOnPromotionRank += isDestination[i].out;
        }
    }

    // An empty source or an opponent's piece doesn't match any of these.
    component ownKind[6];
    var ownNonPawn = 0;
    for (var k = 0; k < 6; k++) {
        ownKind[k] = IsZero();
        ownKind[k].value <== sourcePiece - (ownOffset + k + 1);
        if (k != 0) {
            ownNonPawn += ownKind[k].out;
        }
    }

    // Only an empty square or a capturable enemy piece is a valid destination.
    // The enemy king is deliberately excluded.
    component targetEmpty = IsZero();
    targetEmpty.value <== targetPiece;

    component enemyKind[5];
    var enemyCapture = 0;
    for (var k = 0; k < 5; k++) {
        enemyKind[k] = IsZero();
        enemyKind[k].value <== targetPiece - (enemyOffset + k + 1);
        enemyCapture += enemyKind[k].out;
    }

    // Reuse the attack logic, counting only attacks from the chosen source.
    component attack[64];
    signal chosenAttack[64];
    var reaches = 0;
    for (var r = 0; r < 8; r++) {
        for (var f = 0; f < 8; f++) {
            var s = 8 * r + f;
            attack[s] = AttackFromSquare(f, r, color);
            attack[s].piece <== board[s];
            for (var i = 0; i < 64; i++) {
                attack[s].empty[i] <== isEmpty[i].out;
                attack[s].target[i] <== isDestination[i].out;
            }
            chosenAttack[s] <== isSource[s].out * attack[s].hits;
            reaches += chosenAttack[s];
        }
    }

    signal otherPieceReaches <== ownNonPawn * reaches;
    signal otherPieceAllowed <==
        otherPieceReaches * (targetEmpty.out + enemyCapture);

    // A pawn pushes straight into an empty square or captures diagonally.
    component oneForward = IsZero();
    oneForward.value <== destination - source - 8 * forward;

    component twoForward = IsZero();
    twoForward.value <== destination - source - 16 * forward;

    signal clearDoubleStart[8];
    var doublePathClear = 0;
    for (var f = 0; f < 8; f++) {
        var start = 8 * startRank + f;
        clearDoubleStart[f] <== isSource[start].out * isEmpty[start + 8 * forward].out;
        doublePathClear += clearDoubleStart[f];
    }

    signal doublePush <== twoForward.out * doublePathClear;
    signal pawnPush <== targetEmpty.out * (oneForward.out + doublePush);
    signal pawnCapture <== reaches * enemyCapture;
    signal pawnMove <== ownKind[0].out * (pawnPush + pawnCapture);
    signal ordinaryPawnMove <== pawnMove * (1 - landsOnPromotionRank);

    allowed <== otherPieceAllowed + ordinaryPawnMove;
}

template IsLegalMove(color) {
    signal input board[64];
    signal input source;
    signal input destination;
    signal output legal;

    component movement = IsPseudoLegalMove(color);
    component kingSafety = KingSafetyAfterMoveIfEnabled(color);

    movement.source <== source;
    movement.destination <== destination;
    kingSafety.source <== source;
    kingSafety.destination <== destination;

    for (var i = 0; i < 64; i++) {
        movement.board[i] <== board[i];
        kingSafety.board[i] <== board[i];
    }

    kingSafety.enabled <== movement.allowed;
    legal <== movement.allowed * kingSafety.safe;
}
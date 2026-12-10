pragma circom 2.1.0;

include "./mate-in-one-core.circom";

template ApplyLegalOrdinaryMove(color) {
    signal input board[64];
    signal input source;
    signal input destination;
    signal output nextBoard[64];

    component movement = IsPseudoLegalMove(color);
    component apply = ApplyMove();
    movement.source <== source;
    movement.destination <== destination;
    apply.source <== source;
    apply.destination <== destination;

    for (var i = 0; i < 64; i++) {
        movement.board[i] <== board[i];
        apply.board[i] <== board[i];
    }
    movement.allowed === 1;

    component king = FindKing(color);
    component attack = IsSquareAttacked(1 - color);
    for (var i = 0; i < 64; i++) {
        nextBoard[i] <== apply.nextBoard[i];
        king.board[i] <== nextBoard[i];
        attack.board[i] <== nextBoard[i];
    }
    attack.targetSquare <== king.square;
    attack.attacked === 0;
}

template MateInMany(playerMoves, maxReplies) {
    var prefixPlies = 2 * (playerMoves - 1);

    signal input startingBoard[64];
    signal input catalogBoard[64];
    signal input replySources[maxReplies];
    signal input replyDestinations[maxReplies];

    signal input sources[prefixPlies + 1];
    signal input destinations[prefixPlies + 1];

    component prefix[prefixPlies];
    for (var ply = 0; ply < prefixPlies; ply++) {
        prefix[ply] = ApplyLegalOrdinaryMove(ply % 2);
        prefix[ply].source <== sources[ply];
        prefix[ply].destination <== destinations[ply];
        for (var i = 0; i < 64; i++) {
            if (ply == 0) {
                prefix[ply].board[i] <== startingBoard[i];
            } else {
                prefix[ply].board[i] <== prefix[ply - 1].nextBoard[i];
            }
        }
    }

    // The verifier supplies the catalog board and its complete reply list.
    // The private replay must reach that same position before the final move.
    component finale = MateInOne(0, maxReplies);
    finale.source <== sources[prefixPlies];
    finale.destination <== destinations[prefixPlies];
    for (var i = 0; i < 64; i++) {
        catalogBoard[i] === prefix[prefixPlies - 1].nextBoard[i];
        finale.board[i] <== catalogBoard[i];
    }
    for (var i = 0; i < maxReplies; i++) {
        finale.replySources[i] <== replySources[i];
        finale.replyDestinations[i] <== replyDestinations[i];
    }
}

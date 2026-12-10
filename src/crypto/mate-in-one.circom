pragma circom 2.1.0;

include "./piece-movement.circom";

template MateInOne(color, maxReplies) {
    signal input board[64];
    signal input replySources[maxReplies];
    signal input replyDestinations[maxReplies];

    signal input source;
    signal input destination;

    component movement = IsPseudoLegalMove(color);
    component move = ApplyMove();

    movement.source <== source;
    movement.destination <== destination;
    move.source <== source;
    move.destination <== destination;

    for (var i = 0; i < 64; i++) {
        movement.board[i] <== board[i];
        move.board[i] <== board[i];
    }

    movement.allowed === 1;

    component ownKing = FindKing(color);
    component defendingKing = FindKing(1 - color);
    component opponentAttack = IsSquareAttacked(1 - color);
    component moverAttack = IsSquareAttacked(color);

    for (var i = 0; i < 64; i++) {
        ownKing.board[i] <== move.nextBoard[i];
        defendingKing.board[i] <== move.nextBoard[i];
        opponentAttack.board[i] <== move.nextBoard[i];
        moverAttack.board[i] <== move.nextBoard[i];
    }

    opponentAttack.targetSquare <== ownKing.square;
    moverAttack.targetSquare <== defendingKing.square;

    opponentAttack.attacked === 0;
    moverAttack.attacked === 1;

    component replies[maxReplies];
    for (var r = 0; r < maxReplies; r++) {
        replies[r] = IsLegalMove(1 - color);
        replies[r].source <== replySources[r];
        replies[r].destination <== replyDestinations[r];

        for (var i = 0; i < 64; i++) {
            replies[r].board[i] <== move.nextBoard[i];
        }

        replies[r].legal === 0;
    }
}

component main { public [board, replySources, replyDestinations] } = MateInOne(0, 8);

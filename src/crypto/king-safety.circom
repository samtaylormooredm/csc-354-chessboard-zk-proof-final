pragma circom 2.1.0;

include "./is-square-attacked.circom";

template FindKing(color) {
    signal input board[64];
    signal output square;

    var kingCode = 6 + 6 * color; // White king = 6, Black king = 12
    component isKing[64];
    var kingCount = 0;
    var kingSquare = 0;

    for (var i = 0; i < 64; i++) {
        isKing[i] = IsZero();
        isKing[i].value <== board[i] - kingCode;
        kingCount += isKing[i].out;
        kingSquare += i * isKing[i].out;
    }

    kingCount === 1;
    square <== kingSquare;
}

template KingSafetyAfterMoveIfEnabled(moverColor) {
    signal input enabled;
    signal input board[64];
    signal input source;
    signal input destination;
    signal output safe;
    signal output givesCheck;

    component move = ApplyMoveIfEnabled();
    move.enabled <== enabled;
    move.source <== source;
    move.destination <== destination;

    for (var i = 0; i < 64; i++) {
        move.board[i] <== board[i];
    }

    component king = FindKing(moverColor);
    component opponentAttack = IsSquareAttacked(1 - moverColor);

    for (var i = 0; i < 64; i++) {
        king.board[i] <== move.nextBoard[i];
        opponentAttack.board[i] <== move.nextBoard[i];
    }

    opponentAttack.targetSquare <== king.square;
    safe <== 1 - opponentAttack.attacked;

    component defendingKing = FindKing(1 - moverColor);
    component moverAttack = IsSquareAttacked(moverColor);

    for (var i = 0; i < 64; i++) {
        defendingKing.board[i] <== move.nextBoard[i];
        moverAttack.board[i] <== move.nextBoard[i];
    }

    moverAttack.targetSquare <== defendingKing.square;
    givesCheck <== moverAttack.attacked;
}
template IsKingSafeAfterMove(moverColor) {
    signal input board[64];
    signal input source;
    signal input destination;
    signal output safe;
    signal output givesCheck;

    component safety = KingSafetyAfterMoveIfEnabled(moverColor);
    safety.enabled <== 1;
    safety.source <== source;
    safety.destination <== destination;
    for (var i = 0; i < 64; i++) {
        safety.board[i] <== board[i];
    }

    safe <== safety.safe;
    givesCheck <== safety.givesCheck;
}

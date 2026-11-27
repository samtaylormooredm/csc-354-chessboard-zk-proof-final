pragma circom 2.1.0;

template IsZero() {
    signal input value;
    signal output out;
    signal inverse;

    inverse <-- value != 0 ? 1 / value : 0;
    out <== 1 - value * inverse;
    value * out === 0;
}

template ApplyMove() {
    signal input board[64];
    signal input source;
    signal input destination;
    signal output nextBoard[64];

    component sameSquare = IsZero();
    sameSquare.value <== source - destination;
    sameSquare.out === 0;

    component isSource[64];
    component isDestination[64];
    signal selectedPiece[64];

    var sourceMatches = 0;
    var destinationMatches = 0;
    var pieceSum = 0;

    for (var i = 0; i < 64; i++) {
        isSource[i] = IsZero();
        isSource[i].value <== source - i;
        sourceMatches += isSource[i].out;

        isDestination[i] = IsZero();
        isDestination[i].value <== destination - i;
        destinationMatches += isDestination[i].out;

        selectedPiece[i] <== board[i] * isSource[i].out;
        pieceSum += selectedPiece[i];
    }

    sourceMatches === 1;
    destinationMatches === 1;

    signal movingPiece <== pieceSum;
    component sourceIsEmpty = IsZero();
    sourceIsEmpty.value <== movingPiece;
    sourceIsEmpty.out === 0;

    signal placedPiece[64];
    for (var i = 0; i < 64; i++) {
        placedPiece[i] <== movingPiece * isDestination[i].out;
        nextBoard[i] <==
            board[i] * (1 - isSource[i].out - isDestination[i].out)
            + placedPiece[i];
    }
}
pragma circom 2.1.0;

include "./is-square-attacked.circom";

component main { public [board] } = IsSquareAttacked(0);
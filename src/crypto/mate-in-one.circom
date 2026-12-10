pragma circom 2.1.0;

include "./mate-in-one-core.circom";

component main { public [board, replySources, replyDestinations] } = MateInOne(0, 8);

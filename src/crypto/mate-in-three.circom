pragma circom 2.1.0;

include "./mate-in-many.circom";

component main { public [startingBoard, catalogBoard, replySources, replyDestinations] } = MateInMany(3, 8);

/* Fases declarativas: posições, materiais e quantidade de pássaros ficam fora do motor. */
(function () {
  "use strict";

  const stages = [
    {
      name: "Quintal tranquilo",
      birds: 4,
      pigs: [
        { x: 915, y: 529, radius: 21 },
        { x: 966, y: 529, radius: 21 }
      ],
      blocks: [
        { x: 867, y: 488, w: 19, h: 111 },
        { x: 1001, y: 488, w: 19, h: 111 },
        { x: 934, y: 424, w: 150, h: 18 },
        { x: 934, y: 402, w: 18, h: 28 },
        { x: 934, y: 393, w: 100, h: 17 },
        { x: 934, y: 374, w: 17, h: 25 }
      ]
    },
    {
      name: "Colina dos obstáculos",
      birds: 5,
      pigs: [
        { x: 879, y: 529, radius: 20 },
        { x: 941, y: 529, radius: 20 },
        { x: 1001, y: 529, radius: 20 }
      ],
      blocks: [
        { x: 850, y: 483, w: 18, h: 121 },
        { x: 917, y: 483, w: 18, h: 121 },
        { x: 883, y: 418, w: 86, h: 18 },
        { x: 967, y: 483, w: 18, h: 121 },
        { x: 1036, y: 483, w: 18, h: 121 },
        { x: 1002, y: 418, w: 87, h: 18 },
        { x: 883, y: 395, w: 17, h: 28 },
        { x: 1002, y: 395, w: 17, h: 28 },
        { x: 942, y: 357, w: 137, h: 18 },
        { x: 942, y: 335, w: 17, h: 27 },
        { x: 1001, y: 335, w: 17, h: 27 },
        { x: 971, y: 297, w: 75, h: 18 }
      ]
    },
    {
      name: "Fortaleza do bosque",
      birds: 6,
      pigs: [
        { x: 854, y: 529, radius: 19 },
        { x: 912, y: 529, radius: 19 },
        { x: 970, y: 529, radius: 19 },
        { x: 1030, y: 529, radius: 19 },
        { x: 942, y: 370, radius: 20 }
      ],
      blocks: [
        { x: 827, y: 482, w: 17, h: 123 },
        { x: 883, y: 482, w: 17, h: 123 },
        { x: 855, y: 416, w: 74, h: 18 },
        { x: 911, y: 482, w: 17, h: 123 },
        { x: 968, y: 482, w: 17, h: 123 },
        { x: 940, y: 416, w: 74, h: 18 },
        { x: 997, y: 482, w: 17, h: 123 },
        { x: 1055, y: 482, w: 17, h: 123 },
        { x: 1026, y: 416, w: 75, h: 18 },
        { x: 855, y: 393, w: 16, h: 27 },
        { x: 940, y: 393, w: 16, h: 27 },
        { x: 1026, y: 393, w: 16, h: 27 },
        { x: 940, y: 346, w: 186, h: 17 },
        { x: 881, y: 323, w: 17, h: 26 },
        { x: 999, y: 323, w: 17, h: 26 },
        { x: 940, y: 300, w: 137, h: 18 },
        { x: 940, y: 278, w: 17, h: 27 },
        { x: 998, y: 278, w: 17, h: 27 },
        { x: 969, y: 254, w: 75, h: 18 }
      ]
    }
  ];

  window.GameLevels = Object.freeze(stages.map(function (stage) {
    return Object.freeze({
      name: stage.name,
      birds: stage.birds,
      pigs: stage.pigs.map(function (pig) { return Object.freeze(Object.assign({}, pig)); }),
      blocks: stage.blocks.map(function (block) { return Object.freeze(Object.assign({}, block)); })
    });
  }));
}());

(function (global) {
  'use strict';

  global.LEVELS = [
    {
      id: 1,
      title: 'Level 1: First Spark',
      blueprintCols: 5,
      blueprintRows: 5,
      initialScale: 2,
      initialSurgeDelay: 30,
      hint: 'Place 4 alternating (+ / -) blocks in a straight line at 2x.',
      blueprint: [
        { col: 1, row: 2 },
        { col: 2, row: 2 },
        { col: 3, row: 2 },
        { col: 4, row: 2 }
      ]
    },
    {
      id: 2,
      title: 'Level 2: Dual Rails',
      blueprintCols: 5,
      blueprintRows: 5,
      initialScale: 3,
      timeLimit: 100,
      movingSurges: true,
      initialSurgeDelay: 4,
      hint: 'Build an L-shaped bridge at 3x scale. Watch for sweeping surges!',
      blueprint: [
        { col: 1, row: 1 },
        { col: 1, row: 2 },
        { col: 1, row: 3 },
        { col: 2, row: 3 },
        { col: 3, row: 3 }
      ]
    },
    {
      id: 3,
      title: 'Level 3: Cross-Feed',
      blueprintCols: 5,
      blueprintRows: 5,
      initialScale: 2,
      timeLimit: 100,
      hint: 'Build a T-shaped bridge around the fixed polarity anchors.',
      anchors: [
        { col: 5, row: 2, polarity: '-' },
        { col: 5, row: 4, polarity: '-' }
      ],
      blueprint: [
        { col: 1, row: 1 },
        { col: 2, row: 1 },
        { col: 3, row: 1 },
        { col: 2, row: 2 },
        { col: 2, row: 3 }
      ]
    },
    {
      id: 4,
      title: 'Level 4: High Tension',
      blueprintCols: 5,
      blueprintRows: 5,
      initialScale: 3,
      timeLimit: 110,
      surgeRows: 2,
      hint: 'Build a U-shaped bridge at 3x. Avoid dead zones & dual surges!',
      deadZones: [
        { col: 2, row: 2 },
        { col: 5, row: 2 },
        { col: 8, row: 4 },
        { col: 3, row: 5 }
      ],
      blueprint: [
        { col: 1, row: 1 },
        { col: 1, row: 2 },
        { col: 1, row: 3 },
        { col: 2, row: 3 },
        { col: 3, row: 3 },
        { col: 3, row: 2 },
        { col: 3, row: 1 }
      ]
    },
    {
      id: 5,
      title: 'Level 5: Grand Grid',
      blueprintCols: 5,
      blueprintRows: 5,
      initialScale: 2,
      timeLimit: 150,
      surgeInterval: 2.5,
      surgeRows: 2,
      hint: 'Stage 1/2: Build the Cross at 2x scale!',
      stages: [
        {
          scale: 2,
          hint: 'Stage 1/2: Build the Cross at 2x scale!',
          blueprint: [
            { col: 2, row: 1 },
            { col: 1, row: 2 },
            { col: 2, row: 2 },
            { col: 3, row: 2 },
            { col: 2, row: 3 }
          ]
        },
        {
          scale: 4,
          hint: 'Stage 2/2: Build the H-Bridge at 4x scale!',
          blueprint: [
            { col: 1, row: 1 },
            { col: 3, row: 1 },
            { col: 1, row: 2 },
            { col: 2, row: 2 },
            { col: 3, row: 2 },
            { col: 1, row: 3 },
            { col: 3, row: 3 }
          ]
        }
      ],
      blueprint: [
        { col: 2, row: 1 },
        { col: 1, row: 2 },
        { col: 2, row: 2 },
        { col: 3, row: 2 },
        { col: 2, row: 3 }
      ]
    }
  ];
})(window);

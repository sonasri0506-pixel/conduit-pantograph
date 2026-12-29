(function (global) {
  'use strict';

  function init() {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) {
      console.error('Canvas element #gameCanvas not found.');
      return;
    }

    const game = new global.Game(canvas);
    global.game = game;
    game.start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

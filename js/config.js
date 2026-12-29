(function (global) {
  'use strict';

  global.CONFIG = {
    GAME_TITLE: 'CONDUIT PANTOGRAPH',
    PHASE_LABEL: 'Phase 2 — Game Loop & Screens',
    CANVAS_WIDTH: 960,
    CANVAS_HEIGHT: 600,
    TOTAL_LEVELS: 5,
    STATES: {
      MENU: 'MENU',
      PLAYING: 'PLAYING',
      PAUSED: 'PAUSED',
      WIN: 'WIN',
      LOSE: 'LOSE'
    },
    COLORS: {
      BACKGROUND: '#0f172a',
      GRID: '#1e293b',
      ACCENT: '#38bdf8',
      TEXT_PRIMARY: '#f8fafc',
      TEXT_SECONDARY: '#94a3b8',
      BORDER: '#334155'
    }
  };
})(window);

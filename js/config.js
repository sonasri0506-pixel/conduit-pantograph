(function (global) {
  'use strict';

  global.CONFIG = {
    GAME_TITLE: 'CONDUIT PANTOGRAPH',
    PHASE_LABEL: 'Phase 19 — Sounds & Help Screen',
    STORAGE_KEY: 'conduit_pantograph_progress_v1',
    CANVAS_WIDTH: 960,
    CANVAS_HEIGHT: 600,
    TOTAL_LEVELS: 5,
    MAX_INTEGRITY: 10,
    LEVEL_TIME_LIMIT: 60,
    SURGE_WARNING_TIME: 1.5,
    SURGE_INTERVAL: 4.5,
    LAYOUT: {
      BLUEPRINT: {
        x: 24,
        y: 72,
        width: 250,
        height: 476
      },
      RELAY_WALL: {
        x: 298,
        y: 72,
        width: 638,
        height: 476,
        cols: 12,
        rows: 8,
        cellSize: 48
      }
    },
    STATES: {
      MENU: 'MENU',
      HELP: 'HELP',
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

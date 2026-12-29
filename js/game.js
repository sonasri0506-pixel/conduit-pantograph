(function (global) {
  'use strict';

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.input = new global.InputHandler();
      this.levels = global.LEVELS || [];
      this.state = global.CONFIG.STATES.MENU;
      this.currentLevelIndex = 0;
      this.elapsedTime = 0;
      this.running = false;
      this._rafId = null;
      this._lastTimestamp = 0;
    }

    start() {
      if (this.running) return;
      this.running = true;
      this._lastTimestamp = global.performance.now();

      const loop = (timestamp) => {
        if (!this.running) return;
        const dt = Math.min((timestamp - this._lastTimestamp) / 1000, 0.1);
        this._lastTimestamp = timestamp;

        this.update(dt);
        this.render();
        this.input.endFrame();
        this._rafId = global.requestAnimationFrame(loop);
      };

      this._rafId = global.requestAnimationFrame(loop);
    }

    stop() {
      this.running = false;
      if (this._rafId !== null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    setState(newState) {
      this.state = newState;
    }

    startLevel(index) {
      if (this.levels.length === 0) return;
      const clamped = Math.max(0, Math.min(index, this.levels.length - 1));
      this.currentLevelIndex = clamped;
      this.elapsedTime = 0;
      this.setState(global.CONFIG.STATES.PLAYING);
    }

    update(dt) {
      const { STATES } = global.CONFIG;

      switch (this.state) {
        case STATES.MENU:
          this._updateMenu();
          break;
        case STATES.PLAYING:
          this._updatePlaying(dt);
          break;
        case STATES.PAUSED:
          this._updatePaused();
          break;
        case STATES.WIN:
          this._updateWin();
          break;
        case STATES.LOSE:
          this._updateLose();
          break;
      }
    }

    _updateMenu() {
      if (this.input.wasPressed('ArrowUp') || this.input.wasPressed('KeyW')) {
        this.currentLevelIndex = (this.currentLevelIndex - 1 + this.levels.length) % this.levels.length;
      }
      if (this.input.wasPressed('ArrowDown') || this.input.wasPressed('KeyS')) {
        this.currentLevelIndex = (this.currentLevelIndex + 1) % this.levels.length;
      }
      for (let i = 0; i < this.levels.length; i++) {
        if (this.input.wasPressed(`Digit${i + 1}`)) {
          this.currentLevelIndex = i;
        }
      }
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        this.startLevel(this.currentLevelIndex);
      }
    }

    _updatePlaying(dt) {
      this.elapsedTime += dt;
      const { STATES } = global.CONFIG;

      if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape')) {
        this.setState(STATES.PAUSED);
      } else if (this.input.wasPressed('KeyW')) {
        this.setState(STATES.WIN);
      } else if (this.input.wasPressed('KeyL')) {
        this.setState(STATES.LOSE);
      } else if (this.input.wasPressed('KeyM')) {
        this.setState(STATES.MENU);
      }
    }

    _updatePaused() {
      const { STATES } = global.CONFIG;

      if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape') || this.input.wasPressed('Enter')) {
        this.setState(STATES.PLAYING);
      } else if (this.input.wasPressed('KeyM')) {
        this.setState(STATES.MENU);
      }
    }

    _updateWin() {
      const { STATES } = global.CONFIG;

      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        if (this.currentLevelIndex + 1 < this.levels.length) {
          this.startLevel(this.currentLevelIndex + 1);
        } else {
          this.setState(STATES.MENU);
        }
      } else if (this.input.wasPressed('KeyR')) {
        this.startLevel(this.currentLevelIndex);
      } else if (this.input.wasPressed('KeyM')) {
        this.setState(STATES.MENU);
      }
    }

    _updateLose() {
      const { STATES } = global.CONFIG;

      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space') || this.input.wasPressed('KeyR')) {
        this.startLevel(this.currentLevelIndex);
      } else if (this.input.wasPressed('KeyM')) {
        this.setState(STATES.MENU);
      }
    }

    render() {
      const { STATES } = global.CONFIG;
      this._renderBackground();

      switch (this.state) {
        case STATES.MENU:
          this._renderMenu();
          break;
        case STATES.PLAYING:
          this._renderPlaying();
          break;
        case STATES.PAUSED:
          this._renderPlaying();
          this._renderPausedOverlay();
          break;
        case STATES.WIN:
          this._renderWin();
          break;
        case STATES.LOSE:
          this._renderLose();
          break;
      }
    }

    _renderBackground() {
      const { ctx } = this;
      const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS } = global.CONFIG;

      ctx.fillStyle = COLORS.BACKGROUND;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.strokeStyle = COLORS.GRID;
      ctx.lineWidth = 1;
      for (let x = 0; x <= CANVAS_WIDTH; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y <= CANVAS_HEIGHT; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
      }
    }

    _renderMenu() {
      const { ctx } = this;
      const { CANVAS_WIDTH, COLORS, GAME_TITLE, PHASE_LABEL } = global.CONFIG;

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(GAME_TITLE, CANVAS_WIDTH / 2, 110);

      ctx.fillStyle = COLORS.ACCENT;
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(PHASE_LABEL, CANVAS_WIDTH / 2, 148);

      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText('SELECT LEVEL (UP/DOWN or 1-5, ENTER TO START)', CANVAS_WIDTH / 2, 210);

      const startY = 260;
      const lineHeight = 46;
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';

      this.levels.forEach((level, index) => {
        const y = startY + index * lineHeight;
        const isSelected = index === this.currentLevelIndex;
        ctx.fillStyle = isSelected ? COLORS.ACCENT : COLORS.TEXT_PRIMARY;
        const prefix = isSelected ? '> ' : '  ';
        ctx.fillText(`${prefix}${level.title}`, CANVAS_WIDTH / 2, y);
      });
    }

    _renderPlaying() {
      const { ctx } = this;
      const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || { title: 'Level' };

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(level.title, 28, 42);

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.ACCENT;
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Time: ${this.elapsedTime.toFixed(1)}s`, CANVAS_WIDTH - 28, 42);

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      ctx.fillText('PLAYING STATE — [P / ESC] Pause   [W] Win   [L] Lose   [M] Menu', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 32);
    }

    _renderPausedOverlay() {
      const { ctx } = this;
      const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS } = global.CONFIG;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
      ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 260);

      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('[P / ESC / ENTER] Resume   |   [M] Main Menu', CANVAS_WIDTH / 2, 315);
    }

    _renderWin() {
      const { ctx } = this;
      const { CANVAS_WIDTH, COLORS } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || { title: 'Level' };
      const hasNext = this.currentLevelIndex + 1 < this.levels.length;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(hasNext ? 'LEVEL COMPLETE' : 'YOU WIN!', CANVAS_WIDTH / 2, 220);

      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${level.title} — ${this.elapsedTime.toFixed(1)}s`, CANVAS_WIDTH / 2, 275);

      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      const nextLabel = hasNext ? '[ENTER / SPACE] Next Level' : '[ENTER / SPACE] Main Menu';
      ctx.fillText(`${nextLabel}   |   [R] Replay   |   [M] Menu`, CANVAS_WIDTH / 2, 335);
    }

    _renderLose() {
      const { ctx } = this;
      const { CANVAS_WIDTH, COLORS } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || { title: 'Level' };

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
      ctx.fillText('GAME OVER', CANVAS_WIDTH / 2, 220);

      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(level.title, CANVAS_WIDTH / 2, 275);

      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('[ENTER / SPACE / R] Retry   |   [M] Main Menu', CANVAS_WIDTH / 2, 335);
    }
  }

  global.Game = Game;
})(window);

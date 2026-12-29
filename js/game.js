(function (global) {
  'use strict';

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.input = new global.InputHandler(canvas);
      this.levels = global.LEVELS || [];
      this.state = global.CONFIG.STATES.MENU;
      this.currentLevelIndex = 0;
      this.elapsedTime = 0;
      this.pantograph = null;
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
      this._initPantograph();
      this.setState(global.CONFIG.STATES.PLAYING);
    }

    _initPantograph() {
      const { BLUEPRINT, RELAY_WALL } = global.CONFIG.LAYOUT;
      const level = this.levels[this.currentLevelIndex] || { blueprintCols: 5, blueprintRows: 5 };
      const bpCols = level.blueprintCols || 5;
      const bpRows = level.blueprintRows || 5;
      const bpCellSize = 36;
      const bpGridWidth = bpCols * bpCellSize;
      const bpGridHeight = bpRows * bpCellSize;
      const bpGridX = BLUEPRINT.x + Math.floor((BLUEPRINT.width - bpGridWidth) / 2);
      const bpGridY = BLUEPRINT.y + 60;

      const wallGridWidth = RELAY_WALL.cols * RELAY_WALL.cellSize;
      const wallGridHeight = RELAY_WALL.rows * RELAY_WALL.cellSize;
      const wallGridX = RELAY_WALL.x + Math.floor((RELAY_WALL.width - wallGridWidth) / 2);
      const wallGridY = RELAY_WALL.y + 42 + Math.floor((RELAY_WALL.height - 54 - wallGridHeight) / 2);

      this.pantograph = new global.Pantograph({
        pivot: { x: BLUEPRINT.x + 20, y: BLUEPRINT.y + BLUEPRINT.height - 20 },
        blueprintOrigin: { x: bpGridX, y: bpGridY },
        blueprintSize: { width: bpGridWidth, height: bpGridHeight },
        wallOrigin: { x: wallGridX, y: wallGridY },
        wallSize: { width: wallGridWidth, height: wallGridHeight },
        scale: 2
      });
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
      if (this.pantograph) {
        if (this.input.wasPressed('Digit1')) {
          this.pantograph.setScale(2);
        } else if (this.input.wasPressed('Digit2')) {
          this.pantograph.setScale(3);
        } else if (this.input.wasPressed('Digit3')) {
          this.pantograph.setScale(4);
        }
        this.pantograph.update(this.input);
      }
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
      const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS, LAYOUT } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || { title: 'Level' };

      // Top HUD
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(level.title, 24, 42);

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.ACCENT;
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Time: ${this.elapsedTime.toFixed(1)}s`, CANVAS_WIDTH - 24, 42);

      // Left: Small Blueprint Panel
      this._renderBlueprintPanel(LAYOUT.BLUEPRINT);

      // Right: Large Relay Wall Grid
      this._renderRelayWall(LAYOUT.RELAY_WALL);

      // Pantograph linkage (pivot -> stylus -> wall tool)
      if (this.pantograph) {
        this.pantograph.render(ctx);
      }

      // Bottom controls & mouse coordinate readout
      const mx = Math.round(this.input.mouse.x);
      const my = Math.round(this.input.mouse.y);
      const currentScale = this.pantograph ? this.pantograph.scale : 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Mouse: (${mx}, ${my})   |   Scale: ${currentScale}x [1 / 2 / 3]`, 24, CANVAS_HEIGHT - 18);

      ctx.textAlign = 'right';
      ctx.fillText('[P / ESC] Pause   [W] Win   [L] Lose   [M] Menu', CANVAS_WIDTH - 24, CANVAS_HEIGHT - 18);
    }

    _renderBlueprintPanel(panel) {
      const { ctx } = this;
      const { COLORS } = global.CONFIG;

      // Blueprint background
      ctx.fillStyle = '#0c1e38';
      ctx.fillRect(panel.x, panel.y, panel.width, panel.height);

      // Blueprint inner grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = panel.x + 25; gx < panel.x + panel.width; gx += 25) {
        ctx.beginPath();
        ctx.moveTo(gx, panel.y);
        ctx.lineTo(gx, panel.y + panel.height);
        ctx.stroke();
      }
      for (let gy = panel.y + 25; gy < panel.y + panel.height; gy += 25) {
        ctx.beginPath();
        ctx.moveTo(panel.x, gy);
        ctx.lineTo(panel.x + panel.width, gy);
        ctx.stroke();
      }

      // Panel border
      ctx.strokeStyle = COLORS.ACCENT;
      ctx.lineWidth = 2;
      ctx.strokeRect(panel.x, panel.y, panel.width, panel.height);

      // Panel title
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.ACCENT;
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText('BLUEPRINT', panel.x + panel.width / 2, panel.y + 26);

      // Draw target shape of grid cells for the current level
      const level = this.levels[this.currentLevelIndex];
      if (!level || !Array.isArray(level.blueprint)) return;

      const cols = level.blueprintCols || 5;
      const rows = level.blueprintRows || 5;
      const cellSize = 36;
      const gridWidth = cols * cellSize;
      const gridHeight = rows * cellSize;
      const gridX = panel.x + Math.floor((panel.width - gridWidth) / 2);
      const gridY = panel.y + 60;

      const targetSet = new Set(level.blueprint.map((cell) => `${cell.col},${cell.row}`));

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = gridX + c * cellSize;
          const cy = gridY + r * cellSize;
          const isTarget = targetSet.has(`${c},${r}`);

          if (isTarget) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
            ctx.fillRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
            ctx.strokeStyle = COLORS.ACCENT;
            ctx.lineWidth = 2;
            ctx.strokeRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
          } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
            ctx.fillRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
          }
        }
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Target: ${level.blueprint.length} cells`, panel.x + panel.width / 2, gridY + gridHeight + 32);
    }

    _renderRelayWall(wall) {
      const { ctx } = this;
      const { COLORS } = global.CONFIG;

      // Wall background
      ctx.fillStyle = '#111c2e';
      ctx.fillRect(wall.x, wall.y, wall.width, wall.height);

      // Panel border
      ctx.strokeStyle = COLORS.BORDER;
      ctx.lineWidth = 2;
      ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);

      // Wall title
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
      ctx.fillText('RELAY WALL', wall.x + 16, wall.y + 26);

      // Center the grid inside the relay wall panel
      const gridWidth = wall.cols * wall.cellSize;
      const gridHeight = wall.rows * wall.cellSize;
      const gridX = wall.x + Math.floor((wall.width - gridWidth) / 2);
      const gridY = wall.y + 42 + Math.floor((wall.height - 54 - gridHeight) / 2);

      // Determine hovered cell from mapped mouse coordinates
      const { mouse } = this.input;
      let hoverCol = -1;
      let hoverRow = -1;
      if (
        mouse.inside &&
        mouse.x >= gridX &&
        mouse.x < gridX + gridWidth &&
        mouse.y >= gridY &&
        mouse.y < gridY + gridHeight
      ) {
        hoverCol = Math.floor((mouse.x - gridX) / wall.cellSize);
        hoverRow = Math.floor((mouse.y - gridY) / wall.cellSize);
      }

      // Draw grid cells
      for (let r = 0; r < wall.rows; r++) {
        for (let c = 0; c < wall.cols; c++) {
          const cx = gridX + c * wall.cellSize;
          const cy = gridY + r * wall.cellSize;
          const isHovered = c === hoverCol && r === hoverRow;

          ctx.fillStyle = isHovered ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.65)';
          ctx.fillRect(cx, cy, wall.cellSize, wall.cellSize);

          ctx.strokeStyle = isHovered ? COLORS.ACCENT : '#243247';
          ctx.lineWidth = isHovered ? 2 : 1;
          ctx.strokeRect(cx, cy, wall.cellSize, wall.cellSize);
        }
      }

      if (hoverCol >= 0 && hoverRow >= 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = COLORS.ACCENT;
        ctx.font = '600 14px system-ui, -apple-system, sans-serif';
        ctx.fillText(`Cell: (${hoverCol}, ${hoverRow})`, wall.x + wall.width - 16, wall.y + 26);
      }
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

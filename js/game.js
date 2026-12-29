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
      this.stageIndex = 0;
      this.elapsedTime = 0;
      this.timeRemaining = global.CONFIG.LEVEL_TIME_LIMIT;
      this.score = 0;
      this.pantograph = null;
      this.wallBlocks = new Map();
      this.deadZones = new Set();
      this.activePolarity = '+';
      this.repelFeedback = null;
      this.integrity = global.CONFIG.MAX_INTEGRITY;
      this.surges = [];
      this.surgeCooldown = 3.0;
      this.surgeRowIndex = 0;
      this.progress = this._loadProgress();
      this.audioCtx = null;
      this.muted = false;
      this.running = false;
      this._rafId = null;
      this._lastTimestamp = 0;
    }

    _loadProgress() {
      const fallback = { unlockedLevel: 1, bestScores: {} };
      try {
        const raw = global.localStorage.getItem(global.CONFIG.STORAGE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: typeof parsed.unlockedLevel === 'number' ? Math.max(1, parsed.unlockedLevel) : 1,
          bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {}
        };
      } catch (e) {
        return fallback;
      }
    }

    _saveProgress() {
      try {
        global.localStorage.setItem(global.CONFIG.STORAGE_KEY, JSON.stringify(this.progress));
      } catch (e) {
        // Ignore storage errors (e.g. private browsing / quota)
      }
    }

    _initAudio() {
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }

    _playBeep(type) {
      if (this.muted || !this.audioCtx) return;
      try {
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        if (type === 'action') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          osc.start(now);
          osc.stop(now + 0.06);
        } else if (type === 'success') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.setValueAtTime(880, now + 0.08);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
        } else if (type === 'damage') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(90, now + 0.16);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (type === 'win') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.setValueAtTime(659.25, now + 0.09);
          osc.frequency.setValueAtTime(783.99, now + 0.18);
          osc.frequency.setValueAtTime(1046.5, now + 0.27);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
          osc.start(now);
          osc.stop(now + 0.42);
        }
      } catch (e) {
        // Ignore audio errors
      }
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
      const level = this.levels[clamped] || {};
      this.currentLevelIndex = clamped;
      this.stageIndex = 0;
      this.elapsedTime = 0;
      this.timeRemaining = typeof level.timeLimit === 'number' ? level.timeLimit : global.CONFIG.LEVEL_TIME_LIMIT;
      this.wallBlocks.clear();
      this.deadZones.clear();
      if (Array.isArray(level.deadZones)) {
        for (const dz of level.deadZones) {
          this.deadZones.add(`${dz.col},${dz.row}`);
        }
      }
      if (Array.isArray(level.anchors)) {
        for (const anchor of level.anchors) {
          this.wallBlocks.set(`${anchor.col},${anchor.row}`, {
            col: anchor.col,
            row: anchor.row,
            polarity: anchor.polarity,
            fixed: true
          });
        }
      }
      this.activePolarity = '+';
      this.repelFeedback = null;
      this.integrity = global.CONFIG.MAX_INTEGRITY;
      this.surges = [];
      this.surgeCooldown = typeof level.initialSurgeDelay === 'number' ? level.initialSurgeDelay : 3.0;
      this.surgeRowIndex = 0;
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
        scale: level.initialScale || 2
      });
    }

    update(dt) {
      const { STATES } = global.CONFIG;

      // Initialize Web Audio only after a user gesture
      if (this.input.justPressed.size > 0 || this.input.mouse.justPressed || this.input.mouse.rightJustPressed) {
        this._initAudio();
      }

      if (this.input.wasPressed('KeyM')) {
        this.muted = !this.muted;
      }

      switch (this.state) {
        case STATES.MENU:
          this._updateMenu();
          break;
        case STATES.HELP:
          this._updateHelp();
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
      if (this.input.wasPressed('KeyH')) {
        this.setState(global.CONFIG.STATES.HELP);
        return;
      }
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) {
        const level = this.levels[this.currentLevelIndex];
        if (level && level.id <= this.progress.unlockedLevel) {
          this._playBeep('action');
          this.startLevel(this.currentLevelIndex);
        }
      }
    }

    _updateHelp() {
      if (this.input.wasPressed('KeyH') || this.input.wasPressed('Escape') || this.input.wasPressed('Enter')) {
        this.setState(global.CONFIG.STATES.MENU);
      }
    }

    _updatePlaying(dt) {
      this.elapsedTime += dt;
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.setState(global.CONFIG.STATES.LOSE);
        return;
      }

      if (this.input.wasPressed('KeyR')) {
        this.startLevel(this.currentLevelIndex);
        return;
      }

      if (this.repelFeedback) {
        this.repelFeedback.timer -= dt;
        if (this.repelFeedback.timer <= 0) {
          this.repelFeedback = null;
        }
      }
      this._updateSurge(dt);
      if (this.state !== global.CONFIG.STATES.PLAYING) return;
      if (this.pantograph) {
        if (this.input.wasPressed('Digit1')) {
          this.pantograph.setScale(2);
          this._playBeep('action');
        } else if (this.input.wasPressed('Digit2')) {
          this.pantograph.setScale(3);
          this._playBeep('action');
        } else if (this.input.wasPressed('Digit3')) {
          this.pantograph.setScale(4);
          this._playBeep('action');
        }
        if (this.input.wasPressed('Space')) {
          this.activePolarity = this.activePolarity === '+' ? '-' : '+';
          this._playBeep('action');
        }
        this.pantograph.update(this.input);

        const snapped = this._getSnappedWallCell();
        if (snapped) {
          const key = `${snapped.col},${snapped.row}`;
          const existing = this.wallBlocks.get(key);
          if (this.input.mouse.justPressed) {
            if (existing && existing.fixed) {
              // Fixed anchors cannot be overwritten
            } else if (this.deadZones.has(key) || this._hasSamePolarityNeighbor(snapped.col, snapped.row, this.activePolarity)) {
              this.repelFeedback = { col: snapped.col, row: snapped.row, timer: 0.45 };
              this._playBeep('damage');
            } else {
              this.wallBlocks.set(key, {
                col: snapped.col,
                row: snapped.row,
                polarity: this.activePolarity
              });
              this._playBeep('action');
              if (this._checkBlueprintWin()) {
                this._handleStageOrLevelWin();
              }
            }
          } else if (this.input.mouse.rightJustPressed) {
            if (existing && !existing.fixed) {
              this.wallBlocks.delete(key);
              this._playBeep('action');
              if (this._checkBlueprintWin()) {
                this._handleStageOrLevelWin();
              }
            }
          }
        }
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

    _getActiveStage(level) {
      if (level && Array.isArray(level.stages) && level.stages[this.stageIndex]) {
        return level.stages[this.stageIndex];
      }
      return level;
    }

    _handleStageOrLevelWin() {
      const level = this.levels[this.currentLevelIndex] || {};
      if (Array.isArray(level.stages) && this.stageIndex + 1 < level.stages.length) {
        this.stageIndex += 1;
        this.wallBlocks.clear();
        const nextStage = level.stages[this.stageIndex];
        if (this.pantograph && nextStage.scale) {
          this.pantograph.setScale(nextStage.scale);
        }
        this.score += 150;
        this._playBeep('success');
      } else {
        const levelScore = (this.currentLevelIndex + 1) * 100 + this.integrity * 10;
        this.score += levelScore;
        const prevBest = this.progress.bestScores[level.id] || 0;
        if (levelScore > prevBest) {
          this.progress.bestScores[level.id] = levelScore;
        }
        if (level.id >= this.progress.unlockedLevel && level.id < this.levels.length) {
          this.progress.unlockedLevel = level.id + 1;
        }
        this._saveProgress();
        this._playBeep('win');
        this.setState(global.CONFIG.STATES.WIN);
      }
    }

    _updateSurge(dt) {
      const { RELAY_WALL } = global.CONFIG.LAYOUT;
      const { SURGE_WARNING_TIME, SURGE_INTERVAL } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || {};
      const surgeCount = level.surgeRows || 1;

      if (this.surges.length === 0) {
        this.surgeCooldown -= dt;
        if (this.surgeCooldown <= 0) {
          const usedRows = new Set();
          for (let i = 0; i < surgeCount; i++) {
            let row;
            if (level.movingSurges) {
              row = this.surgeRowIndex;
              this.surgeRowIndex = (this.surgeRowIndex + 1) % RELAY_WALL.rows;
            } else {
              do {
                row = Math.floor(Math.random() * RELAY_WALL.rows);
              } while (usedRows.has(row) && usedRows.size < RELAY_WALL.rows);
            }
            usedRows.add(row);
            this.surges.push({
              row,
              phase: 'WARNING',
              timer: SURGE_WARNING_TIME,
              strikeTimer: 0.35
            });
          }
        }
        return;
      }

      for (let i = this.surges.length - 1; i >= 0; i--) {
        const s = this.surges[i];
        if (s.phase === 'WARNING') {
          s.timer -= dt;
          if (s.timer <= 0) {
            this._executeSurgeStrike(s.row);
            s.phase = 'STRIKE';
          }
        } else if (s.phase === 'STRIKE') {
          s.strikeTimer -= dt;
          if (s.strikeTimer <= 0) {
            this.surges.splice(i, 1);
          }
        }
      }

      if (this.surges.length === 0) {
        this.surgeCooldown = typeof level.surgeInterval === 'number' ? level.surgeInterval : SURGE_INTERVAL;
      }
    }

    _executeSurgeStrike(row) {
      // Remove unlocked (unblocked) blocks in the struck row
      const toRemove = [];
      this.wallBlocks.forEach((block, key) => {
        if (block.row === row && !this._isBlockLocked(block.col, block.row, block.polarity)) {
          toRemove.push(key);
        }
      });
      for (const key of toRemove) {
        this.wallBlocks.delete(key);
      }

      // Check if the pantograph tool is in the struck row
      const snapped = this._getSnappedWallCell();
      if (snapped && snapped.row === row) {
        const damage = Math.floor(Math.random() * 3) + 1; // 1 to 3 integrity
        this.integrity = Math.max(0, this.integrity - damage);
        this._playBeep('damage');
        if (this.integrity <= 0) {
          this.setState(global.CONFIG.STATES.LOSE);
        }
      }
    }

    _isBlockLocked(col, row, polarity) {
      const neighbors = [
        [col + 1, row],
        [col - 1, row],
        [col, row + 1],
        [col, row - 1]
      ];
      for (const [nc, nr] of neighbors) {
        const neighbor = this.wallBlocks.get(`${nc},${nr}`);
        if (neighbor && neighbor.polarity !== polarity) {
          return true;
        }
      }
      return false;
    }

    _checkBlueprintWin() {
      const level = this.levels[this.currentLevelIndex];
      const stage = this._getActiveStage(level);
      if (!stage || !Array.isArray(stage.blueprint) || stage.blueprint.length === 0) {
        return false;
      }

      if (this.wallBlocks.size !== stage.blueprint.length) {
        return false;
      }

      // Normalize blueprint coordinates to its top-left bounding box
      let bpMinC = Infinity;
      let bpMinR = Infinity;
      for (const cell of stage.blueprint) {
        if (cell.col < bpMinC) bpMinC = cell.col;
        if (cell.row < bpMinR) bpMinR = cell.row;
      }
      const bpNormalized = new Set(
        stage.blueprint.map((cell) => `${cell.col - bpMinC},${cell.row - bpMinR}`)
      );

      // Normalize placed wall blocks to their top-left bounding box
      let wallMinC = Infinity;
      let wallMinR = Infinity;
      const blocks = Array.from(this.wallBlocks.values());
      for (const b of blocks) {
        if (b.col < wallMinC) wallMinC = b.col;
        if (b.row < wallMinR) wallMinR = b.row;
      }

      for (const b of blocks) {
        const normKey = `${b.col - wallMinC},${b.row - wallMinR}`;
        if (!bpNormalized.has(normKey)) {
          return false;
        }
      }

      // Verify all blocks form one connected locked bridge (opposite-polarity neighbors)
      const visited = new Set();
      const queue = [blocks[0]];
      visited.add(`${blocks[0].col},${blocks[0].row}`);

      while (queue.length > 0) {
        const curr = queue.shift();
        const neighbors = [
          [curr.col + 1, curr.row],
          [curr.col - 1, curr.row],
          [curr.col, curr.row + 1],
          [curr.col, curr.row - 1]
        ];
        for (const [nc, nr] of neighbors) {
          const nKey = `${nc},${nr}`;
          if (visited.has(nKey)) continue;
          const neighbor = this.wallBlocks.get(nKey);
          if (neighbor && neighbor.polarity !== curr.polarity) {
            visited.add(nKey);
            queue.push(neighbor);
          }
        }
      }

      return visited.size === this.wallBlocks.size;
    }

    _hasSamePolarityNeighbor(col, row, polarity) {
      const neighbors = [
        [col + 1, row],
        [col - 1, row],
        [col, row + 1],
        [col, row - 1]
      ];
      for (const [nc, nr] of neighbors) {
        const neighbor = this.wallBlocks.get(`${nc},${nr}`);
        if (neighbor && neighbor.polarity === polarity) {
          return true;
        }
      }
      return false;
    }

    _getSnappedWallCell() {
      if (!this.pantograph) return null;
      const { RELAY_WALL } = global.CONFIG.LAYOUT;
      const gridWidth = RELAY_WALL.cols * RELAY_WALL.cellSize;
      const gridHeight = RELAY_WALL.rows * RELAY_WALL.cellSize;
      const gridX = RELAY_WALL.x + Math.floor((RELAY_WALL.width - gridWidth) / 2);
      const gridY = RELAY_WALL.y + 42 + Math.floor((RELAY_WALL.height - 54 - gridHeight) / 2);

      const rawCol = Math.floor((this.pantograph.tool.x - gridX) / RELAY_WALL.cellSize);
      const rawRow = Math.floor((this.pantograph.tool.y - gridY) / RELAY_WALL.cellSize);

      return {
        col: Math.max(0, Math.min(rawCol, RELAY_WALL.cols - 1)),
        row: Math.max(0, Math.min(rawRow, RELAY_WALL.rows - 1))
      };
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
        case STATES.HELP:
          this._renderHelp();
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
        const isUnlocked = level.id <= this.progress.unlockedLevel;
        const best = this.progress.bestScores[level.id];

        if (!isUnlocked) {
          ctx.fillStyle = '#475569';
        } else {
          ctx.fillStyle = isSelected ? COLORS.ACCENT : COLORS.TEXT_PRIMARY;
        }

        const prefix = isSelected ? '> ' : '  ';
        const status = !isUnlocked ? ' [LOCKED]' : best ? `  (Best: ${best})` : '';
        ctx.fillText(`${prefix}${level.title}${status}`, CANVAS_WIDTH / 2, y);
      });

      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      const muteLabel = this.muted ? 'Audio: MUTED [M]' : 'Audio: ON [M]';
      ctx.fillText(`[H] How to Play   |   ${muteLabel}`, CANVAS_WIDTH / 2, 540);
    }

    _renderHelp() {
      const { ctx } = this;
      const { CANVAS_WIDTH, COLORS } = global.CONFIG;

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
      ctx.fillText('HOW TO PLAY', CANVAS_WIDTH / 2, 95);

      ctx.fillStyle = COLORS.ACCENT;
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText('Build a connected, alternating (+ / -) bridge matching the Blueprint.', CANVAS_WIDTH / 2, 135);

      const controls = [
        ['Mouse (in Blueprint)', 'Move pantograph stylus'],
        ['Left Click', 'Place block in snapped Relay Wall cell'],
        ['Right Click', 'Remove placed block'],
        ['Space', 'Flip polarity (+ / -)'],
        ['1 / 2 / 3', 'Set pantograph scale (2x / 3x / 4x)'],
        ['R', 'Restart current level'],
        ['M', 'Mute / Unmute audio'],
        ['P / Esc', 'Pause game']
      ];

      const startY = 195;
      const lineHeight = 40;
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';

      controls.forEach(([key, desc], i) => {
        const y = startY + i * lineHeight;
        ctx.textAlign = 'right';
        ctx.fillStyle = COLORS.ACCENT;
        ctx.fillText(key, CANVAS_WIDTH / 2 - 20, y);

        ctx.textAlign = 'left';
        ctx.fillStyle = COLORS.TEXT_PRIMARY;
        ctx.fillText(desc, CANVAS_WIDTH / 2 + 20, y);
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_SECONDARY;
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      ctx.fillText('Press [H], [ESC], or [ENTER] to return to Menu', CANVAS_WIDTH / 2, 545);
    }

    _renderPlaying() {
      const { ctx } = this;
      const { CANVAS_WIDTH, CANVAS_HEIGHT, COLORS, LAYOUT } = global.CONFIG;
      const level = this.levels[this.currentLevelIndex] || { title: 'Level' };

      // Top HUD: Level, Score, Blocks Left, Integrity, Time
      const stage = this._getActiveStage(level);
      const targetCount = stage && Array.isArray(stage.blueprint) ? stage.blueprint.length : 0;
      const blocksLeft = Math.max(0, targetCount - this.wallBlocks.size);

      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(level.title, 24, 40);

      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.TEXT_PRIMARY;
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Score: ${this.score}`, 410, 40);

      ctx.fillStyle = blocksLeft === 0 ? '#4ade80' : COLORS.TEXT_SECONDARY;
      ctx.fillText(`Blocks Left: ${blocksLeft}`, 555, 40);

      ctx.textAlign = 'right';
      ctx.fillStyle = this.integrity <= 3 ? '#f87171' : '#4ade80';
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Integrity: ${this.integrity}/${global.CONFIG.MAX_INTEGRITY}`, CANVAS_WIDTH - 145, 40);

      ctx.fillStyle = this.timeRemaining <= 10 ? '#f87171' : COLORS.ACCENT;
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Time: ${this.timeRemaining.toFixed(1)}s`, CANVAS_WIDTH - 24, 40);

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
      ctx.fillText(
        `Mouse: (${mx}, ${my})   |   Scale: ${currentScale}x [1/2/3]   |   Polarity: ${this.activePolarity} [SPACE]`,
        24,
        CANVAS_HEIGHT - 18
      );

      ctx.textAlign = 'right';
      const muteText = this.muted ? '[M] Unmute' : '[M] Mute';
      ctx.fillText(`[R] Restart   [P/ESC] Pause   ${muteText}`, CANVAS_WIDTH - 24, CANVAS_HEIGHT - 18);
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

      // Draw target shape of grid cells for the current level/stage
      const level = this.levels[this.currentLevelIndex];
      const stage = this._getActiveStage(level);
      if (!stage || !Array.isArray(stage.blueprint)) return;

      const cols = level.blueprintCols || 5;
      const rows = level.blueprintRows || 5;
      const cellSize = 36;
      const gridWidth = cols * cellSize;
      const gridHeight = rows * cellSize;
      const gridX = panel.x + Math.floor((panel.width - gridWidth) / 2);
      const gridY = panel.y + 60;

      const targetSet = new Set(stage.blueprint.map((cell) => `${cell.col},${cell.row}`));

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
      ctx.fillText(`Target: ${stage.blueprint.length} cells`, panel.x + panel.width / 2, gridY + gridHeight + 32);

      const hintText = stage.hint || level.hint;
      if (hintText) {
        this._drawWrappedText(
          hintText,
          panel.x + panel.width / 2,
          gridY + gridHeight + 62,
          panel.width - 28,
          18
        );
      }
    }

    _drawWrappedText(text, centerX, startY, maxWidth, lineHeight) {
      const { ctx } = this;
      const words = text.split(' ');
      let line = '';
      let y = startY;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#93c5fd';
      ctx.font = '500 13px system-ui, -apple-system, sans-serif';

      for (let i = 0; i < words.length; i++) {
        const testLine = line ? `${line} ${words[i]}` : words[i];
        if (ctx.measureText(testLine).width > maxWidth && line) {
          ctx.fillText(line, centerX, y);
          line = words[i];
          y += lineHeight;
        } else {
          line = testLine;
        }
      }
      if (line) {
        ctx.fillText(line, centerX, y);
      }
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

      // Determine snapped cell from pantograph tool (fallback to mouse hover)
      const snapped = this._getSnappedWallCell();
      const hoverCol = snapped ? snapped.col : -1;
      const hoverRow = snapped ? snapped.row : -1;

      // Draw grid cells and placed blocks
      for (let r = 0; r < wall.rows; r++) {
        for (let c = 0; c < wall.cols; c++) {
          const cx = gridX + c * wall.cellSize;
          const cy = gridY + r * wall.cellSize;
          const isSnapped = c === hoverCol && r === hoverRow;
          const cellKey = `${c},${r}`;
          const isDeadZone = this.deadZones.has(cellKey);
          const block = this.wallBlocks.get(cellKey);

          if (isDeadZone) {
            ctx.fillStyle = '#1e1b2e';
            ctx.fillRect(cx, cy, wall.cellSize, wall.cellSize);
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx + 8, cy + 8);
            ctx.lineTo(cx + wall.cellSize - 8, cy + wall.cellSize - 8);
            ctx.moveTo(cx + wall.cellSize - 8, cy + 8);
            ctx.lineTo(cx + 8, cy + wall.cellSize - 8);
            ctx.stroke();
          } else if (block) {
            const isPos = block.polarity === '+';
            ctx.fillStyle = isPos ? 'rgba(245, 158, 11, 0.35)' : 'rgba(139, 92, 246, 0.35)';
            ctx.fillRect(cx + 2, cy + 2, wall.cellSize - 4, wall.cellSize - 4);

            ctx.strokeStyle = isPos ? '#f59e0b' : '#a78bfa';
            ctx.lineWidth = block.fixed ? 3 : 2;
            ctx.strokeRect(cx + 2, cy + 2, wall.cellSize - 4, wall.cellSize - 4);

            if (block.fixed) {
              ctx.strokeStyle = '#f8fafc';
              ctx.lineWidth = 1.5;
              ctx.strokeRect(cx + 6, cy + 6, wall.cellSize - 12, wall.cellSize - 12);
            }

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isPos ? '#fbbf24' : '#c4b5fd';
            ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
            ctx.fillText(block.polarity, cx + wall.cellSize / 2, cy + wall.cellSize / 2 + 1);
            ctx.textBaseline = 'alphabetic';
          } else {
            ctx.fillStyle = isSnapped ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.65)';
            ctx.fillRect(cx, cy, wall.cellSize, wall.cellSize);
          }

          ctx.strokeStyle = isSnapped ? COLORS.ACCENT : '#243247';
          ctx.lineWidth = isSnapped ? 2 : 1;
          ctx.strokeRect(cx, cy, wall.cellSize, wall.cellSize);
        }
      }

      // Draw bridge links between adjacent opposite-polarity blocks
      this.wallBlocks.forEach((block) => {
        const rightNeighbor = this.wallBlocks.get(`${block.col + 1},${block.row}`);
        if (rightNeighbor && rightNeighbor.polarity !== block.polarity) {
          const x1 = gridX + block.col * wall.cellSize + wall.cellSize / 2;
          const y1 = gridY + block.row * wall.cellSize + wall.cellSize / 2;
          const x2 = gridX + rightNeighbor.col * wall.cellSize + wall.cellSize / 2;
          const y2 = gridY + rightNeighbor.row * wall.cellSize + wall.cellSize / 2;
          this._drawBridgeLink(x1, y1, x2, y2);
        }
        const bottomNeighbor = this.wallBlocks.get(`${block.col},${block.row + 1}`);
        if (bottomNeighbor && bottomNeighbor.polarity !== block.polarity) {
          const x1 = gridX + block.col * wall.cellSize + wall.cellSize / 2;
          const y1 = gridY + block.row * wall.cellSize + wall.cellSize / 2;
          const x2 = gridX + bottomNeighbor.col * wall.cellSize + wall.cellSize / 2;
          const y2 = gridY + bottomNeighbor.row * wall.cellSize + wall.cellSize / 2;
          this._drawBridgeLink(x1, y1, x2, y2);
        }
      });

      // Draw repel feedback if placement was rejected
      if (this.repelFeedback) {
        const rx = gridX + this.repelFeedback.col * wall.cellSize;
        const ry = gridY + this.repelFeedback.row * wall.cellSize;
        ctx.fillStyle = 'rgba(248, 113, 113, 0.35)';
        ctx.fillRect(rx + 2, ry + 2, wall.cellSize - 4, wall.cellSize - 4);
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 3;
        ctx.strokeRect(rx + 2, ry + 2, wall.cellSize - 4, wall.cellSize - 4);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
        ctx.fillText('REPEL!', rx + wall.cellSize / 2, ry - 6);
      }

      // Draw voltage surge warnings or strikes on marked rows
      for (const s of this.surges) {
        const sy = gridY + s.row * wall.cellSize;
        if (s.phase === 'WARNING') {
          const pulse = 0.2 + 0.15 * Math.sin(this.elapsedTime * 16);
          ctx.fillStyle = `rgba(248, 113, 113, ${pulse})`;
          ctx.fillRect(gridX, sy, gridWidth, wall.cellSize);
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2;
          ctx.strokeRect(gridX, sy, gridWidth, wall.cellSize);

          ctx.textAlign = 'left';
          ctx.fillStyle = '#fca5a5';
          ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
          ctx.fillText(`SURGE ${Math.max(0, s.timer).toFixed(1)}s`, gridX + 6, sy + 16);
        } else if (s.phase === 'STRIKE') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.fillRect(gridX, sy, gridWidth, wall.cellSize);

          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          const midY = sy + wall.cellSize / 2;
          ctx.moveTo(gridX, midY);
          for (let sx = gridX + 24; sx < gridX + gridWidth; sx += 24) {
            const jitter = (Math.random() - 0.5) * 16;
            ctx.lineTo(sx, midY + jitter);
          }
          ctx.lineTo(gridX + gridWidth, midY);
          ctx.stroke();
        }
      }

      if (hoverCol >= 0 && hoverRow >= 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = COLORS.ACCENT;
        ctx.font = '600 14px system-ui, -apple-system, sans-serif';
        ctx.fillText(`Cell: (${hoverCol}, ${hoverRow})`, wall.x + wall.width - 16, wall.y + 26);
      }
    }

    _drawBridgeLink(x1, y1, x2, y2) {
      const { ctx } = this;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(midX, midY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
      ctx.fillText(`${level.title} — ${this.elapsedTime.toFixed(1)}s  |  Score: ${this.score}`, CANVAS_WIDTH / 2, 275);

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

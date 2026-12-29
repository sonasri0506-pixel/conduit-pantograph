(function (global) {
  'use strict';

  class Entity {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.active = true;
    }

    update() {}

    render() {}
  }

  class Pantograph extends Entity {
    constructor(options) {
      super(options.pivot.x, options.pivot.y);
      this.pivot = { x: options.pivot.x, y: options.pivot.y };
      this.blueprintOrigin = { x: options.blueprintOrigin.x, y: options.blueprintOrigin.y };
      this.blueprintSize = { width: options.blueprintSize.width, height: options.blueprintSize.height };
      this.wallOrigin = { x: options.wallOrigin.x, y: options.wallOrigin.y };
      this.wallSize = { width: options.wallSize.width, height: options.wallSize.height };
      this.scale = options.scale || 2;

      this.stylus = {
        x: this.blueprintOrigin.x + this.blueprintSize.width / 2,
        y: this.blueprintOrigin.y + this.blueprintSize.height / 2
      };
      this.tool = { x: 0, y: 0 };
      this._updateToolPosition();
    }

    setScale(newScale) {
      this.scale = newScale;
      this._updateToolPosition();
    }

    _updateToolPosition() {
      const offsetX = this.stylus.x - this.blueprintOrigin.x;
      const offsetY = this.stylus.y - this.blueprintOrigin.y;
      const rawX = this.wallOrigin.x + offsetX * this.scale;
      const rawY = this.wallOrigin.y + offsetY * this.scale;

      this.tool.x = Math.max(this.wallOrigin.x, Math.min(rawX, this.wallOrigin.x + this.wallSize.width));
      this.tool.y = Math.max(this.wallOrigin.y, Math.min(rawY, this.wallOrigin.y + this.wallSize.height));
    }

    update(input) {
      if (!input || !input.mouse.inside) return;

      const { x, y } = input.mouse;
      const minX = this.blueprintOrigin.x;
      const maxX = this.blueprintOrigin.x + this.blueprintSize.width;
      const minY = this.blueprintOrigin.y;
      const maxY = this.blueprintOrigin.y + this.blueprintSize.height;

      if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
        this.stylus.x = x;
        this.stylus.y = y;
        this._updateToolPosition();
      }
    }

    render(ctx) {
      const { pivot, stylus, tool } = this;

      // Secondary parallelogram linkage joint for visual pantograph structure
      const mid1 = {
        x: pivot.x + (stylus.x - pivot.x) * 0.55 - 18,
        y: pivot.y + (stylus.y - pivot.y) * 0.55 - 28
      };
      const mid2 = {
        x: stylus.x + (tool.x - stylus.x) * 0.45 - 18,
        y: stylus.y + (tool.y - stylus.y) * 0.45 - 28
      };

      ctx.save();

      // Secondary linkage arms
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(mid1.x, mid1.y);
      ctx.lineTo(mid2.x, mid2.y);
      ctx.lineTo(tool.x, tool.y);
      ctx.stroke();

      // Primary linked arm: Pivot -> Stylus -> Wall Tool
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(stylus.x, stylus.y);
      ctx.lineTo(tool.x, tool.y);
      ctx.stroke();

      // Intermediate joints
      [mid1, mid2].forEach((joint) => {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(joint.x, joint.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Fixed Pivot
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Stylus (Blueprint side)
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(stylus.x, stylus.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Wall Tool (Relay Wall side)
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(tool.x, tool.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    }
  }

  global.Entity = Entity;
  global.Pantograph = Pantograph;
})(window);

(function (global) {
  'use strict';

  class InputHandler {
    constructor(canvas) {
      this.keys = new Set();
      this.justPressed = new Set();
      this.canvas = null;
      this.mouse = {
        x: 0,
        y: 0,
        down: false,
        justPressed: false,
        rightDown: false,
        rightJustPressed: false,
        inside: false
      };

      this._onKeyDown = (e) => {
        if (!this.keys.has(e.code)) {
          this.justPressed.add(e.code);
        }
        this.keys.add(e.code);
      };

      this._onKeyUp = (e) => {
        this.keys.delete(e.code);
      };

      this._onMouseMove = (e) => {
        this._updateMousePosition(e);
        this.mouse.inside = true;
      };

      this._onMouseDown = (e) => {
        this._updateMousePosition(e);
        if (e.button === 0) {
          if (!this.mouse.down) {
            this.mouse.justPressed = true;
          }
          this.mouse.down = true;
        } else if (e.button === 2) {
          if (!this.mouse.rightDown) {
            this.mouse.rightJustPressed = true;
          }
          this.mouse.rightDown = true;
        }
      };

      this._onMouseUp = (e) => {
        this._updateMousePosition(e);
        if (e.button === 0) {
          this.mouse.down = false;
        } else if (e.button === 2) {
          this.mouse.rightDown = false;
        }
      };

      this._onContextMenu = (e) => {
        e.preventDefault();
      };

      this._onMouseLeave = () => {
        this.mouse.inside = false;
        this.mouse.down = false;
        this.mouse.rightDown = false;
      };

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);

      if (canvas) {
        this.attachCanvas(canvas);
      }
    }

    attachCanvas(canvas) {
      if (this.canvas) {
        this._detachCanvas();
      }
      this.canvas = canvas;
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mousedown', this._onMouseDown);
      global.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);
      this.canvas.addEventListener('contextmenu', this._onContextMenu);
    }

    _detachCanvas() {
      if (!this.canvas) return;
      this.canvas.removeEventListener('mousemove', this._onMouseMove);
      this.canvas.removeEventListener('mousedown', this._onMouseDown);
      global.removeEventListener('mouseup', this._onMouseUp);
      this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
      this.canvas.removeEventListener('contextmenu', this._onContextMenu);
      this.canvas = null;
    }

    _updateMousePosition(e) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      this.mouse.x = (e.clientX - rect.left) * scaleX;
      this.mouse.y = (e.clientY - rect.top) * scaleY;
    }

    isDown(code) {
      return this.keys.has(code);
    }

    wasPressed(code) {
      return this.justPressed.has(code);
    }

    endFrame() {
      this.justPressed.clear();
      this.mouse.justPressed = false;
      this.mouse.rightJustPressed = false;
    }

    destroy() {
      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      this._detachCanvas();
    }
  }

  global.InputHandler = InputHandler;
})(window);

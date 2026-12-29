(function (global) {
  'use strict';

  class InputHandler {
    constructor() {
      this.keys = new Set();
      this.justPressed = new Set();

      this._onKeyDown = (e) => {
        if (!this.keys.has(e.code)) {
          this.justPressed.add(e.code);
        }
        this.keys.add(e.code);
      };

      this._onKeyUp = (e) => {
        this.keys.delete(e.code);
      };

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
    }

    isDown(code) {
      return this.keys.has(code);
    }

    wasPressed(code) {
      return this.justPressed.has(code);
    }

    endFrame() {
      this.justPressed.clear();
    }

    destroy() {
      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
    }
  }

  global.InputHandler = InputHandler;
})(window);

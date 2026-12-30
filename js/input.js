/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - input.js
 * Keyboard + multi-touch input with edge-triggered action latches.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  class InputManager {
    constructor() {
      this.keys = Object.create(null);
      this.touchActions = Object.create(null); // action -> Set of pointerIds
      this.latches = { attack: false, special: false, pause: false, confirm: false };
      this.touchDetected = !!(
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        navigator.maxTouchPoints > 0
      );
      this.onTouchDetected = null;
      this.onPauseKey = null;
      this.onMuteKey = null;

      this.continuous = { steer: 0, throttle: 0, brake: 0, nitro: false };
      this.boundButtons = [];

      this.installKeyboard();
      this.installTouchButtons();
      this.installGlobalReset();
    }

    installKeyboard() {
      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (
          code === 'ArrowUp' || code === 'ArrowDown' ||
          code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space'
        ) {
          // Prevent page scrolling during gameplay (and menus).
          if (!e.target || (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA')) {
            e.preventDefault();
          }
        }

        if (!e.repeat) {
          if (code === 'KeyX' || code === 'Space') this.latches.attack = true;
          if (code === 'KeyC') this.latches.special = true;
          if (code === 'KeyP' || code === 'Escape') {
            this.latches.pause = true;
            if (this.onPauseKey) this.onPauseKey(code);
          }
          if (code === 'KeyM') {
            if (this.onMuteKey) this.onMuteKey();
          }
          if (code === 'Enter' || code === 'Space') this.latches.confirm = true;
        }

        this.keys[code] = true;
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });
    }

    installTouchButtons() {
      const buttons = document.querySelectorAll('[data-input]');
      buttons.forEach((btn) => {
        const action = btn.getAttribute('data-input');
        if (!this.touchActions[action]) this.touchActions[action] = new Set();

        const press = (e) => {
          e.preventDefault();
          if (action === 'pause') {
            if (this.onPauseKey) this.onPauseKey('TouchPause');
            return;
          }
          this.markTouch();
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          this.touchActions[action].add(e.pointerId);
          btn.classList.add('pressed');
          if (action === 'attack') this.latches.attack = true;
          if (action === 'special') this.latches.special = true;
        };

        const release = (e) => {
          e.preventDefault();
          this.touchActions[action].delete(e.pointerId);
          if (this.touchActions[action].size === 0) btn.classList.remove('pressed');
        };

        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
        this.boundButtons.push({ btn, press, release });
      });

      // Global pointerup safety net for touches outside buttons.
      window.addEventListener('pointerup', (e) => {
        this.releasePointerEverywhere(e.pointerId);
      });
      window.addEventListener('pointercancel', (e) => {
        this.releasePointerEverywhere(e.pointerId);
      });

      window.addEventListener('touchstart', () => this.markTouch(), { passive: true });
    }

    releasePointerEverywhere(pointerId) {
      for (const action in this.touchActions) {
        const set = this.touchActions[action];
        if (set.has(pointerId)) {
          set.delete(pointerId);
          if (set.size === 0) {
            document.querySelectorAll('[data-input="' + action + '"]').forEach((b) => {
              b.classList.remove('pressed');
            });
          }
        }
      }
    }

    markTouch() {
      if (!this.touchDetected) {
        this.touchDetected = true;
        if (this.onTouchDetected) this.onTouchDetected();
      }
    }

    installGlobalReset() {
      window.addEventListener('blur', () => {
        this.clearAll();
      });
    }

    isTouchActionActive(action) {
      const s = this.touchActions[action];
      return !!(s && s.size > 0);
    }

    /** Continuous analog/digital driving state (reuses a single object). */
    getContinuous() {
      const left = !!(this.keys.ArrowLeft || this.keys.KeyA || this.isTouchActionActive('left'));
      const right = !!(this.keys.ArrowRight || this.keys.KeyD || this.isTouchActionActive('right'));
      const up = !!(this.keys.ArrowUp || this.keys.KeyW || this.isTouchActionActive('accelerate'));
      const down = !!(this.keys.ArrowDown || this.keys.KeyS || this.isTouchActionActive('brake'));
      const nitro = !!(
        this.keys.ShiftLeft || this.keys.ShiftRight ||
        this.isTouchActionActive('nitro')
      );

      this.continuous.steer = (right ? 1 : 0) - (left ? 1 : 0);
      this.continuous.throttle = up ? 1 : 0;
      this.continuous.brake = down ? 1 : 0;
      this.continuous.nitro = nitro;
      return this.continuous;
    }

    /** Returns and clears one-shot latches for this frame. */
    consumeLatches(out) {
      const target = out || {};
      target.attack = this.latches.attack;
      target.special = this.latches.special;
      target.pause = this.latches.pause;
      target.confirm = this.latches.confirm;
      this.latches.attack = false;
      this.latches.special = false;
      this.latches.pause = false;
      this.latches.confirm = false;
      return target;
    }

    clearLatches() {
      this.latches.attack = false;
      this.latches.special = false;
      this.latches.pause = false;
      this.latches.confirm = false;
    }

    clearAll() {
      this.keys = Object.create(null);
      for (const action in this.touchActions) {
        this.touchActions[action].clear();
      }
      document.querySelectorAll('[data-input].pressed').forEach((b) => b.classList.remove('pressed'));
      this.clearLatches();
    }

    setTouchControlsVisible(visible) {
      const el = document.getElementById('touch-controls');
      if (!el) return;
      el.classList.toggle('visible', !!visible);
      el.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }

    shouldShowTouch(mode) {
      if (mode === 'on') return true;
      if (mode === 'off') return false;
      return this.touchDetected;
    }
  }

  MM.InputManager = InputManager;
})();

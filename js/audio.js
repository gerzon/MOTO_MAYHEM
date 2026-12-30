/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - audio.js
 * Procedural Web Audio API sound engine (engine loop + arcade SFX).
 * No external audio files required.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  class AudioManager {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxBus = null;
      this.engineBus = null;
      this.noiseBuffer = null;
      this.engine = null;
      this.muted = !!(MM.storage && MM.storage.settings.muted);
      this.volume = MM.storage ? MM.storage.settings.volume : 0.7;
      this.lastPlayed = {};
      this.engineActive = false;
      this.suspendedByTab = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended' && !this.suspendedByTab) {
          this.ctx.resume().catch(function () {});
        }
        return true;
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      try {
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;

        // Gentle limiter so stacked arcade effects never clip harshly.
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.9;
        this.engineBus = this.ctx.createGain();
        this.engineBus.gain.value = 0;

        this.sfxBus.connect(comp);
        this.engineBus.connect(comp);
        comp.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(1.5);
        this.createEngineNodes();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
        return true;
      } catch (err) {
        this.ctx = null;
        return false;
      }
    }

    createNoiseBuffer(seconds) {
      const len = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buffer;
    }

    createEngineNodes() {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.value = 55;
      osc2.frequency.value = 27.5;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 2.2;

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.value = 0.55;
      g2.gain.value = 0.45;

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(filter);
      g2.connect(filter);
      filter.connect(this.engineBus);

      // Subtle putter LFO modulating engine amplitude.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 28;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.14;
      lfo.connect(lfoGain);
      lfoGain.connect(g1.gain);

      osc1.start();
      osc2.start();
      lfo.start();

      this.engine = { osc1, osc2, filter, lfo, g1, startedAt: ctx.currentTime };
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.master && this.ctx && !this.muted) {
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      }
    }

    suspendForHiddenTab() {
      if (!this.ctx) return;
      this.suspendedByTab = true;
      this.ctx.suspend().catch(function () {});
    }

    resumeFromHiddenTab() {
      if (!this.ctx) return;
      this.suspendedByTab = false;
      if (!this.muted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
    }

    /** Called every frame by Game to match engine pitch to speed/throttle. */
    updateEngine(speedRatio, throttle, boosting, active) {
      if (!this.ctx || !this.engine) return;
      const now = this.ctx.currentTime;
      const targetGain = active && !this.muted ? 0.16 : 0;
      this.engineBus.gain.setTargetAtTime(targetGain, now, 0.06);
      if (!active) return;

      const sr = Math.max(0, Math.min(1.6, speedRatio || 0));
      const wobble = Math.sin(now * 38) * (sr < 0.15 ? 2.5 : 0.8);
      const baseFreq = 44 + sr * 105 + (throttle ? 12 : 0) + (boosting ? 38 : 0) + wobble;
      this.engine.osc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
      this.engine.osc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
      this.engine.filter.frequency.setTargetAtTime(320 + sr * 900 + (boosting ? 900 : 0), now, 0.06);
      this.engine.lfo.frequency.setTargetAtTime(22 + sr * 60, now, 0.08);
    }

    canPlay(name, minGap) {
      if (this.muted) return false;
      if (!this.ctx) return false;
      if (this.ctx.state !== 'running') return false;
      const now = this.ctx.currentTime;
      const prev = this.lastPlayed[name] || -100;
      if (now - prev < (minGap || 0.04)) return false;
      this.lastPlayed[name] = now;
      return true;
    }

    tone(opts) {
      const ctx = this.ctx;
      const t = ctx.currentTime + (opts.delay || 0);
      const dur = opts.duration || 0.15;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opts.type || 'square';
      osc.frequency.setValueAtTime(opts.freq || 440, t);
      if (opts.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t + dur);
      }
      const peak = opts.gain || 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + (opts.attack || 0.008));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      if (opts.filterFreq) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = opts.filterFreq;
        gain.connect(f);
        f.connect(opts.dest || this.sfxBus);
      } else {
        gain.connect(opts.dest || this.sfxBus);
      }
      osc.start(t);
      osc.stop(t + dur + 0.03);
      osc.onended = function () {
        try { osc.disconnect(); gain.disconnect(); } catch (e) {}
      };
    }

    noise(opts) {
      const ctx = this.ctx;
      const t = ctx.currentTime + (opts.delay || 0);
      const dur = opts.duration || 0.2;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.freq || 1200, t);
      if (opts.endFreq) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.endFreq), t + dur);
      }
      filter.Q.value = opts.q || 0.8;

      const gain = ctx.createGain();
      const peak = opts.gain || 0.2;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + (opts.attack || 0.01));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus);

      src.start(t, Math.random() * 0.8);
      src.stop(t + dur + 0.03);
      src.onended = function () {
        try { src.disconnect(); filter.disconnect(); gain.disconnect(); } catch (e) {}
      };
    }

    play(name) {
      if (!this.init()) return;
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

      switch (name) {
        case 'uiMove':
          if (!this.canPlay(name, 0.04)) return;
          this.tone({ freq: 520, endFreq: 660, type: 'triangle', duration: 0.055, gain: 0.12 });
          break;
        case 'uiClick':
          if (!this.canPlay(name, 0.05)) return;
          this.tone({ freq: 700, endFreq: 980, type: 'square', duration: 0.08, gain: 0.11 });
          this.tone({ freq: 1400, type: 'triangle', duration: 0.07, gain: 0.08, delay: 0.04 });
          break;
        case 'countdown':
          if (!this.canPlay(name, 0.2)) return;
          this.tone({ freq: 440, type: 'square', duration: 0.22, gain: 0.18 });
          break;
        case 'go':
          if (!this.canPlay(name, 0.2)) return;
          this.tone({ freq: 880, type: 'square', duration: 0.42, gain: 0.2 });
          this.tone({ freq: 1108.7, type: 'square', duration: 0.42, gain: 0.12 });
          this.tone({ freq: 1318.5, type: 'triangle', duration: 0.45, gain: 0.15 });
          this.noise({ freq: 2000, endFreq: 500, duration: 0.35, gain: 0.14 });
          break;
        case 'nitro':
          if (!this.canPlay(name, 0.35)) return;
          this.noise({ filterType: 'bandpass', freq: 500, endFreq: 3600, duration: 0.55, gain: 0.26, q: 1.6 });
          this.tone({ freq: 140, endFreq: 520, type: 'sawtooth', duration: 0.45, gain: 0.13 });
          break;
        case 'collision':
          if (!this.canPlay(name, 0.12)) return;
          this.noise({ freq: 1500, endFreq: 180, duration: 0.28, gain: 0.32 });
          this.tone({ freq: 130, endFreq: 38, type: 'sawtooth', duration: 0.25, gain: 0.24 });
          break;
        case 'bump':
          if (!this.canPlay(name, 0.1)) return;
          this.noise({ freq: 900, endFreq: 300, duration: 0.12, gain: 0.16 });
          this.tone({ freq: 110, endFreq: 60, type: 'triangle', duration: 0.1, gain: 0.14 });
          break;
        case 'scrape':
          if (!this.canPlay(name, 0.22)) return;
          this.noise({ filterType: 'highpass', freq: 2200, duration: 0.16, gain: 0.12 });
          break;
        case 'skid':
          if (!this.canPlay(name, 0.28)) return;
          this.noise({ filterType: 'bandpass', freq: 1400, endFreq: 900, duration: 0.22, gain: 0.1, q: 3 });
          break;
        case 'pickup':
          if (!this.canPlay(name, 0.08)) return;
          this.tone({ freq: 660, type: 'square', duration: 0.08, gain: 0.12 });
          this.tone({ freq: 880, type: 'square', duration: 0.08, gain: 0.12, delay: 0.06 });
          this.tone({ freq: 1320, type: 'triangle', duration: 0.14, gain: 0.15, delay: 0.12 });
          break;
        case 'swing':
          if (!this.canPlay(name, 0.12)) return;
          this.noise({ filterType: 'bandpass', freq: 1800, endFreq: 400, duration: 0.16, gain: 0.2, q: 1.5 });
          break;
        case 'hit':
          if (!this.canPlay(name, 0.08)) return;
          this.tone({ freq: 220, endFreq: 70, type: 'square', duration: 0.14, gain: 0.2 });
          this.noise({ freq: 1800, endFreq: 400, duration: 0.13, gain: 0.2 });
          break;
        case 'rocket':
          if (!this.canPlay(name, 0.15)) return;
          this.noise({ filterType: 'bandpass', freq: 900, endFreq: 2800, duration: 0.35, gain: 0.22, q: 1.2 });
          this.tone({ freq: 600, endFreq: 1200, type: 'sawtooth', duration: 0.25, gain: 0.09 });
          break;
        case 'explosion':
          if (!this.canPlay(name, 0.12)) return;
          this.noise({ freq: 900, endFreq: 60, duration: 0.6, gain: 0.38 });
          this.tone({ freq: 95, endFreq: 28, type: 'sawtooth', duration: 0.5, gain: 0.26, filterFreq: 300 });
          break;
        case 'oil':
          if (!this.canPlay(name, 0.2)) return;
          this.noise({ filterType: 'lowpass', freq: 700, endFreq: 200, duration: 0.3, gain: 0.2 });
          this.tone({ freq: 300, endFreq: 110, type: 'sine', duration: 0.28, gain: 0.14 });
          break;
        case 'shield':
          if (!this.canPlay(name, 0.15)) return;
          this.tone({ freq: 520, endFreq: 1040, type: 'sine', duration: 0.32, gain: 0.18 });
          this.tone({ freq: 780, endFreq: 1560, type: 'triangle', duration: 0.36, gain: 0.12, delay: 0.05 });
          break;
        case 'shieldBlock':
          if (!this.canPlay(name, 0.12)) return;
          this.tone({ freq: 1200, endFreq: 800, type: 'sine', duration: 0.12, gain: 0.14 });
          break;
        case 'special':
          if (!this.canPlay(name, 0.25)) return;
          [392, 523.25, 659.25, 783.99].forEach((f, i) => {
            this.tone({ freq: f, endFreq: f * 1.25, type: 'sawtooth', duration: 0.24, gain: 0.11, delay: i * 0.045, filterFreq: 2200 });
          });
          this.noise({ filterType: 'bandpass', freq: 600, endFreq: 4000, duration: 0.4, gain: 0.16 });
          break;
        case 'smash':
          if (!this.canPlay(name, 0.25)) return;
          this.noise({ freq: 1200, endFreq: 80, duration: 0.5, gain: 0.34 });
          this.tone({ freq: 160, endFreq: 40, type: 'square', duration: 0.42, gain: 0.22, filterFreq: 500 });
          break;
        case 'dash':
          if (!this.canPlay(name, 0.2)) return;
          this.tone({ freq: 300, endFreq: 1500, type: 'sine', duration: 0.22, gain: 0.18 });
          this.noise({ filterType: 'highpass', freq: 1500, duration: 0.2, gain: 0.14 });
          break;
        case 'lap':
          if (!this.canPlay(name, 0.3)) return;
          [523.25, 659.25, 783.99].forEach((f, i) => {
            this.tone({ freq: f, type: 'square', duration: 0.14, gain: 0.13, delay: i * 0.09 });
          });
          break;
        case 'finalLap':
          if (!this.canPlay(name, 0.3)) return;
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            this.tone({ freq: f, type: 'square', duration: 0.16, gain: 0.14, delay: i * 0.1 });
          });
          break;
        case 'overtake':
          if (!this.canPlay(name, 0.35)) return;
          this.tone({ freq: 740, endFreq: 990, type: 'triangle', duration: 0.12, gain: 0.12 });
          break;
        case 'victory':
          if (!this.canPlay(name, 0.5)) return;
          [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => {
            const dur = i === 6 ? 0.6 : 0.15;
            this.tone({ freq: f, type: 'square', duration: dur, gain: 0.15, delay: i * 0.13 });
            this.tone({ freq: f * 0.5, type: 'triangle', duration: dur, gain: 0.14, delay: i * 0.13 });
          });
          break;
        case 'defeat':
          if (!this.canPlay(name, 0.5)) return;
          [392, 349.23, 311.13, 261.63].forEach((f, i) => {
            this.tone({ freq: f, endFreq: f * 0.94, type: 'sawtooth', duration: i === 3 ? 0.55 : 0.24, gain: 0.14, delay: i * 0.22, filterFreq: 1200 });
          });
          break;
      }
    }
  }

  MM.AudioManager = AudioManager;
})();

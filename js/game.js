/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - game.js
 * Core game engine: single rAF loop, race state machine, collisions, scoring,
 * camera, particle pools, HUD updates and world rendering.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  const MAX_PARTICLES = 420;
  const MAX_FLOAT_TEXTS = 28;
  const POSITION_SCORES = [0, 3000, 2200, 1600, 1100, 700, 400];

  class Game {
    constructor(canvas, audio, input, storage) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.audio = audio;
      this.input = input;
      this.storage = storage;

      this.mode = 'attract';        // 'attract' | 'race'
      this.state = 'idle';          // 'idle' | 'countdown' | 'racing' | 'finishing' | 'eliminated'
      this.paused = false;
      this.menuOverlayActive = true; // true when a DOM menu covers the canvas (attract still animates unless char/track select)

      this.time = 0;
      this.raceTime = 0;
      this.totalLaps = MM.TOTAL_LAPS;
      this.raceDistance = this.totalLaps * 12000;

      this.track = new MM.Track('city');
      this.powerUps = new MM.PowerUpManager();
      this.combat = new MM.Combat();

      this.racers = [];
      this.opponents = [];
      this.player = null;           // player racer (or attract focus racer with isPlayer=false)
      this.playerAutoPilot = false;
      this.autopilotCombat = false;
      this.playerAI = null;

      this.camS = 0;
      this.camX = 0;
      this.anchorY = 478;

      this.countdownTimer = 0;
      this.lastCountdownNum = -1;
      this.endSequenceTimer = 0;
      this.endReason = '';
      this.confettiTimer = 0;

      this.shakeAmount = 0;
      this.shakeX = 0;
      this.shakeY = 0;

      this.banner = { text: '', sub: '', color: '#ffffff', timer: 0, maxTimer: 1, big: false };
      this.lastOvertakeSound = -10;
      this.lastNearMissText = -10;
      this.lastOvertakeText = -10;

      this.raceConfig = {
        characterId: 'rocky',
        trackId: 'city',
        aiCount: 4,
        difficulty: 'rookie',
        mode: 'quick',
        aiCharacters: null
      };

      this.results = null;
      this.fps = 60;
      this.frameCount = 0;

      // Preallocated particle pool (zero allocation at runtime)
      this.particles = new Array(MAX_PARTICLES);
      for (let i = 0; i < MAX_PARTICLES; i++) {
        this.particles[i] = {
          active: false, x: 0, y: 0, vx: 0, vy: 0,
          life: 0, maxLife: 1, size: 3, color: '#fff',
          kind: 'spark', rot: 0, vr: 0, gravity: 0
        };
      }
      this.particleCursor = 0;

      // Preallocated floating text pool
      this.floatTexts = new Array(MAX_FLOAT_TEXTS);
      for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
        this.floatTexts[i] = {
          active: false, worldS: 0, worldOff: 0,
          text: '', color: '#fff', life: 0, maxLife: 1, big: false, driftX: 0
        };
      }
      this.floatCursor = 0;

      this._latches = { attack: false, special: false, pause: false, confirm: false };
      this._sortScratch = [];
      this._lastNow = 0;
      this._loopStarted = false;
      this._tickBound = this._tick.bind(this);

      // HUD DOM cache
      this.hud = null;
      this.hudTimer = 0;
      this.hudPrev = Object.create(null);
      this.minimapCtx = null;

      // Optional callbacks wired by main.js (App)
      this.onFrame = null;          // (dt, latches) => void
      this.onRaceComplete = null;   // (results) => void
    }

    // -----------------------------------------------------------------------
    // Loop control
    // -----------------------------------------------------------------------
    startLoop() {
      if (this._loopStarted) return;
      this._loopStarted = true;
      this._lastNow = performance.now();
      requestAnimationFrame(this._tickBound);
    }

    _tick(now) {
      const rawMs = now - this._lastNow;
      this._lastNow = now;
      let dt = rawMs / 1000;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.05) dt = 0.05; // clamp long stalls / tab switches

      if (dt > 0.0001) {
        const instFps = 1 / dt;
        this.fps = this.fps * 0.92 + instFps * 0.08;
      }
      this.frameCount++;

      const latches = this.input.consumeLatches(this._latches);

      if (!this.paused) {
        this.time += dt;
        if (this.mode === 'attract') {
          this.updateAttract(dt);
        } else if (this.mode === 'race') {
          this.updateRace(dt, latches);
        }
      } else {
        // Keep engine silent while paused.
        this.audio.updateEngine(0, 0, false, false);
      }

      if (this.onFrame) this.onFrame(dt, latches, this.paused);

      this.render();

      requestAnimationFrame(this._tickBound);
    }

    setPaused(flag) {
      const next = !!flag;
      if (this.paused === next) return;
      this.paused = next;
      this.input.clearAll();
      if (next) {
        this.audio.updateEngine(0, 0, false, false);
      }
      this._lastNow = performance.now();
    }

    // -----------------------------------------------------------------------
    // Attract mode (live AI race behind menus)
    // -----------------------------------------------------------------------
    returnToAttract(trackId) {
      this.mode = 'attract';
      this.state = 'racing';
      this.paused = false;
      this.playerAutoPilot = false;
      this.autopilotCombat = false;
      this.combat.reset();
      this.powerUps.reset();
      this.clearEffects();
      this.track = new MM.Track(trackId || this.raceConfig.trackId || 'city');
      this.totalLaps = MM.TOTAL_LAPS;
      this.raceDistance = this.totalLaps * this.track.L;
      this.raceTime = 0;
      this.banner.timer = 0;
      this.input.setTouchControlsVisible(false);

      this.racers = [];
      this.opponents = [];
      const chars = MM.CHARACTERS;
      for (let i = 0; i < 5; i++) {
        const ch = chars[i % chars.length];
        const r = new MM.Racer(ch, {
          id: 100 + i,
          isPlayer: false,
          displayName: ch.name,
          s: 350 + i * 145,
          offset: this.track.laneCenter(i % 4)
        });
        r.speed = r.baseMaxSpeed * 0.82;
        r.ai = new MM.AIController(r, ch.personality, 'pro');
        r.ai.disableCombat = i === 4; // variety
        r.specialCooldown = 3 + i * 1.5;
        this.racers.push(r);
        this.opponents.push(r);
      }
      this.player = this.racers[0]; // camera focus (not flagged isPlayer)
      this.camS = this.player.s;
      this.camX = this.track.centerX(this.camS + 160);
      this.track.syncObstacleChunks(this);
      this.powerUps.syncChunks(this);
    }

    updateAttract(dt) {
      // Keep demo bikes battle-worn but never permanently wrecked.
      for (let i = 0; i < this.racers.length; i++) {
        const r = this.racers[i];
        if (r.hp < r.maxHp * 0.35) r.hp = r.maxHp * 0.45;
        r.shieldTimer = Math.max(r.shieldTimer, 0);
      }

      this.track.syncObstacleChunks(this);

      for (let i = 0; i < this.racers.length; i++) {
        const r = this.racers[i];
        if (r.eliminated || !r.ai) continue;
        const actions = r.ai.think(dt, this);
        this.combat.handleActions(r, actions, this);
      }

      this.stepRacersPhysics(dt);
      for (let i = 0; i < this.track.obstacles.length; i++) {
        this.track.obstacles[i].update(dt, this.track);
      }
      this.powerUps.update(dt, this);
      this.combat.update(dt, this);
      this.handleRacerObstacleCollisions();
      this.handleRacerRacerCollisions();

      // Keep the pack loosely grouped for an engaging attract backdrop.
      const focus = this.player;
      if (focus) {
        this.camS = focus.s;
        const targetX = this.track.centerX(focus.s + 150) + focus.offset * 0.5;
        this.camX = MM.lerp(this.camX, targetX, Math.min(1, dt * 5));
        for (let i = 0; i < this.racers.length; i++) {
          const r = this.racers[i];
          if (r !== focus && (r.s < focus.s - 1800 || r.s > focus.s + 2600)) {
            r.s = focus.s + 500 + i * 230;
            r.offset = this.track.laneCenter(i % 4);
            r.hp = r.maxHp;
          }
        }
      }

      this.updateEffects(dt);
      this.audio.updateEngine(0, 0, false, false);
    }

    // -----------------------------------------------------------------------
    // Race lifecycle
    // -----------------------------------------------------------------------
    startRace(config) {
      const defaults = {
        characterId: this.storage.data.lastCharacterId || 'rocky',
        trackId: this.storage.data.lastTrackId || 'city',
        aiCount: this.storage.settings.aiCount || 4,
        difficulty: this.storage.settings.difficulty || 'rookie',
        mode: 'quick',
        aiCharacters: null,
        totalLaps: MM.TOTAL_LAPS
      };
      this.raceConfig = Object.assign(defaults, config || {});
      const aiCount = MM.clamp(Math.round(this.raceConfig.aiCount || 4), 3, 5);
      this.raceConfig.aiCount = aiCount;
      this.totalLaps = this.raceConfig.totalLaps || MM.TOTAL_LAPS;

      this.mode = 'race';
      this.paused = false;
      this.state = 'countdown';
      this.raceTime = 0;
      this.playerAutoPilot = false;
      this.autopilotCombat = false;
      this.results = null;
      this.endSequenceTimer = 0;
      this.endReason = '';
      this.confettiTimer = 0;
      this.shakeAmount = 0;

      this.track = new MM.Track(this.raceConfig.trackId);
      this.raceDistance = this.totalLaps * this.track.L;
      this.combat.reset();
      this.powerUps.reset();
      this.clearEffects();
      this.input.clearLatches();
      this.input.clearAll();

      // Build rival roster (exclude player's character so player is unique).
      const playerChar = MM.getCharacter(this.raceConfig.characterId);
      let aiChars = [];
      if (Array.isArray(this.raceConfig.aiCharacters) && this.raceConfig.aiCharacters.length >= aiCount) {
        aiChars = this.raceConfig.aiCharacters.slice(0, aiCount).map(MM.getCharacter);
      } else {
        const pool = MM.CHARACTERS.filter((c) => c.id !== playerChar.id);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        aiChars = pool.slice(0, aiCount);
      }

      // 2-wide staggered grid; player starts at the back for exciting overtakes.
      const totalRacers = aiCount + 1;
      this.racers = [];
      this.opponents = [];
      for (let k = 0; k < totalRacers; k++) {
        const row = Math.floor(k / 2);
        const col = k % 2;
        const s = -65 - row * 84;
        const offset = this.track.laneCenter(col === 0 ? 1 : 2);
        if (k === totalRacers - 1) {
          this.player = new MM.Player(playerChar, { id: 0, s: s, offset: offset });
          this.racers.push(this.player);
        } else {
          const ch = aiChars[k % aiChars.length];
          const r = new MM.Racer(ch, { id: k + 1, isPlayer: false, displayName: ch.name, s: s, offset: offset });
          r.ai = new MM.AIController(r, ch.personality, this.raceConfig.difficulty);
          this.racers.push(r);
          this.opponents.push(r);
        }
      }

      // Autopilot used for post-finish cruise and auto-test mode.
      // autopilotCombat=false -> pure driving; true -> also uses specials/items/melee.
      this.playerAI = new MM.AIController(this.player, { aggression: 0.35, itemFocus: 0.5, style: 'speed' }, this.raceConfig.difficulty);
      this.playerAI.disableCombat = !this.autopilotCombat;
      this.playerAI.skill = 0.97;
      this.playerAI.targetOffset = this.player.offset;

      this.racers.forEach((r, idx) => {
        r.place = idx + 1;
        r.prevPlace = idx + 1;
        r.lap = 1;
        r.completedLaps = 0;
      });

      this.camS = this.player.s;
      this.camX = this.track.centerX(this.camS + 140) + this.player.offset * 0.6;
      this.track.syncObstacleChunks(this);
      this.powerUps.syncChunks(this);

      this.countdownTimer = 3.6;
      this.lastCountdownNum = 4;
      this.showBanner(this.track.def.name, '3 LAPS  -  ' + aiCount + ' RIVALS', this.track.theme.accent, 2.4, false);

      this.cacheHUD();
      this.updateHUD(true);
    }

    togglePause() {
      if (this.mode !== 'race') return false;
      if (this.state !== 'countdown' && this.state !== 'racing' && this.state !== 'finishing') return false;
      this.setPaused(!this.paused);
      return this.paused;
    }

    onPlayerEliminated() {
      if (this.mode !== 'race' || this.state === 'eliminated' || this.state === 'finishing') return;
      this.state = 'eliminated';
      this.endReason = 'dnf';
      this.endSequenceTimer = 2.8;
      this.playerAutoPilot = false;
      this.autopilotCombat = false;
      this.showBanner('WRECKED!', 'Your motorcycle was destroyed', '#ff3b5c', 2.8, true);
      this.audio.play('defeat');
      this.audio.updateEngine(0, 0, false, false);
    }

    onPlayerFinished() {
      if (this.mode !== 'race' || this.state !== 'racing') return;
      this.state = 'finishing';
      this.endReason = 'finished';
      this.endSequenceTimer = 3.5;
      this.playerAutoPilot = true;
      this.computePositions();
      const place = this.player.place;
      this.player.scoreParts.position = POSITION_SCORES[Math.min(6, place)] || 400;
      if (place === 1) {
        this.showBanner('VICTORY!', '1st Place Finish!', '#ffd400', 3.5, true);
      } else {
        this.showBanner(MM.ordinal(place).toUpperCase() + ' PLACE!', 'Race finished', MM.ordinal(place) === '2nd' || MM.ordinal(place) === '3rd' ? '#38bdf8' : '#ffffff', 3.5, true);
      }
      this.audio.play('victory');
      this.spawnConfetti(50);
    }

    // -----------------------------------------------------------------------
    // Per-frame race update
    // -----------------------------------------------------------------------
    updateRace(dt, latches) {
      const player = this.player;
      const track = this.track;

      if (this.state === 'countdown') {
        this.countdownTimer -= dt;
        const num = Math.ceil(this.countdownTimer / 0.9);
        if (num !== this.lastCountdownNum) {
          this.lastCountdownNum = num;
          if (num >= 1 && num <= 3) {
            this.showBanner(String(num), 'GET READY', num === 1 ? '#ffd400' : '#ffffff', 0.82, true);
            this.audio.play('countdown');
          }
        }

        // Revving on the starting grid (hold throttle for a launch boost).
        const revIn = this.input.getContinuous();
        const rev = player && (player.ctrl.throttle > 0 || revIn.throttle > 0);
        if (player) {
          player.ctrl.throttle = revIn.throttle;
          if (rev) this.playerRev = Math.min(1, (this.playerRev || 0) + dt * 1.1);
          else this.playerRev = Math.max(0, (this.playerRev || 0) - dt * 2.0);
          player.lean = MM.lerp(player.lean, revIn.steer * 0.25, Math.min(1, dt * 8));
          player.visualAngle = player.lean * 0.2;
          if (rev && Math.random() < 0.35 + (this.playerRev || 0) * 0.4) {
            const sx = track.worldToScreenX(player.s, player.offset, this.camX);
            const sy = track.sToScreenY(player.s, this.camS, this.anchorY) + 52;
            this.spawnParticle(sx + (Math.random() - 0.5) * 16, sy, (Math.random() - 0.5) * 20, 40, 0.4, 5, '#cbd5e1', 'smoke');
          }
        }
        this.audio.updateEngine(rev ? 0.28 + (this.playerRev || 0) * 0.25 : 0.08, rev ? 1 : 0, false, true);

        for (let i = 0; i < track.obstacles.length; i++) track.obstacles[i].update(dt, track);
        this.updateCamera(dt, true);

        if (this.countdownTimer <= 0) {
          this.state = 'racing';
          this.raceTime = 0;
          this.showBanner('GO! GO! GO!', 'Mayhem unleashed!', '#4ade80', 1.3, true);
          this.audio.play('go');
          const revBoost = (this.playerRev || 0) * 85; // revving on grid rewards a stronger launch
          for (let i = 0; i < this.racers.length; i++) {
            this.racers[i].speed = this.racers[i].isPlayer ? 110 + revBoost : 110;
          }
          this.playerRev = 0;
        }
        this.updateHUD(false, dt);
        return;
      }

      // Active race states: 'racing', 'finishing', 'eliminated'
      this.raceTime += dt;

      // 1. Controls & AI decisions (once per frame, never multiplied by substeps).
      for (let i = 0; i < this.racers.length; i++) {
        const r = this.racers[i];
        if (r.eliminated) continue;

        if (r.isPlayer) {
          if (this.state === 'racing' && !this.playerAutoPilot) {
            r.buildControls(this.input);
            this.combat.handleActions(r, { attack: latches.attack, special: latches.special }, this);
          } else if (this.state === 'finishing' || (this.state === 'racing' && this.playerAutoPilot)) {
            this.playerAI.disableCombat = !this.autopilotCombat || this.state !== 'racing' || r.finished;
            const aiActs = this.playerAI.think(dt, this);
            if (this.state === 'racing' && this.playerAutoPilot && this.autopilotCombat && !r.finished) {
              this.combat.handleActions(r, aiActs, this);
            }
          } else {
            // Eliminated: coast to a stop.
            r.ctrl.throttle = 0;
            r.ctrl.brake = 0.4;
            r.ctrl.nitro = false;
          }
        } else {
          if (r.finished && r.ai) r.ai.disableCombat = true;
          const actions = r.ai ? r.ai.think(dt, this) : null;
          if (actions && !r.finished) this.combat.handleActions(r, actions, this);
        }
      }

      // 2. Substepped physics integration for smooth, tunnel-free motion.
      this.stepRacersPhysics(dt);

      // 3. Track streaming, obstacles, powerups, combat.
      track.syncObstacleChunks(this);
      this.updateTrafficBehavior(dt, this);
      for (let i = 0; i < track.obstacles.length; i++) {
        track.obstacles[i].update(dt, track);
      }
      this.powerUps.update(dt, this);
      this.combat.update(dt, this);

      // 4. Collisions & race progress.
      this.handleRacerObstacleCollisions();
      this.handleRacerRacerCollisions();
      // Re-resolve after rival shoves (positional only on repeat thanks to bumpCooldown).
      this.handleRacerObstacleCollisions();
      this.updateRaceProgress(dt);
      this.computePositions();

      // 5. End-of-race sequences.
      if (this.state === 'finishing' || this.state === 'eliminated') {
        this.endSequenceTimer -= dt;
        if (this.state === 'finishing') {
          this.confettiTimer -= dt;
          if (this.confettiTimer <= 0 && this.player.place === 1) {
            this.confettiTimer = 0.55;
            this.spawnConfetti(26);
          }
        }
        if (this.endSequenceTimer <= 0) {
          this.finishRaceToResults();
          return;
        }
      }

      // 6. Camera, effects, engine audio, HUD.
      this.updateCamera(dt, false);
      this.updateEffects(dt);
      this.updateSpeedParticles(dt);

      if (player && !player.eliminated) {
        const revThrottle = this.state === 'finishing' ? 0.6 : (player.ctrl.throttle || 0);
        this.audio.updateEngine(player.speed / player.baseMaxSpeed, revThrottle, player.isBoosting || player.burstTimer > 0, true);
      } else {
        this.audio.updateEngine(0, 0, false, false);
      }

      this.updateHUD(false, dt);
    }

    stepRacersPhysics(dt) {
      const steps = MM.clamp(Math.ceil(dt / (1 / 120)), 1, 8);
      const h = dt / steps;
      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < this.racers.length; i++) {
          const r = this.racers[i];
          if (r.eliminated) continue;
          r.step(h, r.ctrl, this);
        }
      }
    }

    updateTrafficBehavior(dt, game) {
      const track = this.track;
      const obs = track.obstacles;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (o.dead || !o.def.moving) continue;
        if (o.mergeTimer > 0) { o.mergeTimer -= dt; continue; }
        o.mergeTimer = 0.2;

        // Nearest lane index
        let curLane = 0, bestD = Infinity;
        for (let l = 0; l < 4; l++) {
          const d = Math.abs(track.laneCenter(l) - o.offset);
          if (d < bestD) { bestD = d; curLane = l; }
        }
        if (o.targetOffset !== undefined) continue; // already merging to a chosen lane center

        // Is a non-destructible static barrier/rock ahead in our current lane?
        // Use generous lookahead (620px) so even a 2-lane merge finishes in time.
        const laneBlockedAhead = (laneIdx, minDs, maxDs) => {
          const lc = track.laneCenter(laneIdx);
          for (let j = 0; j < obs.length; j++) {
            const other = obs[j];
            if (other === o || other.dead || !other.solid || other.def.moving || other.destructible) continue;
            const ds = other.s - o.s;
            if (ds > minDs && ds < maxDs && Math.abs(other.offset - lc) < o.halfW + other.halfW - 4) return true;
          }
          return false;
        };
        if (!laneBlockedAhead(curLane, 10, 640)) continue;

        // Rank ALL other lanes by distance from current lane (adjacent first).
        const laneOrder = [0, 1, 2, 3]
          .filter(l => l !== curLane)
          .sort((a, b) => Math.abs(a - curLane) - Math.abs(b - curLane));

        for (let k = 0; k < laneOrder.length; k++) {
          const l = laneOrder[k];
          const candidate = track.laneCenter(l);
          // Candidate lane must be clear of static barriers near us AND further ahead
          // so the car doesn't have to merge again immediately.
          if (laneBlockedAhead(l, -90, 420)) continue;
          if (laneBlockedAhead(l, 420, 700) && laneBlockedAhead(curLane, 0, 360)) {
            // Only require far-ahead clear if urgent; otherwise still acceptable
          }

          let clear = true;
          // Check corridor along the whole diagonal merge path against other vehicles
          const steps = 4;
          for (let st = 0; st <= steps && clear; st++) {
            const f = st / steps;
            const pathOff = MM.lerp(o.offset, candidate, f);
            const aheadAtStep = f * 260; // car advances ~260px during a full lane change
            for (let j = 0; j < obs.length; j++) {
              const other = obs[j];
              if (other === o || other.dead || !other.solid) continue;
              const dsOther = (other.s + (other.def.moving ? (other.speed || 0) * (f * 1.2) : 0)) - (o.s + aheadAtStep);
              if (dsOther > -95 && dsOther < 115 && Math.abs(other.offset - pathOff) < other.halfW + o.halfW + 10) {
                clear = false;
                break;
              }
            }
            // Never merge into a motorcycle alongside/behind within braking zone.
            if (clear) {
              for (let rIdx = 0; rIdx < game.racers.length; rIdx++) {
                const rr = game.racers[rIdx];
                if (rr.eliminated) continue;
                const riderRelS = (rr.s + rr.speed * (f * 1.1)) - (o.s + aheadAtStep);
                if (riderRelS > -135 && riderRelS < 120 && Math.abs(rr.offset - pathOff) < o.halfW + 26) {
                  clear = false;
                  break;
                }
              }
            }
          }
          if (clear) {
            o.targetOffset = candidate;
            break;
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // Collisions
    // -----------------------------------------------------------------------
    handleRacerObstacleCollisions() {
      const obs = this.track.obstacles;
      const racers = this.racers;

      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.eliminated) continue;

        const rHW = 15, rHS = 30; // forgiving motorcycle hitbox

        for (let j = 0; j < obs.length; j++) {
          const o = obs[j];
          if (o.dead) continue;
          if (r.phaseTimer > 0) {
            // While phased (Quick Dash), pass through freely — only prevent ending
            // phase embedded inside a solid non-destructible obstacle.
            if (!o.solid || o.destructible) continue;
            const ods = o.s - r.s, odx = o.offset - r.offset;
            if (Math.abs(ods) < o.halfS * 0.88 + rHS && Math.abs(odx) < o.halfW * 0.88 + rHW) {
              const oOX = (o.halfW * 0.88 + rHW) - Math.abs(odx);
              const oOS = (o.halfS * 0.88 + rHS) - Math.abs(ods);
              if (oOS <= oOX) r.s += (ods >= 0 ? -1 : 1) * (oOS + 1.2);
              else r.offset += (odx !== 0 ? -Math.sign(odx) : 1) * (oOX + 1.2);
            }
            continue;
          }

          const ds = o.s - r.s;   // >0 means obstacle is ahead
          if (Math.abs(ds) > o.halfS + 90) continue;
          const dx = o.offset - r.offset;

          // Near-miss reward: slip past a solid obstacle very closely at speed.
          if (o.solid && !o.nearMissed[r.id] && ds < -o.halfS + 6 && ds > -o.halfS - 75) {
            const latGap = Math.abs(dx) - (o.halfW * 0.88 + rHW);
            if (latGap > 0 && latGap < 20 && r.speed > 300) {
              o.nearMissed[r.id] = true;
              r.nitro = Math.min(100, r.nitro + 8);
              if (r.isPlayer && this.state === 'racing') {
                r.scoreParts.skill += 40;
                if (this.raceTime - this.lastNearMissText > 1.2) {
                  this.lastNearMissText = this.raceTime;
                  this.addFloatingText(r, 'NEAR MISS +40', '#00f0ff');
                }
              }
            }
          }

          const overlapX = (o.halfW * 0.88 + rHW) - Math.abs(dx);
          const overlapS = (o.halfS * 0.88 + rHS) - Math.abs(ds);
          if (overlapX <= 0 || overlapS <= 0) continue;

          if (o.isOil) {
            if (r.oilCooldown <= 0 && r.spinTimer <= 0 && r.shieldTimer <= 0 && r.surgeTimer <= 0 && r.burstTimer <= 0) {
              if (this.combat.applySpin(r, 0.9, this)) {
                r.oilCooldown = 2.5;
                o.bumpFlash = 0.2;
                const sx = trackX(this, o.s, o.offset), sy = trackY(this, o.s);
                this.spawnBurst(sx, sy, '#111827', 12, 'chunk');
              }
            }
            continue;
          }

          if (o.isSteam) {
            if (o.getSteamState() === 2 && r.shieldTimer <= 0) {
              const res = this.combat.damageRacer(r, o.damage, null, this, { cause: 'steam', invuln: 1.1 });
              if (res === 'hit' || res === 'eliminated') {
                this.combat.applySlow(r, 1.2, this);
                r.lateralVel += (dx >= 0 ? -1 : 1) * 170;
                r.wobbleTimer = Math.max(r.wobbleTimer, 0.35);
              }
            }
            continue;
          }

          if (!o.solid) continue;

          // Protected states plow straight through smashable objects.
          const canSmash = r.shieldTimer > 0 || r.burstTimer > 0 || r.surgeTimer > 0;
          if (o.destructible) {
            o.dead = true;
            const sx = trackX(this, o.s, o.offset), sy = trackY(this, o.s);
            this.spawnBurst(sx, sy, o.type === 'barrel' ? '#f97316' : '#b08968', 12, 'chunk');
            if (!canSmash) {
              r.speed = Math.max(r.speed * (o.def.speedFactor || 0.8), 130);
              if (!o.def.minor && r.bumpCooldown <= 0) {
                const res = this.combat.damageRacer(r, o.damage, null, this, { cause: 'obstacle', invuln: 0.75 });
                if (res === 'hit' || res === 'eliminated') {
                  r.crashCount++;
                  r.bumpCooldown = 0.4;
                  r.wobbleTimer = Math.max(r.wobbleTimer, 0.22);
                  if (r.isPlayer) this.audio.play('bump');
                }
              } else if (o.def.minor && r.isPlayer) {
                this.audio.play('bump');
              }
            } else {
              // Smashing debris with shield/boost feels great and barely slows you.
              r.speed *= 0.98;
              if (r.isPlayer || this.combat.isNearPlayerView(r, this)) this.audio.play('bump');
              if (r.isPlayer && !o.def.minor) {
                this.addFloatingText(r, 'SMASHED!', '#ffd400');
              }
            }
            continue;
          }

          // Non-destructible solid impact (barrier, rock, car, truck).
          // Shallow/side contacts separate LATERALLY so bikes slide around the
          // obstacle instead of getting S-locked on its front face; only deep,
          // centered impacts push longitudinally. Damage is per bumpCooldown.
          const rearOrFront = overlapX > 24 && overlapS <= overlapX * 1.15;
          if (rearOrFront) {
            const dir = ds >= 0 ? -1 : 1; // obstacle ahead -> rider back; behind -> rider forward
            r.s += dir * (overlapS + 1.2);
            // Getting rear-ended by faster traffic shoves you along, not slows you.
            if (ds < 0 && o.def.moving && o.speed > r.speed) {
              r.speed = Math.max(r.speed, o.speed * 1.02);
            }
          } else {
            const pushDir = dx !== 0 ? -Math.sign(dx) : (r.offset >= 0 ? -1 : 1);
            r.offset += pushDir * (overlapX + 1.2);
            if (Math.sign(r.lateralVel) !== pushDir) r.lateralVel = pushDir * 150;
          }

          if (r.bumpCooldown > 0) continue;

          if (r.shieldTimer > 0) {
            r.bumpCooldown = 0.4;
            if (!rearOrFront || ds > 0) r.speed = Math.max(r.speed * 0.9, 210);
            this.audio.play('shieldBlock');
            this.spawnBurstAtRacer(r, this, '#38bdf8', 8, 'spark');
          } else {
            r.bumpCooldown = 0.55;
            const rearEndedByTraffic = ds < 0 && o.def.moving && o.speed >= r.speed;
            if (!rearEndedByTraffic) {
              r.speed = Math.max(r.speed * (o.def.speedFactor || 0.55), 135);
            }
            o.bumpFlash = 0.3;
            const res = this.combat.damageRacer(r, o.damage, null, this, { cause: 'obstacle', invuln: 0.85 });
            if (res === 'hit' || res === 'eliminated') {
              r.crashCount++;
              r.wobbleTimer = Math.max(r.wobbleTimer, 0.28);
              if (!rearOrFront) r.lateralVel = (dx !== 0 ? -Math.sign(dx) : 1) * 150;
              if (r.isPlayer && !r.eliminated) {
                this.audio.play('collision');
                this.addShake(8);
              }
            }
          }
        }
      }
    }

    handleRacerRacerCollisions() {
      const racers = this.racers;
      const n = racers.length;
      for (let i = 0; i < n; i++) {
        const a = racers[i];
        if (a.eliminated || a.phaseTimer > 0) continue;
        for (let j = i + 1; j < n; j++) {
          const b = racers[j];
          if (b.eliminated || b.phaseTimer > 0) continue;

          const ds = b.s - a.s;
          const dx = b.offset - a.offset;
          if (Math.abs(ds) >= 58 || Math.abs(dx) >= 36) continue;

          const overlapS = 58 - Math.abs(ds);
          const overlapX = 36 - Math.abs(dx);
          const totalMass = a.mass + b.mass;
          const shareA = b.mass / totalMass;
          const shareB = a.mass / totalMass;

          if (overlapX < overlapS) {
            const dir = dx !== 0 ? 1 : (a.id < b.id ? 1 : -1); // push a negative, b positive
            a.offset -= dir * overlapX * shareA;
            b.offset += dir * overlapX * shareB;
            a.lateralVel -= dir * 110 * shareA * 2;
            b.lateralVel += dir * 110 * shareB * 2;
          } else {
            const dir = ds >= 0 ? 1 : -1; // a is behind if ds>0
            a.s -= dir * overlapS * shareA;
            b.s += dir * overlapS * shareB;
            const avg = (a.speed + b.speed) * 0.5;
            a.speed = MM.lerp(a.speed, avg, 0.35);
            b.speed = MM.lerp(b.speed, avg, 0.35);
          }

          // Shield ram: Vex's shield / shield item lets you batter rivals safely.
          if (a.shieldTimer > 0 && b.shieldTimer <= 0 && b.ramCooldown <= 0 && a.speed > 180) {
            const res = this.combat.damageRacer(b, 10, a, this, { cause: 'ram', invuln: 1.15 });
            b.lateralVel += (dx >= 0 ? 1 : -1) * 220;
            b.ramCooldown = 1.5;
            b.wobbleTimer = Math.max(b.wobbleTimer, 0.25);
            if ((res === 'hit' || res === 'eliminated') && a.isPlayer) {
              a.scoreParts.combat += 150;
              a.hitsLanded += 1;
              this.addFloatingText(b, 'RAM! +150', '#2dd4bf');
            }
          } else if (b.shieldTimer > 0 && a.shieldTimer <= 0 && a.ramCooldown <= 0 && b.speed > 180) {
            const res = this.combat.damageRacer(a, 10, b, this, { cause: 'ram', invuln: 1.15 });
            a.lateralVel += (dx >= 0 ? -1 : 1) * 220;
            a.ramCooldown = 1.5;
            a.wobbleTimer = Math.max(a.wobbleTimer, 0.3);
            if ((res === 'hit' || res === 'eliminated') && b.isPlayer) {
              b.scoreParts.combat += 150;
              b.hitsLanded += 1;
            }
          }

          if (this.combat.isNearPlayerView(a, this) || a.isPlayer || b.isPlayer) {
            this.audio.play('bump');
          }
          const mx = trackX(this, (a.s + b.s) * 0.5, (a.offset + b.offset) * 0.5);
          const my = trackY(this, (a.s + b.s) * 0.5);
          this.spawnBurst(mx, my, '#fde68a', 4, 'spark');
        }
      }
    }

    onWallScrape(racer) {
      const sx = trackX(this, racer.s, racer.offset);
      const sy = trackY(this, racer.s);
      this.spawnBurst(sx, sy, '#ffd166', 7, 'spark');
      if (this.mode !== 'race') return;
      const res = this.combat.damageRacer(racer, 2, null, this, { cause: 'wall', invuln: 0.75 });
      if ((res === 'hit') && racer.isPlayer) {
        racer.crashCount += 0; // gentle guardrail scrape doesn't void clean-race bonus by itself unless heavy
        this.audio.play('scrape');
        this.addShake(3);
      }
    }

    // -----------------------------------------------------------------------
    // Laps, positions, finish & scoring
    // -----------------------------------------------------------------------
    updateRaceProgress() {
      if (this.mode !== 'race') return;
      const L = this.track.L;

      for (let i = 0; i < this.racers.length; i++) {
        const r = this.racers[i];
        if (r.eliminated || r.finished) continue;

        const completed = Math.max(0, Math.floor(r.s / L));
        if (completed > r.completedLaps) {
          r.completedLaps = completed;
          if (completed >= this.totalLaps) {
            r.finished = true;
            r.finishTime = this.raceTime;
            r.lap = this.totalLaps;
            if (r.isPlayer) {
              this.onPlayerFinished();
            }
          } else {
            r.lap = completed + 1;
            // Pit-lane crew patch-up on crossing start/finish between laps.
            const beforeHp = r.hp;
            r.hp = Math.min(r.maxHp, r.hp + r.maxHp * 0.22);
            if (r.isPlayer && r.hp > beforeHp + 2) {
              this.addFloatingText(r, 'PIT +' + Math.round(r.hp - beforeHp) + ' HP', '#4ade80');
            }
            if (r.isPlayer && this.state === 'racing') {
              if (r.lap === this.totalLaps) {
                this.showBanner('FINAL LAP!', 'Give it everything!', '#f97316', 2.2, true);
                this.audio.play('finalLap');
              } else {
                this.showBanner('LAP ' + r.lap + ' / ' + this.totalLaps, '', '#38bdf8', 1.5, false);
                this.audio.play('lap');
              }
            }
          }
        }
        r.scoreParts.laps = r.completedLaps * 500;
      }
    }

    standingCompare(a, b) {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && b.eliminated) return (b.eliminatedAtS || b.s) - (a.eliminatedAtS || a.s);
      if (a.finished && b.finished) return a.finishTime - b.finishTime || b.s - a.s;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.s - a.s;
    }

    computePositions() {
      const list = this._sortScratch;
      list.length = 0;
      for (let i = 0; i < this.racers.length; i++) list.push(this.racers[i]);
      list.sort((a, b) => this.standingCompare(a, b));

      for (let i = 0; i < list.length; i++) {
        list[i].place = i + 1;
      }

      const p = this.player;
      if (p && this.mode === 'race' && this.state === 'racing' && !p.eliminated && !p.finished) {
        if (p.place < p.prevPlace && this.raceTime > 2.0) {
          const gained = p.prevPlace - p.place;
          p.scoreParts.skill += 25 * gained;
          if (this.raceTime - this.lastOvertakeSound > 1.4) {
            this.lastOvertakeSound = this.raceTime;
            this.audio.play('overtake');
          }
          if (this.raceTime - this.lastOvertakeText > 1.6) {
            this.lastOvertakeText = this.raceTime;
            this.addFloatingText(p, 'OVERTAKE +' + (25 * gained), '#4ade80');
          }
        }
      }
      for (let i = 0; i < list.length; i++) list[i].prevPlace = list[i].place;
    }

    finishRaceToResults() {
      this.computePositions();
      const player = this.player;
      const dnf = !player.finished;
      const totalRacers = this.racers.length;
      const place = player.place;

      player.scoreParts.position = dnf ? 0 : (POSITION_SCORES[Math.min(6, place)] || 400);
      player.scoreParts.laps = player.completedLaps * 500;
      player.scoreParts.clean = (!dnf && player.crashCount === 0) ? 1500 : 0;
      const score = player.score;

      // Build leaderboard table.
      const sorted = this.racers.slice().sort((a, b) => this.standingCompare(a, b));
      const standings = sorted.map((r, idx) => {
        const estTime = r.finished
          ? r.finishTime
          : this.raceTime + Math.max(0, this.raceDistance - r.s) / Math.max(230, r.speed || 300);
        return {
          characterId: r.character.id,
          name: r.isPlayer ? 'YOU (' + r.character.name + ')' : r.character.name,
          shortName: r.isPlayer ? 'YOU' : r.character.name,
          isPlayer: r.isPlayer,
          place: idx + 1,
          time: estTime,
          finished: r.finished,
          eliminated: r.eliminated,
          dnf: r.eliminated,
          points: championshipPointsFor(idx + 1),
          score: r.isPlayer ? score : Math.max(200, 2200 - idx * 320)
        };
      });

      this.results = {
        mode: this.raceConfig.mode || 'quick',
        characterId: player.character.id,
        trackId: this.track.id,
        trackName: this.track.def.name,
        position: place,
        totalRacers: totalRacers,
        time: player.finishTime || this.raceTime,
        dnf: dnf,
        won: place === 1 && !dnf,
        score: score,
        scoreParts: Object.assign({}, player.scoreParts),
        crashCount: player.crashCount,
        hitsLanded: player.hitsLanded,
        powerupsCollected: player.powerupsCollected,
        raceTime: this.raceTime,
        standings: standings
      };

      this.state = 'finished';
      this.setPaused(false);
      this.audio.updateEngine(0, 0, false, false);
      this.input.setTouchControlsVisible(false);

      if (this.onRaceComplete) {
        this.onRaceComplete(this.results);
      }
    }

    // -----------------------------------------------------------------------
    // Camera & visual effects
    // -----------------------------------------------------------------------
    updateCamera(dt, snap) {
      const p = this.player;
      if (!p) return;
      const targetS = p.s;
      const lookAheadS = p.s + Math.min(160, p.speed * 0.25);
      const targetX = this.track.centerX(lookAheadS) + p.offset * 0.72;
      if (snap) {
        this.camS = targetS;
        this.camX = targetX;
      } else {
        const k = Math.min(1, dt * 11);
        this.camS = MM.lerp(this.camS, targetS, k);
        this.camX = MM.lerp(this.camX, targetX, Math.min(1, dt * 7));
      }
    }

    addShake(amount) {
      if (!this.storage.settings.screenShake) return;
      this.shakeAmount = Math.min(26, Math.max(this.shakeAmount, amount));
    }

    showBanner(text, sub, color, duration, big) {
      this.banner.text = text;
      this.banner.sub = sub || '';
      this.banner.color = color || '#ffffff';
      this.banner.timer = duration || 2;
      this.banner.maxTimer = this.banner.timer;
      this.banner.big = !!big;
    }

    spawnParticle(x, y, vx, vy, life, size, color, kind) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.maxLife = life;
      p.size = size;
      p.color = color;
      p.kind = kind || 'spark';
      p.rot = Math.random() * MM.TAU;
      p.vr = (Math.random() - 0.5) * 12;
      p.gravity = kind === 'chunk' || kind === 'confetti' ? 90 : 0;
    }

    spawnBurst(x, y, color, count, kind) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * MM.TAU;
        const spd = 45 + Math.random() * (kind === 'spark' ? 220 : 120);
        const life = 0.3 + Math.random() * 0.45;
        const size = kind === 'chunk' ? 4 + Math.random() * 5 : 2.5 + Math.random() * 3;
        this.spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, life, size, color, kind);
      }
    }

    spawnBurstAtRacer(racer) {
      const color = arguments[2] || '#ffffff';
      const count = arguments[3] || 12;
      const kind = arguments[4] || 'spark';
      const sx = this.track.worldToScreenX(racer.s, racer.offset, this.camX);
      const sy = this.track.sToScreenY(racer.s, this.camS, this.anchorY);
      this.spawnBurst(sx, sy, color, count, kind);
    }

    spawnBurstAtWorld(s, offset, color, count, kind) {
      const sx = this.track.worldToScreenX(s, offset, this.camX);
      const sy = this.track.sToScreenY(s, this.camS, this.anchorY);
      this.spawnBurst(sx, sy, color, count, kind);
    }

    spawnExplosion(x, y, big) {
      const n = big ? 34 : 24;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * MM.TAU;
        const spd = 40 + Math.random() * 220;
        const isSmoke = i % 3 === 0;
        this.spawnParticle(
          x, y, Math.cos(a) * spd, Math.sin(a) * spd,
          isSmoke ? 0.8 + Math.random() * 0.5 : 0.35 + Math.random() * 0.35,
          isSmoke ? 12 + Math.random() * 10 : 3 + Math.random() * 4,
          isSmoke ? '#334155' : (i % 2 === 0 ? '#ff6a00' : '#ffe135'),
          isSmoke ? 'smoke' : 'flame'
        );
      }
      this.spawnBurst(x, y, '#fde047', 14, 'spark');
    }

    spawnExplosionAtRacer(racer) {
      const sx = this.track.worldToScreenX(racer.s, racer.offset, this.camX);
      const sy = this.track.sToScreenY(racer.s, this.camS, this.anchorY);
      this.spawnExplosion(sx, sy, true);
      racer.wreckRot = (Math.random() - 0.5) * 2.4;
    }

    spawnConfetti(count) {
      const colors = ['#ff2e4c', '#ffd400', '#00f0ff', '#4ade80', '#c77dff', '#ff6a00'];
      for (let i = 0; i < count; i++) {
        const x = 80 + Math.random() * (MM.W - 160);
        const y = -20 - Math.random() * 120;
        this.spawnParticle(
          x, y,
          (Math.random() - 0.5) * 90, 80 + Math.random() * 120,
          2.2 + Math.random() * 1.4,
          5 + Math.random() * 4,
          colors[i % colors.length],
          'confetti'
        );
      }
    }

    emitRiderDust(racer, color) {
      if (racer.eliminated) return;
      const sx = this.track.worldToScreenX(racer.s, racer.offset, this.camX);
      const sy = this.track.sToScreenY(racer.s, this.camS, this.anchorY) + 42;
      if (sx < -40 || sx > MM.W + 40 || sy < -40 || sy > MM.H + 40) return;
      this.spawnParticle(sx + (Math.random() - 0.5) * 12, sy, (Math.random() - 0.5) * 40, 60 + Math.random() * 40, 0.45, 6 + Math.random() * 4, color, 'dust');
    }

    emitRiderSmoke(racer) {
      const sx = this.track.worldToScreenX(racer.s, racer.offset, this.camX);
      const sy = this.track.sToScreenY(racer.s, this.camS, this.anchorY) + 38;
      if (sx < -40 || sx > MM.W + 40 || sy < -40 || sy > MM.H + 40) return;
      this.spawnParticle(sx, sy, (Math.random() - 0.5) * 25, 45, 0.65, 8, 'rgba(60,65,80,0.7)', 'smoke');
    }

    addFloatingText(target, text, color, big) {
      const ft = this.floatTexts[this.floatCursor];
      this.floatCursor = (this.floatCursor + 1) % MAX_FLOAT_TEXTS;
      ft.active = true;
      if (target && typeof target === 'object') {
        ft.worldS = target.s + 42;
        ft.worldOff = target.offset + (Math.random() - 0.5) * 20;
      } else {
        ft.worldS = this.camS;
        ft.worldOff = 0;
      }
      ft.text = String(text);
      ft.color = color || '#ffffff';
      ft.life = big ? 1.35 : 0.95;
      ft.maxLife = ft.life;
      ft.big = !!big;
      ft.driftX = (Math.random() - 0.5) * 24;
    }

    updateSpeedParticles(dt) {
      const p = this.player;
      if (!p || p.eliminated || this.state !== 'racing') return;
      const fast = p.isBoosting || p.burstTimer > 0 || p.surgeTimer > 0 || p.itemBoostTimer > 0;
      if (fast) {
        for (let i = 0; i < 2; i++) {
          const sx = MM.W * 0.5 + p.offset * 0.7 + (Math.random() - 0.5) * 150;
          const sy = this.anchorY + 42;
          this.spawnParticle(sx, sy, (Math.random() - 0.5) * 30, 340, 0.28, 4, p.surgeTimer > 0 ? '#c77dff' : '#00d9ff', 'flame');
        }
      }
    }

    updateEffects(dt) {
      // Particles
      const ps = this.particles;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = ps[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.kind === 'confetti') {
          p.vy = 95;
          p.x += Math.sin(p.life * 7 + i) * 40 * dt;
        } else if (p.kind === 'smoke' || p.kind === 'dust') {
          p.vx *= (1 - 2 * dt);
          p.size += 14 * dt;
        } else {
          p.vx *= (1 - 3.2 * dt);
          p.vy *= (1 - 3.2 * dt);
        }
      }

      // Floating texts
      const fts = this.floatTexts;
      for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
        const ft = fts[i];
        if (!ft.active) continue;
        ft.life -= dt;
        ft.worldS += 45 * dt;
        ft.worldOff += ft.driftX * dt;
        if (ft.life <= 0) ft.active = false;
      }

      // Shake
      if (this.shakeAmount > 0.2) {
        this.shakeAmount *= Math.max(0, 1 - 9 * dt);
        this.shakeX = (Math.random() - 0.5) * this.shakeAmount * 2;
        this.shakeY = (Math.random() - 0.5) * this.shakeAmount * 2;
      } else {
        this.shakeAmount = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }

      // Banner
      if (this.banner.timer > 0) {
        this.banner.timer = Math.max(0, this.banner.timer - dt);
      }
    }

    clearEffects() {
      for (let i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
      for (let i = 0; i < MAX_FLOAT_TEXTS; i++) this.floatTexts[i].active = false;
      this.shakeAmount = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.banner.timer = 0;
    }

    // -----------------------------------------------------------------------
    // HUD updates (cached DOM refs, minimal writes)
    // -----------------------------------------------------------------------
    cacheHUD() {
      const $ = (id) => document.getElementById(id);
      this.hud = {
        pos: $('hud-position'),
        posTotal: $('hud-position-total'),
        lap: $('hud-lap-current'),
        lapTotal: $('hud-lap-total'),
        time: $('hud-time'),
        hpFill: $('hud-hp-fill'),
        hpText: $('hud-hp-text'),
        nitroFill: $('hud-nitro-fill'),
        itemCanvas: $('hud-item-icon'),
        itemName: $('hud-item-name'),
        specialCanvas: $('hud-special-icon'),
        specialFill: $('hud-special-fill'),
        specialLabel: $('hud-special-label'),
        speed: $('hud-speed'),
        score: $('hud-score'),
        trackName: $('hud-track-name'),
        minimap: $('minimap-canvas'),
        attackHint: $('hud-attack-hint'),
        modeTag: $('hud-mode-tag')
      };
      if (this.hud.itemCanvas) this.itemCtx = this.hud.itemCanvas.getContext('2d');
      if (this.hud.specialCanvas) this.specialCtx = this.hud.specialCanvas.getContext('2d');
      if (this.hud.minimap) this.minimapCtx = this.hud.minimap.getContext('2d');
      this.hudPrev = Object.create(null);
      this.lastItemIconType = undefined;
      this.lastSpecialCharId = undefined;
    }

    setHudText(key, el, value) {
      if (!el) return;
      const str = String(value);
      if (this.hudPrev[key] !== str) {
        this.hudPrev[key] = str;
        el.textContent = str;
      }
    }

    setHudWidth(key, el, pct) {
      if (!el) return;
      const rounded = Math.round(MM.clamp(pct, 0, 100) * 2) / 2;
      if (this.hudPrev[key] !== rounded) {
        this.hudPrev[key] = rounded;
        el.style.width = rounded + '%';
      }
    }

    updateHUD(force, dt) {
      if (!this.hud || !this.player) return;
      if (!force) {
        this.hudTimer -= dt || 0.016;
        if (this.hudTimer > 0) return;
        this.hudTimer = 0.05; // 20 Hz DOM refresh is silky and cheap
      }

      const p = this.player;
      const h = this.hud;
      const total = this.racers.length;

      if (h.pos) {
        const placeHtml = p.eliminated ? 'DNF' : MM.ordinal(p.place);
        if (this.hudPrev.posHtml !== placeHtml) {
          this.hudPrev.posHtml = placeHtml;
          h.pos.textContent = placeHtml;
        }
      }
      this.setHudText('posTotal', h.posTotal, '/ ' + total);
      this.setHudText('lap', h.lap, p.eliminated ? '—' : p.lap);
      this.setHudText('lapTotal', h.lapTotal, '/ ' + this.totalLaps);
      this.setHudText('time', h.time, MM.formatTime(p.finished ? p.finishTime : this.raceTime));
      this.setHudText('trackName', h.trackName, this.track.def.name);
      this.setHudText('speed', h.speed, Math.round(p.speed * 0.5));
      this.setHudText('score', h.score, p.score.toLocaleString('en-US'));

      // Health bar
      const hpPct = p.healthRatio * 100;
      this.setHudWidth('hp', h.hpFill, hpPct);
      this.setHudText('hpText', h.hpText, Math.ceil(p.hp) + ' / ' + p.maxHp);
      if (h.hpFill) {
        const col = hpPct > 55 ? '#4ade80' : hpPct > 28 ? '#facc15' : '#ef4444';
        if (this.hudPrev.hpColor !== col) {
          this.hudPrev.hpColor = col;
          h.hpFill.style.background = col;
        }
      }

      // Nitro bar
      this.setHudWidth('nitro', h.nitroFill, p.nitro);

      // Item slot canvas
      const itemKey = p.heldItem || 'none';
      if (this.itemCtx && (force || this.lastItemIconType !== itemKey)) {
        this.lastItemIconType = itemKey;
        const c = this.hud.itemCanvas;
        this.itemCtx.clearRect(0, 0, c.width, c.height);
        if (p.heldItem) {
          const icon = MM.Art.getItemIcon(p.heldItem);
          this.itemCtx.drawImage(icon, 0, 0, c.width, c.height);
        } else {
          // Melee fist / strike icon drawn procedurally
          const ctx = this.itemCtx;
          ctx.save();
          ctx.translate(c.width / 2, c.height / 2);
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2.5;
          MM.Art.roundRect(ctx, -21, -17, 42, 36, 9);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#94a3b8';
          ctx.font = '900 20px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('X', 0, 2);
          ctx.restore();
        }
      }
      this.setHudText('itemName', h.itemName, p.heldItem ? MM.POWERUP_TYPES[p.heldItem].short : 'ROAD STRIKE');
      this.setHudText('attackHint', h.attackHint, p.heldItem ? 'Press X to use item' : 'Press X to strike rivals');

      // Special ability cooldown
      const cdMax = p.character.ability.cooldown * 1;
      const readyPct = p.specialCooldown <= 0 ? 100 : (1 - p.specialCooldown / cdMax) * 100;
      this.setHudWidth('special', h.specialFill, readyPct);
      const spText = p.specialCooldown <= 0 ? 'READY [C]' : p.specialCooldown.toFixed(1) + 's';
      this.setHudText('specialLabel', h.specialLabel, spText);
      if (h.specialLabel) {
        const ready = p.specialCooldown <= 0;
        if (this.hudPrev.spReady !== ready) {
          this.hudPrev.spReady = ready;
          h.specialLabel.classList.toggle('ready', ready);
        }
      }
      if (this.specialCtx && (force || this.lastSpecialCharId !== p.character.id)) {
        this.lastSpecialCharId = p.character.id;
        const c = this.hud.specialCanvas;
        this.specialCtx.clearRect(0, 0, c.width, c.height);
        MM.Art.drawSpecialIcon(this.specialCtx, p.character.id, 2, 2, c.width - 4);
      }

      // Minimap (drawn at HUD refresh cadence)
      if (this.minimapCtx && h.minimap) {
        this.minimapCtx.clearRect(0, 0, h.minimap.width, h.minimap.height);
        this.track.drawMiniMap(this.minimapCtx, h.minimap.width / 2, h.minimap.height / 2, h.minimap.width - 14, h.minimap.height - 14, this.racers);
      }
    }

    // -----------------------------------------------------------------------
    // World rendering
    // -----------------------------------------------------------------------
    render() {
      const ctx = this.ctx;
      ctx.save();

      if (this.shakeAmount > 0 && !this.paused) {
        ctx.translate(this.shakeX, this.shakeY);
      }

      const camS = this.camS, camX = this.camX, anchorY = this.anchorY;

      // Road, ground, curbs, lane lines, scenery
      this.track.drawGroundAndRoad(ctx, camS, camX, anchorY, this.time);

      // Ground-level oil & fire hazards below pickups & bikes
      this.combat.drawGroundHazards(ctx, this);
      this.powerUps.draw(ctx, this);

      // Draw obstacles and racers depth-sorted far-to-near (high s first)
      const obs = this.track.obstacles;
      const racers = this.racers;
      const sMin = camS - (MM.H - anchorY) - 120;
      const sMax = camS + anchorY + 130;

      // Merge into reusable scratch list of renderables.
      if (!this._renderList) this._renderList = [];
      const rl = this._renderList;
      rl.length = 0;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (o.dead || o.s < sMin || o.s > sMax) continue;
        rl.push({ s: o.s, isRacer: false, ref: o });
      }
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.eliminated || r.s < sMin || r.s > sMax) continue;
        rl.push({ s: r.s, isRacer: true, ref: r });
      }
      rl.sort((a, b) => b.s - a.s);

      for (let i = 0; i < rl.length; i++) {
        const item = rl[i];
        if (item.isRacer) {
          const r = item.ref;
          const sx = this.track.worldToScreenX(r.s, r.offset, camX);
          const sy = this.track.sToScreenY(r.s, camS, anchorY);
          r.draw(ctx, sx, sy, this.time);
          // Rival name / status tag for nearby opponents (very light).
          if (!r.isPlayer && this.mode === 'race' && Math.abs(r.s - (this.player ? this.player.s : 0)) < 420) {
            this.drawRiderTag(ctx, r, sx, sy);
          }
        } else {
          const o = item.ref;
          const sx = this.track.worldToScreenX(o.s, o.offset, camX);
          const sy = this.track.sToScreenY(o.s, camS, anchorY);
          o.draw(ctx, sx, sy, this.time, true);
        }
      }

      // Eliminated wrecks (charred marker on the asphalt)
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (!r.eliminated) continue;
        const sy = this.track.sToScreenY(r.s, camS, anchorY);
        if (sy < -60 || sy > MM.H + 60) continue;
        const sx = this.track.worldToScreenX(r.s, r.offset, camX);
        this.drawWreck(ctx, r, sx, sy);
      }

      // Ghost afterimages, swing arcs, shockwaves, rockets
      this.combat.drawAfterimages(ctx, this);
      this.combat.drawAboveRacers(ctx, this);

      // Overhead start/finish gantry above bikes
      this.track.drawOverheadGantries(ctx, camS, camX, anchorY);

      // Particles
      this.drawParticles(ctx);

      // Floating combat/pickup texts
      this.drawFloatingTexts(ctx);

      // Speed streaks when boosting hard
      this.drawSpeedLines(ctx);

      // Soft vignette for arcade depth
      drawVignette(ctx);

      // Center banners (only during races)
      if (this.mode === 'race') {
        this.drawBanner(ctx);
      }

      ctx.restore();
    }

    drawRiderTag(ctx, r, sx, sy) {
      ctx.save();
      ctx.translate(sx, sy - 60);
      ctx.font = 'bold 10px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = r.character.name;
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(10,14,26,0.65)';
      MM.Art.roundRect(ctx, -w / 2, -8, w, 16, 4);
      ctx.fill();
      ctx.fillStyle = r.character.colors.secondary;
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    drawWreck(ctx, r, sx, sy) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = 'rgba(10,12,20,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 34, 24, 0.2, 0, MM.TAU);
      ctx.fill();
      ctx.rotate((r.wreckRot || 0.9) + 1.2);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(MM.Art.getBikeChassis(r.character.id), -48, -84, 96, 168);
      ctx.restore();
    }

    drawParticles(ctx) {
      const ps = this.particles;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = ps[i];
        if (!p.active) continue;
        if (p.x < -30 || p.x > MM.W + 30 || p.y < -40 || p.y > MM.H + 40) continue;
        const alpha = MM.clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = p.kind === 'flame' || p.kind === 'smoke' ? alpha * 0.85 : alpha;
        ctx.fillStyle = p.color;
        if (p.kind === 'chunk' || p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
          ctx.restore();
        } else if (p.kind === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' || p.kind === 'dust' ? 1 : alpha), 0, MM.TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    drawFloatingTexts(ctx) {
      const fts = this.floatTexts;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < MAX_FLOAT_TEXTS; i++) {
        const ft = fts[i];
        if (!ft.active) continue;
        const sx = this.track.worldToScreenX(ft.worldS, ft.worldOff, this.camX);
        const sy = this.track.sToScreenY(ft.worldS, this.camS, this.anchorY);
        if (sx < -80 || sx > MM.W + 80 || sy < -30 || sy > MM.H + 30) continue;
        const alpha = MM.clamp(ft.life / (ft.maxLife * 0.55), 0, 1);
        ctx.globalAlpha = alpha;
        ctx.font = (ft.big ? 'italic 900 22px' : '900 16px') + ' "Arial Black", Impact, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0b1020';
        ctx.strokeText(ft.text, sx, sy);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, sx, sy);
      }
      ctx.restore();
    }

    drawSpeedLines(ctx) {
      if (this.mode !== 'race' || !this.player || this.player.eliminated) return;
      const p = this.player;
      const intensity = p.surgeTimer > 0 || p.burstTimer > 0 ? 1 : p.isBoosting || p.itemBoostTimer > 0 ? 0.8 : p.speed > p.baseMaxSpeed * 0.95 ? 0.3 : 0;
      if (intensity <= 0) return;
      ctx.save();
      ctx.strokeStyle = p.surgeTimer > 0 ? 'rgba(199,125,255,' + (0.35 * intensity) + ')' : 'rgba(200,245,255,' + (0.3 * intensity) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const seed = MM.hash(i, Math.floor(this.time * 24), 77);
        const x = (seed % 1000) / 1000 * MM.W;
        // Keep center clear so track remains readable
        if (x > MM.W * 0.25 && x < MM.W * 0.75 && i % 3 !== 0) continue;
        const y = ((seed >>> 8) % 1000) / 1000 * MM.H;
        const len = 55 + (i % 5) * 25 * intensity;
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + len);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawBanner(ctx) {
      const b = this.banner;
      if (b.timer <= 0 || !b.text) return;
      const elapsed = b.maxTimer - b.timer;
      const pop = elapsed < 0.18 ? 0.7 + (elapsed / 0.18) * 0.36 : Math.max(1, 1.06 - (elapsed - 0.18) * 0.4);
      const alpha = b.timer < 0.3 ? b.timer / 0.3 : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(MM.W / 2, b.big ? MM.H * 0.34 : MM.H * 0.27);
      ctx.scale(pop, pop);

      // Backdrop ribbon
      const w = b.big ? 520 : 440;
      const h = b.big ? 96 : 66;
      ctx.fillStyle = 'rgba(8, 12, 26, 0.72)';
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 24, -h / 2);
      ctx.lineTo(w / 2 - 24, -h / 2);
      ctx.lineTo(w / 2, 0);
      ctx.lineTo(w / 2 - 24, h / 2);
      ctx.lineTo(-w / 2 + 24, h / 2);
      ctx.lineTo(-w / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = (b.big ? 'italic 900 46px' : 'italic 900 32px') + ' "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#0b1020';
      ctx.strokeText(b.text, 0, b.sub ? -8 : 1);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, b.sub ? -8 : 1);

      if (b.sub) {
        ctx.font = 'bold 15px Arial, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0b1020';
        ctx.strokeText(b.sub, 0, b.big ? 28 : 22);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(b.sub, 0, b.big ? 28 : 22);
      }
      ctx.restore();
    }
  }

  function trackX(game, s, offset) {
    return game.track.worldToScreenX(s, offset, game.camX);
  }
  function trackY(game, s) {
    return game.track.sToScreenY(s, game.camS, game.anchorY);
  }
  function championshipPointsFor(place) {
    const table = [0, 25, 18, 15, 12, 10, 8];
    return table[place] || 6;
  }
  MM.CHAMPIONSHIP_POINTS = [25, 18, 15, 12, 10, 8];
  MM.championshipPointsFor = championshipPointsFor;

  function drawVignette(ctx) {
    if (!drawVignette.grad) {
      const g = ctx.createRadialGradient(MM.W / 2, MM.H / 2, MM.H * 0.45, MM.W / 2, MM.H / 2, MM.H * 0.88);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(4,6,16,0.38)');
      drawVignette.grad = g;
    }
    ctx.fillStyle = drawVignette.grad;
    ctx.fillRect(0, 0, MM.W, MM.H);
  }

  MM.Game = Game;
})();

/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - player.js
 * Racer physics/state shared by humans and AI + Player subclass.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  function approach(value, target, delta) {
    if (value < target) return Math.min(target, value + delta);
    if (value > target) return Math.max(target, value - delta);
    return target;
  }

  function wrapPi(a) {
    a = MM.wrap(a, MM.TAU);
    if (a > Math.PI) a -= MM.TAU;
    return a;
  }

  class Racer {
    constructor(character, opts) {
      opts = opts || {};
      this.id = opts.id !== undefined ? opts.id : 0;
      this.character = character;
      this.isPlayer = !!opts.isPlayer;
      this.displayName = opts.displayName || (this.isPlayer ? 'YOU' : character.name);

      this.s = opts.s || 0;
      this.offset = opts.offset || 0;
      this.speed = opts.speed || 0;
      this.lateralVel = 0;
      this.lean = 0;
      this.visualAngle = 0;
      this.spinAngle = 0;
      this.spinDir = 1;
      this.lastSteer = 0;

      const st = character.stats;
      this.stats = st;
      this.baseMaxSpeed = 360 + st.speed * 24;            // ~504..600 px/s
      this.baseAccel = 150 + st.acceleration * 32;        // ~310..470 px/s^2
      this.steerPower = 215 + st.handling * 24;           // ~335..455 px/s lateral
      this.maxHp = 105 + st.durability * 12;              // ~165..225 HP for 3-lap brawls
      this.hp = this.maxHp;
      this.damageScale = 1.18 - st.durability * 0.04;
      this.mass = 0.75 + st.durability * 0.065;
      this.regenPerSec = character.id === 'vex' ? 7.5 : 0;

      this.nitro = 65;
      this.isBoosting = false;
      this.wasBoosting = false;
      this.heldItem = null;

      this.invulnTimer = 0;
      this.statusImmunityTimer = 0;
      this.spinTimer = 0;
      this.slowTimer = 0;
      this.wobbleTimer = 0;
      this.bumpCooldown = 0;
      this.shieldTimer = 0;
      this.burstTimer = 0;
      this.surgeTimer = 0;
      this.phaseTimer = 0;
      this.fireTrailTimer = 0;
      this.itemBoostTimer = 0;
      this.oilCooldown = 0;
      this.fireTickCooldown = 0;
      this.wallScrapeCooldown = 0;
      this.ramCooldown = 0;
      this.hitFlashTimer = 0;
      this.lastDamagedAt = -100;

      this.attackCooldown = 0;
      this.specialCooldown = 0;
      this.specialCooldownMax = character.ability.cooldown;
      this.specialsUsed = 0;

      this.meleeSide = 1;
      this.afterimageAcc = 0;
      this.dustAcc = 0;
      this.smokeAcc = 0;

      this.lap = 1;
      this.completedLaps = 0;
      this.place = 1;
      this.prevPlace = 1;
      this.finished = false;
      this.finishTime = 0;
      this.eliminated = false;
      this.eliminatedAtS = 0;
      this.offRoad = false;
      this.onSand = false;

      this.hitsLanded = 0;
      this.powerupsCollected = 0;
      this.crashCount = 0;
      this.scoreParts = { position: 0, laps: 0, powerups: 0, combat: 0, clean: 0, skill: 0 };

      this.ctrl = { steer: 0, throttle: 0, brake: 0, nitro: false };
      this.ai = null;
    }

    get score() {
      const p = this.scoreParts;
      return p.position + p.laps + p.powerups + p.combat + p.clean + p.skill;
    }

    get healthRatio() {
      return Math.max(0, this.hp / this.maxHp);
    }

    /** Continuous physics update with delta time (called in small substeps). */
    step(dt, ctrl, game) {
      if (this.eliminated) return;

      // --- Timers ---
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.statusImmunityTimer > 0) this.statusImmunityTimer = Math.max(0, this.statusImmunityTimer - dt);
      if (this.spinTimer > 0) this.spinTimer = Math.max(0, this.spinTimer - dt);
      if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.wobbleTimer > 0) this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);
      if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
      if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - dt);
      if (this.surgeTimer > 0) this.surgeTimer = Math.max(0, this.surgeTimer - dt);
      if (this.phaseTimer > 0) this.phaseTimer = Math.max(0, this.phaseTimer - dt);
      if (this.fireTrailTimer > 0) this.fireTrailTimer = Math.max(0, this.fireTrailTimer - dt);
      if (this.itemBoostTimer > 0) this.itemBoostTimer = Math.max(0, this.itemBoostTimer - dt);
      if (this.oilCooldown > 0) this.oilCooldown = Math.max(0, this.oilCooldown - dt);
      if (this.fireTickCooldown > 0) this.fireTickCooldown = Math.max(0, this.fireTickCooldown - dt);
      if (this.wallScrapeCooldown > 0) this.wallScrapeCooldown = Math.max(0, this.wallScrapeCooldown - dt);
      if (this.ramCooldown > 0) this.ramCooldown = Math.max(0, this.ramCooldown - dt);
      if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - dt);

      // Vex passive auto-repair when avoiding damage for 3 seconds.
      if (this.regenPerSec > 0 && game.time - this.lastDamagedAt > 3.0) {
        this.hp = Math.min(this.maxHp, this.hp + this.regenPerSec * dt);
      }

      // --- Max speed & acceleration modifiers ---
      let maxSpeed = this.baseMaxSpeed;
      let accel = this.baseAccel;

      // Nitro boost (Shift)
      this.isBoosting = !!(ctrl.nitro && this.nitro > 0.5 && this.spinTimer <= 0 && !this.finished);
      if (this.isBoosting) {
        this.nitro = Math.max(0, this.nitro - 28 * dt);
        maxSpeed *= 1.30;
        accel *= 1.65;
        if (!this.wasBoosting && this.isPlayer) game.audio.play('nitro');
      } else {
        // Passive trickle recharge so nitro play is always active.
        this.nitro = Math.min(100, this.nitro + 4.5 * dt);
      }
      this.wasBoosting = this.isBoosting;

      if (this.itemBoostTimer > 0) { maxSpeed *= 1.25; accel *= 1.55; }
      if (this.burstTimer > 0) { maxSpeed *= 1.36; accel *= 2.0; }
      if (this.surgeTimer > 0) { maxSpeed *= 1.36; accel *= 1.85; }

      // Off-road shoulder detection & sand hazard detection
      const track = game.track;
      this.offRoad = Math.abs(this.offset) > track.roadHalfWidth - 4;
      this.onSand = false;
      let grip = 1;
      if (this.offRoad) {
        grip = 0.70 + this.stats.handling * 0.022; // handling reduces off-road penalty
        maxSpeed *= 0.70 + this.stats.handling * 0.009;
        accel *= 0.82;
      }

      // Ground hazards (sand patches) under bike
      const obs = track.obstacles;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (!o.isGroundHazard || o.dead) continue;
        if (Math.abs(o.s - this.s) < o.halfS + 14 && Math.abs(o.offset - this.offset) < o.halfW + 10) {
          this.onSand = true;
          maxSpeed *= 0.76;
          accel *= 0.78;
          grip *= 0.70;
          break;
        }
      }

      if (this.slowTimer > 0) {
        maxSpeed *= 0.55;
        accel *= 0.65;
      }
      if (this.spinTimer > 0) {
        maxSpeed *= 0.42;
        accel *= 0.45;
      }

      maxSpeed = Math.min(maxSpeed, this.baseMaxSpeed * 1.68);

      // --- Forward speed ---
      const throttle = ctrl.throttle || 0;
      const brake = ctrl.brake || 0;
      if (throttle > 0) this.speed += accel * throttle * dt;
      if (brake > 0) this.speed -= 760 * brake * dt;
      if (throttle === 0 && brake === 0) this.speed -= 85 * dt;

      if (this.offRoad || this.onSand) {
        this.speed -= (this.onSand ? 210 : 130) * dt;
      }
      if (this.speed > maxSpeed) {
        this.speed = approach(this.speed, maxSpeed, (this.isBoosting ? 210 : 310) * dt);
      }
      this.speed = MM.clamp(this.speed, 0, this.baseMaxSpeed * 1.75);

      // --- Steering & lateral motion ---
      const steer = this.spinTimer > 0 ? 0 : MM.clamp(ctrl.steer || 0, -1, 1);
      this.lastSteer = steer;
      const speedFactor = 0.35 + 0.65 * Math.min(1, this.speed / 240);
      const targetLat = steer * this.steerPower * grip * speedFactor;
      const resp = (8 + this.stats.handling * 0.7) * (grip < 0.9 ? 0.78 : 1);
      this.lateralVel = MM.lerp(this.lateralVel, targetLat, Math.min(1, resp * dt));

      const wobble = this.wobbleTimer > 0 ? Math.sin(game.time * 32 + this.id * 1.7) * 135 : 0;
      const curvePush = this.spinTimer > 0 ? 0 : -track.slope(this.s) * this.speed * 0.40;
      this.offset += (this.lateralVel + wobble + curvePush) * dt;

      // Outer guardrail clamp with scrape sparks
      const limit = track.roadHalfWidth + track.shoulderWidth - 8;
      if (Math.abs(this.offset) > limit) {
        const side = Math.sign(this.offset);
        this.offset = side * limit;
        this.lateralVel = -side * Math.min(120, Math.abs(this.lateralVel) * 0.3);
        this.speed *= Math.max(0, 1 - 1.5 * dt);
        if (this.wallScrapeCooldown <= 0 && this.speed > 180 && game.state === 'racing') {
          this.wallScrapeCooldown = 0.28;
          game.onWallScrape(this);
        }
      }

      // Advance along track
      this.s += this.speed * dt;

      // Spin angle & lean
      if (this.spinTimer > 0) {
        this.spinAngle = wrapPi(this.spinAngle + this.spinDir * 13.5 * dt);
      } else {
        this.spinAngle = MM.lerp(this.spinAngle, 0, Math.min(1, 14 * dt));
        if (Math.abs(this.spinAngle) < 0.01) this.spinAngle = 0;
      }
      const targetLean = this.spinTimer > 0 ? 0 : MM.clamp((this.lateralVel / 360) * 0.85 + steer * 0.25, -1, 1);
      this.lean = MM.lerp(this.lean, targetLean, Math.min(1, 12 * dt));
      this.visualAngle = this.spinAngle + this.lean * 0.26;

      // Off-road dust / low-health smoke emission
      this.dustAcc += dt;
      if ((this.offRoad || this.onSand) && this.speed > 120 && this.dustAcc > 0.04) {
        this.dustAcc = 0;
        game.emitRiderDust(this, this.onSand ? '#e5be78' : '#b59a7c');
      }
      if (this.hp < this.maxHp * 0.35) {
        this.smokeAcc += dt;
        if (this.smokeAcc > 0.09) {
          this.smokeAcc = 0;
          game.emitRiderSmoke(this);
        }
      }
    }

    draw(ctx, sx, sy, time) {
      MM.Art.drawRacer(ctx, this, sx, sy, time);
    }
  }

  class Player extends Racer {
    constructor(character, opts) {
      opts = opts || {};
      opts.isPlayer = true;
      opts.displayName = opts.displayName || 'YOU';
      super(character, opts);
    }

    buildControls(input) {
      const c = input.getContinuous();
      this.ctrl.steer = c.steer;
      this.ctrl.throttle = c.throttle;
      this.ctrl.brake = c.brake;
      this.ctrl.nitro = c.nitro;
      return this.ctrl;
    }
  }

  MM.Racer = Racer;
  MM.Player = Player;
})();

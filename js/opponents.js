/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - opponents.js
 * Tactical AI riders: lane evaluation, obstacle avoidance, pickups & combat.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  MM.DIFFICULTY_PRESETS = {
    rookie: { id: 'rookie', label: 'Rookie', aiPace: 0.865, aiAggressionMult: 0.68, rubberBand: 1.2, aiItemRate: 0.65 },
    pro: { id: 'pro', label: 'Pro', aiPace: 0.955, aiAggressionMult: 1.0, rubberBand: 0.95, aiItemRate: 0.9 },
    legend: { id: 'legend', label: 'Legend', aiPace: 1.025, aiAggressionMult: 1.25, rubberBand: 0.7, aiItemRate: 1.15 }
  };

  function disableCombatSafe(ai) {
    return !!(ai && ai.disableCombat);
  }

  class AIController {
    constructor(racer, personality, difficultyId) {
      this.racer = racer;
      this.personality = personality || { aggression: 0.5, itemFocus: 0.6, style: 'balanced' };
      const preset = MM.DIFFICULTY_PRESETS[difficultyId] || MM.DIFFICULTY_PRESETS.rookie;
      this.preset = preset;
      this.skill = preset.aiPace * (0.97 + Math.random() * 0.06);
      this.aggression = MM.clamp(this.personality.aggression * preset.aiAggressionMult, 0.1, 1);
      this.itemFocus = this.personality.itemFocus;
      this.style = this.personality.style || 'balanced';
      this.disableCombat = false;

      this.targetOffset = racer.offset;
      this.retargetTimer = Math.random() * 0.12;
      this.actionTimer = 0.4 + Math.random() * 0.5;
      this.itemUseDelay = 0;
      this.lastHeldItem = null;
      this.nitroBurstTimer = 0;
      this.nitroCooldownTimer = 1 + Math.random() * 2;
      this.lastDashDir = Math.random() < 0.5 ? -1 : 1;
      this.emergencyBrake = false;

      // Reusable discrete action object (no per-frame allocation)
      this.actions = { attack: false, special: false };

      // Reusable candidate offsets (computed per track width)
      this.candidates = [];
      this.candidateCosts = [];
    }

    buildCandidates(track) {
      // Lane centers plus symmetric midpoints/shoulders: 9 well-separated,
      // physically meaningful corridors (no micro-offset self-locking).
      this.candidates.length = 0;
      this.candidateCosts.length = 0;
      const lc0 = track.laneCenter(0), lc1 = track.laneCenter(1);
      const lc2 = track.laneCenter(2), lc3 = track.laneCenter(3);
      const list = [lc0, lc1, lc2, lc3, 0, (lc0 + lc1) * 0.5, (lc1 + lc2) * 0.5, (lc2 + lc3) * 0.5,
        -(track.roadHalfWidth - 22), track.roadHalfWidth - 22];
      for (let i = 0; i < list.length; i++) {
        if (!this.candidates.includes(list[i])) this.candidates.push(list[i]);
      }
      this.candidates.sort((a, b) => a - b);
      for (let i = 0; i < this.candidates.length; i++) this.candidateCosts.push(0);
    }

    /** Produces continuous controls in racer.ctrl and one-shot actions in this.actions. */
    think(dt, game) {
      const r = this.racer;
      const track = game.track;
      this.actions.attack = false;
      this.actions.special = false;

      r.ctrl.steer = 0;
      r.ctrl.throttle = 0;
      r.ctrl.brake = 0;
      r.ctrl.nitro = false;

      if (r.eliminated) return this.actions;

      if (this.candidates.length === 0) this.buildCandidates(track);

      this.retargetTimer -= dt;
      this.actionTimer -= dt;

      // Track held item change to apply human-like reaction delay before using items.
      if (r.heldItem !== this.lastHeldItem) {
        this.lastHeldItem = r.heldItem;
        if (r.heldItem) this.itemUseDelay = 0.35 + Math.random() * 0.55;
      }
      if (this.itemUseDelay > 0) this.itemUseDelay -= dt;

      // 1. Lane selection (periodic re-evaluation for smooth, deliberate decisions)
      if (this.retargetTimer <= 0) {
        this.retargetTimer = 0.12 + Math.random() * 0.04;
        this.evaluateLanes(game);
      }

      // 2. Steering controller (cancels exact centrifugal curve push so AI holds its line)
      const curveSlope = track.slope(r.s + r.speed * 0.22);
      const currentCurvePush = -track.slope(r.s) * r.speed * 0.40;
      const speedFactor = 0.35 + 0.65 * Math.min(1, r.speed / 240);
      const maxLat = r.steerPower * speedFactor;
      const desiredLat = MM.clamp((this.targetOffset - r.offset) * 4.4, -maxLat, maxLat) - currentCurvePush;
      let steer = MM.clamp(desiredLat / Math.max(120, maxLat), -1, 1);
      r.ctrl.steer = steer;
      r.lastSteer = steer;

      // 3. Target speed: difficulty pace + mild fair rubber-banding + curve caution
      let targetSpeed = r.baseMaxSpeed * this.skill;
      const player = game.player;
      if (player && !player.eliminated && !r.finished) {
        const gap = player.s - r.s; // >0 means player is ahead
        if (gap > 1200) {
          targetSpeed += r.baseMaxSpeed * Math.min(0.085, ((gap - 1200) / 18000) * this.preset.rubberBand);
        } else if (gap < -1400) {
          targetSpeed -= r.baseMaxSpeed * Math.min(0.075, ((-gap - 1400) / 20000) * this.preset.rubberBand);
        }
      }

      // Curve caution scaled by handling stat
      const curveAhead = Math.abs(track.slope(r.s + Math.max(100, r.speed * 0.35)));
      targetSpeed -= curveAhead * 210 * (1.12 - r.stats.handling * 0.04);
      targetSpeed = Math.max(240, targetSpeed);

      // Emergency braking if a solid hazard is directly ahead and we are cornered
      this.emergencyBrake = this.checkEmergencyBrake(game);
      if (this.emergencyBrake) {
        // Slow toward the obstacle's own speed so we never crawl or get rear-ended.
        const targetFloor = Math.max(150, this.emergencyBrakeTarget || 0);
        if (r.speed > targetFloor + 18) {
          r.ctrl.brake = 0.75;
          r.ctrl.throttle = 0;
        } else {
          r.ctrl.brake = 0;
          r.ctrl.throttle = 0.3;
        }
      } else if (r.speed > targetSpeed + 28) {
        r.ctrl.brake = 0.75;
        r.ctrl.throttle = 0;
      } else {
        r.ctrl.throttle = 1;
        r.ctrl.brake = 0;
      }

      // 4. Nitro bursts on straights
      this.nitroBurstTimer -= dt;
      this.nitroCooldownTimer -= dt;
      const clearAheadNow = this.isCorridorClear(r.offset, 240, game);
      if (this.nitroBurstTimer <= 0 && this.nitroCooldownTimer <= 0 && r.nitro > 45 && clearAheadNow && Math.abs(curveSlope) < 0.2) {
        this.nitroBurstTimer = 1.1 + Math.random() * 1.1;
        this.nitroCooldownTimer = 5 + Math.random() * 5;
      }
      if (this.nitroBurstTimer > 0 && r.nitro > 5 && clearAheadNow) {
        r.ctrl.nitro = true;
      }

      // 5. Special ability & combat decisions (evaluate a few times per second)
      if (this.actionTimer <= 0) {
        this.actionTimer = 0.22 + Math.random() * 0.14;
        this.decideAbilities(game, curveSlope);
      }

      // AI also holds throttle during countdown to rev (handled by Game)
      return this.actions;
    }

    evaluateLanes(game) {
      const r = this.racer;
      const track = game.track;
      const halfW = track.roadHalfWidth;
      const lookahead = 230 + r.speed * 1.08;
      const cands = this.candidates;
      const costs = this.candidateCosts;
      const obs = track.obstacles;

      for (let i = 0; i < cands.length; i++) {
        const off = cands[i];
        let cost = 0;

        // Obstacle & hazard avoidance
        for (let j = 0; j < obs.length; j++) {
          const o = obs[j];
          if (o.dead) continue;
          const halfLong = o.solid ? o.halfS + 36 : (o.halfS + 14);
          const ds = o.s - r.s;
          if (ds < -halfLong - 20 || ds > lookahead) continue;
          const oSpeed = (o.def && o.def.moving) ? (o.speed || 0) : 0;
          const relV = r.speed - oSpeed;
          const horizon = lookahead / Math.max(220, r.speed);

          // Time window [tStart, tEnd] during which rider is longitudinally overlapping.
          let tStart, tEnd;
          if (relV > 30) {
            tStart = (ds - halfLong) / relV;
            tEnd = (ds + halfLong) / relV;
          } else {
            // Not closing (pacing traffic or pulling away): only relevant if alongside.
            if (Math.abs(ds) > halfLong) continue;
            tStart = 0;
            tEnd = 0.35;
          }
          tStart = Math.max(0, tStart);
          tEnd = Math.min(horizon, tEnd);
          // If obstacle is right at our nose or alongside us, evaluate the FULL
          // near-term lateral path (~0.38s) so we never pick a target on the far
          // side of a barrier we are currently beside.
          if (ds > -o.halfS * 0.6 && ds < halfLong + 60) {
            tStart = 0;
            tEnd = Math.max(tEnd, Math.min(horizon, 0.38));
          }
          if (tEnd <= tStart) continue;

          // Predicted lateral position of obstacle as function of time t
          const obsLatAt = (t) => {
            if (o.type === 'tumbleweed') {
              return MM.clamp(o.offset + o.vOffset * t, -halfW - 30, halfW + 30);
            }
            if (o.def && o.def.moving && o.targetOffset !== undefined) {
              const diff = o.targetOffset - o.offset;
              const step = MM.clamp(diff, -125 * t, 125 * t);
              return o.offset + step;
            }
            return o.offset;
          };

          const latDist = Math.abs(off - r.offset);
          const tLane = latDist / 265 + 0.08;
          const corridor = o.isOil ? o.halfW + 34 : o.halfW + 34;
          const SAMPLES = 8;
          let hitSamples = 0, nearSamples = 0, peakOverlap = 0;
          for (let k = 0; k < SAMPLES; k++) {
            const t = tStart + (tEnd - tStart) * ((k + 0.5) / SAMPLES);
            let f = tLane < 0.04 ? 1 : MM.clamp(t / tLane, 0, 1);
            f = f * f * (3 - 2 * f);
            const lat = r.offset + (off - r.offset) * f;
            const latGap = Math.abs(lat - obsLatAt(t));
            if (latGap < corridor) {
              hitSamples++;
              const ov = 1 - latGap / corridor;
              if (ov > peakOverlap) peakOverlap = ov;
            } else if (latGap < corridor + 14) {
              nearSamples++;
            }
          }
          const hitFrac = hitSamples / SAMPLES;
          const nearFrac = nearSamples / SAMPLES;
          if (hitFrac === 0 && nearFrac === 0) continue;

          // Closer in TIME = more urgent (handles fast & slow closing speeds uniformly)
          const tCenter = relV > 30 ? MM.clamp(ds / relV, 0, horizon) : 0;
          const proximity = 1 - MM.clamp(tCenter / horizon, 0, 1);
          const urgency = 0.38 + proximity * 1.62;
          const collideMetric = hitFrac * (0.65 + 0.35 * peakOverlap) + nearFrac * 0.1;

          let base = 0;
          if (o.isOil) base = r.shieldTimer > 0 || r.surgeTimer > 0 ? 0 : 720;
          else if (o.isGroundHazard) base = 210;
          else if (o.isSteam) {
            const period = o.period || 3.4;
            const tArr = MM.clamp(ds / Math.max(60, r.speed), 0, horizon);
            const phaseAtArrival = MM.wrap((o.time || 0) + tArr, period);
            const st = phaseAtArrival < 0.7 ? phaseAtArrival / 0.7 : phaseAtArrival < 1.85 ? 2 : 0;
            base = st === 2 ? 640 : st > 0.4 ? 420 : 90;
          } else if (o.destructible && (r.shieldTimer > 0 || r.burstTimer > 0 || r.surgeTimer > 0)) base = 10;
          else if (o.type === 'barrier' || o.kind === 'traffic' || o.type === 'rock') base = 1150;
          else if (o.type === 'tumbleweed') base = 380;
          else if (o.type === 'debris' || o.type === 'barrel') base = 460;
          else if (o.type === 'cone') base = 120;
          else base = 300;

          cost += base * urgency * collideMetric;
        }

        // Avoid rear-ending / sideswiping rivals using projected positions over time
        const rHorizon = Math.min(0.85, (lookahead * 0.75) / Math.max(220, r.speed));
        for (let j = 0; j < game.racers.length; j++) {
          const other = game.racers[j];
          if (other === r || other.eliminated) continue;
          const oV = other.speed || r.speed;
          const ds = other.s - r.s;
          const relVr = r.speed - oV;
          let ts, te;
          if (relVr > 25) {
            ts = (ds - 42) / relVr;
            te = (ds + 42) / relVr;
          } else if (Math.abs(ds) < 52) {
            ts = 0; te = 0.35;
          } else continue;
          ts = Math.max(0, ts); te = Math.min(rHorizon, te);
          if (te <= ts) continue;
          const latDistR = Math.abs(off - r.offset);
          const tLaneR = latDistR / 285 + 0.07;
          let rHits = 0;
          for (let k = 0; k < 4; k++) {
            const t = ts + (te - ts) * ((k + 0.5) / 4);
            let f = tLaneR < 0.04 ? 1 : MM.clamp(t / tLaneR, 0, 1);
            f = f * f * (3 - 2 * f);
            const lat = r.offset + (off - r.offset) * f;
            const oLat = other.offset + (other.lateralVel || 0) * t * 0.6;
            const gap = Math.abs(lat - oLat);
            if (gap < 37) rHits++;
          }
          if (rHits > 0) {
            cost += (this.aggression > 0.72 ? 75 : 230) * (rHits / 4) * (disableCombatSafe(this) ? 1.35 : 1);
          }
        }

        // Power-up attraction when holding nothing (never overrides obstacle safety)
        if (r.heldItem === null) {
          const pk = game.powerUps.pickups;
          for (let j = 0; j < pk.length; j++) {
            const p = pk[j];
            if (p.collected || p.dead) continue;
            const ds = p.s - r.s;
            if (ds < 15 || ds > 540) continue;
            const dOff = Math.abs(off - p.offset);
            if (dOff < 36) {
              const prox = 1 - ds / 560;
              cost -= this.itemFocus * 230 * prox * (1 - dOff / 38);
            }
          }
        }

        // Hysteresis toward current target (gentle enough to never self-lock off-line)
        // plus tiny pull to current position.
        cost += Math.abs(off - this.targetOffset) * 0.8 + Math.abs(off - r.offset) * 0.2;

        // Pull toward exact lane centers when lines are equally safe.
        let nearestLaneDist = Infinity;
        for (let l = 0; l < 4; l++) {
          const d = Math.abs(off - track.laneCenter(l));
          if (d < nearestLaneDist) nearestLaneDist = d;
        }
        cost += Math.min(22, nearestLaneDist * 0.5);

        // Preferred inside-line bias on straights/curves (very light)
        const pref = this.style === 'speed' ? -Math.sign(track.slope(r.s)) * halfW * 0.32 : 0;
        cost += Math.abs(off - pref) * 0.03;

        // Aggressive brawlers like riding alongside rivals (not directly on them)
        if (this.aggression > 0.7 && !this.disableCombat) {
          for (let j = 0; j < game.racers.length; j++) {
            const other = game.racers[j];
            if (other === r || other.eliminated) continue;
            const ds = other.s - r.s;
            const dOff = Math.abs(off - other.offset);
            if (Math.abs(ds) < 90 && dOff > 30 && dOff < 78) {
              cost -= 35 * this.aggression;
            }
          }
        }

        costs[i] = cost;
      }

      let bestIdx = 0;
      for (let i = 1; i < costs.length; i++) {
        if (costs[i] < costs[bestIdx]) bestIdx = i;
      }
      this.targetOffset = cands[bestIdx];
    }

    isCorridorClear(offset, dist, game) {
      const r = this.racer;
      const obs = game.track.obstacles;
      const horizon = dist / Math.max(220, r.speed);
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (o.dead || (!o.solid && !o.isOil)) continue;
        if (o.isOil && r.shieldTimer > 0) continue;
        if (o.destructible && (r.shieldTimer > 0 || r.burstTimer > 0 || r.surgeTimer > 0)) continue;
        const oSpeed = o.def.moving ? (o.speed || 0) : 0;
        const relV = r.speed - oSpeed;
        const tArrive = relV > 30 ? Math.max(0, (o.s - r.s)) / relV : 0;
        if (tArrive > horizon) continue;
        let off = o.offset;
        if (o.def.moving && o.targetOffset !== undefined) {
          const diff = o.targetOffset - o.offset;
          off += MM.clamp(diff, -135 * tArrive, 135 * tArrive);
        }
        if (Math.abs(off - offset) < o.halfW + 26) return false;
      }
      return true;
    }

    checkEmergencyBrake(game) {
      const r = this.racer;
      this.emergencyBrakeTarget = 0;
      if (r.shieldTimer > 0 || r.burstTimer > 0 || r.surgeTimer > 0) return false;
      const obs = game.track.obstacles;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (o.dead || !o.solid || o.destructible) continue;
        const oSpeed = o.def.moving ? (o.speed || 0) : 0;
        const relV = r.speed - oSpeed;
        if (relV < 60) continue;
        const gap = (o.s - o.halfS) - (r.s + 28);
        if (gap < -o.halfS || gap > 280) continue;
        const tHit = Math.max(0, gap) / relV;
        if (tHit > 0.34) continue;
        // Account for lateral velocity + curve push we ALREADY have (swerving clear needs no brake).
        const curvePush = -game.track.slope(r.s) * r.speed * 0.40;
        const predLat = r.offset + (r.lateralVel + curvePush) * tHit * 0.85;
        let oLat = o.offset;
        if (o.def.moving && o.targetOffset !== undefined) {
          oLat += MM.clamp(o.targetOffset - o.offset, -125 * tHit, 125 * tHit);
        }
        if (Math.abs(predLat - oLat) < o.halfW + 13) {
          this.emergencyBrakeTarget = oSpeed;
          return true;
        }
      }
      return false;
    }

    decideAbilities(game, curveSlope) {
      const r = this.racer;
      if (r.finished) return;

      // --- Special ability ---
      if (r.specialCooldown <= 0 && !this.disableCombat) {
        const id = r.character.ability.id;
        let use = false;
        if (id === 'turboBurst' || id === 'nitroSurge') {
          use = Math.abs(curveSlope) < 0.24 && (this.isCorridorClear(r.offset, 320, game) || r.lap >= game.totalLaps);
        } else if (id === 'energyShield') {
          use = r.hp < r.maxHp * 0.7 || this.rivalWithin(r, 150, 155, game) || Math.random() < 0.1;
        } else if (id === 'roadSmash') {
          use = this.rivalWithin(r, 105, 118, game); // only smash when rivals in blast range!
        } else if (id === 'quickDash') {
          // Dash to evade an obstacle directly ahead
          const obs = game.track.obstacles;
          for (let i = 0; i < obs.length; i++) {
            const o = obs[i];
            if (o.dead || !o.solid) continue;
            const ds = o.s - r.s;
            if (ds > 20 && ds < 150 && Math.abs(o.offset - r.offset) < o.halfW + 18) {
              const leftClear = this.isCorridorClear(r.offset - 110, 280, game) && this.isCorridorClear(r.offset - 60, 150, game);
              const rightClear = this.isCorridorClear(r.offset + 110, 280, game) && this.isCorridorClear(r.offset + 60, 150, game);
              const dir = leftClear && rightClear ? (r.offset > 0 ? -1 : 1) : leftClear ? -1 : rightClear ? 1 : 0;
              if (dir !== 0) {
                r.lastSteer = dir;
                this.lastDashDir = dir;
                use = true;
              }
              break;
            }
          }
          if (!use && game.raceTime > 2.5 && Math.random() < 0.12 && this.isCorridorClear(r.offset, 320, game)) {
            // Occasional straight-ahead burst dash when corridor ahead is clear
            r.lastSteer = 0;
            use = true;
          }
        } else if (id === 'fireTrail') {
          // Drop fire when someone is chasing behind, or on final lap
          use = this.rivalBehind(r, 280, game) || r.lap >= game.totalLaps || Math.random() < 0.25;
        }
        if (use) this.actions.special = true;
      }

      // --- Held item / melee attack ---
      if (this.disableCombat) return;

      if (r.heldItem) {
        if (this.itemUseDelay > 0 || r.attackCooldown > 0) return;
        let useItem = false;
        if (r.heldItem === 'rocket') {
          useItem = this.hasTargetAhead(r, 1150, 130, game);
        } else if (r.heldItem === 'oilTrap') {
          useItem = this.rivalBehind(r, 270, game) || Math.random() < 0.18;
        } else if (r.heldItem === 'shield') {
          useItem = r.hp < r.maxHp * 0.7 || this.rivalWithin(r, 130, 120, game);
        } else if (r.heldItem === 'nitro') {
          useItem = r.nitro < 80 || Math.random() < 0.4;
        }
        if (useItem && Math.random() < this.preset.aiItemRate) {
          this.actions.attack = true;
        }
      } else if (r.attackCooldown <= 0) {
        // Occasional melee when riding right next to a rival
        if (this.rivalWithin(r, 52, 74, game) && Math.random() < this.aggression * 0.5) {
          this.actions.attack = true;
        }
      }
    }

    rivalWithin(r, maxDS, maxDOff, game) {
      for (let i = 0; i < game.racers.length; i++) {
        const o = game.racers[i];
        if (o === r || o.eliminated) continue;
        if (Math.abs(o.s - r.s) < maxDS && Math.abs(o.offset - r.offset) < maxDOff) return true;
      }
      return false;
    }

    rivalBehind(r, maxDist, game) {
      for (let i = 0; i < game.racers.length; i++) {
        const o = game.racers[i];
        if (o === r || o.eliminated) continue;
        const ds = r.s - o.s;
        if (ds > 20 && ds < maxDist && Math.abs(o.offset - r.offset) < 105) return true;
      }
      return false;
    }

    hasTargetAhead(r, maxDist, maxDOff, game) {
      for (let i = 0; i < game.racers.length; i++) {
        const o = game.racers[i];
        if (o === r || o.eliminated) continue;
        const ds = o.s - r.s;
        if (ds > 40 && ds < maxDist && Math.abs(o.offset - r.offset) < maxDOff) return true;
      }
      return false;
    }
  }

  /**
   * Builds a full starting grid: AI racers ahead in slots 0..count-1, player at the back.
   * Returns { player, opponents, racers }.
   */
  MM.createGrid = function (count, playerCharacter, trackDef, difficultyId, playerCharacterPool) {
    const pool = (playerCharacterPool || MM.CHARACTERS).filter((c) => c.id !== playerCharacter.id);
    // Shuffle pool slightly so rival lineups vary race to race.
    const shuffled = pool.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = t;
    }

    const totalRacers = count + 1;
    const racers = [];
    const opponents = [];

    for (let k = 0; k < totalRacers; k++) {
      const row = Math.floor(k / 2);
      const col = k % 2;
      const s = -30 - row * 82;
      const offset = col === 0 ? -68 : 68;

      if (k === totalRacers - 1) {
        // Player starts at the back of the grid (classic arcade chase)
        const player = new MM.Player(playerCharacter, { id: 0, s: s, offset: offset });
        player.place = totalRacers;
        player.prevPlace = totalRacers;
        racers.push(player);
      } else {
        const char = shuffled[k % shuffled.length];
        const aiRacer = new MM.Racer(char, {
          id: k + 1,
          isPlayer: false,
          displayName: char.name,
          s: s,
          offset: offset
        });
        aiRacer.ai = new AIController(aiRacer, char.personality, difficultyId);
        aiRacer.place = k + 1;
        aiRacer.prevPlace = k + 1;
        racers.push(aiRacer);
        opponents.push(aiRacer);
      }
    }

    return { racers, opponents, player: racers[racers.length - 1] };
  };

  MM.AIController = AIController;
})();

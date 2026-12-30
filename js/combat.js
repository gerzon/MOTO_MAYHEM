/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - combat.js
 * Arcade combat: melee, rockets, oil traps, shields and special abilities.
 * Includes anti-stunlock timers so nobody is permanently unable to race.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  const SPECIAL_BANNERS = {
    turboBurst: 'TURBO BURST!',
    roadSmash: 'ROAD SMASH!',
    quickDash: 'QUICK DASH!',
    energyShield: 'ENERGY SHIELD!',
    fireTrail: 'FIRE TRAIL!',
    nitroSurge: 'NITRO SURGE!'
  };

  class Combat {
    constructor() {
      this.rockets = [];
      this.hazards = []; // dropped oil slicks and fire patches
      this.shockwaves = [];
      this.swings = [];
      this.afterimages = [];
    }

    reset() {
      this.rockets.length = 0;
      this.hazards.length = 0;
      this.shockwaves.length = 0;
      this.swings.length = 0;
      this.afterimages.length = 0;
    }

    /** Discrete actions (called at most once per frame per racer). */
    handleActions(racer, actions, game) {
      if (racer.eliminated || racer.finished || game.state !== 'racing') return;
      // Brief post-GO grace so nobody eats a shockwave while still packed on the line.
      const combatLocked = game.raceTime < 1.4;

      if (actions.special && racer.specialCooldown <= 0 && !combatLocked) {
        this.activateSpecial(racer, game);
      }
      if (actions.attack && racer.attackCooldown <= 0 && (!combatLocked || racer.heldItem === 'nitro' || racer.heldItem === 'shield')) {
        if (racer.heldItem) {
          this.useHeldItem(racer, game);
          racer.attackCooldown = 0.75;
        } else {
          this.performMelee(racer, game);
          racer.attackCooldown = 0.6;
        }
      }
    }

    performMelee(racer, game) {
      const track = game.track;
      racer.meleeSide = -(racer.meleeSide || 1);
      this.swings.push({
        ownerId: racer.id,
        side: racer.meleeSide,
        timer: 0.22,
        maxTimer: 0.22,
        color: racer.character.colors.secondary
      });

      let hitCount = 0;
      const racers = game.racers;
      for (let i = 0; i < racers.length; i++) {
        const target = racers[i];
        if (target === racer || target.eliminated || target.finished || target.phaseTimer > 0) continue;
        const ds = target.s - racer.s;
        const doff = target.offset - racer.offset;
        if (Math.abs(ds) < 62 && Math.abs(doff) < 72) {
          const res = this.damageRacer(target, 12, racer, game, { cause: 'melee', invuln: 0.85 });
          const dir = Math.abs(doff) > 4 ? Math.sign(doff) : racer.meleeSide;
          if (res === 'hit' || res === 'eliminated') {
            target.lateralVel += dir * 200;
            target.wobbleTimer = Math.max(target.wobbleTimer, 0.35);
            hitCount++;
          } else if (res === 'blocked') {
            target.lateralVel += dir * 90;
          }
        }
      }

      const nearPlayer = this.isNearPlayerView(racer, game);
      if (racer.isPlayer || nearPlayer) {
        game.audio.play(hitCount > 0 ? 'hit' : 'swing');
      }
      if (hitCount > 0 && racer.isPlayer) {
        racer.hitsLanded += hitCount;
        racer.scoreParts.combat += 150 * hitCount;
        game.addFloatingText(racer, 'SMASH! +' + (150 * hitCount), '#ffd400');
      }
    }

    useHeldItem(racer, game) {
      const item = racer.heldItem;
      racer.heldItem = null;

      if (item === 'nitro') {
        racer.nitro = Math.min(100, racer.nitro + 60);
        racer.itemBoostTimer = Math.max(racer.itemBoostTimer, 2.4);
        racer.speed = Math.max(racer.speed, racer.baseMaxSpeed * 1.08);
        if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('nitro');
        if (racer.isPlayer) {
          game.addFloatingText(racer, 'NITRO KICK!', '#00d9ff');
          game.addShake(5);
        }
        game.spawnBurstAtRacer(racer, game, '#00d9ff', 18, 'flame');
      } else if (item === 'shield') {
        racer.shieldTimer = Math.max(racer.shieldTimer, 6.0);
        if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('shield');
        if (racer.isPlayer) game.addFloatingText(racer, 'SHIELD ACTIVE!', '#38bdf8');
        game.spawnBurstAtRacer(racer, game, '#38bdf8', 16, 'spark');
      } else if (item === 'rocket') {
        const target = this.findRocketTarget(racer, game);
        this.rockets.push({
          ownerId: racer.id,
          ownerCharId: racer.character.id,
          s: racer.s + 50,
          offset: racer.offset,
          prevS: racer.s + 50,
          prevOff: racer.offset,
          speed: Math.max(racer.speed, 200) + 660,
          vOff: 0,
          turnRate: 230,
          ttl: 3.2,
          smokeAcc: 0,
          targetId: target ? target.id : null
        });
        if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('rocket');
        if (racer.isPlayer) game.addFloatingText(racer, 'ROCKET AWAY!', '#ff6b81');
      } else if (item === 'oilTrap') {
        this.hazards.push({
          kind: 'oil',
          s: racer.s - 52,
          offset: racer.offset,
          halfW: 32,
          halfS: 25,
          ttl: 26,
          ownerId: racer.id,
          graceTimer: 1.4,
          dead: false
        });
        if (this.hazards.length > 90) this.hazards.shift();
        if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('oil');
        if (racer.isPlayer) game.addFloatingText(racer, 'OIL DROPPED!', '#fbbf24');
        game.spawnBurstAtRacer(racer, game, '#1f2937', 10, 'smoke');
      }
    }

    findRocketTarget(racer, game) {
      let best = null;
      let bestScore = Infinity;
      const racers = game.racers;
      for (let i = 0; i < racers.length; i++) {
        const o = racers[i];
        if (o === racer || o.eliminated || o.finished || o.phaseTimer > 0) continue;
        const ds = o.s - racer.s;
        if (ds < -20 || ds > 1500) continue;
        const score = Math.abs(o.offset - racer.offset) + ds * 0.22;
        if (score < bestScore) {
          bestScore = score;
          best = o;
        }
      }
      return best;
    }

    activateSpecial(racer, game) {
      const char = racer.character;
      const abilityId = char.ability.id;
      // AI cooldown slightly longer so player's specials feel special.
      racer.specialCooldown = char.ability.cooldown * (racer.isPlayer ? 1 : 1.5);
      racer.specialsUsed += 1;

      const near = racer.isPlayer || this.isNearPlayerView(racer, game);
      if (near) game.audio.play('special');
      game.addFloatingText(racer, SPECIAL_BANNERS[abilityId] || 'SPECIAL!', char.colors.secondary, true);
      this.shockwaves.push({
        s: racer.s,
        offset: racer.offset,
        radius: 16,
        maxRadius: 150,
        timer: 0.38,
        maxTimer: 0.38,
        color: char.colors.secondary
      });

      switch (abilityId) {
        case 'turboBurst': {
          racer.burstTimer = 3.2;
          racer.nitro = Math.min(100, racer.nitro + 20);
          racer.speed = Math.max(racer.speed, racer.baseMaxSpeed * 1.12);
          if (racer.isPlayer) {
            game.audio.play('nitro');
            game.addShake(6);
          }
          game.spawnBurstAtRacer(racer, game, '#ff6a00', 26, 'flame');
          break;
        }
        case 'roadSmash': {
          const maxDOff = 125, maxDS = 115;
          this.shockwaves.push({
            s: racer.s,
            offset: racer.offset,
            radius: 20,
            maxRadius: 135,
            timer: 0.5,
            maxTimer: 0.5,
            color: '#ff8c1a'
          });
          if (racer.isPlayer || this.isNearPlayerView(racer, game)) {
            game.audio.play('smash');
            game.addShake(racer.isPlayer ? 12 : 7);
          }
          // Knockback & damage nearby rivals
          for (let i = 0; i < game.racers.length; i++) {
            const o = game.racers[i];
            if (o === racer || o.eliminated || o.finished || o.phaseTimer > 0) continue;
            const ds = (o.s - racer.s) / maxDS;
            const doff = (o.offset - racer.offset) / maxDOff;
            if (ds * ds + doff * doff <= 1) {
              const res = this.damageRacer(o, 18, racer, game, { cause: 'smash', invuln: 1.0 });
              if (res === 'hit' || res === 'eliminated') {
                o.lateralVel += Math.sign(o.offset - racer.offset || 1) * 240;
                o.wobbleTimer = Math.max(o.wobbleTimer, 0.35);
                if (racer.isPlayer) {
                  racer.hitsLanded += 1;
                  racer.scoreParts.combat += 150;
                }
              }
            }
          }
          // Shatter destructible obstacles around Brick
          const obs = game.track.obstacles;
          for (let i = 0; i < obs.length; i++) {
            const ob = obs[i];
            if (ob.dead || !ob.destructible) continue;
            const ds = (ob.s - racer.s) / maxDS;
            const doff = (ob.offset - racer.offset) / maxDOff;
            if (ds * ds + doff * doff <= 1.1) {
              ob.dead = true;
              game.spawnBurstAtWorld(ob.s, ob.offset, '#c2854a', 12, 'chunk', game);
            }
          }
          break;
        }
        case 'quickDash': {
          let dir = 0;
          if (Math.abs(racer.lastSteer || 0) > 0.25) dir = Math.sign(racer.lastSteer);
          else if (racer.ai) dir = racer.ai.lastDashDir || 1;
          else dir = 1;
          if (racer.ai) racer.ai.lastDashDir = -dir;

          const lim = game.track.roadHalfWidth + game.track.shoulderWidth - 16;
          const startS = racer.s, startOff = racer.offset;
          const newS = racer.s + 105;
          const tries = [dir * 135, -dir * 135, dir * 75, -dir * 75, 0];
          let newOff = racer.offset;
          const landingClear = (off) => {
            if (Math.abs(off) > lim) return false;
            const obs = game.track.obstacles;
            for (let i = 0; i < obs.length; i++) {
              const o = obs[i];
              if (o.dead || !o.solid || o.destructible) continue;
              if (Math.abs(o.s - newS) < o.halfS + 34 && Math.abs(o.offset - off) < o.halfW + 20) return false;
            }
            return true;
          };
          for (let ti = 0; ti < tries.length; ti++) {
            const cand = MM.clamp(racer.offset + tries[ti], -lim, lim);
            if (landingClear(cand)) { newOff = cand; break; }
          }

          // Ghost afterimages along dash path
          for (let g = 1; g <= 4; g++) {
            const f = g / 4;
            const gs = MM.lerp(startS, newS, f);
            const go = MM.lerp(startOff, newOff, f);
            this.afterimages.push({
              charId: racer.character.id,
              s: gs,
              offset: go,
              timer: 0.35 + f * 0.12,
              maxTimer: 0.47,
              color: char.colors.secondary
            });
          }

          racer.s = newS;
          racer.offset = newOff;
          racer.phaseTimer = 0.7;
          racer.invulnTimer = Math.max(racer.invulnTimer, 0.7);
          racer.spinTimer = 0;
          racer.slowTimer = 0;
          racer.speed = Math.max(racer.speed, racer.baseMaxSpeed * 1.16);
          if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('dash');
          break;
        }
        case 'energyShield': {
          racer.shieldTimer = 5.5;
          racer.hp = Math.min(racer.maxHp, racer.hp + 28);
          if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('shield');
          game.spawnBurstAtRacer(racer, game, '#2dd4bf', 20, 'spark');
          break;
        }
        case 'fireTrail': {
          racer.fireTrailTimer = 5.0;
          racer.fireDropAcc = 0;
          racer.itemBoostTimer = Math.max(racer.itemBoostTimer, 2.0);
          racer.speed = Math.max(racer.speed, racer.baseMaxSpeed * 1.08);
          game.spawnBurstAtRacer(racer, game, '#ff6a00', 24, 'flame');
          break;
        }
        case 'nitroSurge': {
          racer.nitro = 100;
          racer.surgeTimer = 4.5;
          racer.spinTimer = 0;
          racer.slowTimer = 0;
          racer.speed = Math.max(racer.speed, racer.baseMaxSpeed * 1.2);
          if (racer.isPlayer) {
            game.audio.play('nitro');
            game.addShake(7);
          }
          game.spawnBurstAtRacer(racer, game, '#c77dff', 26, 'spark');
          break;
        }
      }
    }

    applySpin(racer, duration, game) {
      if (racer.eliminated || racer.finished) return false;
      if (racer.shieldTimer > 0 || racer.phaseTimer > 0 || racer.surgeTimer > 0) return false;
      // Anti-stunlock: status immunity after every spin/slow.
      if (racer.statusImmunityTimer > 0 || racer.spinTimer > 0) return false;
      racer.spinTimer = Math.min(duration, 0.95);
      racer.statusImmunityTimer = racer.spinTimer + 2.8;
      racer.spinDir = Math.random() < 0.5 ? 1 : -1;
      if (racer.isPlayer || this.isNearPlayerView(racer, game)) game.audio.play('oil');
      if (racer.isPlayer) game.addFloatingText(racer, 'SPIN OUT!', '#fbbf24');
      return true;
    }

    applySlow(racer, duration, game) {
      if (racer.eliminated || racer.finished) return false;
      if (racer.shieldTimer > 0 || racer.phaseTimer > 0 || racer.surgeTimer > 0) return false;
      if (racer.statusImmunityTimer > 0) return false;
      racer.slowTimer = Math.max(racer.slowTimer, Math.min(duration, 3.2));
      racer.statusImmunityTimer = racer.slowTimer + 2.5;
      if (racer.isPlayer) game.addFloatingText(racer, 'SLOWED DOWN!', '#fb7185');
      return true;
    }

    /**
     * Returns 'blocked' | 'dodged' | 'hit' | 'eliminated'.
     */
    damageRacer(target, amount, sourceRacer, game, opts) {
      opts = opts || {};
      if (target.eliminated || target.finished) return 'dodged';
      if (target.phaseTimer > 0) return 'dodged';
      if (target.shieldTimer > 0) {
        if (target.isPlayer || this.isNearPlayerView(target, game)) game.audio.play('shieldBlock');
        game.spawnBurstAtRacer(target, game, '#38bdf8', 8, 'spark');
        if (target.isPlayer || (sourceRacer && sourceRacer.isPlayer)) {
          game.addFloatingText(target, 'BLOCKED', '#38bdf8');
        }
        return 'blocked';
      }
      if (target.invulnTimer > 0 && !opts.ignoreInvuln) return 'dodged';

      let diffMult = 1;
      if (game && game.raceConfig) {
        const d = game.raceConfig.difficulty;
        if (target.isPlayer) {
          diffMult = d === 'rookie' ? 0.66 : d === 'pro' ? 0.86 : 1;
        } else if (!sourceRacer) {
          // AI environmental self-damage: rivals mostly finish the race unless
          // the player wrecks them with combat (sourceRacer set).
          diffMult = d === 'rookie' ? 0.55 : d === 'pro' ? 0.68 : 0.8;
        } else if (d === 'rookie') {
          diffMult = 0.85;
        }
      }
      const actual = Math.max(1, amount * (target.damageScale || 1) * diffMult);
      target.hp -= actual;
      target.lastDamagedAt = game.time;
      target.hitFlashTimer = 0.16;
      target.invulnTimer = Math.max(target.invulnTimer, opts.invuln !== undefined ? opts.invuln : 0.85);

      game.spawnBurstAtRacer(target, game, '#ffd166', 12, 'spark');

      const near = target.isPlayer || this.isNearPlayerView(target, game);
      if (near) game.audio.play(opts.cause === 'rocket' ? 'explosion' : 'hit');
      if (target.isPlayer) {
        game.addShake(opts.cause === 'rocket' ? 12 : 7);
        game.addFloatingText(target, '-' + Math.round(actual), '#ff4d6d');
      } else if (sourceRacer && sourceRacer.isPlayer) {
        game.addFloatingText(target, '-' + Math.round(actual), '#ffd400');
      }

      if (target.hp <= 0) {
        target.hp = 0;
        this.eliminateRacer(target, sourceRacer, game);
        return 'eliminated';
      }
      return 'hit';
    }

    eliminateRacer(target, sourceRacer, game) {
      target.eliminated = true;
      target.heldItem = null;
      target.isBoosting = false;
      target.spinTimer = 0;
      target.slowTimer = 0;
      target.eliminatedAtS = target.s;

      game.spawnExplosionAtRacer(target, game);
      game.audio.play('explosion');

      if (sourceRacer && sourceRacer.isPlayer && !target.isPlayer) {
        sourceRacer.scoreParts.combat += 500;
        sourceRacer.hitsLanded += 1;
        game.addFloatingText(target, 'WRECKED! +500', '#ffd400', true);
      }
      if (target.isPlayer) {
        game.addShake(22);
        game.onPlayerEliminated();
      }
    }

    isNearPlayerView(racer, game) {
      if (!game.player) return false;
      return Math.abs(racer.s - game.player.s) < 650;
    }

    update(dt, game) {
      // 1. Fire trails dropped by active Fire Trail abilities
      for (let i = 0; i < game.racers.length; i++) {
        const r = game.racers[i];
        if (r.eliminated || r.fireTrailTimer <= 0) continue;
        r.fireDropAcc = (r.fireDropAcc || 0) + dt;
        if (r.fireDropAcc >= 0.16) {
          r.fireDropAcc -= 0.16;
          this.hazards.push({
            kind: 'fire',
            s: r.s - 36,
            offset: r.offset,
            halfW: 28,
            halfS: 22,
            ttl: 2.8,
            ownerId: r.id,
            graceTimer: 0.35,
            credited: false,
            dead: false
          });
        }
        // Keep hazard list bounded (remove oldest fire from same owner if excessive)
        let ownedFire = 0;
        for (let h = 0; h < this.hazards.length; h++) {
          if (!this.hazards[h].dead && this.hazards[h].kind === 'fire' && this.hazards[h].ownerId === r.id) ownedFire++;
        }
        if (ownedFire > 26) {
          for (let h = 0; h < this.hazards.length; h++) {
            if (!this.hazards[h].dead && this.hazards[h].kind === 'fire' && this.hazards[h].ownerId === r.id) {
              this.hazards[h].dead = true;
              break;
            }
          }
        }
      }

      // 2. Update hazards (oil & fire) and test overlaps with racers
      const racers = game.racers;
      for (let h = this.hazards.length - 1; h >= 0; h--) {
        const hz = this.hazards[h];
        hz.ttl -= dt;
        if (hz.graceTimer > 0) hz.graceTimer -= dt;
        if (hz.ttl <= 0 || hz.dead) {
          this.hazards.splice(h, 1);
          continue;
        }

        const owner = this.getRacerById(hz.ownerId, game);
        for (let i = 0; i < racers.length; i++) {
          const r = racers[i];
          if (r.eliminated || r.finished || r.phaseTimer > 0) continue;
          if (r.id === hz.ownerId) continue;
          if (hz.graceTimer > 0) continue;

          const padS = hz.kind === 'fire' ? 14 : 18;
          const padX = hz.kind === 'fire' ? 10 : 12;
          if (Math.abs(r.s - hz.s) < hz.halfS + padS && Math.abs(r.offset - hz.offset) < hz.halfW + padX) {
            if (hz.kind === 'oil') {
              if (r.shieldTimer > 0 || r.surgeTimer > 0 || r.burstTimer > 0) {
                // Protected riders plow safely over oil
                continue;
              }
              if (r.oilCooldown <= 0 && r.spinTimer <= 0) {
                const spun = this.applySpin(r, 0.9, game);
                if (spun) {
                  r.oilCooldown = 2.5;
                  hz.dead = true;
                  game.spawnBurstAtWorld(hz.s, hz.offset, '#1e293b', 14, 'smoke', game);
                  if (owner && owner.isPlayer) {
                    owner.scoreParts.combat += 150;
                    owner.hitsLanded += 1;
                    game.addFloatingText(owner, 'OIL TRAP HIT! +150', '#ffd400');
                    game.audio.play('hit');
                  }
                  break;
                }
              }
            } else if (hz.kind === 'fire') {
              if (r.shieldTimer > 0 || r.surgeTimer > 0) continue;
              if (r.fireTickCooldown <= 0) {
                const res = this.damageRacer(r, 8, owner, game, { cause: 'fire', invuln: 0.7 });
                r.fireTickCooldown = 1.2;
                if (res === 'hit') this.applySlow(r, 1.0, game);
                game.spawnBurstAtRacer(r, game, '#ff6a00', 8, 'flame');
                if ((res === 'hit' || res === 'eliminated') && owner && owner.isPlayer && !hz.credited) {
                  hz.credited = true;
                  owner.scoreParts.combat += 150;
                  owner.hitsLanded += 1;
                }
              }
            }
          }
        }
      }
      // Compact dead hazards without frequent splice churn
      if (this.hazards.some((hz) => hz.dead)) {
        this.hazards = this.hazards.filter((hz) => !hz.dead);
      }

      // 3. Update rockets (substepped so they never tunnel through targets)
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const rk = this.rockets[i];
        rk.ttl -= dt;
        if (rk.ttl <= 0) {
          this.explodeRocket(rk, game, null);
          this.rockets.splice(i, 1);
          continue;
        }

        // Target homing
        let target = null;
        if (rk.targetId !== null) {
          target = this.getRacerById(rk.targetId, game);
          if (!target || target.eliminated || target.phaseTimer > 0) {
            target = this.findRocketTargetByOwner(rk, game);
            rk.targetId = target ? target.id : null;
          }
        }

        const desiredVOff = target
          ? MM.clamp((target.offset - rk.offset) * 2.4, -rk.turnRate, rk.turnRate)
          : 0;
        rk.vOff = MM.lerp(rk.vOff, desiredVOff, Math.min(1, dt * 5));

        // Curve correction: rocket moves along world direction, account for road curvature
        const slope = game.track.slope(rk.s);
        const steps = Math.max(1, Math.ceil((rk.speed * dt) / 26));
        const subDt = dt / steps;
        let exploded = false;

        for (let s = 0; s < steps; s++) {
          rk.prevS = rk.s;
          rk.prevOff = rk.offset;
          rk.s += rk.speed * subDt;
          rk.offset += (rk.vOff - slope * rk.speed * 0.25) * subDt;

          // Hit guardrail
          if (Math.abs(rk.offset) > game.track.roadHalfWidth + game.track.shoulderWidth) {
            this.explodeRocket(rk, game, null);
            exploded = true;
            break;
          }

          // Check solid obstacles (barriers, traffic, rocks) intercepting rocket
          const obstacles = game.track.obstacles;
          for (let j = 0; j < obstacles.length; j++) {
            const ob = obstacles[j];
            if (ob.dead || !ob.solid || ob.destructible) continue;
            if (Math.abs(rk.s - ob.s) < ob.halfS + 8 && Math.abs(rk.offset - ob.offset) < ob.halfW + 8) {
              this.explodeRocket(rk, game, null);
              exploded = true;
              break;
            }
          }
          if (exploded) break;

          // Check racers
          for (let r = 0; r < racers.length; r++) {
            const t = racers[r];
            if (t.eliminated || t.id === rk.ownerId || t.phaseTimer > 0) continue;
            if (Math.abs(rk.s - t.s) < 28 && Math.abs(rk.offset - t.offset) < 24) {
              this.explodeRocket(rk, game, t);
              exploded = true;
              break;
            }
          }
          if (exploded) break;
        }

        if (exploded) {
          this.rockets.splice(i, 1);
          continue;
        }

        // Exhaust smoke trail
        rk.smokeAcc += dt;
        if (rk.smokeAcc >= 0.035) {
          rk.smokeAcc = 0;
          const sx = game.track.worldToScreenX(rk.s - 16, rk.offset, game.camX);
          const sy = game.track.sToScreenY(rk.s - 16, game.camS, game.anchorY);
          if (sx > -30 && sx < MM.W + 30 && sy > -30 && sy < MM.H + 30) {
            game.spawnParticle(sx, sy, 0, 45, 0.32, 5, '#cbd5e1', 'smoke');
          }
        }
      }

      // 4. Visual effect timers
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.timer -= dt;
        const f = 1 - Math.max(0, sw.timer) / sw.maxTimer;
        sw.radius = MM.lerp(16, sw.maxRadius, f);
        if (sw.timer <= 0) this.shockwaves.splice(i, 1);
      }
      for (let i = this.swings.length - 1; i >= 0; i--) {
        this.swings[i].timer -= dt;
        if (this.swings[i].timer <= 0) this.swings.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].timer -= dt;
        if (this.afterimages[i].timer <= 0) this.afterimages.splice(i, 1);
      }

      // Shadow Nitro Surge afterimages
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.eliminated || r.surgeTimer <= 0) continue;
        r.afterimageAcc = (r.afterimageAcc || 0) + dt;
        if (r.afterimageAcc > 0.055) {
          r.afterimageAcc = 0;
          this.afterimages.push({
            charId: r.character.id,
            s: r.s,
            offset: r.offset,
            timer: 0.28,
            maxTimer: 0.28,
            color: '#c77dff'
          });
        }
      }
      if (this.afterimages.length > 40) this.afterimages.splice(0, this.afterimages.length - 40);
    }

    findRocketTargetByOwner(rk, game) {
      const owner = this.getRacerById(rk.ownerId, game);
      if (!owner) return null;
      let best = null, bestD = Infinity;
      for (let i = 0; i < game.racers.length; i++) {
        const t = game.racers[i];
        if (t.id === rk.ownerId || t.eliminated || t.s < rk.s - 40) continue;
        const d = t.s - rk.s + Math.abs(t.offset - rk.offset);
        if (d < bestD) { bestD = d; best = t; }
      }
      return best;
    }

    explodeRocket(rk, game, hitTarget) {
      const sx = game.track.worldToScreenX(rk.s, rk.offset, game.camX);
      const sy = game.track.sToScreenY(rk.s, game.camS, game.anchorY);
      game.spawnExplosion(sx, sy, false);
      const owner = this.getRacerById(rk.ownerId, game);

      if (hitTarget) {
        const res = this.damageRacer(hitTarget, 22, owner, game, { cause: 'rocket', invuln: 0.95 });
        if (res === 'hit' || res === 'eliminated') {
          this.applySlow(hitTarget, 2.8, game);
          if (owner && owner.isPlayer) {
            owner.scoreParts.combat += 150;
            owner.hitsLanded += 1;
            game.addFloatingText(hitTarget, 'DIRECT HIT! +150', '#ffd400');
          }
        }
      }
    }

    getRacerById(id, game) {
      for (let i = 0; i < game.racers.length; i++) {
        if (game.racers[i].id === id) return game.racers[i];
      }
      return null;
    }

    drawGroundHazards(ctx, game) {
      const track = game.track;
      const time = game.time;
      for (let i = 0; i < this.hazards.length; i++) {
        const hz = this.hazards[i];
        const sy = track.sToScreenY(hz.s, game.camS, game.anchorY);
        if (sy < -50 || sy > MM.H + 50) continue;
        const sx = track.worldToScreenX(hz.s, hz.offset, game.camX);

        if (hz.kind === 'oil') {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.globalAlpha = hz.ttl < 3 ? Math.max(0.2, hz.ttl / 3) : 1;
          ctx.fillStyle = 'rgba(12,14,24,0.9)';
          ctx.beginPath();
          ctx.ellipse(0, 0, hz.halfW, hz.halfS, 0.12, 0, MM.TAU);
          ctx.ellipse(-16, 5, 12, 9, 0, 0, MM.TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(251,191,36,0.4)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(-3, -3, hz.halfW * 0.65, hz.halfS * 0.55, 0, Math.PI, Math.PI * 1.6);
          ctx.stroke();
          ctx.restore();
        } else if (hz.kind === 'fire') {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.globalAlpha = hz.ttl < 1.2 ? Math.max(0.15, hz.ttl / 1.2) : 1;
          // Heat glow on asphalt
          ctx.fillStyle = 'rgba(255,90,0,0.22)';
          ctx.beginPath(); ctx.ellipse(0, 0, hz.halfW + 8, hz.halfS + 8, 0, 0, MM.TAU); ctx.fill();

          for (let f = -1; f <= 1; f++) {
            const flicker = 0.8 + 0.3 * Math.sin(time * 28 + f * 2 + i);
            const fx = f * 17;
            const fh = 30 * flicker;
            ctx.fillStyle = '#ff5a00';
            ctx.beginPath();
            ctx.moveTo(fx - 13, 12);
            ctx.quadraticCurveTo(fx - 10, -fh * 0.5, fx, -fh);
            ctx.quadraticCurveTo(fx + 10, -fh * 0.4, fx + 13, 12);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffe135';
            ctx.beginPath();
            ctx.moveTo(fx - 7, 10);
            ctx.quadraticCurveTo(fx - 4, -fh * 0.3, fx, -fh * 0.6);
            ctx.quadraticCurveTo(fx + 5, -fh * 0.25, fx + 7, 10);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    drawAfterimages(ctx, game) {
      const track = game.track;
      for (let i = 0; i < this.afterimages.length; i++) {
        const ai = this.afterimages[i];
        const sx = track.worldToScreenX(ai.s, ai.offset, game.camX);
        const sy = track.sToScreenY(ai.s, game.camS, game.anchorY);
        ctx.save();
        ctx.globalAlpha = (ai.timer / ai.maxTimer) * 0.5;
        ctx.translate(sx, sy);
        ctx.fillStyle = ai.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 40, 0, 0, MM.TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    drawAboveRacers(ctx, game) {
      const track = game.track;

      // Melee swing arcs
      for (let i = 0; i < this.swings.length; i++) {
        const sw = this.swings[i];
        const owner = this.getRacerById(sw.ownerId, game);
        if (!owner || owner.eliminated) continue;
        const sx = track.worldToScreenX(owner.s, owner.offset, game.camX);
        const sy = track.sToScreenY(owner.s, game.camS, game.anchorY);
        const prog = 1 - sw.timer / sw.maxTimer;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.globalAlpha = 1 - prog;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 7 * (1 - prog * 0.5);
        ctx.lineCap = 'round';
        const startA = sw.side > 0 ? -1.2 : Math.PI + 0.2;
        const endA = sw.side > 0 ? 1.2 : Math.PI + 2.6;
        const a0 = startA + (endA - startA) * prog * 0.4;
        ctx.beginPath();
        ctx.arc(0, 0, 62, a0, a0 + 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 62, a0 + 0.2, a0 + 1.2);
        ctx.stroke();
        ctx.restore();
      }

      // Shockwave rings
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const sx = track.worldToScreenX(sw.s, sw.offset, game.camX);
        const sy = track.sToScreenY(sw.s, game.camS, game.anchorY);
        const alpha = Math.max(0, sw.timer / sw.maxTimer);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 8 * alpha + 2;
        ctx.beginPath(); ctx.arc(sx, sy, sw.radius, 0, MM.TAU); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, sw.radius * 0.86, 0, MM.TAU); ctx.stroke();
        ctx.restore();
      }

      // Rockets
      for (let i = 0; i < this.rockets.length; i++) {
        const rk = this.rockets[i];
        const sx = track.worldToScreenX(rk.s, rk.offset, game.camX);
        const sy = track.sToScreenY(rk.s, game.camS, game.anchorY);
        if (sx < -40 || sx > MM.W + 40 || sy < -40 || sy > MM.H + 40) continue;
        const angle = Math.atan2(rk.vOff, rk.speed); // sprite nose points -Y (up-screen)
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(angle);
        // Exhaust flame
        ctx.fillStyle = '#ff6a00';
        ctx.beginPath();
        ctx.moveTo(-5, 14); ctx.lineTo(0, 30 + Math.sin(game.time * 60) * 5); ctx.lineTo(5, 14);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe135';
        ctx.beginPath();
        ctx.moveTo(-3, 14); ctx.lineTo(0, 23); ctx.lineTo(3, 14);
        ctx.closePath(); ctx.fill();
        // Body
        ctx.fillStyle = '#f1f5f9';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        MM.Art.roundRect(ctx, -5.5, -14, 11, 28, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff2e4c';
        ctx.beginPath();
        ctx.moveTo(-5.5, -12); ctx.lineTo(0, -23); ctx.lineTo(5.5, -12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillRect(-5.5, 2, 11, 4);
        ctx.restore();
      }
    }
  }

  MM.Combat = Combat;
})();

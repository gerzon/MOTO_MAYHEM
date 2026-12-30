/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - obstacles.js
 * Environmental hazards, traffic vehicles and destructible track objects.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  MM.OBSTACLE_DEFS = {
    barrier: {
      kind: 'barrier', label: 'Road Barrier',
      halfW: 35, halfS: 13, damage: 17, solid: true, destructible: false, speedFactor: 0.6
    },
    trafficCar: {
      kind: 'traffic', subtype: 'car', label: 'Traffic Car',
      halfW: 22, halfS: 40, damage: 15, solid: true, destructible: false, speedFactor: 0.68, moving: true, baseSpeed: 245
    },
    trafficTruck: {
      kind: 'traffic', subtype: 'truck', label: 'Truck',
      halfW: 27, halfS: 62, damage: 19, solid: true, destructible: false, speedFactor: 0.62, moving: true, baseSpeed: 210
    },
    cone: {
      kind: 'cone', label: 'Traffic Cone',
      halfW: 11, halfS: 11, damage: 3, solid: true, destructible: true, speedFactor: 0.93, minor: true
    },
    debris: {
      kind: 'debris', label: 'Road Debris',
      halfW: 20, halfS: 18, damage: 12, solid: true, destructible: true, speedFactor: 0.8
    },
    barrel: {
      kind: 'barrel', label: 'Steel Barrel',
      halfW: 15, halfS: 15, damage: 11, solid: true, destructible: true, speedFactor: 0.84
    },
    rock: {
      kind: 'rock', label: 'Boulder',
      halfW: 24, halfS: 21, damage: 17, solid: true, destructible: false, speedFactor: 0.64
    },
    tumbleweed: {
      kind: 'tumbleweed', label: 'Tumbleweed',
      halfW: 17, halfS: 17, damage: 6, solid: true, destructible: true, speedFactor: 0.89
    },
    oil: {
      kind: 'oil', label: 'Oil Spill',
      halfW: 36, halfS: 27, damage: 0, solid: false, oil: true
    },
    sand: {
      kind: 'sand', label: 'Sand Drift',
      halfW: 56, halfS: 34, damage: 0, solid: false, groundHazard: true
    },
    steam: {
      kind: 'steam', label: 'Steam Vent',
      halfW: 24, halfS: 24, damage: 9, solid: false, steam: true
    }
  };

  const spriteCache = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function rr(ctx, x, y, w, h, r) {
    MM.Art.roundRect(ctx, x, y, w, h, r);
  }

  function getObstacleSprite(type, variant, themeId) {
    const key = type + '_' + (variant || 0) + '_' + (themeId || '');
    if (spriteCache[key]) return spriteCache[key];

    const def = MM.OBSTACLE_DEFS[type];
    const pad = 14;
    const w = Math.ceil(def.halfW * 2 + pad * 2);
    const h = Math.ceil(def.halfS * 2 + pad * 2);
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.translate(w / 2, h / 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#0e1220';

    if (type === 'barrier') {
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      rr(ctx, -def.halfW + 3, -def.halfS + 5, def.halfW * 2, def.halfS * 2, 5);
      ctx.fill();
      // Concrete body
      const g = ctx.createLinearGradient(0, -def.halfS, 0, def.halfS);
      g.addColorStop(0, '#e5e9f2');
      g.addColorStop(0.45, '#b9c2d4');
      g.addColorStop(1, '#7e889e');
      ctx.fillStyle = g;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      rr(ctx, -def.halfW, -def.halfS, def.halfW * 2, def.halfS * 2, 4);
      ctx.fill();
      ctx.stroke();
      // Hazard stripes
      ctx.save();
      rr(ctx, -def.halfW + 2, -def.halfS + 3, def.halfW * 2 - 4, 9, 2);
      ctx.clip();
      ctx.fillStyle = themeId === 'industrial' ? '#ffd400' : '#ff3b30';
      ctx.fillRect(-def.halfW, -def.halfS, def.halfW * 2, 10);
      ctx.fillStyle = '#161a26';
      for (let x = -def.halfW - 10; x < def.halfW + 10; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, -def.halfS);
        ctx.lineTo(x + 7, -def.halfS);
        ctx.lineTo(x + 1, -def.halfS + 12);
        ctx.lineTo(x - 6, -def.halfS + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // End caps reflectors
      ctx.fillStyle = '#ffd400';
      ctx.fillRect(-def.halfW + 4, 3, 6, 5);
      ctx.fillRect(def.halfW - 10, 3, 6, 5);
    } else if (type === 'cone') {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath(); ctx.ellipse(2, 3, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff6a00';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      rr(ctx, -10, -9, 20, 18, 3);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff944d';
      ctx.beginPath();
      ctx.moveTo(-7, -6); ctx.lineTo(7, -6); ctx.lineTo(4, 7); ctx.lineTo(-4, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-5, -2, 10, 4);
    } else if (type === 'barrel') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.ellipse(2, 4, 15, 14, 0, 0, Math.PI * 2); ctx.fill();
      const colors = variant % 2 === 0 ? ['#e63946', '#b91c2c'] : ['#2563eb', '#1d4ed8'];
      ctx.fillStyle = colors[0];
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = colors[1];
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = outline;
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 5);
    } else if (type === 'debris') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(2, 4, 20, 16, 0, 0, Math.PI * 2); ctx.fill();
      if (variant % 2 === 0) {
        // Stack of old tires
        ctx.fillStyle = '#1d212d';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        [[-7, -5], [8, -3], [0, 8]].forEach((p) => {
          ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#4b5568';
          ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#1d212d';
        });
      } else {
        // Wooden crates & planks
        ctx.save();
        ctx.rotate(0.25);
        ctx.fillStyle = '#a8713a';
        ctx.strokeStyle = '#3d2614';
        ctx.lineWidth = 2.5;
        rr(ctx, -16, -13, 32, 26, 3);
        ctx.fill(); ctx.stroke();
        ctx.strokeRect(-11, -9, 22, 18);
        ctx.beginPath(); ctx.moveTo(-11, -9); ctx.lineTo(11, 9); ctx.moveTo(11, -9); ctx.lineTo(-11, 9); ctx.stroke();
        ctx.restore();
      }
    } else if (type === 'rock') {
      ctx.fillStyle = 'rgba(40,20,5,0.3)';
      ctx.beginPath(); ctx.ellipse(3, 5, 24, 20, 0, 0, Math.PI * 2); ctx.fill();
      const grad = ctx.createLinearGradient(-20, -20, 20, 20);
      grad.addColorStop(0, '#d9a46c');
      grad.addColorStop(1, '#8c5b33');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#432814';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-22, -4); ctx.lineTo(-14, -19); ctx.lineTo(6, -21);
      ctx.lineTo(22, -9); ctx.lineTo(20, 11); ctx.lineTo(6, 20);
      ctx.lineTo(-16, 17); ctx.lineTo(-23, 6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,235,200,0.35)';
      ctx.beginPath();
      ctx.moveTo(-14, -15); ctx.lineTo(5, -17); ctx.lineTo(12, -6); ctx.lineTo(-8, -4);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'trafficCar') {
      const palettes = [
        ['#3b82f6', '#1d4ed8'], ['#f59e0b', '#b45309'], ['#e2e8f0', '#94a3b8'],
        ['#10b981', '#047857'], ['#8b5cf6', '#5b21b6'], ['#ef4444', '#b91c1c']
      ];
      const pal = palettes[(variant || 0) % palettes.length];
      const hw = def.halfW, hs = def.halfS;
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      rr(ctx, -hw + 3, -hs + 6, hw * 2, hs * 2, 10);
      ctx.fill();

      // Tires peeking
      ctx.fillStyle = '#111420';
      [-hs + 8, hs - 20].forEach((y) => {
        rr(ctx, -hw - 2, y, 6, 13, 2); ctx.fill();
        rr(ctx, hw - 4, y, 6, 13, 2); ctx.fill();
      });

      const bodyG = ctx.createLinearGradient(-hw, 0, hw, 0);
      bodyG.addColorStop(0, pal[1]);
      bodyG.addColorStop(0.35, pal[0]);
      bodyG.addColorStop(0.7, pal[0]);
      bodyG.addColorStop(1, pal[1]);
      ctx.fillStyle = bodyG;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      rr(ctx, -hw, -hs, hw * 2, hs * 2, 11);
      ctx.fill(); ctx.stroke();

      // Front windshield & rear window (car faces -Y / up-screen)
      ctx.fillStyle = '#182338';
      ctx.strokeStyle = '#0d1322';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -16); ctx.lineTo(hw - 6, -16);
      ctx.lineTo(hw - 4, -4); ctx.lineTo(-hw + 4, -4);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Glass shine
      ctx.fillStyle = 'rgba(160,220,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(-hw + 9, -14); ctx.lineTo(-4, -14); ctx.lineTo(-9, -6); ctx.lineTo(-hw + 8, -6);
      ctx.closePath(); ctx.fill();

      // Roof
      ctx.fillStyle = MM.Art.shadeColor(pal[0], 14);
      rr(ctx, -hw + 5, -3, (hw - 5) * 2, 26, 5);
      ctx.fill(); ctx.stroke();

      // Rear window
      ctx.fillStyle = '#182338';
      ctx.beginPath();
      ctx.moveTo(-hw + 6, 24); ctx.lineTo(hw - 6, 24);
      ctx.lineTo(hw - 5, 31); ctx.lineTo(-hw + 5, 31);
      ctx.closePath();
      ctx.fill();

      // Headlights & taillights
      ctx.fillStyle = '#fef9c3';
      rr(ctx, -hw + 3, -hs + 1, 10, 4, 2); ctx.fill();
      rr(ctx, hw - 13, -hs + 1, 10, 4, 2); ctx.fill();
      ctx.fillStyle = '#ff2a3c';
      rr(ctx, -hw + 3, hs - 5, 10, 4, 2); ctx.fill();
      rr(ctx, hw - 13, hs - 5, 10, 4, 2); ctx.fill();
    } else if (type === 'trafficTruck') {
      const hw = def.halfW, hs = def.halfS;
      const cargoColor = variant % 2 === 0 ? '#e2e8f0' : '#fbbf24';
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      rr(ctx, -hw + 3, -hs + 6, hw * 2, hs * 2, 6);
      ctx.fill();
      // Wheels
      ctx.fillStyle = '#111420';
      [-hs + 8, -hs + 24, hs - 26, hs - 10].forEach((y) => {
        rr(ctx, -hw - 2, y, 7, 14, 2); ctx.fill();
        rr(ctx, hw - 5, y, 7, 14, 2); ctx.fill();
      });
      // Cargo trailer
      ctx.fillStyle = cargoColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      rr(ctx, -hw, -hs + 30, hw * 2, hs * 2 - 30, 4);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(15,23,42,0.25)';
      ctx.lineWidth = 2;
      for (let y = -hs + 40; y < hs - 8; y += 11) {
        ctx.beginPath(); ctx.moveTo(-hw + 4, y); ctx.lineTo(hw - 4, y); ctx.stroke();
      }
      // Hazard logo on trailer
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.strokeRect(-hw + 9, -10, (hw - 9) * 2, 26);
      // Cab
      ctx.fillStyle = variant % 2 === 0 ? '#dc2626' : '#0ea5e9';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      rr(ctx, -hw, -hs, hw * 2, 29, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#182338';
      rr(ctx, -hw + 5, -hs + 6, hw * 2 - 10, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-hw + 3, -hs + 1, 9, 4);
      ctx.fillRect(hw - 12, -hs + 1, 9, 4);
    } else if (type === 'tumbleweed') {
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#b47a3c';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 9, a, a + 2.4);
        ctx.stroke();
      }
    } else if (type === 'steam') {
      // Metal grate base
      ctx.fillStyle = '#2b3142';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      for (let x = -8; x <= 8; x += 4) {
        ctx.beginPath(); ctx.moveTo(x, -9); ctx.lineTo(x, 9); ctx.stroke();
      }
    }

    spriteCache[key] = c;
    return c;
  }

  class Obstacle {
    constructor(type, s, offset, opts) {
      opts = opts || {};
      const def = MM.OBSTACLE_DEFS[type] || MM.OBSTACLE_DEFS.barrier;
      this.type = type;
      this.def = def;
      this.kind = def.kind;
      this.s = s;
      this.offset = offset;
      this.halfW = def.halfW;
      this.halfS = def.halfS;
      this.damage = def.damage;
      this.solid = !!def.solid;
      this.destructible = !!def.destructible;
      this.isOil = !!def.oil;
      this.isGroundHazard = !!def.groundHazard;
      this.isSteam = !!def.steam;
      this.dead = false;
      this.speed = def.moving ? (opts.speed || def.baseSpeed) : 0;
      this.cruiseSpeed = this.speed;
      this.activeMoving = !def.moving;
      this.mergeTimer = (opts.phase !== undefined ? opts.phase : 0) % 0.25;
      this.vOffset = opts.vOffset || 0;
      this.baseOffset = offset;
      this.variant = opts.variant || 0;
      this.themeId = opts.themeId || 'city';
      this.seedPhase = opts.phase !== undefined ? opts.phase : Math.random() * 6.28;
      this.time = this.seedPhase;

      // Steam vent timing
      this.period = 3.4;
      this.steamPhase = opts.phase !== undefined ? opts.phase : Math.random() * 3.4;

      // Dropped oil / temporary hazard support
      this.ttl = opts.ttl !== undefined ? opts.ttl : Infinity;
      this.ownerId = opts.ownerId !== undefined ? opts.ownerId : null;
      this.consumeOnHit = !!opts.consumeOnHit;
      this.graceTimer = opts.graceTimer || 0; // owner grace period

      // Near-miss tracking (per racer id)
      this.nearMissed = {};
      // Overtaken flag for scoring
      this.bumpFlash = 0;
    }

    /** Returns true when steam is actively erupting, -1..1 scale for warning. */
    getSteamState() {
      const p = MM.wrap(this.time, this.period);
      // 0..0.7 warning, 0.7..1.8 active jet, rest idle
      if (p < 0.7) return p / 0.7; // 0..1 warning level
      if (p < 1.85) return 2; // active
      return 0;
    }

    update(dt, track) {
      if (this.dead) return;
      this.time += dt;
      if (this.ttl !== Infinity) {
        this.ttl -= dt;
        if (this.ttl <= 0) {
          this.dead = true;
          return;
        }
      }
      if (this.graceTimer > 0) this.graceTimer -= dt;
      if (this.bumpFlash > 0) this.bumpFlash -= dt;

      if (this.def.moving) {
        const minS = track._minRacerS !== undefined ? track._minRacerS : 0;
        if (!this.activeMoving && track._trafficGo !== false && this.s - minS < 1650) {
          this.activeMoving = true;
        }
        if (this.mergeTimer > 0) this.mergeTimer -= dt;

        // Traffic keeps rolling at a steady, predictable pace (never brakes to a
        // dead stop on the road, which would create phantom rear-end pileups).
        let desired = this.activeMoving ? this.cruiseSpeed : 0;
        if (this.activeMoving) {
          const obsList = track.obstacles;
          for (let i = 0; i < obsList.length; i++) {
            const other = obsList[i];
            if (other === this || other.dead || !other.def.moving || !other.solid) continue;
            const ds = other.s - this.s;
            if (ds <= 0 || ds > 135) continue;
            if (Math.abs(other.offset - this.offset) >= this.halfW + other.halfW) continue;
            // Gentle speed matching with the vehicle ahead, floored well above 0.
            desired = Math.min(desired, Math.max(this.cruiseSpeed * 0.78, other.speed));
          }
        }
        if (this.speed < desired) this.speed = Math.min(desired, this.speed + 220 * dt);
        else this.speed = Math.max(desired, this.speed - 300 * dt);
        this.s += this.speed * dt;

        // Gentle lane drift toward target offset (always a lane center)
        if (this.targetOffset !== undefined) {
          const diff = this.targetOffset - this.offset;
          if (Math.abs(diff) < 2) {
            this.offset = this.targetOffset;
            this.targetOffset = undefined;
          } else {
            this.offset += Math.sign(diff) * Math.min(Math.abs(diff), 125 * dt);
          }
        } else {
          // Hold exact nearest lane center (never straddle two lanes).
          let bestLane = track.laneCenter(0);
          let bestDist = Infinity;
          for (let l = 0; l < 4; l++) {
            const lc = track.laneCenter(l);
            const d = Math.abs(lc - this.offset);
            if (d < bestDist) { bestDist = d; bestLane = lc; }
          }
          if (bestDist > 0.3) {
            this.offset += Math.sign(bestLane - this.offset) * Math.min(bestDist, 150 * dt);
          } else {
            this.offset = bestLane;
          }
        }

        // Keep traffic on the asphalt within its lane envelope
        const lim = track.roadHalfWidth - this.halfW - 6;
        if (this.offset < -lim) this.offset = -lim;
        if (this.offset > lim) this.offset = lim;
      }

      if (this.type === 'tumbleweed') {
        this.offset += this.vOffset * dt;
        const lim = track.roadHalfWidth + 30;
        if (Math.abs(this.offset) > lim) {
          this.offset = Math.sign(this.offset) * lim;
          this.vOffset = -this.vOffset;
        }
        // Tumbleweed drifts backward relative to fast riders only via road frame; keep s fixed.
      }
    }

    draw(ctx, sx, sy, time, isDetail) {
      if (this.dead) return;

      if (this.isOil) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = 'rgba(10,12,20,0.88)';
        ctx.beginPath();
        ctx.ellipse(0, 0, this.halfW, this.halfS, 0.1, 0, MM.TAU);
        ctx.ellipse(-18, 6, 14, 11, 0.4, 0, MM.TAU);
        ctx.ellipse(22, -7, 13, 10, -0.3, 0, MM.TAU);
        ctx.fill();
        // Iridescent sheen
        ctx.strokeStyle = 'rgba(120,140,255,0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-3, -3, this.halfW * 0.68, this.halfS * 0.58, 0.1, Math.PI * 1.05, Math.PI * 1.7);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.ellipse(-12, -9, 9, 3, -0.3, 0, MM.TAU);
        ctx.fill();
        if (this.ttl !== Infinity && this.ttl < 4) {
          ctx.globalAlpha = MM.clamp(this.ttl / 4, 0.2, 1);
        }
        ctx.restore();
        return;
      }

      if (this.isGroundHazard) {
        // Sand drift patch
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = 'rgba(222, 178, 98, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, this.halfW, this.halfS, 0.06, 0, MM.TAU);
        ctx.ellipse(-26, 8, 26, 20, 0, 0, MM.TAU);
        ctx.ellipse(28, -6, 24, 18, 0, 0, MM.TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(245, 214, 148, 0.7)';
        ctx.beginPath();
        ctx.ellipse(-8, -6, this.halfW * 0.55, this.halfS * 0.45, -0.1, 0, MM.TAU);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (this.isSteam) {
        const st = this.getSteamState();
        // Draw grate
        const sprite = getObstacleSprite(this.type, 0, this.themeId);
        ctx.drawImage(sprite, sx - sprite.width / 2, sy - sprite.height / 2);
        if (st > 0 && st !== 2) {
          // Warning ring growing
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 220, 60, ' + (0.35 + st * 0.5) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, sy, 20 + st * 24, 0, MM.TAU);
          ctx.stroke();
          ctx.restore();
        } else if (st === 2) {
          // Steam jet cloud
          ctx.save();
          for (let i = 0; i < 6; i++) {
            const a = time * 4 + i * 1.1;
            const r = 10 + ((time * 40 + i * 13) % 34);
            ctx.fillStyle = 'rgba(235,245,255,' + (0.45 - r / 100) + ')';
            ctx.beginPath();
            ctx.arc(sx + Math.cos(a) * r * 0.55, sy + Math.sin(a) * r * 0.55, 18 - r * 0.2, 0, MM.TAU);
            ctx.fill();
          }
          ctx.restore();
        }
        return;
      }

      const sprite = getObstacleSprite(this.type, this.variant, this.themeId);
      ctx.save();
      ctx.translate(sx, sy);
      if (this.type === 'tumbleweed') {
        ctx.rotate(this.time * (this.vOffset >= 0 ? 5 : -5));
      }
      if (this.bumpFlash > 0) {
        ctx.translate(Math.sin(this.time * 60) * 3, 0);
      }
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
      ctx.restore();
    }
  }

  MM.Obstacle = Obstacle;
  MM.getObstacleSprite = getObstacleSprite;
})();

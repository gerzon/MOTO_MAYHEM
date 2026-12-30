/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - powerups.js
 * Collectible track power-ups, inventory slot rules and world rendering.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  MM.POWERUP_TYPES = {
    nitro: {
      id: 'nitro',
      name: 'NITRO BOOST',
      short: 'NITRO',
      color: '#00d9ff',
      description: 'Instant turbo kick plus +60% nitro meter.'
    },
    shield: {
      id: 'shield',
      name: 'SHIELD',
      short: 'SHIELD',
      color: '#38bdf8',
      description: '6 seconds of total damage protection.'
    },
    rocket: {
      id: 'rocket',
      name: 'ROCKET',
      short: 'ROCKET',
      color: '#ff2e4c',
      description: 'Homing missile: damages & slows a rival.'
    },
    oilTrap: {
      id: 'oilTrap',
      name: 'OIL TRAP',
      short: 'OIL TRAP',
      color: '#fbbf24',
      description: 'Drops a slick behind you that spins out rivals.'
    }
  };

  class Pickup {
    constructor(type, s, offset) {
      this.type = type;
      this.s = s;
      this.offset = offset;
      this.phase = Math.random() * MM.TAU;
      this.collected = false;
      this.respawnTimer = 0;
      this.dead = false;
    }

    update(dt) {
      this.phase += dt * 3.2;
      if (this.collected) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          this.collected = false;
        }
      }
    }

    draw(ctx, sx, sy, time) {
      if (this.collected || this.dead) return;
      const info = MM.POWERUP_TYPES[this.type];
      if (!info) return;
      const bob = Math.sin(this.phase) * 4;
      const pulse = 1 + Math.sin(this.phase * 1.4) * 0.08;

      ctx.save();
      ctx.translate(sx, sy + bob);

      // Ground glow shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(0, 22 - bob, 22, 8, 0, 0, MM.TAU);
      ctx.fill();

      // Outer pulsing energy ring
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(10, 15, 30, 0.82)';
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = time * 1.5 + (i * Math.PI) / 3;
        const px = Math.cos(a) * 25;
        const py = Math.sin(a) * 25;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Soft glow halo
      ctx.globalAlpha = 0.25 + 0.12 * Math.sin(this.phase * 2);
      ctx.fillStyle = info.color;
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, MM.TAU); ctx.fill();
      ctx.globalAlpha = 1;

      // Icon
      ctx.drawImage(MM.Art.getItemIcon(this.type), -20, -20, 40, 40);
      ctx.restore();
      ctx.restore();
    }
  }

  class PowerUpManager {
    constructor() {
      this.pickups = [];
      this.chunkRefs = new Map();
      this.respawnDuration = 14;
    }

    reset() {
      this.pickups.length = 0;
      this.chunkRefs.clear();
    }

    syncChunks(game) {
      const track = game.track;
      const chunkSize = track.chunkSize;
      let minS = Infinity;
      let maxS = -Infinity;
      const racers = game.racers;
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.eliminated) continue;
        if (r.s < minS) minS = r.s;
        if (r.s > maxS) maxS = r.s;
      }
      if (!isFinite(minS)) {
        minS = game.camS - 200;
        maxS = game.camS + 400;
      }
      const startChunk = Math.floor((minS - 500) / chunkSize);
      const endChunk = Math.floor((maxS + 2200) / chunkSize);

      for (let c = startChunk; c <= endChunk; c++) {
        if (this.chunkRefs.has(c)) continue;
        const layout = track.getChunkLayout(MM.wrap(c, track.chunksPerLap));
        const baseS = c * chunkSize;
        const refs = [];
        for (let i = 0; i < layout.pickups.length; i++) {
          const d = layout.pickups[i];
          const p = new Pickup(d.type, baseS + d.sLocal, d.offset);
          this.pickups.push(p);
          refs.push(p);
        }
        this.chunkRefs.set(c, refs);
      }

      for (const [c, refs] of this.chunkRefs.entries()) {
        if (c < startChunk || c > endChunk) {
          for (let i = 0; i < refs.length; i++) refs[i].dead = true;
          this.chunkRefs.delete(c);
        }
      }

      const arr = this.pickups;
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        if (!arr[i].dead) arr[w++] = arr[i];
      }
      arr.length = w;
    }

    update(dt, game) {
      this.syncChunks(game);

      const racers = game.racers;
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        p.update(dt);
        if (p.collected) continue;

        // Check pickup by any racer with an empty item slot.
        for (let j = 0; j < racers.length; j++) {
          const r = racers[j];
          if (r.eliminated || r.heldItem !== null || r.finished) continue;
          if (Math.abs(p.s - r.s) < 38 && Math.abs(p.offset - r.offset) < 34) {
            this.collect(r, p, game);
            break;
          }
        }
      }
    }

    collect(racer, pickup, game) {
      pickup.collected = true;
      pickup.respawnTimer = this.respawnDuration;
      racer.heldItem = pickup.type;
      racer.powerupsCollected += 1;

      game.spawnBurst(
        game.track.worldToScreenX(pickup.s, pickup.offset, game.camX),
        game.track.sToScreenY(pickup.s, game.camS, game.anchorY),
        MM.POWERUP_TYPES[pickup.type].color,
        14,
        'spark'
      );

      if (racer.isPlayer) {
        racer.scoreParts.powerups += 50;
        game.addFloatingText(racer, MM.POWERUP_TYPES[pickup.type].short + ' READY', MM.POWERUP_TYPES[pickup.type].color);
        game.audio.play('pickup');
      }
    }

    draw(ctx, game) {
      const track = game.track;
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        const sy = track.sToScreenY(p.s, game.camS, game.anchorY);
        if (sy < -50 || sy > MM.H + 50) continue;
        const sx = track.worldToScreenX(p.s, p.offset, game.camX);
        p.draw(ctx, sx, sy, game.time);
      }
    }
  }

  MM.Pickup = Pickup;
  MM.PowerUpManager = PowerUpManager;
})();

/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - track.js
 * Circuit geometry, deterministic chunk layouts, scenery and track rendering.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  const CHUNK_SIZE = 500;
  const SCENERY_SEG = 250;

  MM.TRACKS = [
    {
      id: 'city',
      name: 'CITY CIRCUIT',
      tagline: 'Neon downtown straights & construction chaos',
      description: 'Race beneath glowing billboards through a downtown loop packed with moving traffic, concrete barriers and roadworks. Fast sweepers reward brave overtakes.',
      difficultyLabel: 'INTERMEDIATE',
      difficultyColor: '#38bdf8',
      length: 12000,
      roadHalfWidth: 190,
      shoulderWidth: 44,
      chunkSize: CHUNK_SIZE,
      seed: 104729,
      hazards: ['Traffic', 'Construction', 'Barriers'],
      curves: [
        { k: 1, a: 290, p: 0.0 },
        { k: 2, a: 175, p: 0.9 },
        { k: 3, a: 95, p: 2.1 }
      ],
      theme: {
        groundBase: '#232838',
        road: '#383e4f',
        roadDark: '#303647',
        shoulder: '#6b7280',
        curbA: '#ef4444',
        curbB: '#f8fafc',
        lane: 'rgba(248,250,252,0.78)',
        accent: '#00f0ff'
      }
    },
    {
      id: 'desert',
      name: 'DESERT RUN',
      tagline: 'Sun-scorched mesas, sand drifts & rolling hazards',
      description: 'Blast across an open desert highway bordered by red-rock mesas and saguaro cacti. Deep sand drifts sap your speed, boulders punish wide lines and tumbleweeds roll across the lanes.',
      difficultyLabel: 'CHALLENGING',
      difficultyColor: '#f59e0b',
      length: 12500,
      roadHalfWidth: 195,
      shoulderWidth: 52,
      chunkSize: CHUNK_SIZE,
      seed: 224737,
      hazards: ['Sand Drifts', 'Boulders', 'Tumbleweeds'],
      curves: [
        { k: 1, a: 330, p: 0.5 },
        { k: 2, a: 195, p: 2.2 },
        { k: 3, a: 70, p: 1.1 }
      ],
      theme: {
        groundBase: '#d59b52',
        road: '#66594e',
        roadDark: '#5a4f45',
        shoulder: '#b8813e',
        curbA: '#f59e0b',
        curbB: '#fff7ed',
        lane: 'rgba(255,248,220,0.78)',
        accent: '#ff6a00'
      }
    },
    {
      id: 'industrial',
      name: 'INDUSTRIAL ZONE',
      tagline: 'Factory S-bends, oil slicks & steam vents',
      description: 'Thread a technical industrial park between smoking stacks, fuel tanks and freight trucks. Black gold oil slicks spin careless riders around and pressurized steam vents erupt on a timer.',
      difficultyLabel: 'EXPERT',
      difficultyColor: '#ef4444',
      length: 12000,
      roadHalfWidth: 184,
      shoulderWidth: 42,
      chunkSize: CHUNK_SIZE,
      seed: 350377,
      hazards: ['Oil Spills', 'Steam Vents', 'Barrels & Trucks'],
      curves: [
        { k: 1, a: 240, p: 0.3 },
        { k: 2, a: 215, p: 1.4 },
        { k: 3, a: 135, p: 2.7 }
      ],
      theme: {
        groundBase: '#262b36',
        road: '#2f343f',
        roadDark: '#282c37',
        shoulder: '#4b5563',
        curbA: '#facc15',
        curbB: '#1e293b',
        lane: 'rgba(250,204,21,0.75)',
        accent: '#facc15'
      }
    }
  ];

  MM.getTrackDef = function (id) {
    for (let i = 0; i < MM.TRACKS.length; i++) {
      if (MM.TRACKS[i].id === id) return MM.TRACKS[i];
    }
    return MM.TRACKS[0];
  };

  const patternCache = {};

  function buildGroundPattern(theme, themeId) {
    if (patternCache[themeId]) return patternCache[themeId];
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = theme.groundBase;
    ctx.fillRect(0, 0, 256, 256);

    const rnd = MM.rng(themeId === 'desert' ? 901 : themeId === 'city' ? 502 : 707);
    if (themeId === 'city') {
      // Concrete sidewalk blocks + asphalt speckles
      ctx.strokeStyle = 'rgba(10,14,24,0.35)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= 256; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let i = 0; i < 160; i++) {
        ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
      }
    } else if (themeId === 'desert') {
      // Wind-blown sand ripples & pebbles
      ctx.strokeStyle = 'rgba(160,102,40,0.24)';
      ctx.lineWidth = 3;
      for (let y = 8; y < 256; y += 22) {
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const yy = y + Math.sin((x / 256) * Math.PI * 4 + y) * 4;
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(110,66,22,0.35)';
      for (let i = 0; i < 70; i++) {
        const s = 1 + rnd() * 2.5;
        ctx.beginPath(); ctx.arc(rnd() * 256, rnd() * 256, s, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // Cracked industrial concrete + grime stains
      ctx.strokeStyle = 'rgba(10,14,22,0.45)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= 256; x += 128) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 128) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(15,20,30,0.35)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 8; i++) {
        let x = rnd() * 256, y = rnd() * 256;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let j = 0; j < 4; j++) {
          x += (rnd() - 0.5) * 34; y += (rnd() - 0.3) * 28;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    patternCache[themeId] = c;
    return c;
  }

  class Track {
    constructor(trackId) {
      this.def = MM.getTrackDef(trackId);
      this.id = this.def.id;
      this.themeId = this.def.id;
      this.theme = this.def.theme;
      this.L = this.def.length;
      this.roadHalfWidth = this.def.roadHalfWidth;
      this.shoulderWidth = this.def.shoulderWidth;
      this.chunkSize = CHUNK_SIZE;
      this.chunksPerLap = Math.round(this.L / CHUNK_SIZE);
      this.segsPerLap = Math.round(this.L / SCENERY_SEG);
      this.chunkLayoutCache = new Map();
      this.activeChunks = new Map(); // globalChunkIndex -> { obstacles: [], pickups: [] }
      this.obstacles = [];
      this.pattern = null;
    }

    /** Road centerline X for any unwrapped distance s (periodic with period L). */
    centerX(s) {
      const cs = this.def.curves;
      let x = 0;
      for (let i = 0; i < cs.length; i++) {
        const w = (MM.TAU * cs[i].k) / this.L;
        x += cs[i].a * Math.sin(w * s + cs[i].p);
      }
      return x;
    }

    /** d(centerX)/ds — horizontal slope of road. */
    slope(s) {
      const cs = this.def.curves;
      let d = 0;
      for (let i = 0; i < cs.length; i++) {
        const w = (MM.TAU * cs[i].k) / this.L;
        d += cs[i].a * w * Math.cos(w * s + cs[i].p);
      }
      return d;
    }

    laneCenter(laneIndex) {
      const laneW = (this.roadHalfWidth * 2) / 4;
      return -this.roadHalfWidth + laneW * (laneIndex + 0.5);
    }

    resetObstacles() {
      this.activeChunks.clear();
      this.obstacles.length = 0;
    }

    /**
     * Generates deterministic layout for a local chunk (0..chunksPerLap-1).
     * Guaranteed: static obstacles in a 90px s-band never block more than 2 lanes.
     */
    getChunkLayout(localChunk) {
      localChunk = MM.wrap(localChunk, this.chunksPerLap);
      if (this.chunkLayoutCache.has(localChunk)) {
        return this.chunkLayoutCache.get(localChunk);
      }

      const rnd = MM.rng(MM.hash(this.def.seed, localChunk, 31337));
      const obstacles = [];
      const pickups = [];
      const laneOff = (l) => this.laneCenter(l);
      const pickLanes = (count) => {
        const arr = [0, 1, 2, 3];
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr.slice(0, count);
      };
      // laneIdx MUST be a lane index 0..3; use addObsAt for explicit pixel offsets.
      const addObs = (type, sLocal, laneIdx, opts) => {
        const jitter = opts && opts.jitter ? (rnd() - 0.5) * opts.jitter : 0;
        obstacles.push({
          type: type,
          sLocal: sLocal,
          offset: laneOff(laneIdx) + jitter,
          opts: opts || {}
        });
      };
      const addObsAt = (type, sLocal, offsetPx, opts) => {
        obstacles.push({
          type: type,
          sLocal: sLocal,
          offset: offsetPx,
          opts: opts || {}
        });
      };

      const themes = this.themeId;
      // Chunks 0 and chunksPerLap-1 are clean start/finish run-ups with item rows.
      if (localChunk === 0 || localChunk === this.chunksPerLap - 1) {
        pickups.push({ sLocal: 250, offset: laneOff(1), type: 'nitro' });
        pickups.push({ sLocal: 250, offset: laneOff(2), type: rnd() < 0.5 ? 'shield' : 'rocket' });
        if (localChunk === this.chunksPerLap - 1) {
          pickups.push({ sLocal: 390, offset: laneOff(0), type: 'nitro' });
          pickups.push({ sLocal: 390, offset: laneOff(3), type: randomPickupType(rnd) });
        }
        this.chunkLayoutCache.set(localChunk, { obstacles, pickups });
        return { obstacles, pickups };
      }

      const roll = rnd();
      let pattern;
      if (themes === 'city') {
        if (roll < 0.28) pattern = 'traffic';
        else if (roll < 0.52) pattern = 'construction';
        else if (roll < 0.72) pattern = 'barriers';
        else if (roll < 0.88) pattern = 'debris';
        else pattern = 'sprint';
      } else if (themes === 'desert') {
        if (roll < 0.28) pattern = 'sand';
        else if (roll < 0.5) pattern = 'rocks';
        else if (roll < 0.68) pattern = 'tumbleweed';
        else if (roll < 0.85) pattern = 'debris';
        else pattern = 'sprint';
      } else {
        if (roll < 0.3) pattern = 'oil';
        else if (roll < 0.52) pattern = 'steam';
        else if (roll < 0.72) pattern = 'barriers';
        else if (roll < 0.88) pattern = 'industrialTraffic';
        else pattern = 'sprint';
      }

      if (pattern === 'traffic') {
        const lanes1 = pickLanes(2);
        addObs('trafficCar', 120, lanes1[0], { phase: rnd() * 3, variant: Math.floor(rnd() * 6) });
        addObs('trafficCar', 145, lanes1[1], { phase: rnd() * 3, variant: Math.floor(rnd() * 6) });
        const lanes2 = pickLanes(2);
        addObs('trafficTruck', 370, lanes2[0], { variant: Math.floor(rnd() * 2) });
        if (rnd() < 0.5) addObs('trafficCar', 395, lanes2[1], { variant: Math.floor(rnd() * 6) });
        // Cone pair near shoulder
        addObs('cone', 250, rnd() < 0.5 ? 0 : 3, { jitter: 20 });
        pickups.push({ sLocal: 250, offset: laneOff(lanes1.includes(1) ? 3 : 1), type: randomPickupType(rnd) });
      } else if (pattern === 'construction') {
        // Construction zone: barriers/cones occupying 2 lanes on left or right half.
        const leftSide = rnd() < 0.5;
        const baseLane = leftSide ? 0 : 2;
        addObs('barrier', 120, baseLane, {});
        addObs('barrier', 120, baseLane + 1, {});
        for (let i = 0; i < 4; i++) {
          addObs('cone', 190 + i * 50, baseLane === 0 ? 0 : 3, { jitter: 8 });
        }
        addObs('barrier', 400, baseLane, {});
        addObs('debris', 410, baseLane + 1, { variant: 1, jitter: 10 });
        // Pickup tempting you down the open lanes
        pickups.push({ sLocal: 260, offset: laneOff(leftSide ? 3 : 0), type: randomPickupType(rnd) });
        pickups.push({ sLocal: 290, offset: laneOff(leftSide ? 2 : 1), type: randomPickupType(rnd) });
      } else if (pattern === 'barriers') {
        const l1 = pickLanes(2);
        addObs('barrier', 150, l1[0], {});
        addObs('barrier', 150, l1[1], {});
        const l2 = pickLanes(2);
        addObs('barrier', 370, l2[0], {});
        if (rnd() < 0.65) addObs(themes === 'desert' ? 'rock' : 'debris', 380, l2[1], { variant: 0 });
        pickups.push({ sLocal: 255, offset: laneOff(l1[0] < 2 ? 2 : 1), type: randomPickupType(rnd) });
      } else if (pattern === 'debris') {
        const ls = pickLanes(3);
        const kind = themes === 'industrial' ? 'barrel' : 'debris';
        addObs(kind, 130, ls[0], { variant: Math.floor(rnd() * 2), jitter: 14 });
        addObs(kind, 235, ls[1], { variant: Math.floor(rnd() * 2), jitter: 14 });
        addObs('barrel', 330, ls[2], { variant: 1, jitter: 12 });
        addObs('cone', 120, ls[2], { jitter: 10 });
        pickups.push({ sLocal: 195, offset: laneOff(ls[0]), type: randomPickupType(rnd) });
        if (rnd() < 0.5) pickups.push({ sLocal: 420, offset: laneOff(1 + Math.floor(rnd() * 2)), type: randomPickupType(rnd) });
      } else if (pattern === 'sand') {
        addObsAt('sand', 140, laneOff(0) + 20, {});
        addObsAt('sand', 180, laneOff(2), {});
        addObsAt('sand', 380, laneOff(1) - 15, {});
        const rl = pickLanes(1)[0];
        addObs('rock', 300, rl, { jitter: 14 });
        addObs('barrel', 460, rnd() < 0.5 ? 0 : 3, {});
        pickups.push({ sLocal: 260, offset: laneOff(rl === 0 ? 3 : 0), type: randomPickupType(rnd) });
      } else if (pattern === 'rocks') {
        const ls = pickLanes(2);
        addObs('rock', 150, ls[0], { jitter: 18 });
        addObs('rock', 170, ls[1], { jitter: 18 });
        const ls2 = pickLanes(2);
        addObs('rock', 390, ls2[0], {});
        addObs('sand', 370, ls2[1], {});
        pickups.push({ sLocal: 275, offset: laneOff(ls[0] === 0 ? 2 : 1), type: randomPickupType(rnd) });
      } else if (pattern === 'tumbleweed') {
        addObsAt('tumbleweed', 140, -this.roadHalfWidth + 22, { vOffset: 95 + rnd() * 40 });
        addObsAt('tumbleweed', 220, this.roadHalfWidth - 22, { vOffset: -(95 + rnd() * 40) });
        addObs('sand', 350, 1, {});
        addObs('debris', 430, pickLanes(1)[0], { variant: 0, jitter: 10 });
        pickups.push({ sLocal: 280, offset: laneOff(pickLanes(1)[0]), type: randomPickupType(rnd) });
      } else if (pattern === 'oil') {
        const ls = pickLanes(2);
        addObs('oil', 140, ls[0], { jitter: 22 });
        addObs('oil', 195, ls[1], { jitter: 22 });
        const ls2 = pickLanes(2);
        addObs('barrier', 390, ls2[0], {});
        addObs('oil', 380, ls2[1], { jitter: 12 });
        pickups.push({ sLocal: 270, offset: laneOff(ls[0] < 2 ? 3 : 0), type: rnd() < 0.5 ? 'shield' : randomPickupType(rnd) });
      } else if (pattern === 'steam') {
        const ls = pickLanes(3);
        addObs('steam', 140, ls[0], { phase: 0.0 });
        addObs('steam', 220, ls[1], { phase: 1.2 });
        addObs('steam', 300, ls[2], { phase: 2.3 });
        addObs('barrel', 420, pickLanes(1)[0], { variant: 0 });
        pickups.push({ sLocal: 370, offset: laneOff(ls[0] === 1 ? 3 : 1), type: randomPickupType(rnd) });
      } else if (pattern === 'industrialTraffic') {
        const ls = pickLanes(2);
        addObs('trafficTruck', 130, ls[0], { variant: 1 });
        addObs('oil', 160, ls[1], {});
        addObs('trafficCar', 380, ls[1], { variant: 2 });
        addObs('barrel', 400, ls[0], { variant: 1 });
        pickups.push({ sLocal: 270, offset: laneOff(ls[0] === 0 ? 2 : 1), type: randomPickupType(rnd) });
      } else {
        // Sprint breather: shoulder cones only, generous item row
        addObs('cone', 160, 0, { jitter: 10 });
        addObs('cone', 160, 3, { jitter: 10 });
        const types = ['nitro', 'shield', 'rocket', 'oilTrap'];
        pickups.push({ sLocal: 250, offset: laneOff(0), type: types[Math.floor(rnd() * 4)] });
        pickups.push({ sLocal: 250, offset: laneOff(1), type: 'nitro' });
        pickups.push({ sLocal: 250, offset: laneOff(2), type: types[Math.floor(rnd() * 4)] });
        pickups.push({ sLocal: 250, offset: laneOff(3), type: types[Math.floor(rnd() * 4)] });
      }

      const layout = { obstacles, pickups };
      this.chunkLayoutCache.set(localChunk, layout);
      return layout;
    }

    /** Instantiates/despawns obstacle chunks around racers; moving vehicles culled by position. */
    syncObstacleChunks(game) {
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
        minS = game.camS;
        maxS = game.camS + 600;
      }
      this._minRacerS = minS;
      this._maxRacerS = maxS;
      this._trafficGo = game.state !== 'countdown';

      const startChunk = Math.floor((minS - 650) / this.chunkSize);
      const endChunk = Math.floor((maxS + 2300) / this.chunkSize);

      // Instantiate needed chunks (chunk 0..N-1 pre-start chunk indices are clean).
      for (let c = startChunk; c <= endChunk; c++) {
        if (this.activeChunks.has(c)) continue;
        this.activeChunks.set(c, true);
        if (c < 0) continue; // Pre-start tarmac (negative s) never spawns obstacles on the grid.
        const local = MM.wrap(c, this.chunksPerLap);
        const layout = this.getChunkLayout(local);
        const baseS = c * this.chunkSize;
        for (let i = 0; i < layout.obstacles.length; i++) {
          const d = layout.obstacles[i];
          const obs = new MM.Obstacle(d.type, baseS + d.sLocal, d.offset, Object.assign({
            themeId: this.themeId
          }, d.opts));
          this.obstacles.push(obs);
        }
      }

      // Forget chunk keys outside window; obstacles are culled by actual position
      // below so cars that drove ahead never vanish in front of riders.
      for (const c of this.activeChunks.keys()) {
        if (c < startChunk || c > endChunk) this.activeChunks.delete(c);
      }

      // Position-based cull + in-place compaction (no allocation).
      const arr = this.obstacles;
      let w = 0;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        if (o.dead) continue;
        if (o.s < minS - 1250 || o.s > maxS + 2750) continue;
        arr[w++] = o;
      }
      arr.length = w;
    }

    // ---------------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------------
    worldToScreenX(s, offset, camX) {
      return MM.W * 0.5 + (this.centerX(s) + offset - camX);
    }

    sToScreenY(s, camS, anchorY) {
      return anchorY - (s - camS);
    }

    drawGroundAndRoad(ctx, camS, camX, anchorY, time) {
      const t = this.theme;
      const W = MM.W, H = MM.H;

      // 1. Ground pattern
      if (!this.pattern) {
        const pc = buildGroundPattern(t, this.themeId);
        this.pattern = ctx.createPattern(pc, 'repeat');
      }
      ctx.save();
      const offY = MM.wrap(camS, 256);
      const offX = MM.wrap(-camX, 256);
      ctx.translate(offX, offY);
      ctx.fillStyle = this.pattern;
      ctx.fillRect(-offX - 256, -offY - 256, W + 512, H + 512);
      ctx.restore();

      // Visible s range
      const sMin = camS + (anchorY - (H + 90));
      const sMax = camS + (anchorY - -90);

      // 2. Roadside ground apron + asphalt quads
      const step = 24;
      const halfW = this.roadHalfWidth;
      const fullW = halfW + this.shoulderWidth;

      ctx.fillStyle = t.shoulder;
      ctx.beginPath();
      let first = true;
      for (let s = sMin; s <= sMax + step; s += step) {
        const cx = this.worldToScreenX(s, 0, camX);
        const sy = this.sToScreenY(s, camS, anchorY);
        if (first) { ctx.moveTo(cx - fullW, sy); first = false; }
        else ctx.lineTo(cx - fullW, sy);
      }
      for (let s = sMax + step; s >= sMin - step; s -= step) {
        const cx = this.worldToScreenX(s, 0, camX);
        const sy = this.sToScreenY(s, camS, anchorY);
        ctx.lineTo(cx + fullW, sy);
      }
      ctx.closePath();
      ctx.fill();

      // Asphalt
      ctx.fillStyle = t.road;
      ctx.beginPath();
      first = true;
      for (let s = sMin; s <= sMax + step; s += step) {
        const cx = this.worldToScreenX(s, 0, camX);
        const sy = this.sToScreenY(s, camS, anchorY);
        if (first) { ctx.moveTo(cx - halfW, sy); first = false; }
        else ctx.lineTo(cx - halfW, sy);
      }
      for (let s = sMax + step; s >= sMin - step; s -= step) {
        const cx = this.worldToScreenX(s, 0, camX);
        const sy = this.sToScreenY(s, camS, anchorY);
        ctx.lineTo(cx + halfW, sy);
      }
      ctx.closePath();
      ctx.fill();

      // Subtle tire wear strips in lanes
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let lane = 0; lane < 4; lane++) {
        const lOff = this.laneCenter(lane);
        for (const side of [-13, 13]) {
          ctx.beginPath();
          let f = true;
          for (let s = sMin; s <= sMax + step; s += step * 2) {
            const x = this.worldToScreenX(s, lOff + side - 5, camX);
            const sy = this.sToScreenY(s, camS, anchorY);
            if (f) { ctx.moveTo(x, sy); f = false; } else ctx.lineTo(x, sy);
          }
          for (let s = sMax + step * 2; s >= sMin - step; s -= step * 2) {
            const x = this.worldToScreenX(s, lOff + side + 5, camX);
            const sy = this.sToScreenY(s, camS, anchorY);
            ctx.lineTo(x, sy);
          }
          ctx.closePath();
          ctx.fill();
        }
      }

      // 3. Curbs (alternating colored stripes)
      const curbStep = 26;
      const cStart = Math.floor(sMin / curbStep) * curbStep;
      for (let s = cStart; s < sMax; s += curbStep) {
        const sNext = s + curbStep + 0.8;
        const idx = MM.wrap(Math.floor(s / curbStep), 2);
        ctx.fillStyle = idx === 0 ? t.curbA : t.curbB;
        const x0 = this.worldToScreenX(s, 0, camX);
        const y0 = this.sToScreenY(s, camS, anchorY);
        const x1 = this.worldToScreenX(sNext, 0, camX);
        const y1 = this.sToScreenY(sNext, camS, anchorY);
        // Left & right curb quads (width 13px)
        [-halfW, halfW].forEach((edge) => {
          const dir = edge < 0 ? -13 : 13;
          ctx.beginPath();
          ctx.moveTo(x0 + edge, y0);
          ctx.lineTo(x1 + edge, y1);
          ctx.lineTo(x1 + edge + dir, y1);
          ctx.lineTo(x0 + edge + dir, y0);
          ctx.closePath();
          ctx.fill();
        });
      }

      // 4. Lane dashes (accumulated into one path)
      ctx.fillStyle = t.lane;
      ctx.beginPath();
      const dashPeriod = 64, dashLen = 32;
      for (let laneB = 1; laneB <= 3; laneB++) {
        const lOff = -halfW + laneB * (halfW * 0.5);
        const baseDash = Math.floor(sMin / dashPeriod) * dashPeriod;
        for (let s = baseDash; s < sMax; s += dashPeriod) {
          const a0 = s, a1 = s + dashLen;
          const sA = a1 < sMin ? sMin : a0;
          const sB = a1;
          if (sB <= sMin || sA >= sMax || sB <= sA) continue;
          const x0 = this.worldToScreenX(sA, lOff, camX);
          const y0 = this.sToScreenY(sA, camS, anchorY);
          const x1 = this.worldToScreenX(sB, lOff, camX);
          const y1 = this.sToScreenY(sB, camS, anchorY);
          ctx.moveTo(x0 - 2.5, y0);
          ctx.lineTo(x1 - 2.5, y1);
          ctx.lineTo(x1 + 2.5, y1);
          ctx.lineTo(x0 + 2.5, y0);
          ctx.closePath();
        }
      }
      ctx.fill();

      // 5. Outer guardrails (physical boundary visual)
      for (const side of [-1, 1]) {
        const railOff = side * (fullW + 3);
        ctx.strokeStyle = '#1b2233';
        ctx.lineWidth = 7;
        ctx.beginPath();
        for (let s = sMin; s <= sMax; s += 24) {
          const x = this.worldToScreenX(s, railOff, camX);
          const sy = this.sToScreenY(s, camS, anchorY);
          if (s === sMin) ctx.moveTo(x, sy); else ctx.lineTo(x, sy);
        }
        ctx.stroke();
        ctx.strokeStyle = this.themeId === 'industrial' ? '#facc15' : '#cbd5e1';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }

      // 6. Start / Finish checkered line on ground
      const firstLapLine = Math.ceil(sMin / this.L) * this.L;
      for (let lineS = firstLapLine; lineS <= sMax; lineS += this.L) {
        this.drawFinishLine(ctx, lineS, camS, camX, anchorY);
      }

      // 7. Roadside scenery
      this.drawScenery(ctx, camS, camX, anchorY, sMin, sMax, time);
    }

    drawFinishLine(ctx, lineS, camS, camX, anchorY) {
      const halfW = this.roadHalfWidth;
      const squares = 16;
      const sqW = (halfW * 2) / squares;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < squares; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#111827';
          const offA = -halfW + col * sqW;
          const offB = offA + sqW;
          const sA = lineS + row * 17;
          const sB = sA + 17;
          ctx.beginPath();
          ctx.moveTo(this.worldToScreenX(sA, offA, camX), this.sToScreenY(sA, camS, anchorY));
          ctx.lineTo(this.worldToScreenX(sA, offB, camX), this.sToScreenY(sA, camS, anchorY));
          ctx.lineTo(this.worldToScreenX(sB, offB, camX), this.sToScreenY(sB, camS, anchorY));
          ctx.lineTo(this.worldToScreenX(sB, offA, camX), this.sToScreenY(sB, camS, anchorY));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    /** Overhead start/finish gantry drawn above riders. */
    drawOverheadGantries(ctx, camS, camX, anchorY) {
      const sMin = camS + (anchorY - (MM.H + 120));
      const sMax = camS + (anchorY - -120);
      const first = Math.ceil(sMin / this.L) * this.L;
      for (let lineS = first; lineS <= sMax; lineS += this.L) {
        const sy = this.sToScreenY(lineS + 10, camS, anchorY);
        const cx = this.worldToScreenX(lineS, 0, camX);
        const halfSpan = this.roadHalfWidth + this.shoulderWidth + 18;
        ctx.save();
        // Posts
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#0b1020';
        ctx.lineWidth = 3;
        MM.Art.roundRect(ctx, cx - halfSpan - 12, sy - 22, 24, 44, 4); ctx.fill(); ctx.stroke();
        MM.Art.roundRect(ctx, cx + halfSpan - 12, sy - 22, 24, 44, 4); ctx.fill(); ctx.stroke();
        // Banner beam across road (with drop shadow on track)
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.fillRect(cx - halfSpan, sy + 18, halfSpan * 2, 12);
        const grad = ctx.createLinearGradient(0, sy - 18, 0, sy + 18);
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(1, '#0f172a');
        ctx.fillStyle = grad;
        MM.Art.roundRect(ctx, cx - halfSpan, sy - 18, halfSpan * 2, 36, 5);
        ctx.fill(); ctx.stroke();
        // Checker trim
        for (let i = 0; i < 24; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(cx - halfSpan + 6 + i * ((halfSpan * 2 - 12) / 24), sy - 17, (halfSpan * 2 - 12) / 24, 5);
          ctx.fillStyle = i % 2 === 1 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(cx - halfSpan + 6 + i * ((halfSpan * 2 - 12) / 24), sy + 12, (halfSpan * 2 - 12) / 24, 5);
        }
        ctx.fillStyle = this.theme.accent;
        ctx.font = 'italic 900 21px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.strokeText('MOTO MAYHEM', cx, sy + 1);
        ctx.fillText('MOTO MAYHEM', cx, sy + 1);
        ctx.restore();
      }
    }

    drawScenery(ctx, camS, camX, anchorY, sMin, sMax, time) {
      const startK = Math.floor(sMax / SCENERY_SEG);
      const endK = Math.floor(sMin / SCENERY_SEG) - 1;
      const fullW = this.roadHalfWidth + this.shoulderWidth;

      // Draw far to near (high s -> low s)
      for (let k = startK; k >= endK; k--) {
        const localK = MM.wrap(k, this.segsPerLap);
        const sBase = k * SCENERY_SEG + SCENERY_SEG * 0.5;
        const sy = this.sToScreenY(sBase, camS, anchorY);
        const roadCx = this.worldToScreenX(sBase, 0, camX);

        for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
          const side = sideIdx === 0 ? -1 : 1;
          const rnd = MM.rng(MM.hash(this.def.seed + side * 977, localK, 551));
          const dist = fullW + 26 + rnd() * 40;
          const sx = roadCx + side * (dist + 40);
          if (sx < -260 || sx > MM.W + 260) continue;
          drawSceneryObject(ctx, this.themeId, sx, sy, side, rnd, localK, time);
        }
      }
    }

    /** Stylized closed-circuit minimap with racer dots. */
    drawMiniMap(ctx, x, y, w, h, racers) {
      ctx.save();
      ctx.translate(x, y);

      // Map unwrapped lap progress u in [0,1] to a closed deformed oval path.
      const pointFor = (u) => {
        const a = -Math.PI / 2 + MM.wrap(u, 1) * MM.TAU;
        const cs = this.def.curves;
        const rMod = 1 + 0.16 * Math.sin(a * 3 + cs[1].p) + 0.11 * Math.cos(a * 2 + cs[2].p);
        const rx = w * 0.37 * rMod;
        const ry = h * 0.4 * (1 + 0.08 * Math.sin(a * 2));
        return { x: Math.cos(a) * rx, y: Math.sin(a) * ry };
      };

      // Outer glow stroke
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const p = pointFor(i / 64);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(8,12,24,0.85)';
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.strokeStyle = this.theme.accent;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Start/finish tick at top (u=0 -> angle -PI/2)
      const p0 = pointFor(0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p0.x - 7, p0.y - 2, 14, 4);

      // AI dots
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.isPlayer) continue;
        const u = r.s / this.L;
        const p = pointFor(u);
        ctx.fillStyle = r.eliminated ? '#64748b' : r.character.colors.primary;
        ctx.strokeStyle = '#0b1020';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r.eliminated ? 3 : 4.2, 0, MM.TAU);
        ctx.fill(); ctx.stroke();
      }
      // Player dot on top
      const player = racers.find((r) => r.isPlayer);
      if (player && !player.eliminated) {
        const p = pointFor(player.s / this.L);
        ctx.fillStyle = '#ffd400';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, MM.TAU);
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    /** Track selection preview data for drawing mini circuit map statically. */
    drawStaticCircuitMap(ctx, cx, cy, w, h) {
      ctx.save();
      ctx.translate(cx, cy);
      const cs = this.def.curves;
      const pointFor = (u) => {
        const a = -Math.PI / 2 + u * MM.TAU;
        const rMod = 1 + 0.16 * Math.sin(a * 3 + cs[1].p) + 0.11 * Math.cos(a * 2 + cs[2].p);
        const rx = w * 0.37 * rMod;
        const ry = h * 0.4 * (1 + 0.08 * Math.sin(a * 2));
        return { x: Math.cos(a) * rx, y: Math.sin(a) * ry };
      };
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const p = pointFor(i / 60);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.strokeStyle = '#090d1c';
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = this.theme.accent;
      ctx.lineWidth = 5;
      ctx.stroke();
      const p0 = pointFor(0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(p0.x - 5, p0.y - 2, 10, 4);
      ctx.restore();
    }

    /** Animated live scrolling preview used on Track Selection screen. */
    renderShowcase(ctx, w, h, time) {
      ctx.save();
      ctx.scale(w / MM.W, h / MM.H);
      const camS = time * 460 + 1400;
      const anchorY = 470;
      const camX = this.centerX(camS + 120);
      this.drawGroundAndRoad(ctx, camS, camX, anchorY, time);

      // Draw a few demo obstacles scrolling by from chunk layouts
      const cMin = Math.floor((camS - 500) / this.chunkSize);
      const cMax = Math.floor((camS + 900) / this.chunkSize);
      const list = [];
      for (let c = cMin; c <= cMax; c++) {
        const layout = this.getChunkLayout(MM.wrap(c, this.chunksPerLap));
        const baseS = c * this.chunkSize;
        for (let i = 0; i < layout.obstacles.length; i++) {
          const d = layout.obstacles[i];
          if (d.type === 'trafficCar' || d.type === 'trafficTruck') {
            // Simulate forward motion of traffic from spawn point
            const travel = ((time * 210 + c * 37) % 3000);
            list.push({ d: d, s: baseS + d.sLocal + travel * 0.5, synthetic: true });
          } else {
            list.push({ d: d, s: baseS + d.sLocal });
          }
        }
      }
      list.sort((a, b) => b.s - a.s);
      const tmpObs = {};
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const sx = this.worldToScreenX(item.s, item.d.offset, camX);
        const sy = this.sToScreenY(item.s, camS, anchorY);
        if (sy < -90 || sy > MM.H + 90) continue;
        let obs = tmpObs[item.d.type + '_' + (item.d.opts.variant || 0)];
        if (!obs) {
          obs = new MM.Obstacle(item.d.type, item.s, item.d.offset, Object.assign({ themeId: this.themeId }, item.d.opts));
          tmpObs[item.d.type + '_' + (item.d.opts.variant || 0)] = obs;
        }
        obs.s = item.s;
        obs.offset = item.d.offset;
        obs.draw(ctx, sx, sy, time, true);
      }

      // Three demo racers cruising through the preview
      const demoIds = ['rocky', 'blaze', 'ace'];
      for (let i = 0; i < demoIds.length; i++) {
        const s = camS - 90 + i * 115 + Math.sin(time * 1.7 + i * 2) * 30;
        const off = Math.sin(time * 1.3 + i * 1.9) * 90 + (i - 1) * 40;
        const fakeRacer = {
          id: 900 + i,
          character: MM.getCharacter(demoIds[i]),
          isPlayer: i === 0,
          eliminated: false,
          lean: Math.cos(time * 1.3 + i * 1.9) * 0.6,
          visualAngle: Math.cos(time * 1.3 + i * 1.9) * 0.12,
          isBoosting: i === 0 && Math.sin(time * 2) > 0.4,
          speed: 480,
          invulnTimer: 0, shieldTimer: 0, burstTimer: 0, surgeTimer: 0, itemBoostTimer: 0,
          spinTimer: 0, phaseTimer: 0, slowTimer: 0, hitFlashTimer: 0
        };
        MM.Art.drawRacer(ctx, fakeRacer, this.worldToScreenX(s, off, camX), this.sToScreenY(s, camS, anchorY), time);
      }
      this.drawOverheadGantries(ctx, camS, camX, anchorY);
      ctx.restore();
    }
  }

  function randomPickupType(rnd) {
    const r = rnd();
    if (r < 0.34) return 'nitro';
    if (r < 0.58) return 'shield';
    if (r < 0.81) return 'rocket';
    return 'oilTrap';
  }

  // -------------------------------------------------------------------------
  // Roadside scenery objects (original vector art per environment)
  // -------------------------------------------------------------------------
  function drawSceneryObject(ctx, themeId, x, y, side, rnd, segIndex, time) {
    ctx.save();
    ctx.translate(x, y);

    if (themeId === 'city') {
      const kind = rnd();
      if (kind < 0.48) {
        // City building block (drawn inward toward road for pseudo-3D)
        const bw = 120 + rnd() * 95;
        const bh = 120 + rnd() * 95;
        const h = rnd(); // depth extrusion toward screen bottom
        const depth = 26 + rnd() * 34;
        const bx = side < 0 ? -bw - 20 : 20;

        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(bx - 6, 8 + depth, bw + 12, bh + 8);

        // Extruded facade facing road
        ctx.fillStyle = h < 0.5 ? '#39415c' : '#2c3350';
        ctx.fillRect(side < 0 ? bx + bw : bx, 0, 20, bh + depth);

        // Roof
        const roofColors = ['#4b5578', '#5b4b7a', '#3c5275', '#61425f', '#3d4d63'];
        ctx.fillStyle = roofColors[Math.floor(rnd() * roofColors.length)];
        ctx.strokeStyle = '#101524';
        ctx.lineWidth = 3;
        MM.Art.roundRect(ctx, bx, 0, bw, bh, 4);
        ctx.fill(); ctx.stroke();

        // Rooftop AC units & neon trim
        ctx.fillStyle = '#9ca3af';
        ctx.fillRect(bx + 18, 16, 24, 20);
        ctx.fillRect(bx + bw - 46, 18, 26, 22);
        ctx.strokeRect(bx + 18, 16, 24, 20);
        ctx.strokeRect(bx + bw - 46, 18, 26, 22);

        // Skylights / glowing neon sign strips
        ctx.fillStyle = rnd() < 0.5 ? '#00f0ff' : '#ff2a85';
        ctx.fillRect(side < 0 ? bx + bw - 8 : bx + 4, 8, 4, bh - 16);

        // Helipad circle on some roofs
        if (rnd() < 0.3) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(bx + bw / 2, bh / 2, 24, 0, MM.TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.font = 'bold 20px Arial';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('H', bx + bw / 2, bh / 2);
        }
      } else if (kind < 0.7) {
        // Billboard facing road
        const bw = 118, bh = 52;
        const bx = side < 0 ? -bw - 24 : 24;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(bx + 8, 14, bw, bh);
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d1a';
        ctx.lineWidth = 3;
        ctx.fillRect(bx, 0, bw, bh);
        ctx.strokeRect(bx, 0, bw, bh);
        const ads = [
          { bg: '#ff2a85', text: 'NITRO!' },
          { bg: '#00c2ff', text: 'TURBO 88' },
          { bg: '#ffd400', text: 'MOTO GP' },
          { bg: '#7c3aed', text: 'ROAD WAR' }
        ];
        const ad = ads[segIndex % ads.length];
        ctx.fillStyle = ad.bg;
        ctx.fillRect(bx + 5, 5, bw - 10, bh - 10);
        ctx.fillStyle = ad.bg === '#ffd400' ? '#111827' : '#ffffff';
        ctx.font = 'italic 900 19px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ad.text, bx + bw / 2, bh / 2 + 1);
        // Support posts
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx + 20, bh, 8, 16);
        ctx.fillRect(bx + bw - 28, bh, 8, 16);
      } else if (kind < 0.9) {
        // Street tree
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(side * 14, 12, 34, 26, 0, 0, MM.TAU); ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, MM.TAU); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(-6, -6, 22, 0, MM.TAU); ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath(); ctx.arc(-10, -10, 11, 0, MM.TAU); ctx.fill();
      } else {
        // Streetlamp with ground light pool
        const g = ctx.createRadialGradient(side * -25, 0, 5, side * -25, 0, 70);
        g.addColorStop(0, 'rgba(255,240,170,0.22)');
        g.addColorStop(1, 'rgba(255,240,170,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(side * -25, 0, 70, 0, MM.TAU); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(side < 0 ? -4 : 0, -12, 4, 24);
        ctx.fillRect(side < 0 ? -4 : -20, -14, 24, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(side < 0 ? -20 : 2, -10, 12, 5);
      }
    } else if (themeId === 'desert') {
      const kind = rnd();
      if (kind < 0.34) {
        // Red rock mesa / butte
        const mw = 110 + rnd() * 110;
        const mh = 95 + rnd() * 80;
        const bx = side < 0 ? -mw - 10 : 10;
        ctx.fillStyle = 'rgba(80,35,10,0.28)';
        ctx.beginPath();
        ctx.ellipse(bx + mw * 0.55, 22, mw * 0.55, mh * 0.42, 0, 0, MM.TAU);
        ctx.fill();
        ctx.fillStyle = '#b3542a';
        ctx.strokeStyle = '#6b2d14';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx + 8, mh); ctx.lineTo(bx + 24, 20); ctx.lineTo(bx + 48, 4);
        ctx.lineTo(bx + mw - 42, 4); ctx.lineTo(bx + mw - 18, 24); ctx.lineTo(bx + mw - 4, mh);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d97745';
        ctx.beginPath();
        ctx.moveTo(bx + 24, 26); ctx.lineTo(bx + 50, 8); ctx.lineTo(bx + mw - 42, 8); ctx.lineTo(bx + mw - 22, 28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(107,45,20,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bx + 16, mh * 0.62); ctx.lineTo(bx + mw - 12, mh * 0.62); ctx.stroke();
      } else if (kind < 0.64) {
        // Saguaro cactus
        ctx.fillStyle = 'rgba(70,35,10,0.25)';
        ctx.beginPath(); ctx.ellipse(8, 12, 26, 14, 0, 0, MM.TAU); ctx.fill();
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 4;
        ctx.fillStyle = '#22a559';
        MM.Art.roundRect(ctx, -9, -26, 18, 58, 8); ctx.fill(); ctx.stroke();
        // Left arm
        ctx.beginPath();
        ctx.moveTo(-8, 12); ctx.lineTo(-24, 12); ctx.lineTo(-24, -14);
        ctx.lineTo(-12, -14); ctx.lineTo(-12, 2); ctx.lineTo(-8, 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // Right arm
        ctx.beginPath();
        ctx.moveTo(8, 6); ctx.lineTo(24, 6); ctx.lineTo(24, -20);
        ctx.lineTo(13, -20); ctx.lineTo(13, -2); ctx.lineTo(8, -2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(-4, -20, 3, 44);
      } else if (kind < 0.88) {
        // Desert scrub bush
        ctx.fillStyle = '#5e6f2a';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * MM.TAU + rnd();
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 13, Math.sin(a) * 10, 12, 0, MM.TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#84a03b';
        ctx.beginPath(); ctx.arc(-3, -3, 11, 0, MM.TAU); ctx.fill();
      } else {
        // Highway distance sign
        ctx.fillStyle = '#14532d';
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2.5;
        ctx.fillRect(-34, -22, 68, 44);
        ctx.strokeRect(-34, -22, 68, 44);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('CANYON', 0, -5);
        ctx.fillText('12 MI', 0, 11);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-22, 22, 5, 16);
        ctx.fillRect(17, 22, 5, 16);
      }
    } else {
      // Industrial Zone
      const kind = rnd();
      if (kind < 0.32) {
        // Factory hall with smokestack
        const bw = 130 + rnd() * 70;
        const bh = 120 + rnd() * 60;
        const bx = side < 0 ? -bw - 14 : 14;
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(bx + 6, 12, bw, bh);
        ctx.fillStyle = '#4b5563';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3;
        ctx.fillRect(bx, 0, bw, bh);
        ctx.strokeRect(bx, 0, bw, bh);
        // Sawtooth roof
        ctx.fillStyle = '#374151';
        for (let y = 6; y < bh - 24; y += 30) {
          ctx.beginPath();
          ctx.moveTo(bx + 6, y + 26);
          ctx.lineTo(bx + 6, y + 6);
          ctx.lineTo(bx + bw - 6, y + 18);
          ctx.lineTo(bx + bw - 6, y + 26);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(125,211,252,0.5)';
        for (let y = 12; y < bh - 30; y += 30) {
          ctx.fillRect(bx + 14, y, bw - 28, 5);
        }
        // Smokestack beside hall
        const stX = side < 0 ? bx - 16 : bx + bw + 16;
        ctx.fillStyle = '#7c2d12';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(stX, 10, 16, 0, MM.TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(stX, 10, 13, 0, MM.TAU); ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath(); ctx.arc(stX, 10, 8, 0, MM.TAU); ctx.fill();
        // Rising smoke puffs (animated)
        for (let i = 0; i < 3; i++) {
          const ph = MM.wrap(time * 0.9 + i * 0.33 + rnd() * 0.01, 1);
          ctx.fillStyle = 'rgba(200,210,225,' + (0.38 * (1 - ph)) + ')';
          ctx.beginPath();
          ctx.arc(stX + Math.sin(time + i) * 8 * ph, 10 - ph * 65, 10 + ph * 20, 0, MM.TAU);
          ctx.fill();
        }
      } else if (kind < 0.62) {
        // Cylindrical fuel storage tanks
        for (let t = 0; t < 2; t++) {
          const tx = (side < 0 ? -34 : 34) + (t === 0 ? -side * 20 : side * 26);
          const ty = t * 42 - 18;
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath(); ctx.ellipse(tx + 4, ty + 6, 28, 26, 0, 0, MM.TAU); ctx.fill();
          const g = ctx.createRadialGradient(tx - 8, ty - 8, 4, tx, ty, 27);
          g.addColorStop(0, '#e2e8f0');
          g.addColorStop(1, '#64748b');
          ctx.fillStyle = g;
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(tx, ty, 25, 0, MM.TAU); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(tx, ty, 17, 0, MM.TAU); ctx.stroke();
          ctx.fillStyle = '#334155';
          ctx.beginPath(); ctx.arc(tx, ty, 5, 0, MM.TAU); ctx.fill();
        }
      } else if (kind < 0.88) {
        // Stacked shipping containers
        const colors = ['#dc2626', '#2563eb', '#d97706', '#059669'];
        const c1 = colors[segIndex % colors.length];
        const c2 = colors[(segIndex + 2) % colors.length];
        const bx = side < 0 ? -132 : 16;
        ctx.fillStyle = c1;
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.5;
        ctx.fillRect(bx, 0, 116, 48); ctx.strokeRect(bx, 0, 116, 48);
        ctx.fillStyle = c2;
        ctx.fillRect(bx + 10, 46, 110, 44); ctx.strokeRect(bx + 10, 46, 110, 44);
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 2;
        for (let x = 8; x < 108; x += 10) {
          ctx.beginPath(); ctx.moveTo(bx + x, 3); ctx.lineTo(bx + x, 45); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(bx + 10 + x, 49); ctx.lineTo(bx + 10 + x, 87); ctx.stroke();
        }
      } else {
        // Pipeline running alongside track
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(side * 20, -130); ctx.lineTo(side * 20, 130); ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(side * 20, -130); ctx.lineTo(side * 20, 130); ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(side * 20 - 8, -24, 16, 10);
        ctx.fillRect(side * 20 - 8, 24, 16, 10);
      }
    }

    ctx.restore();
  }

  MM.Track = Track;
})();

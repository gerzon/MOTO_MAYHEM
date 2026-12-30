/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - characters.js
 * Character roster, shared math helpers and procedural Canvas artwork.
 * All artwork is original and drawn in code (no external assets).
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  // -----------------------------------------------------------------------
  // Shared math & deterministic random helpers
  // -----------------------------------------------------------------------
  MM.W = 960;
  MM.H = 640;
  MM.TOTAL_LAPS = 3;
  MM.TAU = Math.PI * 2;

  MM.clamp = function (v, min, max) {
    return v < min ? min : v > max ? max : v;
  };
  MM.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };
  MM.wrap = function (v, m) {
    return ((v % m) + m) % m;
  };
  MM.ordinal = function (n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };
  MM.formatTime = function (seconds) {
    const s = Math.max(0, seconds || 0);
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const hundredths = Math.floor((s * 100) % 100);
    return (
      String(mins).padStart(2, '0') + ':' +
      String(secs).padStart(2, '0') + '.' +
      String(hundredths).padStart(2, '0')
    );
  };
  MM.hash = function (a, b, c) {
    let h = 2166136261 >>> 0;
    const vals = [a | 0, b | 0, (c || 0) | 0];
    for (let i = 0; i < 3; i++) {
      h ^= (vals[i] + 0x9e3779b9) | 0;
      h = Math.imul(h, 16777619) >>> 0;
      h ^= h >>> 13;
    }
    return h >>> 0;
  };
  MM.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // -----------------------------------------------------------------------
  // Character roster
  // -----------------------------------------------------------------------
  MM.CHARACTERS = [
    {
      id: 'rocky',
      name: 'ROCKY',
      title: 'The Speedster',
      bio: 'A street-racing prodigy who lives life at full throttle. Rocky builds featherweight superbikes tuned for one thing: leaving the pack eating dust on the straights.',
      stats: { speed: 10, acceleration: 6, handling: 6, durability: 6 },
      ability: {
        id: 'turboBurst',
        name: 'Turbo Burst',
        cooldown: 13,
        description: 'Unleashes a blistering 3.2s overdrive surge (+38% top speed, massive acceleration) that smashes through light debris.'
      },
      passive: 'High top speed on every straightaway.',
      colors: {
        primary: '#e8293c', secondary: '#ffd23f', accent: '#ffffff',
        suit: '#d92236', suitTrim: '#ffd23f', helmet: '#f4f6ff', visor: '#ffc928',
        skin: '#f0b48c', glow: '#ff4757'
      },
      bikeStyle: 'sport',
      decal: 'bolt',
      personality: { style: 'speed', aggression: 0.42, itemFocus: 0.55 }
    },
    {
      id: 'brick',
      name: 'BRICK',
      title: 'The Heavy Rider',
      bio: 'Former demolition derby champion turned road warrior. Built like a brick wall and twice as stubborn, Brick treats traffic and rival riders like bowling pins.',
      stats: { speed: 6, acceleration: 5, handling: 5, durability: 10 },
      ability: {
        id: 'roadSmash',
        name: 'Road Smash',
        cooldown: 12,
        description: 'Slams the asphalt with a devastating shockwave that damages and knocks back nearby rivals and shatters loose debris.'
      },
      passive: 'Heavy frame: wins bumping duels and resists damage.',
      colors: {
        primary: '#f07418', secondary: '#2c313c', accent: '#ffd166',
        suit: '#333945', suitTrim: '#f07418', helmet: '#2b303b', visor: '#ff8c24',
        skin: '#d99b72', glow: '#ff8c1a'
      },
      bikeStyle: 'cruiser',
      decal: 'chevron',
      personality: { style: 'brawler', aggression: 0.85, itemFocus: 0.45 }
    },
    {
      id: 'ace',
      name: 'ACE',
      title: 'The Trickster',
      bio: 'A canyon stunt rider with ice-cold nerves and a bag of dirty tricks. What Ace lacks in armor, he makes up for with razor-sharp reflexes and impossible escapes.',
      stats: { speed: 8, acceleration: 7, handling: 10, durability: 4 },
      ability: {
        id: 'quickDash',
        name: 'Quick Dash',
        cooldown: 6.5,
        description: 'Blink-dashes forward and sideways through traffic and hazards with 0.7s phase invulnerability. Very short cooldown!'
      },
      passive: 'Sharpest steering and tightest cornering in the roster.',
      colors: {
        primary: '#8b3dff', secondary: '#19e3ff', accent: '#f3e8ff',
        suit: '#6c2bd9', suitTrim: '#19e3ff', helmet: '#8b3dff', visor: '#1de9ff',
        skin: '#e8b28e', glow: '#a855f7'
      },
      bikeStyle: 'stunt',
      decal: 'star',
      personality: { style: 'trickster', aggression: 0.5, itemFocus: 0.9 }
    },
    {
      id: 'vex',
      name: 'VEX',
      title: 'The Technician',
      bio: 'An ex-aerospace engineer who built a rolling laboratory. Vex calculates every overtake, repairs his machine on the fly and never wastes a joule of energy.',
      stats: { speed: 7, acceleration: 7, handling: 7, durability: 8 },
      ability: {
        id: 'energyShield',
        name: 'Energy Shield',
        cooldown: 15,
        description: 'Projects a 5.5s hexagonal barrier that absorbs all damage and lets you ram rivals for heavy damage.'
      },
      passive: 'Auto-repair: regenerates health when not taking hits.',
      colors: {
        primary: '#10c9a3', secondary: '#d9e6f2', accent: '#0b3b3a',
        suit: '#167d74', suitTrim: '#5df2d6', helmet: '#d5e5ec', visor: '#22ffd5',
        skin: '#c98d66', glow: '#2dd4bf'
      },
      bikeStyle: 'tech',
      decal: 'circuit',
      personality: { style: 'tech', aggression: 0.38, itemFocus: 0.85 }
    },
    {
      id: 'blaze',
      name: 'BLAZE',
      title: 'The Daredevil',
      bio: 'Stuntman, fire-eater and adrenaline junkie. Blaze launches out of every corner like a lit fuse and never met a risk he did not like.',
      stats: { speed: 7, acceleration: 10, handling: 6, durability: 6 },
      ability: {
        id: 'fireTrail',
        name: 'Fire Trail',
        cooldown: 13,
        description: 'Surges forward and leaves a 5s river of fire behind that burns and slows any pursuer reckless enough to follow.'
      },
      passive: 'Explosive launches and rapid recovery acceleration.',
      colors: {
        primary: '#ff6a00', secondary: '#ffe135', accent: '#fff3d6',
        suit: '#3b2320', suitTrim: '#ff7b00', helmet: '#ff5a1f', visor: '#ffe066',
        skin: '#e5a47d', glow: '#ff9500'
      },
      bikeStyle: 'muscle',
      decal: 'flame',
      personality: { style: 'daredevil', aggression: 0.7, itemFocus: 0.5 }
    },
    {
      id: 'shadow',
      name: 'SHADOW',
      title: 'The All-Rounder',
      bio: 'Nobody knows where Shadow came from—only that he is always near the front. Smooth, silent and ruthlessly consistent on any surface.',
      stats: { speed: 8, acceleration: 8, handling: 8, durability: 7 },
      ability: {
        id: 'nitroSurge',
        name: 'Nitro Surge',
        cooldown: 15,
        description: 'Instantly refills Nitro to 100% and triggers a 4.5s super-nitro surge with violet afterburners and spin immunity.'
      },
      passive: 'No weak stats: fast, nimble and tough in every situation.',
      colors: {
        primary: '#24273b', secondary: '#9d4edd', accent: '#c77dff',
        suit: '#202336', suitTrim: '#b565ff', helmet: '#1b1d2b', visor: '#c77dff',
        skin: '#c99b7b', glow: '#a855f7'
      },
      bikeStyle: 'street',
      decal: 'doubleSlash',
      personality: { style: 'balanced', aggression: 0.58, itemFocus: 0.65 }
    }
  ];

  MM.getCharacter = function (id) {
    for (let i = 0; i < MM.CHARACTERS.length; i++) {
      if (MM.CHARACTERS[i].id === id) return MM.CHARACTERS[i];
    }
    return MM.CHARACTERS[0];
  };

  MM.getCharacterIndex = function (id) {
    for (let i = 0; i < MM.CHARACTERS.length; i++) {
      if (MM.CHARACTERS[i].id === id) return i;
    }
    return 0;
  };

  // -----------------------------------------------------------------------
  // Procedural Canvas Art
  // -----------------------------------------------------------------------
  const Art = (MM.Art = {});

  const bikeChassisCache = {};
  const portraitCache = {};
  const itemIconCache = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function starPath(ctx, cx, cy, spikes, outerR, innerR, rot) {
    let r = rot || 0;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = r + (i * Math.PI) / spikes - Math.PI / 2;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  Art.roundRect = roundRect;
  Art.starPath = starPath;

  Art.drawLightning = function (ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.58, y);
    ctx.lineTo(x + w * 0.12, y + h * 0.56);
    ctx.lineTo(x + w * 0.46, y + h * 0.56);
    ctx.lineTo(x + w * 0.34, y + h);
    ctx.lineTo(x + w * 0.9, y + h * 0.4);
    ctx.lineTo(x + w * 0.56, y + h * 0.4);
    ctx.closePath();
  };

  Art.drawFlame = function (ctx, x, y, w, h, outerColor, innerColor) {
    ctx.save();
    ctx.fillStyle = outerColor || '#ff6a00';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.5);
    ctx.bezierCurveTo(x + w * 0.12, y + h * 0.05, x + w * 0.55, y - h * 0.1, x + w, y + h * 0.05);
    ctx.bezierCurveTo(x + w * 0.82, y + h * 0.32, x + w * 1.05, y + h * 0.55, x + w * 0.82, y + h * 0.85);
    ctx.bezierCurveTo(x + w * 0.45, y + h * 1.08, x + w * 0.1, y + h * 0.95, x, y + h * 0.5);
    ctx.fill();
    if (innerColor !== null) {
      ctx.fillStyle = innerColor || '#ffe135';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.16, y + h * 0.5);
      ctx.bezierCurveTo(x + w * 0.3, y + h * 0.25, x + w * 0.62, y + h * 0.18, x + w * 0.78, y + h * 0.25);
      ctx.bezierCurveTo(x + w * 0.68, y + h * 0.55, x + w * 0.72, y + h * 0.75, x + w * 0.44, y + h * 0.82);
      ctx.bezierCurveTo(x + w * 0.26, y + h * 0.8, x + w * 0.2, y + h * 0.65, x + w * 0.16, y + h * 0.5);
      ctx.fill();
    }
    ctx.restore();
  };

  // Decal painted on fuel tank (coordinates local to bike center, front is -Y).
  function drawTankDecal(ctx, char, scale) {
    const s = scale || 1;
    ctx.save();
    ctx.scale(s, s);
    ctx.fillStyle = char.colors.secondary;
    switch (char.decal) {
      case 'bolt':
        Art.drawLightning(ctx, -8, -14, 16, 26);
        ctx.fill();
        break;
      case 'chevron':
        ctx.strokeStyle = char.colors.secondary;
        ctx.lineWidth = 4;
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.moveTo(-10, -8 + i * 11);
          ctx.lineTo(0, -15 + i * 11);
          ctx.lineTo(10, -8 + i * 11);
          ctx.stroke();
        }
        break;
      case 'star':
        starPath(ctx, 0, -2, 5, 11, 5, 0);
        ctx.fill();
        break;
      case 'circuit':
        ctx.strokeStyle = char.colors.secondary;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-7, -13);
        ctx.lineTo(7, -13);
        ctx.moveTo(-8, -4);
        ctx.lineTo(0, -9);
        ctx.lineTo(8, -4);
        ctx.moveTo(-7, 5);
        ctx.lineTo(7, 5);
        ctx.stroke();
        ctx.fillStyle = char.colors.secondary;
        ctx.beginPath(); ctx.arc(-7, -13, 2.4, 0, MM.TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(7, 5, 2.4, 0, MM.TAU); ctx.fill();
        break;
      case 'flame':
        ctx.save();
        ctx.translate(-11, -14);
        ctx.rotate(Math.PI / 2);
        Art.drawFlame(ctx, 0, -4, 28, 15, char.colors.secondary, '#fff7cc');
        ctx.restore();
        break;
      case 'doubleSlash':
        ctx.fillStyle = char.colors.secondary;
        ctx.save();
        ctx.rotate(0.35);
        ctx.fillRect(-8, -13, 5, 26);
        ctx.fillRect(3, -13, 5, 26);
        ctx.restore();
        break;
    }
    ctx.restore();
  }

  /**
   * Pre-rendered top-down motorcycle chassis (without rider torso so rider can lean).
   * Logical bike dimensions ~44x88 px, drawn centered at (56, 104) in 112x208 canvas.
   */
  Art.getBikeChassis = function (charId) {
    if (bikeChassisCache[charId]) return bikeChassisCache[charId];
    const char = MM.getCharacter(charId);
    const c = makeCanvas(128, 224);
    const ctx = c.getContext('2d');
    ctx.translate(64, 112);

    const style = char.bikeStyle;
    const isCruiser = style === 'cruiser';
    const tireW = isCruiser ? 15 : style === 'stunt' ? 11 : 13;
    const rearW = isCruiser ? 17 : tireW + 1;
    const bodyHalf = isCruiser ? 22 : style === 'tech' ? 20 : 18;

    // Chrome rims behind tires
    ctx.fillStyle = '#0d0f18';
    // Rear tire
    roundRect(ctx, -rearW / 2, 22, rearW, 40, 6);
    ctx.fill();
    ctx.fillStyle = '#2d3345';
    roundRect(ctx, -rearW / 2 + 3, 26, rearW - 6, 32, 4);
    ctx.fill();
    // Front tire
    ctx.fillStyle = '#0d0f18';
    roundRect(ctx, -tireW / 2, -58, tireW, 38, 6);
    ctx.fill();
    ctx.fillStyle = '#3a4157';
    roundRect(ctx, -tireW / 2 + 3, -54, tireW - 6, 30, 4);
    ctx.fill();

    // Exhaust pipes
    ctx.strokeStyle = '#9aa6bd';
    ctx.lineWidth = style === 'muscle' || isCruiser ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bodyHalf - 5, 10);
    ctx.lineTo(bodyHalf + (isCruiser ? 9 : 5), 50);
    ctx.moveTo(-bodyHalf + 5, 12);
    ctx.lineTo(-bodyHalf - (style === 'muscle' ? 7 : 3), 48);
    ctx.stroke();
    ctx.strokeStyle = '#dfe7f5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bodyHalf - 5, 10);
    ctx.lineTo(bodyHalf + (isCruiser ? 9 : 5), 48);
    ctx.stroke();

    // Swingarm & engine block
    ctx.fillStyle = '#3c4356';
    roundRect(ctx, -13, 0, 26, 28, 5);
    ctx.fill();
    ctx.fillStyle = '#7d879e';
    roundRect(ctx, -9, 4, 18, 17, 3);
    ctx.fill();

    // Underglow for Shadow / Ace / Vex
    if (style === 'street' || style === 'tech' || style === 'stunt') {
      ctx.save();
      ctx.shadowColor = char.colors.secondary;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = char.colors.secondary;
      ctx.lineWidth = 2.5;
      roundRect(ctx, -bodyHalf + 1, -34, bodyHalf * 2 - 2, 66, 10);
      ctx.stroke();
      ctx.restore();
    }

    // Main fairing / tank silhouette
    const grad = ctx.createLinearGradient(-bodyHalf, 0, bodyHalf, 0);
    grad.addColorStop(0, char.colors.primary);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(0.52, char.colors.primary);
    grad.addColorStop(1, char.colors.primary);
    // Build richer body base color with side shading
    const bodyGrad = ctx.createLinearGradient(-bodyHalf - 4, 0, bodyHalf + 4, 0);
    bodyGrad.addColorStop(0, shadeColor(char.colors.primary, -35));
    bodyGrad.addColorStop(0.28, char.colors.primary);
    bodyGrad.addColorStop(0.55, shadeColor(char.colors.primary, 28));
    bodyGrad.addColorStop(0.82, char.colors.primary);
    bodyGrad.addColorStop(1, shadeColor(char.colors.primary, -40));

    ctx.beginPath();
    if (style === 'cruiser') {
      ctx.moveTo(-14, -44);
      ctx.lineTo(14, -44);
      ctx.lineTo(20, -24);
      ctx.lineTo(bodyHalf + 2, -4);
      ctx.lineTo(bodyHalf - 2, 32);
      ctx.lineTo(-bodyHalf + 2, 32);
      ctx.lineTo(-bodyHalf - 2, -4);
      ctx.lineTo(-20, -24);
    } else if (style === 'sport' || style === 'muscle') {
      ctx.moveTo(0, -56);
      ctx.quadraticCurveTo(18, -50, 20, -28);
      ctx.lineTo(bodyHalf, 4);
      ctx.lineTo(bodyHalf - 3, 32);
      ctx.lineTo(-(bodyHalf - 3), 32);
      ctx.lineTo(-bodyHalf, 4);
      ctx.lineTo(-20, -28);
      ctx.quadraticCurveTo(-18, -50, 0, -56);
    } else {
      ctx.moveTo(0, -54);
      ctx.lineTo(17, -36);
      ctx.lineTo(bodyHalf, -8);
      ctx.lineTo(bodyHalf - 2, 32);
      ctx.lineTo(-(bodyHalf - 2), 32);
      ctx.lineTo(-bodyHalf, -8);
      ctx.lineTo(-17, -36);
    }
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111524';
    ctx.stroke();

    // Accent racing stripes along fairing nose
    ctx.fillStyle = char.colors.secondary;
    ctx.beginPath();
    ctx.moveTo(-4, -50);
    ctx.lineTo(4, -50);
    ctx.lineTo(6, -24);
    ctx.lineTo(-6, -24);
    ctx.closePath();
    ctx.fill();

    // Headlight lens at nose
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath();
    ctx.ellipse(0, -48, 7, 4, 0, 0, MM.TAU);
    ctx.fill();

    // Fuel tank
    const tankGrad = ctx.createLinearGradient(-16, -18, 16, 14);
    tankGrad.addColorStop(0, shadeColor(char.colors.primary, 22));
    tankGrad.addColorStop(1, shadeColor(char.colors.primary, -28));
    ctx.fillStyle = tankGrad;
    ctx.beginPath();
    ctx.ellipse(0, -4, isCruiser ? 17 : 15, 21, 0, 0, MM.TAU);
    ctx.fill();
    ctx.strokeStyle = '#151929';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawTankDecal(ctx, char, 0.85);

    // Seat
    ctx.fillStyle = '#1b1e2b';
    roundRect(ctx, -11, 12, 22, 26, 7);
    ctx.fill();
    ctx.fillStyle = '#2c3144';
    roundRect(ctx, -8, 15, 16, 18, 5);
    ctx.fill();

    // Tail section + tail light
    ctx.fillStyle = char.colors.primary;
    ctx.beginPath();
    ctx.moveTo(-13, 34);
    ctx.lineTo(13, 34);
    ctx.lineTo(8, 52);
    ctx.lineTo(-8, 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111524';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ff2b3a';
    roundRect(ctx, -7, 47, 14, 5, 2);
    ctx.fill();

    // Saddlebags for cruiser
    if (isCruiser) {
      ctx.fillStyle = '#232734';
      roundRect(ctx, -28, 16, 10, 24, 3);
      ctx.fill();
      roundRect(ctx, 18, 16, 10, 24, 3);
      ctx.fill();
      ctx.strokeStyle = '#f07418';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-26, 20, 6, 8);
      ctx.strokeRect(20, 20, 6, 8);
    }

    // Handlebars
    const barW = isCruiser ? 30 : 24;
    ctx.strokeStyle = '#202636';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-barW, -28);
    ctx.lineTo(barW, -28);
    ctx.stroke();
    ctx.strokeStyle = '#c7d0e2';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-barW + 3, -28);
    ctx.lineTo(barW - 3, -28);
    ctx.stroke();
    // Grips
    ctx.fillStyle = '#111320';
    roundRect(ctx, -barW - 3, -31, 8, 6, 2);
    ctx.fill();
    roundRect(ctx, barW - 5, -31, 8, 6, 2);
    ctx.fill();

    // Front fender highlight
    ctx.fillStyle = char.colors.primary;
    roundRect(ctx, -tireW / 2 - 1, -54, tireW + 2, 12, 4);
    ctx.fill();

    bikeChassisCache[charId] = c;
    return c;
  };

  function shadeColor(hex, percent) {
    const num = parseInt(hex.replace('#', ''), 16);
    let r = (num >> 16) + Math.round((percent / 100) * 255);
    let g = ((num >> 8) & 0x00ff) + Math.round((percent / 100) * 255);
    let b = (num & 0x0000ff) + Math.round((percent / 100) * 255);
    r = MM.clamp(r, 0, 255);
    g = MM.clamp(g, 0, 255);
    b = MM.clamp(b, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  Art.shadeColor = shadeColor;

  /**
   * Draws rider torso, arms and helmet over a chassis at origin (0,0) facing -Y.
   * lean: -1..1 lateral lean; wheelSpin: unused here but available.
   */
  Art.drawRiderOnBike = function (ctx, char, lean, time, hitFlash) {
    const c = char.colors;
    const shiftX = lean * 7.5;
    const barW = char.bikeStyle === 'cruiser' ? 25 : 21;

    ctx.save();
    // Arms reaching handlebars
    ctx.strokeStyle = '#111524';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shiftX - 11, 4);
    ctx.lineTo(-barW + 2, -26);
    ctx.moveTo(shiftX + 11, 4);
    ctx.lineTo(barW - 2, -26);
    ctx.stroke();
    ctx.strokeStyle = c.suit;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(shiftX - 11, 4);
    ctx.lineTo(-barW + 2, -26);
    ctx.moveTo(shiftX + 11, 4);
    ctx.lineTo(barW - 2, -26);
    ctx.stroke();

    // Gloves
    ctx.fillStyle = '#1d2230';
    ctx.beginPath(); ctx.arc(-barW + 2, -26, 4.5, 0, MM.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(barW - 2, -26, 4.5, 0, MM.TAU); ctx.fill();

    // Torso / jacket
    ctx.save();
    ctx.translate(shiftX, 4);
    ctx.rotate(lean * 0.08);
    ctx.fillStyle = c.suit;
    ctx.strokeStyle = '#111524';
    ctx.lineWidth = 2.4;
    roundRect(ctx, -14, -9, 28, 29, 9);
    ctx.fill();
    ctx.stroke();

    // Shoulder armor pads
    ctx.fillStyle = c.suitTrim;
    roundRect(ctx, -16, -8, 8, 11, 4);
    ctx.fill();
    roundRect(ctx, 8, -8, 8, 11, 4);
    ctx.fill();

    // Back racing stripe & hump
    ctx.fillStyle = c.suitTrim;
    ctx.fillRect(-2.5, -4, 5, 20);
    if (char.bikeStyle === 'sport' || char.bikeStyle === 'tech') {
      ctx.fillStyle = shadeColor(c.suit, -25);
      roundRect(ctx, -6, 12, 12, 10, 4);
      ctx.fill();
    }

    // Blaze fluttering scarf
    if (char.id === 'blaze') {
      const wave = Math.sin(time * 18) * 3.5;
      ctx.fillStyle = '#ff3b1f';
      ctx.beginPath();
      ctx.moveTo(-7, 12);
      ctx.quadraticCurveTo(-12 + wave, 24, -8 + wave * 1.6, 38);
      ctx.lineTo(-1 + wave * 1.4, 36);
      ctx.quadraticCurveTo(-3 + wave, 22, 0, 12);
      ctx.fill();
    }

    // Helmet
    ctx.translate(lean * 2.2, -4);
    ctx.fillStyle = c.helmet;
    ctx.strokeStyle = '#0e1220';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.5, 13.5, 0, 0, MM.TAU);
    ctx.fill();
    ctx.stroke();

    // Helmet stripe
    ctx.fillStyle = c.suitTrim;
    ctx.beginPath();
    ctx.moveTo(-2.5, -13);
    ctx.lineTo(2.5, -13);
    ctx.lineTo(2, -1);
    ctx.lineTo(-2, -1);
    ctx.closePath();
    ctx.fill();

    // Visor (front = -Y)
    ctx.fillStyle = c.visor;
    ctx.beginPath();
    ctx.ellipse(0, -7.5, 9.5, 4.8, 0, 0, MM.TAU);
    ctx.fill();
    ctx.strokeStyle = '#121626';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-3, -8.5, 3.2, 1.4, -0.2, 0, MM.TAU);
    ctx.fill();
    ctx.restore();

    if (hitFlash) {
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.ellipse(shiftX * 0.5, 0, 24, 42, 0, 0, MM.TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  /**
   * Full top-down racer drawing used in races.
   */
  Art.drawRacer = function (ctx, racer, sx, sy, time) {
    const char = racer.character;
    if (racer.eliminated) return;

    ctx.save();
    ctx.translate(sx, sy);

    // Ground shadow (unrotated feel)
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 22, 42, 0, 0, MM.TAU);
    ctx.fill();

    // Invulnerability blink (keeps visible enough to track)
    if (racer.invulnTimer > 0 && racer.shieldTimer <= 0 && racer.phaseTimer <= 0) {
      ctx.globalAlpha = 0.55 + 0.4 * Math.abs(Math.sin(time * 24));
    }
    if (racer.phaseTimer > 0) ctx.globalAlpha = 0.55;

    ctx.rotate(racer.visualAngle || 0);

    // Exhaust / nitro flames behind bike (+Y)
    if (racer.isBoosting || racer.burstTimer > 0 || racer.surgeTimer > 0 || racer.itemBoostTimer > 0 || racer.speed > 420) {
      const power = racer.surgeTimer > 0 || racer.burstTimer > 0 || racer.itemBoostTimer > 0 ? 1.45 : racer.isBoosting ? 1.25 : 0.65;
      const flicker = 0.85 + Math.sin(time * 55 + racer.id) * 0.22;
      const len = 34 * power * flicker;
      const outer = racer.surgeTimer > 0 ? '#a855f7' : racer.burstTimer > 0 ? '#ff3d2e' : '#00d9ff';
      const mid = racer.surgeTimer > 0 ? '#f0abfc' : '#ffd23f';
      [-9, 9].forEach((fx) => {
        ctx.fillStyle = outer;
        ctx.beginPath();
        ctx.moveTo(fx - 6, 48);
        ctx.lineTo(fx, 48 + len);
        ctx.lineTo(fx + 6, 48);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = mid;
        ctx.beginPath();
        ctx.moveTo(fx - 3.5, 48);
        ctx.lineTo(fx, 48 + len * 0.65);
        ctx.lineTo(fx + 3.5, 48);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(fx - 1.8, 48);
        ctx.lineTo(fx, 48 + len * 0.35);
        ctx.lineTo(fx + 1.8, 48);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Chassis
    ctx.drawImage(Art.getBikeChassis(char.id), -64, -112, 128, 224);

    // Rider
    Art.drawRiderOnBike(ctx, char, racer.lean || 0, time, racer.hitFlashTimer > 0);

    // Spin-out dizzy stars
    if (racer.spinTimer > 0) {
      ctx.rotate(-(racer.visualAngle || 0));
      for (let i = 0; i < 3; i++) {
        const a = time * 8 + (i * MM.TAU) / 3;
        ctx.fillStyle = '#ffe135';
        starPath(ctx, Math.cos(a) * 30, -34 + Math.sin(a) * 8, 5, 7, 3.2, a);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Slowed by rocket smoke indicator ring
    if (racer.slowTimer > 0 && racer.spinTimer <= 0) {
      ctx.strokeStyle = 'rgba(255,90,60,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 46, 0, 0, MM.TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Energy shield bubble (screen-aligned so text/shape stays crisp)
    if (racer.shieldTimer > 0) {
      ctx.save();
      ctx.translate(sx, sy);
      const pulse = 1 + Math.sin(time * 10) * 0.05;
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = char.id === 'vex' ? '#2dd4bf' : '#38bdf8';
      ctx.fillStyle = char.id === 'vex' ? 'rgba(45,212,191,0.16)' : 'rgba(56,189,248,0.16)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = time * 1.2 + (i * Math.PI) / 3;
        const px = Math.cos(a) * 36;
        const py = Math.sin(a) * 50;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Player marker chevron above bike (subtle, helps find yourself in pack)
    if (racer.isPlayer) {
      ctx.save();
      ctx.translate(sx, sy - 64 - Math.sin(time * 6) * 3);
      ctx.fillStyle = '#ffd400';
      ctx.strokeStyle = '#111320';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-10, -8);
      ctx.lineTo(0, 3);
      ctx.lineTo(10, -8);
      ctx.lineTo(10, -1);
      ctx.lineTo(0, 10);
      ctx.lineTo(-10, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  // -----------------------------------------------------------------------
  // Character Portraits (cartoon busts)
  // -----------------------------------------------------------------------
  Art.getPortrait = function (charId) {
    if (portraitCache[charId]) return portraitCache[charId];
    const char = MM.getCharacter(charId);
    const S = 240;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    drawPortraitInternal(ctx, char, 0, 0, S);
    portraitCache[charId] = c;
    return c;
  };

  function drawPortraitInternal(ctx, char, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 240, size / 240);

    // Background badge circle + diagonal speed rays
    const bg = ctx.createRadialGradient(120, 110, 10, 120, 120, 120);
    bg.addColorStop(0, shadeColor(char.colors.primary, 18));
    bg.addColorStop(1, '#0d1226');
    ctx.fillStyle = bg;
    roundRect(ctx, 4, 4, 232, 232, 26);
    ctx.fill();

    ctx.save();
    roundRect(ctx, 4, 4, 232, 232, 26);
    ctx.clip();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = char.colors.secondary;
    for (let i = -2; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(120, 110);
      ctx.lineTo(i * 38 - 80, 240);
      ctx.lineTo(i * 38 - 42, 240);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    const outline = '#101324';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Shoulders / jacket
    ctx.fillStyle = char.colors.suit;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (char.id === 'brick') {
      ctx.moveTo(12, 242);
      ctx.quadraticCurveTo(14, 168, 70, 156);
      ctx.lineTo(170, 156);
      ctx.quadraticCurveTo(226, 168, 228, 242);
    } else {
      ctx.moveTo(30, 242);
      ctx.quadraticCurveTo(34, 178, 82, 164);
      ctx.lineTo(158, 164);
      ctx.quadraticCurveTo(206, 178, 210, 242);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jacket trim & collar
    ctx.fillStyle = char.colors.suitTrim;
    ctx.beginPath();
    ctx.moveTo(70, 166);
    ctx.lineTo(96, 196);
    ctx.lineTo(120, 180);
    ctx.lineTo(144, 196);
    ctx.lineTo(170, 166);
    ctx.lineTo(156, 160);
    ctx.lineTo(120, 168);
    ctx.lineTo(84, 160);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (char.id === 'brick') {
      // Heavy shoulder pads
      ctx.fillStyle = '#1d222c';
      roundRect(ctx, 16, 164, 52, 34, 10); ctx.fill(); ctx.stroke();
      roundRect(ctx, 172, 164, 52, 34, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f07418';
      ctx.fillRect(26, 176, 32, 7);
      ctx.fillRect(182, 176, 32, 7);
    } else if (char.id === 'vex') {
      // Circuit traces on suit
      ctx.strokeStyle = '#5df2d6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(62, 204); ctx.lineTo(86, 204); ctx.lineTo(98, 218); ctx.lineTo(120, 218);
      ctx.moveTo(178, 204); ctx.lineTo(154, 204); ctx.lineTo(142, 218); ctx.lineTo(120, 218);
      ctx.stroke();
      ctx.fillStyle = '#5df2d6';
      ctx.beginPath(); ctx.arc(120, 218, 7, 0, MM.TAU); ctx.fill();
    } else if (char.id === 'ace') {
      ctx.fillStyle = '#19e3ff';
      starPath(ctx, 72, 210, 5, 12, 5, 0);
      ctx.fill();
    } else if (char.id === 'blaze') {
      Art.drawFlame(ctx, 54, 198, 34, 28, '#ff6a00', '#ffe135');
    } else if (char.id === 'rocky') {
      ctx.fillStyle = '#ffd23f';
      Art.drawLightning(ctx, 56, 198, 24, 34);
      ctx.fill();
    } else if (char.id === 'shadow') {
      ctx.fillStyle = '#9d4edd';
      ctx.beginPath();
      ctx.moveTo(58, 204); ctx.lineTo(80, 196); ctx.lineTo(74, 210); ctx.lineTo(54, 218); ctx.closePath();
      ctx.fill();

      // Dark high collar behind helmet for mystery
      ctx.fillStyle = '#141625';
      ctx.beginPath();
      ctx.moveTo(66, 172); ctx.lineTo(58, 124); ctx.lineTo(86, 142); ctx.lineTo(154, 142); ctx.lineTo(182, 124); ctx.lineTo(174, 172);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Neck
    ctx.fillStyle = char.colors.skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4;
    roundRect(ctx, 102, 132, 36, 38, 10);
    ctx.fill();
    ctx.stroke();

    // Head (varies by character)
    const headW = char.id === 'brick' ? 78 : char.id === 'ace' ? 62 : 68;
    const headH = char.id === 'brick' ? 74 : 70;
    ctx.fillStyle = char.colors.skin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.5;
    roundRect(ctx, 120 - headW / 2, 70, headW, headH, char.id === 'brick' ? 18 : 26);
    ctx.fill();
    ctx.stroke();

    // Character-specific face details
    if (char.id === 'brick') {
      // Beard / stubble jaw
      ctx.fillStyle = '#4a3428';
      ctx.beginPath();
      ctx.moveTo(120 - headW / 2 + 2, 108);
      ctx.quadraticCurveTo(120, 128, 120 + headW / 2 - 2, 108);
      ctx.lineTo(120 + headW / 2 - 4, 132);
      ctx.quadraticCurveTo(120, 152, 120 - headW / 2 + 4, 132);
      ctx.closePath();
      ctx.fill();
      // Mouth grin under beard
      ctx.strokeStyle = '#1b1410';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(106, 128); ctx.lineTo(134, 126); ctx.stroke();
      // Thick angry brows
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(94, 98); ctx.lineTo(114, 103); ctx.moveTo(146, 98); ctx.lineTo(126, 103); ctx.stroke();
      drawEyes(ctx, 104, 109, 136, 109, 3.2);
    } else if (char.id === 'vex') {
      // Full tech helmet faceplate
      ctx.fillStyle = '#d5e5ec';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4;
      roundRect(ctx, 82, 58, 76, 86, 30);
      ctx.fill();
      ctx.stroke();
      // Teal helmet side panels
      ctx.fillStyle = '#10c9a3';
      roundRect(ctx, 78, 82, 12, 40, 5); ctx.fill(); ctx.stroke();
      roundRect(ctx, 150, 82, 12, 40, 5); ctx.fill(); ctx.stroke();
      // Glowing holographic visor
      ctx.fillStyle = '#0b2d33';
      roundRect(ctx, 90, 80, 60, 30, 13); ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22ffd5';
      roundRect(ctx, 94, 85, 52, 20, 10); ctx.fill();
      ctx.fillStyle = '#d9fff8';
      ctx.fillRect(99, 89, 18, 4);
      ctx.fillRect(126, 89, 10, 4);
      // Mouth vent & comm antenna
      ctx.fillStyle = '#93a9b8';
      roundRect(ctx, 102, 118, 36, 14, 5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#101324';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(158, 80); ctx.lineTo(168, 44); ctx.stroke();
      ctx.fillStyle = '#22ffd5';
      ctx.beginPath(); ctx.arc(168, 42, 5, 0, MM.TAU); ctx.fill(); ctx.stroke();
    } else {
      // Eyes / brows / expressions for human-faced riders
      if (char.id === 'rocky') {
        // Confident brows + smirk
        ctx.strokeStyle = '#3d1d14';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(95, 99); ctx.lineTo(113, 102); ctx.moveTo(145, 98); ctx.lineTo(127, 101); ctx.stroke();
        drawEyes(ctx, 104, 110, 135, 110, 3.4);
        ctx.strokeStyle = '#3a1c14';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(106, 128); ctx.quadraticCurveTo(122, 136, 137, 125); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(112, 129); ctx.quadraticCurveTo(123, 133, 133, 127); ctx.closePath(); ctx.fill();
      } else if (char.id === 'ace') {
        // Mischievous arched brows & grin
        ctx.strokeStyle = '#241332';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(94, 102); ctx.quadraticCurveTo(104, 94, 114, 101); ctx.moveTo(145, 96); ctx.quadraticCurveTo(134, 94, 126, 101); ctx.stroke();
        drawEyes(ctx, 104, 110, 135, 110, 3.1);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#2b1624';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(103, 126); ctx.quadraticCurveTo(124, 140, 140, 122); ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Cheek band-aid / sticker
        ctx.fillStyle = '#ffd23f';
        ctx.save(); ctx.translate(94, 119); ctx.rotate(-0.4); ctx.fillRect(-7, -3, 14, 6); ctx.restore();
      } else if (char.id === 'blaze') {
        // Daredevil wide grin
        ctx.strokeStyle = '#4a1e0c';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(94, 99); ctx.lineTo(113, 96); ctx.moveTo(145, 96); ctx.lineTo(127, 99); ctx.stroke();
        drawEyes(ctx, 104, 109, 135, 109, 3.4);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3a170c';
        ctx.lineWidth = 3.2;
        roundRect(ctx, 101, 122, 38, 13, 5); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(111, 123); ctx.lineTo(111, 134); ctx.moveTo(120, 123); ctx.lineTo(120, 135); ctx.moveTo(129, 123); ctx.lineTo(129, 134); ctx.stroke();
        // Bandana knot at neck
        ctx.fillStyle = '#d92525';
        ctx.beginPath(); ctx.moveTo(100, 160); ctx.lineTo(140, 160); ctx.lineTo(120, 180); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (char.id === 'shadow') {
        // Mysterious full dark visor slit over shadowed face
        ctx.fillStyle = '#23273d';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3.5;
        roundRect(ctx, 86, 90, 68, 28, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c77dff';
        ctx.shadowColor = '#c77dff';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(91, 101); ctx.lineTo(116, 104); ctx.lineTo(116, 110); ctx.lineTo(91, 106); ctx.closePath();
        ctx.moveTo(149, 101); ctx.lineTo(124, 104); ctx.lineTo(124, 110); ctx.lineTo(149, 106); ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        // Stoic mouth line
        ctx.strokeStyle = '#3d2620';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(108, 129); ctx.lineTo(132, 129); ctx.stroke();
      }

      // Helmet dome (open-face style for human-faced riders, raised visor)
      drawOpenHelmet(ctx, char, outline);
    }

    // Outer frame accent
    ctx.strokeStyle = char.colors.secondary;
    ctx.lineWidth = 4;
    roundRect(ctx, 6, 6, 228, 228, 24);
    ctx.stroke();

    ctx.restore();
  }

  function drawEyes(ctx, x1, y1, x2, y2, r) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#141625';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x1, y1, r + 3.5, r + 2.5, 0, 0, MM.TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x2, y2, r + 3.5, r + 2.5, 0, 0, MM.TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#141625';
    ctx.beginPath(); ctx.arc(x1 + 1, y1, r, 0, MM.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x2 + 1, y2, r, 0, MM.TAU); ctx.fill();
  }

  function drawOpenHelmet(ctx, char, outline) {
    const c = char.colors;
    // Helmet shell covering top & sides of head, leaving face open
    ctx.fillStyle = c.helmet;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    if (char.id === 'rocky') {
      ctx.moveTo(80, 102);
      ctx.quadraticCurveTo(74, 38, 120, 34);
      ctx.quadraticCurveTo(166, 38, 160, 102);
      ctx.lineTo(151, 102);
      ctx.lineTo(149, 76);
      ctx.quadraticCurveTo(120, 64, 91, 76);
      ctx.lineTo(89, 102);
    } else if (char.id === 'ace') {
      ctx.moveTo(84, 104);
      ctx.quadraticCurveTo(76, 40, 120, 36);
      ctx.quadraticCurveTo(166, 40, 158, 104);
      ctx.lineTo(149, 102);
      ctx.lineTo(147, 76);
      ctx.quadraticCurveTo(120, 66, 93, 76);
      ctx.lineTo(91, 102);
    } else if (char.id === 'blaze') {
      ctx.moveTo(81, 104);
      ctx.quadraticCurveTo(72, 36, 120, 34);
      ctx.quadraticCurveTo(168, 36, 159, 104);
      ctx.lineTo(150, 102);
      ctx.lineTo(148, 78);
      ctx.quadraticCurveTo(120, 68, 92, 78);
      ctx.lineTo(90, 102);
    } else if (char.id === 'shadow') {
      ctx.moveTo(81, 112);
      ctx.quadraticCurveTo(73, 36, 120, 34);
      ctx.quadraticCurveTo(167, 36, 159, 112);
      ctx.lineTo(149, 110);
      ctx.lineTo(147, 78);
      ctx.quadraticCurveTo(120, 68, 93, 78);
      ctx.lineTo(91, 110);
    } else {
      // Brick matte dome with mohawk ridge
      ctx.moveTo(77, 104);
      ctx.quadraticCurveTo(72, 34, 120, 32);
      ctx.quadraticCurveTo(168, 34, 163, 104);
      ctx.lineTo(151, 102);
      ctx.lineTo(149, 80);
      ctx.quadraticCurveTo(120, 70, 91, 80);
      ctx.lineTo(89, 102);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Helmet stripe / decals
    ctx.fillStyle = char.colors.secondary;
    if (char.id === 'rocky') {
      Art.drawLightning(ctx, 108, 38, 24, 28);
      ctx.fill();
    } else if (char.id === 'ace') {
      starPath(ctx, 120, 55, 5, 14, 6, 0);
      ctx.fill();
    } else if (char.id === 'blaze') {
      ctx.beginPath();
      ctx.moveTo(96, 72); ctx.quadraticCurveTo(104, 40, 120, 38); ctx.quadraticCurveTo(136, 40, 144, 72);
      ctx.quadraticCurveTo(120, 58, 96, 72);
      ctx.fill();
      ctx.fillStyle = '#ffe135';
      ctx.beginPath();
      ctx.moveTo(104, 70); ctx.quadraticCurveTo(110, 48, 120, 46); ctx.quadraticCurveTo(130, 48, 136, 70);
      ctx.quadraticCurveTo(120, 60, 104, 70);
      ctx.fill();
    } else if (char.id === 'brick') {
      // Mohawk strip
      ctx.fillStyle = '#f07418';
      ctx.beginPath();
      ctx.moveTo(111, 70); ctx.lineTo(114, 26); ctx.lineTo(126, 26); ctx.lineTo(129, 70);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (char.id === 'shadow') {
      ctx.fillStyle = '#9d4edd';
      ctx.beginPath();
      ctx.moveTo(116, 38); ctx.lineTo(124, 38); ctx.lineTo(124, 70); ctx.lineTo(116, 70);
      ctx.closePath();
      ctx.fill();
    }

    // Raised visor band across forehead
    if (char.id !== 'shadow') {
      ctx.fillStyle = 'rgba(20,26,44,0.88)';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(83, 78);
      ctx.quadraticCurveTo(120, 62, 157, 78);
      ctx.lineTo(156, 87);
      ctx.quadraticCurveTo(120, 72, 84, 87);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = char.colors.visor;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(100, 73, 38, 4);
      ctx.globalAlpha = 1;
    }
  }

  Art.drawPortrait = function (ctx, charId, x, y, size) {
    ctx.drawImage(Art.getPortrait(charId), x, y, size, size);
  };

  // -----------------------------------------------------------------------
  // Side-view showcase motorcycle + seated rider (Character Select screen)
  // -----------------------------------------------------------------------
  Art.drawShowcaseBike = function (ctx, charId, cx, groundY, scale, time, revving) {
    const char = MM.getCharacter(charId);
    const c = char.colors;
    const isCruiser = char.bikeStyle === 'cruiser';
    const wheelR = isCruiser ? 36 : 33;
    const bounce = Math.sin(time * (revving ? 48 : 24)) * (revving ? 2.4 : 1.1);
    const wheelSpin = time * (revving ? 26 : 9);

    ctx.save();
    ctx.translate(cx, groundY + bounce);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 118, 14, 0, 0, MM.TAU);
    ctx.fill();

    // Exhaust flames when revving
    if (revving) {
      const fl = 32 + Math.random() * 28;
      ctx.fillStyle = char.id === 'shadow' ? '#a855f7' : '#00d9ff';
      ctx.beginPath();
      ctx.moveTo(-92, -36);
      ctx.lineTo(-92 - fl, -26);
      ctx.lineTo(-92, -20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe135';
      ctx.beginPath();
      ctx.moveTo(-92, -34);
      ctx.lineTo(-92 - fl * 0.6, -28);
      ctx.lineTo(-92, -23);
      ctx.closePath();
      ctx.fill();
    }

    const rearX = isCruiser ? -76 : -68;
    const frontX = isCruiser ? 82 : 72;
    const wheelY = -wheelR + 6;

    function drawWheel(wx) {
      ctx.save();
      ctx.translate(wx, wheelY);
      ctx.fillStyle = '#121520';
      ctx.strokeStyle = '#060810';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, wheelR, 0, MM.TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#2c3347';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, wheelR - 5, 0, MM.TAU); ctx.stroke();

      ctx.fillStyle = '#c7d2e5';
      ctx.beginPath(); ctx.arc(0, 0, wheelR * 0.66, 0, MM.TAU); ctx.fill();
      ctx.fillStyle = '#22293b';
      ctx.beginPath(); ctx.arc(0, 0, wheelR * 0.52, 0, MM.TAU); ctx.fill();

      ctx.strokeStyle = '#dce6f7';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = wheelSpin + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * wheelR * 0.5, Math.sin(a) * wheelR * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = c.primary;
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, MM.TAU); ctx.fill();
      ctx.restore();
    }

    drawWheel(rearX);
    drawWheel(frontX);

    // Exhaust pipe
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -34);
    ctx.quadraticCurveTo(-10, -14, -92, -28);
    ctx.stroke();
    ctx.strokeStyle = '#c7d2e5';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(14, -34);
    ctx.quadraticCurveTo(-10, -14, -92, -28);
    ctx.stroke();

    // Engine block
    ctx.fillStyle = '#8d99b2';
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3;
    roundRect(ctx, -22, -56, 44, 34, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#4b556d';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-18, -50 + i * 7); ctx.lineTo(18, -50 + i * 7); ctx.stroke();
    }

    // Frame & front fork
    ctx.strokeStyle = c.secondary;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-38, -72); ctx.lineTo(8, -50); ctx.lineTo(48, -86);
    ctx.stroke();
    ctx.strokeStyle = '#b8c4da';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(46, -98); ctx.lineTo(frontX, wheelY);
    ctx.stroke();

    // Swingarm
    ctx.strokeStyle = '#3b445c';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-6, -42); ctx.lineTo(rearX, wheelY);
    ctx.stroke();

    // Fuel tank & fairing
    const grad = ctx.createLinearGradient(0, -110, 0, -55);
    grad.addColorStop(0, shadeColor(c.primary, 35));
    grad.addColorStop(1, shadeColor(c.primary, -25));
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-42, -84);
    ctx.quadraticCurveTo(-20, -114, 24, -106);
    ctx.quadraticCurveTo(42, -104, 46, -92);
    ctx.lineTo(20, -72);
    ctx.lineTo(-34, -74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side fairing / number plate
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.moveTo(-28, -78);
    ctx.lineTo(24, -78);
    ctx.lineTo(12, -60);
    ctx.lineTo(-30, -62);
    ctx.closePath();
    ctx.fill();

    // Front nose cowl
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(38, -104);
    ctx.lineTo(64, -112);
    ctx.quadraticCurveTo(78, -96, 66, -80);
    ctx.lineTo(44, -84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Headlight
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath(); ctx.arc(64, -98, 6, 0, MM.TAU); ctx.fill(); ctx.stroke();

    // Seat & tail
    ctx.fillStyle = '#1c2030';
    ctx.beginPath();
    ctx.moveTo(-76, -86);
    ctx.quadraticCurveTo(-40, -80, -22, -84);
    ctx.lineTo(-20, -74);
    ctx.lineTo(-84, -74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = c.primary;
    ctx.beginPath();
    ctx.moveTo(-86, -92);
    ctx.lineTo(-46, -88);
    ctx.lineTo(-48, -78);
    ctx.lineTo(-92, -84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff2b3a';
    ctx.fillRect(-94, -91, 7, 9);

    // Rear fender arc
    ctx.strokeStyle = c.primary;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(rearX, wheelY, wheelR + 5, Math.PI * 1.05, Math.PI * 1.85);
    ctx.stroke();

    // Front fender
    ctx.beginPath();
    ctx.arc(frontX, wheelY, wheelR + 5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // Handlebar + mirror
    ctx.strokeStyle = '#cfd8e8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(46, -98); ctx.lineTo(38, -120); ctx.lineTo(26, -124);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(40, -118); ctx.lineTo(48, -132);
    ctx.stroke();
    ctx.fillStyle = '#22283a';
    ctx.beginPath(); ctx.ellipse(49, -134, 6, 4, 0.3, 0, MM.TAU); ctx.fill();

    // ---- Rider seated on bike ----
    const leanFwd = char.id === 'brick' ? 0.15 : char.id === 'rocky' ? 0.48 : 0.3;
    // Back leg
    ctx.strokeStyle = '#141828';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-32, -86);
    ctx.lineTo(0, -54);
    ctx.lineTo(-8, -22);
    ctx.stroke();
    ctx.strokeStyle = shadeColor(c.suit, -18);
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-32, -86);
    ctx.lineTo(0, -54);
    ctx.lineTo(-8, -22);
    ctx.stroke();
    // Boot
    ctx.fillStyle = '#181b28';
    roundRect(ctx, -14, -26, 26, 12, 4);
    ctx.fill();

    // Torso
    ctx.save();
    ctx.translate(-34, -92);
    ctx.rotate(leanFwd);
    ctx.fillStyle = c.suit;
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -18, -62, 36, 64, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.suitTrim;
    ctx.fillRect(-14, -58, 6, 54);

    // Arm to handlebars
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(6, -48);
    ctx.lineTo(34, -26);
    ctx.lineTo(60, -30);
    ctx.stroke();
    ctx.strokeStyle = c.suit;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(6, -48);
    ctx.lineTo(34, -26);
    ctx.lineTo(60, -30);
    ctx.stroke();
    ctx.fillStyle = '#1b2030';
    ctx.beginPath(); ctx.arc(61, -30, 6, 0, MM.TAU); ctx.fill();

    // Helmet (side profile facing +X)
    ctx.translate(6, -80);
    ctx.fillStyle = c.helmet;
    ctx.strokeStyle = '#101524';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, MM.TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.arc(0, 0, 21, Math.PI * 1.15, Math.PI * 1.65);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    // Visor
    ctx.fillStyle = char.id === 'shadow' ? '#9d4edd' : c.visor;
    ctx.beginPath();
    ctx.moveTo(4, -13);
    ctx.quadraticCurveTo(26, -12, 25, 4);
    ctx.lineTo(6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(11, -9, 10, 3);

    ctx.restore(); // torso
    ctx.restore(); // showcase
  };

  // -----------------------------------------------------------------------
  // Item & Special Ability Icons (cached offscreen)
  // -----------------------------------------------------------------------
  Art.getItemIcon = function (typeId) {
    if (itemIconCache[typeId]) return itemIconCache[typeId];
    const S = 96;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.translate(S / 2, S / 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#0c1020';

    if (typeId === 'nitro') {
      // Nitro bottle
      ctx.save();
      ctx.rotate(0.32);
      ctx.fillStyle = '#00c8ff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4;
      roundRect(ctx, -16, -22, 32, 52, 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e2f7ff';
      ctx.fillRect(-9, -32, 18, 10);
      ctx.strokeRect(-9, -32, 18, 10);
      ctx.fillStyle = '#ff6a00';
      roundRect(ctx, -13, -6, 26, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      Art.drawLightning(ctx, -7, -5, 14, 18);
      ctx.fill();
      ctx.restore();
      Art.drawFlame(ctx, 8, -40, 30, 22, '#ff6a00', '#ffe135');
    } else if (typeId === 'shield') {
      ctx.fillStyle = 'rgba(56,189,248,0.28)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const px = Math.cos(a) * 34;
        const py = Math.sin(a) * 36;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e0f7ff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      Art.drawLightning(ctx, -10, -16, 20, 32);
      ctx.fill();
    } else if (typeId === 'rocket') {
      ctx.save();
      ctx.rotate(-0.6);
      // Exhaust flame
      Art.drawFlame(ctx, -44, -11, 24, 22, '#ff6a00', '#ffe135');
      // Body
      ctx.fillStyle = '#e6edf7';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4;
      roundRect(ctx, -22, -13, 44, 26, 8);
      ctx.fill(); ctx.stroke();
      // Red nose cone
      ctx.fillStyle = '#ff2e4c';
      ctx.beginPath();
      ctx.moveTo(20, -13);
      ctx.quadraticCurveTo(42, 0, 20, 13);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Fins
      ctx.beginPath();
      ctx.moveTo(-20, -12); ctx.lineTo(-32, -24); ctx.lineTo(-10, -12);
      ctx.moveTo(-20, 12); ctx.lineTo(-32, 24); ctx.lineTo(-10, 12);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff2e4c';
      ctx.fillRect(-6, -12, 7, 24);
      ctx.restore();
    } else if (typeId === 'oilTrap') {
      // Barrel
      ctx.fillStyle = '#2b3245';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 4;
      roundRect(ctx, -22, -28, 44, 54, 7);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#46506b';
      ctx.fillRect(-22, -16, 44, 6);
      ctx.fillRect(-22, 10, 44, 6);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.quadraticCurveTo(12, 5, 0, 12); ctx.quadraticCurveTo(-12, 5, 0, -9);
      ctx.fill();
      // Puddle drop next to barrel
      ctx.fillStyle = '#12151f';
      ctx.beginPath(); ctx.ellipse(20, 28, 18, 8, 0, 0, MM.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120,160,255,0.45)';
      ctx.beginPath(); ctx.ellipse(15, 26, 7, 2.5, -0.2, 0, MM.TAU); ctx.fill();
    } else {
      // Default melee wrench/chain icon
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-20, 22); ctx.lineTo(16, -14); ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(20, -18, 12, 0.6, Math.PI * 1.7); ctx.stroke();
    }

    itemIconCache[typeId] = c;
    return c;
  };

  Art.getSpecialIcon = function (charId) {
    const key = 'sp_' + charId;
    if (itemIconCache[key]) return itemIconCache[key];
    const char = MM.getCharacter(charId);
    const S = 96;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.translate(48, 48);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#0c1020';
    const col = char.colors.secondary;

    switch (char.ability.id) {
      case 'turboBurst':
        ctx.fillStyle = '#ffd23f';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4;
        Art.drawLightning(ctx, -24, -34, 48, 68);
        ctx.fill(); ctx.stroke();
        break;
      case 'roadSmash':
        ctx.strokeStyle = '#ff8c1a';
        ctx.lineWidth = 5;
        [20, 32].forEach((r) => {
          ctx.beginPath(); ctx.arc(0, 4, r, 0, MM.TAU); ctx.stroke();
        });
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4;
        roundRect(ctx, -18, -22, 36, 34, 8);
        ctx.fill(); ctx.stroke();
        break;
      case 'quickDash':
        ctx.fillStyle = '#19e3ff';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          const ox = -26 + i * 18;
          ctx.beginPath();
          ctx.moveTo(ox, -20); ctx.lineTo(ox + 20, 0); ctx.lineTo(ox, 20);
          ctx.lineTo(ox + 8, 0);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        break;
      case 'energyShield':
        ctx.fillStyle = 'rgba(45,212,191,0.3)';
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 2;
          const px = Math.cos(a) * 32, py = Math.sin(a) * 34;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'fireTrail':
        Art.drawFlame(ctx, -32, -34, 64, 70, '#ff5a00', '#ffe135');
        break;
      case 'nitroSurge':
        ctx.strokeStyle = '#c77dff';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0.3, Math.PI * 1.55);
        ctx.stroke();
        ctx.fillStyle = '#c77dff';
        ctx.beginPath();
        ctx.moveTo(18, -34); ctx.lineTo(38, -18); ctx.lineTo(14, -10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f0abfc';
        Art.drawLightning(ctx, -10, -16, 20, 32);
        ctx.fill();
        break;
    }

    itemIconCache[key] = c;
    return c;
  };

  Art.drawSpecialIcon = function (ctx, charId, x, y, size) {
    ctx.drawImage(Art.getSpecialIcon(charId), x, y, size, size);
  };
})();

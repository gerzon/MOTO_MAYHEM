# MOTO MAYHEM: ROAD WARRIORS

An original, 100% offline **2D top-down motorcycle racing & combat** game built with pure **HTML5, CSS3, Vanilla JavaScript (ES6+) and the Canvas 2D API** — no frameworks, no game engines, no backend, no internet connection, and **zero external or copyrighted assets**.

Every motorcycle, rider portrait, track, obstacle, particle effect, and UI icon is drawn procedurally in code with Canvas. Every engine roar, nitro whoosh, crash, explosion, and UI chime is synthesized live with the **Web Audio API**.

---

## How to Run

There are two equally supported ways to play — both work completely offline:

### Option 1: Double-click (file://)
Simply open **`index.html`** in any modern browser (Chrome, Edge, Firefox, Brave, etc.).
You can literally double-click `index.html` in File Explorer. The game uses classic `<script>` tags (not ES modules) specifically so there are no CORS issues under `file://`.

### Option 2: Local HTTP server (http://)
From inside this folder (`MOTO_MAYHEM/`), run any static server, for example:

```bash
# Python 3
python -m http.server 8000

# OR Node.js (npx serve / http-server also work)
npx http-server -p 8000
```

Then open **`http://localhost:8000`** in your browser.

> **Tip:** Your progress (high scores, career stats, championship saves, settings) is stored in `localStorage` per origin — playing via `file://` vs `http://localhost` keeps separate saves.

---

## Game Modes

- **Quick Race** — Pick any of the 6 riders and 3 tracks, choose **3, 4, or 5 AI opponents** and **Rookie / Pro / Legend** difficulty, and race **3 laps** (all 4 lanes wide). Starts from the back of the grid; fight your way to 1st place. Full race results and score breakdown at the finish.
- **Championship** — A 3-round season against **all 5 other riders**:
  1. Round 1 — **City Circuit**
  2. Round 2 — **Desert Run**
  3. Round 3 — **Industrial Zone**
  - Points per round by finishing position: **`25, 18, 15, 12, 10, 8`** (1st–6th).
  - Championship ties are broken by **most round wins**, then **lowest total race time**.
  - Standings update in the **Championship Hub** after every round; highest total points after Round 3 is crowned champion.
  - An unfinished season is **saved automatically** — click **Continue Championship** on the main menu to resume it, even after closing the browser.

All 6 characters and all 3 tracks are unlocked and playable from the start.

---

## Controls

### Keyboard

| Action | Keys |
| --- | --- |
| Steer left / right | `←` `→` or `A` `D` |
| Gas (accelerate) | `↑` or `W` |
| Brake / slow down | `↓` or `S` |
| Use held power-up — or **Road Strike** melee if slot is empty | `X` |
| Special ability (uses cooldown) | `C` |
| Nitro boost (uses N2O meter) | `Shift` |
| Pause / Resume | `P` or `Esc` |
| Mute / Unmute audio | `M` |
| Back (menus) / close modal | `Esc` |

**Grid launch boost:** During the 3-2-1 countdown before GO, **hold `W` / `↑`** to rev your engine. Revving builds launch pressure — a full rev launches you off the line noticeably faster than rivals.

**Item vs. Melee:** `X` uses your held power-up. If your item slot is **empty**, `X` swings a close-range **Road Strike** at any rival right beside you.

### Touch / On-Screen Controls
- On-screen buttons appear automatically on touch devices (`Settings → Touch Controls: Auto`).
- You can force them **On** or **Off** in **Settings** or from the **Pause** menu (`TOUCH` button cycles modes).
- Buttons support **true multi-touch** — hold **GAS + STEER + NITRO** simultaneously, and press **ATK (`X`)** or **SPC (`C`)** with another finger without dropping throttle.
- Dedicated HUD buttons provide **Pause** and **Mute** during races.

---

## The 6 Road Warriors

Each character has unique artwork (portrait, helmet/rider suit, motorcycle chassis and decals), bio, 1–10 stat ratings, a special ability (`C`) with cooldown, and a passive trait. All 6 riders also race as AI rivals with their own riding personalities (aggression, item focus, lane behavior).

| Rider | Title | Speed / Accel / Handling / Durability | Special Ability (`C`) | Cooldown | Passive Trait |
| --- | --- | --- | --- | --- | --- |
| **ROCKY** | The Speedster | 10 / 6 / 6 / 6 | **Turbo Burst** — 3.2s overdrive surge (+38% top speed & huge acceleration); smashes through light debris unharmed | 13s | Highest base top speed on every straightaway |
| **BRICK** | The Heavy Rider | 6 / 5 / 5 / 10 | **Road Smash** — Shockwave damages and knocks back nearby rivals and shatters loose debris | 12s | Heavy frame: wins bumping duels and takes reduced damage |
| **ACE** | The Trickster | 8 / 7 / 10 / 4 | **Quick Dash** — Blink-dashes forward and sideways through traffic/hazards with 0.7s phase invulnerability (never lands inside solid obstacles) | 6.5s | Sharpest steering and tightest cornering |
| **VEX** | The Technician | 7 / 7 / 7 / 8 | **Energy Shield** — 5.5s hexagonal barrier that absorbs all damage, blocks hazards, and lets you ram rivals hard (also heals +28 HP on cast) | 15s | **Auto-repair:** regenerates HP after 3s without taking hits (unique to Vex) |
| **BLAZE** | The Daredevil | 7 / 10 / 6 / 6 | **Fire Trail** — Surges forward and lays a 5s burning trail behind that burns and slows pursuing rivals | 13s | Explosive launches and fastest acceleration |
| **SHADOW** | The All-Rounder | 8 / 8 / 8 / 7 | **Nitro Surge** — Refills nitro to 100% and grants a 4.5s super-nitro surge with violet afterburners, clearing spin/slow and granting spin immunity | 15s | No weak stats: balanced speed, agility, and toughness |

---

## Power-Ups

Ride over glowing pickups on the road to collect them. You can hold **at most 1 item at a time** (extra pickups stay on the road until you use your item). Collected pickups **respawn after 14 seconds**.

| Power-Up | Effect when pressing `X` |
| --- | --- |
| **Nitro** (cyan) | Instant speed kick plus **+60%** N2O meter |
| **Shield** (sky blue) | **6 seconds** of total damage & hazard immunity |
| **Rocket** (red) | Launches a homing missile at a rival ahead — explodes for heavy damage and slows them |
| **Oil Trap** (amber) | Drops a slick oil puddle behind you that spins out chasing rivals |

**Nitro meter (`Shift`):** Starts at 65%, drains at 28%/sec while boosting, trickle-recharges at 4.5%/sec when not boosting, and gains **+8% per near miss** with traffic/obstacles.

**Fair-play protections:**
- **Anti-stunlock:** After recovering from a spin/slow, riders get brief status immunity so they can't be stun-locked infinitely.
- **Damage i-frames:** Brief invulnerability after taking a hit prevents overlapping hazards from dealing chain damage every frame.
- **Post-GO grace:** For the first 1.4s after the starting light turns green, specials, melee, rockets, and oil traps are locked (nitro/shield items are allowed) so nobody gets wiped out on the line.
- **Shield protection:** Active shields block obstacle damage, traffic impacts, fire, steam, rockets, and oil spins.

---

## Tracks & Obstacles

| Track | Difficulty Rating | Length (per lap, 3 laps) | Scenery & Signature Hazards |
| --- | --- | --- | --- |
| **City Circuit** | Intermediate | 12,000 px | Neon billboards, concrete sidewalks & downtown blocks, red/white curbs; moving **traffic cars & trucks**, **concrete barriers**, **roadwork barriers/cones/debris** |
| **Desert Run** | Challenging | 12,500 px | Sun-baked sand, red-rock mesas, saguaro cacti & desert scrub; **boulders/rocks**, **deep sand drifts** (sap speed), rolling **tumbleweeds**, **barrels & debris** |
| **Industrial Zone** | Expert | 12,000 px | Dark factory concrete, fuel tanks & smoking stacks, yellow/black curbs; **oil spills** (spin out unshielded riders), timed **steam vents** (burn & slow), **barrels**, **freight traffic trucks & barriers** |

Obstacle rules:
- Solid barriers, boulders, cars, and trucks deal HP damage, slow you down, cause a brief hit reaction, and count as a **crash**.
- Cones break harmlessly; barrels and loose debris shatter on impact with minor damage.
- Hitting **0 HP eliminates your rider (Wrecked — DNF)**: you finish last (ordered by distance reached among multiple DNFs) and earn no victory. Rivals can also be wrecked for bonus points.

---

## Scoring System

Your race score is the sum of six clearly displayed parts on the Results screen:

| Category | Points |
| --- | --- |
| **Finishing position** | 1st: **3000** • 2nd: **2200** • 3rd: **1600** • 4th: **1100** • 5th: **700** • 6th: **400** (0 if DNF/wrecked) |
| **Laps completed** | **500** per lap completed (up to **1500**) |
| **Power-ups collected** | **+50** each |
| **Combat & takedowns** | Melee hit / shield ram: **+150** • Rocket / fire trail / oil trap hit: **+150** (once per hazard patch) • Eliminating a rival: **+500** |
| **Near-miss & overtakes** | Clean overtake: **+25** • Near miss: **+40** (plus +8% nitro) |
| **Clean race bonus** | **+1500** if you cross the finish line without crashing (`crashCount = 0` and not DNF) |

---

## Difficulty Levels

| Setting | Behavior |
| --- | --- |
| **Rookie** | Forgiving damage taken by player (~0.66×); rivals make more mistakes and are easiest to beat (great for learning the tracks) |
| **Pro** | Balanced challenge (~0.86× damage taken by player); assertive AI that uses items and specials |
| **Legend** | Full damage (1.0×); aggressive, sharp AI that punishes careless lines. Racing clean and using your special + shields matters |

---

## Saving, Records & Settings (LocalStorage)

Everything is saved automatically in `localStorage` under key **`motoMayhem.roadWarriors.save.v1`**:

- **Records:** All-time high score, **Top-10 leaderboard** (with rider, track, score, position, time, and date), total races, total victories, win rate.
- **Championship records:** Seasons played, titles won, best points total, last champion, last 5 championship finals, and **in-progress active championship** (resumable from the Main Menu).
- **Last selection:** Last chosen character and track are preselected next time you visit selection screens.
- **Settings:**
  - **Difficulty:** Rookie / Pro / Legend
  - **AI Opponents:** 3 / 4 / 5
  - **Touch Controls:** Auto / On / Off
  - **Screen Shake:** On / Off
  - **Master Volume:** 0–100% slider (dragging volume above 0 automatically unmutes)
  - **Mute toggle:** Saved across sessions (also `M` key or corner `SFX` button)

### Resetting Data
- **High Scores → `RESET RECORDS`**: Two-click confirmation (`CONFIRM RESET?`) clears high scores, career race/win stats, championship records, and any in-progress active championship — **keeps your settings** (difficulty, AI count, touch, shake, volume, mute).
- **Settings → `RESET ALL`**: Two-click confirmation (`CONFIRM WIPE?`) restores **all settings and all saved data to factory defaults**.

---

## Audio & Performance Features

- **Procedural Web Audio:** Continuous motorcycle engine synth whose pitch responds to throttle/speed, plus distinct sound effects for nitro, specials, melee swings, rocket launch, explosions, hits, shield blocks, pickups, countdown beeps, and UI clicks. Muted or volume-adjustable at any time, and audio suspends automatically when the tab is hidden.
- **Visual polish:** Nitro flames & violet afterburners, dust & smoke, spark showers, crash debris chunks, confetti on victory, floating score/damage text, leaning bikes, boost speed streaks, ghost afterimages, screen shake (toggleable), and pickup glow/pulse animations.
- **Engineering:**
  - Single `requestAnimationFrame` loop with clamped delta time (`≤ 0.05s`) so tab stalls never cause huge physics jumps.
  - Strict separation of simulation (`update*`) and drawing (`render`).
  - Preallocated fixed-size particle and floating-text pools (zero per-frame allocation churn) and capped effect arrays.
  - Position-based obstacle/pickup chunk culling so CPU per frame stays tiny (< 0.3 ms/frame typical).
  - **Automatic pause on inactivity:** switching tabs (`visibilitychange`) or unfocusing the window (`blur`) auto-pauses an active race and suspends engine audio.

---

## Project Structure

```text
MOTO_MAYHEM/
├── index.html            # All screens, HUD, touch buttons & modal markup; loads scripts in order
├── README.md             # This file
├── css/
│   └── style.css         # Responsive neon-arcade UI, fixed 960x640 stage scaled to viewport
├── js/
│   ├── storage.js        # LocalStorage schema, defaults, merging, record/leaderboard/champ persistence
│   ├── audio.js          # Web Audio synth engine & SFX manager (engine loop, mute, volume, suspend)
│   ├── characters.js     # 6 character definitions, shared math helpers, procedural Canvas art (bikes/portraits/icons)
│   ├── input.js          # Keyboard state/latches, multi-pointer touch buttons, touch-mode visibility
│   ├── obstacles.js      # Obstacle classes (barriers, traffic cars/trucks, cones, barrels, rocks, oil, sand, steam)
│   ├── track.js          # 3 track definitions, periodic road geometry, deterministic chunk layouts, scenery rendering
│   ├── powerups.js       # 4 power-up types, track pickup spawning/chunk sync, 14s respawn, floating animation
│   ├── combat.js         # Held items, melee Road Strike, 6 special abilities, hazards, rockets, damage/i-frames/elimination
│   ├── player.js         # Racer physics, nitro, timers (spin/slow/shield/boost/repair), controls & AI shared stepping
│   ├── opponents.js      # AIController (lane selection, obstacle avoidance, item use, personalities, difficulty) + autopilot
│   ├── game.js           # Main race state machine, countdown/GO, collisions, camera, scoring, pools, render pipeline, minimap/HUD
│   └── main.js           # App bootstrap, screen routing, menus, championship season manager, pause/mute/settings, lifecycle
└── assets/
    ├── characters/README.txt
    ├── motorcycles/README.txt
    ├── tracks/README.txt
    ├── effects/README.txt
    └── sounds/README.txt
```

The `assets/*/` folders contain only `README.txt` placeholders by design: all graphics and sounds are generated procedurally at runtime so the game runs 100% offline with zero external asset downloads.

Script loading order is dependency-safe (`storage → audio → characters → input → obstacles → track → powerups → combat → player → opponents → game → main`), and each module attaches to a single global namespace `window.MM`.
# MOTO_MAYHEM

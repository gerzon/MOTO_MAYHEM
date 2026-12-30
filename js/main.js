/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - main.js
 * Application controller: screens, menus, championship season, persistence,
 * input routing, resize scaling, auto-pause and bootstrap.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  const CHAMP_TRACKS = ['city', 'desert', 'industrial'];
  const QUICK_FLOW = 'quick';

  class App {
    constructor() {
      this.storage = MM.storage;
      this.audio = new MM.AudioManager();
      MM.audio = this.audio;

      this.input = new MM.InputManager();
      MM.input = this.input;

      this.canvas = document.getElementById('game-canvas');
      this.game = new MM.Game(this.canvas, this.audio, this.input, this.storage);
      MM.game = this.game;

      this.stage = document.getElementById('stage');
      this.screen = 'main';
      this.flowMode = QUICK_FLOW;     // 'quick' | 'championship' | 'browse'
      this.charMode = QUICK_FLOW;     // mode used by character selection screen
      this.selectedCharIndex = MM.getCharacterIndex(this.storage.data.lastCharacterId);
      this.selectedTrackIndex = Math.max(0, MM.TRACKS.findIndex((t) => t.id === this.storage.data.lastTrackId));
      this.aiCount = MM.clamp(this.storage.settings.aiCount || 4, 3, 5);
      this.difficulty = this.storage.settings.difficulty || 'rookie';

      this.rosterCards = [];
      this.trackCards = [];
      this.previewTrack = null;
      this.previewTrackId = null;
      this.showcaseTime = 0;
      this.revTimer = 0;
      this.lastResults = null;
      this.lastQuickConfig = null;
      this.isNewRecord = false;

      // Restore an unfinished championship if present.
      this.champ = this.validateChamp(this.storage.data.activeChampionship);

      this.bindAudioUnlock();
      this.buildCharacterRoster();
      this.buildTrackCards();
      this.bindUI();
      this.bindGlobalKeys();
      this.applyAudioSettings();
      this.resizeStage();

      // Route game callbacks.
      this.game.onFrame = (dt, latches, paused) => this.onGameFrame(dt, latches, paused);
      this.game.onRaceComplete = (results) => this.handleRaceComplete(results);

      // Route input callbacks.
      this.input.onPauseKey = (code) => this.handlePauseKey(code);
      this.input.onMuteKey = () => this.toggleMute();
      this.input.onTouchDetected = () => this.refreshTouchVisibility();

      // Start live attract-mode race behind Main Menu.
      this.game.returnToAttract(this.storage.data.lastTrackId);
      this.showScreen('main');
      this.game.startLoop();
    }

    // -----------------------------------------------------------------------
    // Setup helpers
    // -----------------------------------------------------------------------
    validateChamp(raw) {
      if (!raw || typeof raw !== 'object') return null;
      if (!Array.isArray(raw.tracks) || raw.tracks.length !== 3) return null;
      if (!Array.isArray(raw.entries) || raw.entries.length !== 6) return null;
      if (!Array.isArray(raw.aiCharIds) || raw.aiCharIds.length !== 5) return null;
      if (typeof raw.completedRounds !== 'number') return null;
      return raw;
    }

    createNewChamp(charId) {
      const playerChar = MM.getCharacter(charId);
      const aiChars = MM.CHARACTERS.filter((c) => c.id !== playerChar.id).map((c) => c.id);
      const entries = [
        { characterId: playerChar.id, isPlayer: true, points: 0, wins: 0, racePoints: [], totalTime: 0 }
      ];
      aiChars.forEach((id) => {
        entries.push({ characterId: id, isPlayer: false, points: 0, wins: 0, racePoints: [], totalTime: 0 });
      });
      this.champ = {
        playerCharId: playerChar.id,
        aiCharIds: aiChars,
        tracks: CHAMP_TRACKS.slice(),
        completedRounds: 0,
        difficulty: this.difficulty || this.storage.settings.difficulty || 'rookie',
        aiCount: 5,
        finished: false,
        entries: entries
      };
      this.storage.saveActiveChampionship(this.champ);
      return this.champ;
    }

    bindAudioUnlock() {
      const unlock = () => {
        this.audio.init();
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }

    applyAudioSettings() {
      const s = this.storage.settings;
      this.audio.setMuted(!!s.muted);
      this.audio.setVolume(typeof s.volume === 'number' ? s.volume : 0.7);
      this.refreshMuteButtons();
    }

    resizeStage() {
      const w = window.innerWidth || document.documentElement.clientWidth || MM.W;
      const h = window.innerHeight || document.documentElement.clientHeight || MM.H;
      const scale = Math.min(w / MM.W, h / MM.H);
      this.stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
      this.stageScale = scale;
    }

    // -----------------------------------------------------------------------
    // Screen management
    // -----------------------------------------------------------------------
    showScreen(name) {
      this.screen = name;

      document.querySelectorAll('.screen').forEach((sec) => {
        const s = sec.getAttribute('data-screen');
        sec.classList.toggle('active', s === name);
      });

      const hud = document.getElementById('race-hud');
      const showHud = name === 'race' || name === 'pause';
      hud.classList.toggle('hidden', !showHud);

      const globalMute = document.getElementById('btn-global-mute');
      // Hide on screens whose headers own the top-right corner (or have HUD/pause mute).
      const showGlobalMute = name === 'main' || name === 'charSelect' || name === 'trackSelect' || name === 'settings';
      globalMute.classList.toggle('hidden', !showGlobalMute);

      if (name === 'race') {
        this.game.menuOverlayActive = false;
      } else if (name !== 'pause') {
        this.game.menuOverlayActive = true;
      }

      if (name !== 'charSelect') {
        this.revTimer = 0;
        if (this.audio.ctx) this.audio.updateEngine(0, 0, false, false);
      }

      switch (name) {
        case 'main':
          if (this.game.mode !== 'attract') {
            this.game.returnToAttract(this.storage.data.lastTrackId);
          } else if (this.game.paused) {
            this.game.setPaused(false);
          }
          this.refreshMainMenu();
          break;
        case 'charSelect':
          if (this.game.mode !== 'attract') this.game.returnToAttract();
          this.updateCharacterScreen();
          break;
        case 'trackSelect':
          if (this.game.mode !== 'attract') this.game.returnToAttract(this.selectedTrackId());
          this.updateTrackScreen();
          break;
        case 'championship':
          if (this.game.mode !== 'attract') this.game.returnToAttract();
          this.updateChampionshipScreen();
          break;
        case 'highScores':
          this.renderHighScores();
          break;
        case 'settings':
          this.refreshSettingsUI();
          break;
        case 'pause':
          this.updatePauseScreen(false);
          break;
      }

      this.refreshTouchVisibility();
    }

    refreshTouchVisibility() {
      const mode = this.storage.settings.touchControls;
      const show = this.screen === 'race' && !this.game.paused && this.input.shouldShowTouch(mode);
      this.input.setTouchControlsVisible(show);
    }

    selectedChar() {
      return MM.CHARACTERS[this.selectedCharIndex] || MM.CHARACTERS[0];
    }

    selectedTrackId() {
      return MM.TRACKS[this.selectedTrackIndex].id;
    }

    // -----------------------------------------------------------------------
    // UI wiring
    // -----------------------------------------------------------------------
    uiClick(id, fn) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.audio.init();
        this.audio.play('uiClick');
        fn();
      });
    }

    bindUI() {
      // Main Menu
      this.uiClick('btn-quick-race', () => {
        this.flowMode = 'quick';
        this.charMode = 'quick';
        this.showScreen('charSelect');
      });
      this.uiClick('btn-championship', () => {
        this.flowMode = 'championship';
        this.charMode = 'championship';
        this.showScreen('charSelect');
      });
      this.uiClick('btn-resume-champ', () => {
        if (this.champ) {
          if (this.champ.finished || this.champ.completedRounds >= 3) {
            this.champ = null;
          } else {
            this.showScreen('championship');
          }
        }
      });
      this.uiClick('btn-high-scores', () => {
        this.resetConfirmButtons();
        this.showScreen('highScores');
      });
      this.uiClick('btn-settings', () => {
        this.resetConfirmButtons();
        this.showScreen('settings');
      });
      this.uiClick('btn-open-howto', () => this.openHowTo());
      this.uiClick('btn-howto-close', () => this.closeHowTo());
      this.uiClick('btn-browse-riders', () => {
        this.flowMode = 'browse';
        this.charMode = 'browse';
        this.showScreen('charSelect');
      });

      // Global mute buttons
      this.uiClick('btn-global-mute', () => this.toggleMute());
      this.uiClick('btn-hud-mute', () => this.toggleMute());

      // Character Selection
      this.uiClick('btn-char-back', () => {
        if (this.charMode === 'championship') this.showScreen('main');
        else this.showScreen('main');
      });
      this.uiClick('btn-char-prev', () => this.selectCharRelative(-1));
      this.uiClick('btn-char-next', () => this.selectCharRelative(1));
      this.uiClick('btn-rev-engine', () => this.revEngine());
      this.uiClick('btn-char-confirm', () => this.confirmCharacter());

      // Track Selection
      this.uiClick('btn-track-back', () => {
        this.charMode = this.flowMode === 'championship' ? 'championship' : 'quick';
        this.showScreen('charSelect');
      });
      this.uiClick('btn-track-confirm', () => this.startQuickRace());

      document.querySelectorAll('[data-ai-count]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.init();
          this.audio.play('uiClick');
          this.aiCount = MM.clamp(parseInt(btn.getAttribute('data-ai-count'), 10) || 4, 3, 5);
          this.storage.updateSettings({ aiCount: this.aiCount });
          this.updateOptionButtons();
        });
      });
      document.querySelectorAll('[data-difficulty]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.init();
          this.audio.play('uiClick');
          this.difficulty = btn.getAttribute('data-difficulty') || 'rookie';
          this.storage.updateSettings({ difficulty: this.difficulty });
          this.updateOptionButtons();
        });
      });

      // Championship Hub
      this.uiClick('btn-champ-back', () => {
        this.showScreen('main');
      });
      this.uiClick('btn-champ-restart', () => {
        this.createNewChamp(this.champ ? this.champ.playerCharId : this.selectedChar().id);
        this.showScreen('championship');
      });
      this.uiClick('btn-champ-race', () => {
        if (!this.champ || this.champ.finished || this.champ.completedRounds >= 3) {
          const cid = this.champ ? this.champ.playerCharId : this.selectedChar().id;
          this.createNewChamp(cid);
        }
        this.startChampionshipRound();
      });

      // Pause
      this.uiClick('btn-resume', () => this.resumeRace());
      this.uiClick('btn-restart', () => this.restartRace());
      this.uiClick('btn-pause-mute', () => this.toggleMute());
      this.uiClick('btn-pause-touch', () => this.cycleTouchMode());
      this.uiClick('btn-quit', () => {
        this.game.setPaused(false);
        this.showScreen('main');
      });

      // Results
      this.uiClick('btn-res-menu', () => this.showScreen('main'));
      this.uiClick('btn-res-continue', () => {
        if (this.lastResults && this.lastResults.mode === 'championship') {
          this.showScreen('championship');
        } else if (this.lastQuickConfig) {
          this.game.startRace(Object.assign({}, this.lastQuickConfig));
          this.showScreen('race');
        } else {
          this.startQuickRace();
        }
      });
      this.uiClick('btn-res-new-race', () => {
        this.flowMode = 'quick';
        this.charMode = 'quick';
        this.showScreen('trackSelect');
      });
      this.uiClick('btn-res-change-char', () => {
        this.flowMode = 'quick';
        this.charMode = 'quick';
        this.showScreen('charSelect');
      });

      // High Scores
      this.uiClick('btn-hs-back', () => this.showScreen('main'));
      this.uiClick('btn-hs-reset', () => {
        const btn = document.getElementById('btn-hs-reset');
        if (!btn.classList.contains('confirming')) {
          btn.classList.add('confirming');
          btn.textContent = 'CONFIRM RESET?';
          this.scheduleConfirmReset(btn, 'RESET RECORDS');
          return;
        }
        this.clearConfirmTimer(btn);
        this.storage.resetScores();
        this.storage.saveActiveChampionship(null);
        this.champ = null;
        btn.classList.remove('confirming');
        btn.textContent = 'RESET RECORDS';
        this.renderHighScores();
        this.refreshMainMenu();
      });

      // Settings
      this.uiClick('btn-settings-back', () => this.showScreen('main'));
      this.uiClick('set-mute', () => this.toggleMute());
      this.uiClick('set-shake', () => {
        const next = !this.storage.settings.screenShake;
        this.storage.updateSettings({ screenShake: next });
        this.refreshSettingsUI();
      });

      const vol = document.getElementById('set-volume');
      vol.addEventListener('input', () => {
        this.audio.init();
        const v = MM.clamp(parseFloat(vol.value) / 100, 0, 1);
        if (v > 0 && this.audio.muted) {
          this.audio.setMuted(false);
          this.storage.updateSettings({ muted: false });
        }
        this.audio.setVolume(v);
        this.storage.updateSettings({ volume: v });
        this.refreshSettingsUI();
        this.refreshMuteButtons();
      });

      document.querySelectorAll('[data-set-diff]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.play('uiClick');
          const d = btn.getAttribute('data-set-diff');
          this.storage.updateSettings({ difficulty: d });
          this.difficulty = d;
          this.refreshSettingsUI();
        });
      });
      document.querySelectorAll('[data-set-ai]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.play('uiClick');
          const n = parseInt(btn.getAttribute('data-set-ai'), 10);
          this.storage.updateSettings({ aiCount: n });
          this.aiCount = n;
          this.refreshSettingsUI();
        });
      });
      document.querySelectorAll('[data-set-touch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.play('uiClick');
          const m = btn.getAttribute('data-set-touch');
          this.storage.updateSettings({ touchControls: m });
          this.refreshSettingsUI();
          this.refreshTouchVisibility();
        });
      });

      this.uiClick('btn-settings-reset', () => {
        const btn = document.getElementById('btn-settings-reset');
        if (!btn.classList.contains('confirming')) {
          btn.classList.add('confirming');
          btn.textContent = 'CONFIRM WIPE?';
          this.scheduleConfirmReset(btn, 'RESET ALL');
          return;
        }
        this.clearConfirmTimer(btn);
        this.storage.resetAll();
        this.champ = null;
        this.aiCount = this.storage.settings.aiCount;
        this.difficulty = this.storage.settings.difficulty;
        this.applyAudioSettings();
        btn.classList.remove('confirming');
        btn.textContent = 'RESET ALL';
        this.refreshSettingsUI();
      });

      // Lifecycle events
      window.addEventListener('resize', () => this.resizeStage());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resizeStage(), 60));

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.audio.suspendForHiddenTab();
          this.autoPauseForInactivity('Tab hidden');
          this.input.clearAll();
        } else {
          this.audio.resumeFromHiddenTab();
          this.game._lastNow = performance.now();
        }
      });

      window.addEventListener('blur', () => {
        this.autoPauseForInactivity('Window unfocused');
      });

      window.addEventListener('pagehide', () => {
        this.game.setPaused(true);
      });
    }

    scheduleConfirmReset(btn, defaultText) {
      this.clearConfirmTimer(btn);
      btn._resetTimer = setTimeout(() => {
        btn.classList.remove('confirming');
        btn.textContent = defaultText;
      }, 3500);
    }

    clearConfirmTimer(btn) {
      if (btn && btn._resetTimer) {
        clearTimeout(btn._resetTimer);
        btn._resetTimer = null;
      }
    }

    resetConfirmButtons() {
      [['btn-hs-reset', 'RESET RECORDS'], ['btn-settings-reset', 'RESET ALL']].forEach(([id, txt]) => {
        const b = document.getElementById(id);
        this.clearConfirmTimer(b);
        b.classList.remove('confirming');
        b.textContent = txt;
      });
    }

    autoPauseForInactivity(reason) {
      if (this.screen === 'race' && this.game.mode === 'race' && !this.game.paused) {
        if (this.game.state === 'countdown' || this.game.state === 'racing' || this.game.state === 'finishing') {
          this.pauseRace(true, reason);
        }
      }
    }

    // -----------------------------------------------------------------------
    // Global keyboard navigation
    // -----------------------------------------------------------------------
    bindGlobalKeys() {
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        const modalOpen = !document.getElementById('modal-howto').classList.contains('hidden');

        if (modalOpen) {
          if (e.code === 'Escape' || e.code === 'Enter') {
            e.preventDefault();
            this.closeHowTo();
          }
          return;
        }

        if (this.screen === 'charSelect') {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            e.preventDefault();
            this.selectCharRelative(-1);
          } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            e.preventDefault();
            this.selectCharRelative(1);
          } else if (e.code === 'Enter') {
            e.preventDefault();
            this.confirmCharacter();
          }
        } else if (this.screen === 'trackSelect') {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            e.preventDefault();
            this.selectTrackRelative(-1);
          } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            e.preventDefault();
            this.selectTrackRelative(1);
          } else if (e.code === 'Enter') {
            e.preventDefault();
            this.startQuickRace();
          }
        } else if (this.screen === 'main' && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
          // Move focus among visible main menu buttons.
          const btns = Array.from(document.querySelectorAll('#screen-main .btn')).filter((b) => !b.classList.contains('hidden'));
          if (btns.length) {
            const idx = btns.indexOf(document.activeElement);
            const next = idx === -1 ? 0 : (idx + (e.code === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
            e.preventDefault();
            btns[next].focus();
          }
        } else if (this.screen === 'pause' && e.code === 'Enter') {
          e.preventDefault();
          this.resumeRace();
        }
      });
    }

    handlePauseKey(code) {
      const modalOpen = !document.getElementById('modal-howto').classList.contains('hidden');
      if (modalOpen) {
        if (code === 'Escape' || code === 'TouchPause') this.closeHowTo();
        return;
      }

      if (this.screen === 'race') {
        this.togglePause();
      } else if (this.screen === 'pause') {
        this.resumeRace();
      } else if (code === 'Escape') {
        if (this.screen === 'charSelect') this.showScreen('main');
        else if (this.screen === 'trackSelect') this.showScreen('charSelect');
        else if (this.screen === 'championship') this.showScreen('main');
        else if (this.screen === 'highScores' || this.screen === 'settings') this.showScreen('main');
      }
    }

    // -----------------------------------------------------------------------
    // Audio / mute
    // -----------------------------------------------------------------------
    toggleMute() {
      this.audio.init();
      const muted = this.audio.toggleMute();
      this.storage.updateSettings({ muted: muted });
      if (!muted) this.audio.play('uiClick');
      this.refreshMuteButtons();
      this.refreshSettingsUI();
    }

    refreshMuteButtons() {
      const muted = this.audio.muted || this.storage.settings.muted;
      const label = muted ? 'SFX OFF' : 'SFX ON';
      const g = document.getElementById('btn-global-mute');
      if (g) {
        g.textContent = label;
        g.classList.toggle('muted', muted);
      }
      const hm = document.getElementById('btn-hud-mute');
      if (hm) hm.textContent = muted ? 'MUTED' : 'SFX ON';
      const pm = document.getElementById('btn-pause-mute');
      if (pm) pm.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      const sm = document.getElementById('set-mute');
      if (sm) sm.textContent = muted ? 'MUTED' : 'SOUND ON';
    }

    cycleTouchMode() {
      const order = ['auto', 'on', 'off'];
      const cur = this.storage.settings.touchControls || 'auto';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.storage.updateSettings({ touchControls: next });
      this.updatePauseScreen(false);
      this.refreshTouchVisibility();
    }

    // -----------------------------------------------------------------------
    // Main menu / How to Play
    // -----------------------------------------------------------------------
    refreshMainMenu() {
      const d = this.storage.data;
      document.getElementById('menu-high-score').textContent = d.highScore.toLocaleString('en-US');
      document.getElementById('menu-races').textContent = d.totalRaces;
      document.getElementById('menu-wins').textContent = d.totalVictories;
      document.getElementById('menu-titles').textContent = d.championship.titlesWon;

      const cont = document.getElementById('btn-resume-champ');
      if (this.champ && !this.champ.finished && this.champ.completedRounds < 3) {
        cont.classList.remove('hidden');
        cont.textContent = 'CONTINUE CHAMPIONSHIP (ROUND ' + (this.champ.completedRounds + 1) + '/3)';
      } else {
        cont.classList.add('hidden');
      }
      this.refreshMuteButtons();
    }

    openHowTo() {
      document.getElementById('modal-howto').classList.remove('hidden');
    }

    closeHowTo() {
      document.getElementById('modal-howto').classList.add('hidden');
    }

    // -----------------------------------------------------------------------
    // Character Selection
    // -----------------------------------------------------------------------
    buildCharacterRoster() {
      const wrap = document.getElementById('char-roster');
      wrap.innerHTML = '';
      this.rosterCards = [];
      MM.CHARACTERS.forEach((ch, idx) => {
        const card = document.createElement('div');
        card.className = 'roster-card';
        card.setAttribute('data-char-id', ch.id);
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');

        const cv = document.createElement('canvas');
        cv.width = 64;
        cv.height = 64;
        MM.Art.drawPortrait(cv.getContext('2d'), ch.id, 0, 0, 64);

        const nm = document.createElement('div');
        nm.className = 'rc-name';
        nm.textContent = ch.name;

        card.appendChild(cv);
        card.appendChild(nm);
        card.addEventListener('click', () => {
          this.audio.init();
          this.audio.play('uiMove');
          this.selectedCharIndex = idx;
          this.revTimer = 0.35;
          this.updateCharacterScreen();
        });
        card.addEventListener('keydown', (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            this.selectedCharIndex = idx;
            this.confirmCharacter();
          }
        });
        wrap.appendChild(card);
        this.rosterCards.push(card);
      });
    }

    selectCharRelative(delta) {
      const n = MM.CHARACTERS.length;
      this.selectedCharIndex = (this.selectedCharIndex + delta + n) % n;
      this.revTimer = 0.4;
      this.audio.play('uiMove');
      this.updateCharacterScreen();
    }

    revEngine() {
      this.audio.init();
      this.revTimer = 1.25;
      this.audio.play('nitro');
    }

    updateCharacterScreen() {
      const ch = this.selectedChar();
      const mode = this.charMode;

      const modeLabels = {
        quick: 'QUICK RACE — STEP 1 OF 2',
        championship: 'CHAMPIONSHIP — SELECT RIDER',
        browse: 'RIDER GARAGE — BROWSE'
      };
      document.getElementById('char-mode-label').textContent = modeLabels[mode] || 'QUICK RACE';

      const confirmLabels = {
        quick: 'CHOOSE TRACK ›',
        championship: 'CONFIRM RIDER ›',
        browse: 'RACE AS ' + ch.name + ' ›'
      };
      document.getElementById('btn-char-confirm').innerHTML = confirmLabels[mode] || 'CONFIRM ›';

      // Portrait
      const pc = document.getElementById('char-portrait-canvas');
      const pctx = pc.getContext('2d');
      pctx.clearRect(0, 0, pc.width, pc.height);
      MM.Art.drawPortrait(pctx, ch.id, 0, 0, pc.width);

      document.getElementById('char-index-badge').textContent = (this.selectedCharIndex + 1) + ' / 6';
      const nameEl = document.getElementById('char-name');
      nameEl.textContent = ch.name;
      nameEl.style.color = ch.colors.secondary === '#2c313c' ? '#f8fafc' : ch.colors.primary;
      if (ch.id === 'shadow' || ch.id === 'vex') nameEl.style.color = ch.colors.secondary;
      document.getElementById('char-title').textContent = ch.title;
      document.getElementById('char-bio').textContent = ch.bio;

      // Stat bars (10 max)
      ['speed', 'acceleration', 'handling', 'durability'].forEach((k) => {
        const val = ch.stats[k];
        const fill = document.getElementById('stat-' + k);
        fill.style.width = (val * 10) + '%';
        fill.style.background = val >= 8
          ? 'linear-gradient(90deg, #f59e0b, #ffd400)'
          : val >= 6
            ? 'linear-gradient(90deg, #0ea5e9, #00f0ff)'
            : 'linear-gradient(90deg, #64748b, #94a3b8)';
        document.getElementById('stat-val-' + k).textContent = val;
      });

      // Ability card
      const sc = document.getElementById('char-special-canvas');
      const sctx = sc.getContext('2d');
      sctx.clearRect(0, 0, sc.width, sc.height);
      MM.Art.drawSpecialIcon(sctx, ch.id, 2, 2, sc.width - 4);
      document.getElementById('char-ability-name').textContent = ch.ability.name;
      document.getElementById('char-ability-cd').textContent = ch.ability.cooldown + 's CD';
      document.getElementById('char-ability-desc').textContent = ch.ability.description;
      document.getElementById('char-passive').textContent = ch.passive;

      // Roster highlight
      this.rosterCards.forEach((card, idx) => {
        card.classList.toggle('selected', idx === this.selectedCharIndex);
      });
    }

    confirmCharacter() {
      const ch = this.selectedChar();
      this.storage.setLastSelection(ch.id, this.storage.data.lastTrackId);
      if (this.charMode === 'championship') {
        this.flowMode = 'championship';
        this.createNewChamp(ch.id);
        this.showScreen('championship');
      } else {
        this.flowMode = 'quick';
        this.charMode = 'quick';
        this.showScreen('trackSelect');
      }
    }

    drawCharShowcase(dt) {
      const cv = document.getElementById('char-showcase-canvas');
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const ch = this.selectedChar();
      const w = cv.width, h = cv.height;
      this.showcaseTime += dt;
      const t = this.showcaseTime;
      const rev = this.revTimer > 0;
      if (this.revTimer > 0) this.revTimer = Math.max(0, this.revTimer - dt);

      ctx.clearRect(0, 0, w, h);

      // Garage gradient backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#101830');
      bg.addColorStop(0.7, '#18223e');
      bg.addColorStop(1, '#0b1020');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Colored rim glow
      const glow = ctx.createRadialGradient(w * 0.48, h * 0.52, 10, w * 0.48, h * 0.52, 175);
      glow.addColorStop(0, ch.colors.primary + '44');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Diagonal speed/garage stripes
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 14;
      const off = (t * (rev ? 360 : 40)) % 60;
      for (let x = -100; x < w + 100; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x + off, h);
        ctx.lineTo(x + 90 + off, 0);
        ctx.stroke();
      }
      ctx.restore();

      // Floor platform & grid
      const floorY = h - 34;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(w * 0.48, floorY + 6, 165, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ch.colors.secondary === '#2c313c' ? ch.colors.accent : ch.colors.secondary;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(w * 0.48, floorY + 6, 165, 18, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Bike + rider (facing right in showcase art? Check Art orientation below)
      MM.Art.drawShowcaseBike(ctx, ch.id, w * 0.48, floorY - 2, 0.88, t, rev);

      // Top-left bike model tag
      ctx.fillStyle = 'rgba(8,12,24,0.7)';
      MM.Art.roundRect(ctx, 10, 10, 150, 24, 6);
      ctx.fill();
      ctx.fillStyle = ch.colors.secondary === '#2c313c' ? '#ffd166' : ch.colors.secondary;
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.bikeStyle.toUpperCase() + ' CLASS', 18, 22);

      if (rev) {
        // Revving sound waveform bars
        ctx.fillStyle = '#ffd400';
        for (let i = 0; i < 6; i++) {
          const bh = 8 + Math.abs(Math.sin(t * 40 + i)) * 22;
          ctx.fillRect(16 + i * 8, 48 - bh * 0.5, 5, bh);
        }
        this.audio.updateEngine(0.85 + Math.sin(t * 30) * 0.12, 1, true, true);
      } else {
        this.audio.updateEngine(0.12, 0, false, false);
      }
    }

    // -----------------------------------------------------------------------
    // Track Selection
    // -----------------------------------------------------------------------
    buildTrackCards() {
      const wrap = document.getElementById('track-cards');
      wrap.innerHTML = '';
      this.trackCards = [];
      MM.TRACKS.forEach((t, idx) => {
        const card = document.createElement('div');
        card.className = 'track-card';
        card.setAttribute('data-track-id', t.id);
        card.style.setProperty('--tc-accent', t.difficultyColor);

        const top = document.createElement('div');
        top.className = 'tc-top';
        const name = document.createElement('span');
        name.className = 'tc-name';
        name.textContent = t.name;
        const diff = document.createElement('span');
        diff.className = 'tc-diff';
        diff.style.color = t.difficultyColor;
        diff.style.border = '1px solid ' + t.difficultyColor;
        diff.textContent = t.difficultyLabel;
        top.appendChild(name);
        top.appendChild(diff);

        const tag = document.createElement('div');
        tag.className = 'tc-tagline';
        tag.textContent = t.tagline;

        const meta = document.createElement('div');
        meta.className = 'tc-meta';
        meta.innerHTML = 'Length: <b>' + (t.length / 10000).toFixed(2) + ' km/lap</b> &bull; 3 laps &bull; Hazards: ' + t.hazards.length;

        card.appendChild(top);
        card.appendChild(tag);
        card.appendChild(meta);
        card.addEventListener('click', () => {
          this.audio.init();
          this.audio.play('uiMove');
          this.selectedTrackIndex = idx;
          this.updateTrackScreen();
        });
        wrap.appendChild(card);
        this.trackCards.push(card);
      });
    }

    selectTrackRelative(delta) {
      const n = MM.TRACKS.length;
      this.selectedTrackIndex = (this.selectedTrackIndex + delta + n) % n;
      this.audio.play('uiMove');
      this.updateTrackScreen();
    }

    updateOptionButtons() {
      document.querySelectorAll('[data-ai-count]').forEach((b) => {
        b.classList.toggle('active', parseInt(b.getAttribute('data-ai-count'), 10) === this.aiCount);
      });
      document.querySelectorAll('[data-difficulty]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-difficulty') === this.difficulty);
      });
    }

    updateTrackScreen() {
      const t = MM.TRACKS[this.selectedTrackIndex];
      this.trackCards.forEach((card, idx) => {
        card.classList.toggle('selected', idx === this.selectedTrackIndex);
      });
      this.updateOptionButtons();

      const ch = this.selectedChar();
      document.getElementById('track-rider-name').textContent = ch.name;
      document.getElementById('track-rider-special').textContent = ch.ability.name;

      const diffEl = document.getElementById('track-detail-diff');
      diffEl.textContent = t.difficultyLabel;
      diffEl.style.color = t.difficultyColor;
      diffEl.style.borderColor = t.difficultyColor;

      document.getElementById('track-detail-name').textContent = t.name;
      document.getElementById('track-detail-desc').textContent = t.description;

      const hz = document.getElementById('track-hazards');
      hz.innerHTML = '';
      t.hazards.forEach((h) => {
        const pill = document.createElement('span');
        pill.className = 'hazard-pill';
        pill.textContent = h;
        hz.appendChild(pill);
      });

      if (this.previewTrackId !== t.id) {
        this.previewTrackId = t.id;
        this.previewTrack = new MM.Track(t.id);
      }
    }

    drawTrackPreview(dt) {
      const cv = document.getElementById('track-preview-canvas');
      if (!cv || !this.previewTrack) return;
      const ctx = cv.getContext('2d');
      this.previewTrack.renderShowcase(ctx, cv.width, cv.height, this.timeNow());

      // Circuit outline overlay in bottom-left corner
      ctx.save();
      ctx.fillStyle = 'rgba(8,12,24,0.78)';
      MM.Art.roundRect(ctx, 8, cv.height - 104, 128, 96, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,240,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      this.previewTrack.drawStaticCircuitMap(ctx, 72, cv.height - 52, 108, 82);
      ctx.restore();
    }

    timeNow() {
      return performance.now() / 1000;
    }

    startQuickRace() {
      const ch = this.selectedChar();
      const t = MM.TRACKS[this.selectedTrackIndex];
      this.storage.setLastSelection(ch.id, t.id);

      this.lastQuickConfig = {
        characterId: ch.id,
        trackId: t.id,
        aiCount: this.aiCount,
        difficulty: this.difficulty,
        mode: 'quick'
      };

      this.audio.init();
      this.game.startRace(Object.assign({}, this.lastQuickConfig));
      this.showScreen('race');
    }

    // -----------------------------------------------------------------------
    // Championship season
    // -----------------------------------------------------------------------
    startChampionshipRound() {
      if (!this.champ || this.champ.completedRounds >= 3) return;
      const roundIdx = this.champ.completedRounds;
      const trackId = this.champ.tracks[roundIdx];

      // Keep selector synced so retry/change-screen use current rider.
      this.selectedCharIndex = MM.getCharacterIndex(this.champ.playerCharId);
      this.selectedTrackIndex = Math.max(0, MM.TRACKS.findIndex((t) => t.id === trackId));
      this.storage.setLastSelection(this.champ.playerCharId, trackId);

      const cfg = {
        characterId: this.champ.playerCharId,
        trackId: trackId,
        aiCount: 5,
        aiCharacters: this.champ.aiCharIds.slice(),
        difficulty: this.champ.difficulty || this.storage.settings.difficulty || 'rookie',
        mode: 'championship',
        round: roundIdx + 1
      };
      this.lastQuickConfig = Object.assign({}, cfg); // used only for restart of same race
      this.audio.init();
      this.game.startRace(cfg);
      this.showScreen('race');
    }

    sortedChampEntries() {
      if (!this.champ) return [];
      return this.champ.entries.slice().sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return (a.totalTime || 0) - (b.totalTime || 0);
      });
    }

    applyChampionshipRound(results) {
      if (!this.champ) return;
      results.standings.forEach((st) => {
        const entry = this.champ.entries.find((e) => e.characterId === st.characterId);
        if (!entry) return;
        const pts = MM.championshipPointsFor(st.place);
        entry.points += pts;
        if (st.place === 1 && !st.dnf) entry.wins += 1;
        entry.racePoints.push(pts);
        entry.totalTime += st.time || 0;
      });

      this.champ.completedRounds += 1;
      const playerEntry = this.champ.entries.find((e) => e.characterId === this.champ.playerCharId);

      if (this.champ.completedRounds >= this.champ.tracks.length) {
        this.champ.finished = true;
        const sorted = this.sortedChampEntries();
        const winner = sorted[0];
        const playerWon = !!winner.isPlayer;
        const winnerChar = MM.getCharacter(winner.characterId);
        this.storage.recordChampionship({
          playerWon: playerWon,
          winnerCharacterId: winner.characterId,
          winnerName: playerWon ? 'YOU (' + winnerChar.name + ')' : winnerChar.name,
          playerPoints: playerEntry ? playerEntry.points : 0,
          winnerPoints: winner.points
        });
      } else {
        this.storage.saveActiveChampionship(this.champ);
      }
    }

    updateChampionshipScreen() {
      if (!this.champ) {
        this.createNewChamp(this.selectedChar().id);
      }
      const champ = this.champ;
      const pChar = MM.getCharacter(champ.playerCharId);
      const pc = document.getElementById('champ-player-portrait');
      const ctx = pc.getContext('2d');
      ctx.clearRect(0, 0, pc.width, pc.height);
      MM.Art.drawPortrait(ctx, pChar.id, 0, 0, pc.width);
      document.getElementById('champ-player-name').textContent = pChar.name;

      const sorted = this.sortedChampEntries();
      const playerRank = sorted.findIndex((e) => e.isPlayer) + 1;
      document.getElementById('champ-status-pill').textContent = champ.finished
        ? 'SEASON COMPLETE'
        : 'ROUND ' + (champ.completedRounds + 1) + ' OF 3 • YOUR RANK: ' + playerRank;

      // Round cards
      const roundsEl = document.getElementById('champ-rounds');
      roundsEl.innerHTML = '';
      champ.tracks.forEach((tid, idx) => {
        const t = MM.getTrackDef(tid);
        const card = document.createElement('div');
        card.className = 'champ-round-card';
        if (idx < champ.completedRounds) card.classList.add('done');
        else if (idx === champ.completedRounds && !champ.finished) card.classList.add('current');

        const left = document.createElement('div');
        left.innerHTML = '<div class="crnd-num">ROUND ' + (idx + 1) + ' • ' + t.difficultyLabel + '</div><div class="crnd-name">' + t.name + '</div>';

        const right = document.createElement('div');
        right.className = 'crnd-state';
        const pEntry = champ.entries.find((e) => e.isPlayer);
        const pts = pEntry && pEntry.racePoints[idx] !== undefined ? pEntry.racePoints[idx] : null;
        right.textContent = idx < champ.completedRounds
          ? (pts !== null ? '+' + pts + ' PTS' : 'DONE')
          : idx === champ.completedRounds ? 'NEXT' : 'LOCKED';

        card.appendChild(left);
        card.appendChild(right);
        roundsEl.appendChild(card);
      });

      // Standings table
      const tbody = document.getElementById('champ-standings-body');
      tbody.innerHTML = '';
      sorted.forEach((e, idx) => {
        const ch = MM.getCharacter(e.characterId);
        const tr = document.createElement('tr');
        if (e.isPlayer) tr.className = 'player-row';
        const r0 = e.racePoints[0] !== undefined ? e.racePoints[0] : '–';
        const r1 = e.racePoints[1] !== undefined ? e.racePoints[1] : '–';
        const r2 = e.racePoints[2] !== undefined ? e.racePoints[2] : '–';
        tr.innerHTML =
          '<td>' + (idx + 1) + '</td>' +
          '<td>' + (e.isPlayer ? 'YOU (' + ch.name + ')' : ch.name) + '</td>' +
          '<td>' + r0 + '</td><td>' + r1 + '</td><td>' + r2 + '</td>' +
          '<td><strong>' + e.points + '</strong></td>';
        tbody.appendChild(tr);
      });

      // Champion banner & action button
      const banner = document.getElementById('champ-champion-banner');
      const raceBtn = document.getElementById('btn-champ-race');
      if (champ.finished || champ.completedRounds >= champ.tracks.length) {
        const winner = sorted[0];
        const wChar = MM.getCharacter(winner.characterId);
        banner.classList.remove('hidden');
        banner.innerHTML = '🏆 CHAMPION: ' +
          (winner.isPlayer ? 'YOU — ' + wChar.name + '!' : wChar.name) +
          ' (' + winner.points + ' pts)<br>' +
          (winner.isPlayer ? 'The Road Warriors crown is yours!' : 'You scored ' + (playerEntryPoints(champ)) + ' pts — race again to take the crown!');
        document.getElementById('champ-table-title').textContent = 'FINAL CHAMPIONSHIP STANDINGS';
        raceBtn.textContent = 'NEW CHAMPIONSHIP';
      } else {
        banner.classList.add('hidden');
        document.getElementById('champ-table-title').textContent = 'CHAMPIONSHIP STANDINGS';
        const nextTrack = MM.getTrackDef(champ.tracks[champ.completedRounds]);
        raceBtn.textContent = 'START ROUND ' + (champ.completedRounds + 1) + ': ' + nextTrack.name;
      }
    }

    // -----------------------------------------------------------------------
    // Race flow (pause, resume, restart, complete)
    // -----------------------------------------------------------------------
    togglePause() {
      if (this.screen === 'race' && this.game.mode === 'race' && !this.game.paused) {
        this.pauseRace(false);
      } else if (this.screen === 'pause' || this.game.paused) {
        this.resumeRace();
      }
    }

    pauseRace(auto, reason) {
      if (this.game.mode !== 'race') return;
      if (this.game.state !== 'countdown' && this.game.state !== 'racing' && this.game.state !== 'finishing') return;
      this.game.setPaused(true);
      this.updatePauseScreen(!!auto, reason);
      this.showScreen('pause');
      this.updatePauseScreen(!!auto, reason); // re-apply since showScreen sets default text
    }

    updatePauseScreen(auto, reason) {
      const g = this.game;
      const trackName = g.track ? g.track.def.name : '';
      const p = g.player;
      const lapTxt = p ? 'LAP ' + p.lap + ' / ' + g.totalLaps : '';
      document.getElementById('pause-subinfo').textContent =
        (auto ? 'AUTO-PAUSED (' + (reason || 'INACTIVE') + ') • ' : '') + trackName + ' • ' + lapTxt;

      const muted = this.audio.muted || this.storage.settings.muted;
      document.getElementById('btn-pause-mute').textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      const tc = (this.storage.settings.touchControls || 'auto').toUpperCase();
      document.getElementById('btn-pause-touch').textContent = 'TOUCH: ' + tc;
    }

    resumeRace() {
      if (this.game.mode !== 'race') {
        this.showScreen('main');
        return;
      }
      this.game.setPaused(false);
      this.input.clearLatches();
      this.showScreen('race');
      this.refreshTouchVisibility();
    }

    restartRace() {
      if (this.game.mode !== 'race') return;
      this.game.setPaused(false);
      // Re-launch exact same configuration.
      this.game.startRace(Object.assign({}, this.game.raceConfig));
      this.showScreen('race');
    }

    handleRaceComplete(results) {
      const prevHigh = this.storage.data.highScore || 0;
      this.storage.recordRace({
        score: results.score,
        characterId: results.characterId,
        trackId: results.trackId,
        position: results.position,
        totalRacers: results.totalRacers,
        time: results.dnf ? 0 : results.time,
        mode: results.mode,
        dnf: results.dnf
      });
      this.isNewRecord = results.score > prevHigh && results.score > 0;
      this.lastResults = results;

      if (results.mode === 'championship') {
        this.applyChampionshipRound(results);
      }

      this.showScreen('results');
      this.renderResults(results);
    }

    renderResults(results) {
      const isChamp = results.mode === 'championship';
      const headline = document.getElementById('res-headline');
      if (results.dnf) {
        headline.textContent = 'WRECKED — DNF';
        headline.style.color = '#ff4d6d';
      } else if (results.position === 1) {
        headline.textContent = 'VICTORY!';
        headline.style.color = '#ffd400';
      } else {
        headline.textContent = MM.ordinal(results.position).toUpperCase() + ' PLACE';
        headline.style.color = results.position <= 3 ? '#38bdf8' : '#f8fafc';
      }

      const modeTxt = isChamp ? 'Championship • Round ' + (this.champ ? this.champ.completedRounds : '') : 'Quick Race';
      document.getElementById('res-subhead').textContent =
        results.trackName + ' • ' + modeTxt + ' • ' + MM.getCharacter(results.characterId).name;

      document.getElementById('res-total-score-top').textContent = results.score.toLocaleString('en-US');
      document.getElementById('res-new-record').classList.toggle('hidden', !this.isNewRecord);

      // Standings table
      document.getElementById('res-th-last').textContent = isChamp ? 'PTS' : 'SCORE';
      const tbody = document.getElementById('res-standings-body');
      tbody.innerHTML = '';
      results.standings.forEach((st) => {
        const tr = document.createElement('tr');
        if (st.isPlayer) tr.className = 'player-row';
        else if (st.dnf) tr.className = 'elim-row';
        const timeStr = st.dnf ? 'WRECKED' : (st.finished ? MM.formatTime(st.time) : MM.formatTime(st.time) + '*');
        const lastVal = isChamp ? MM.championshipPointsFor(st.place) : (st.isPlayer ? results.score.toLocaleString('en-US') : '—');
        tr.innerHTML =
          '<td>' + MM.ordinal(st.place) + '</td>' +
          '<td>' + st.shortName + '</td>' +
          '<td>' + timeStr + '</td>' +
          '<td>' + lastVal + '</td>';
        tbody.appendChild(tr);
      });

      // Score breakdown
      const sp = results.scoreParts;
      document.getElementById('res-pts-position').textContent = '+' + sp.position;
      document.getElementById('res-pts-laps').textContent = '+' + sp.laps;
      document.getElementById('res-pts-powerups').textContent = '+' + sp.powerups;
      document.getElementById('res-pts-combat').textContent = '+' + sp.combat;
      document.getElementById('res-pts-skill').textContent = '+' + sp.skill;
      document.getElementById('res-clean-label').textContent = results.dnf
        ? 'Clean race bonus (DNF)'
        : results.crashCount === 0
          ? 'Clean race bonus (0 crashes!)'
          : 'Clean race bonus (' + results.crashCount + ' crashes)';
      document.getElementById('res-pts-clean').textContent = sp.clean > 0 ? '+' + sp.clean : '+0';
      document.getElementById('res-total-score').textContent = results.score.toLocaleString('en-US');

      const d = this.storage.data;
      document.getElementById('res-career-stats').innerHTML =
        'High Score: <b>' + d.highScore.toLocaleString('en-US') + '</b> &bull; Career Wins: <b>' + d.totalVictories + '</b> / ' + d.totalRaces + ' races';

      // Championship info & button states
      const champBox = document.getElementById('res-champ-box');
      const btnCont = document.getElementById('btn-res-continue');
      const btnNewTrack = document.getElementById('btn-res-new-race');
      const btnChangeChar = document.getElementById('btn-res-change-char');

      if (isChamp && this.champ) {
        champBox.classList.remove('hidden');
        const sorted = this.sortedChampEntries();
        const playerRank = sorted.findIndex((e) => e.isPlayer) + 1;
        const pEntry = this.champ.entries.find((e) => e.isPlayer);
        if (this.champ.finished || this.champ.completedRounds >= 3) {
          const winner = sorted[0];
          champBox.innerHTML = '<b>SEASON COMPLETE!</b> Champion: ' + (winner.isPlayer ? 'YOU' : MM.getCharacter(winner.characterId).name) +
            ' • You finished #' + playerRank + ' with ' + (pEntry ? pEntry.points : 0) + ' pts.';
          btnCont.textContent = 'FINAL STANDINGS ›';
        } else {
          champBox.innerHTML = '<b>After Round ' + this.champ.completedRounds + '/3:</b> You are #' + playerRank +
            ' with ' + (pEntry ? pEntry.points : 0) + ' pts. Next: ' +
            MM.getTrackDef(this.champ.tracks[this.champ.completedRounds]).name + '.';
          btnCont.textContent = 'CHAMPIONSHIP HUB ›';
        }
        btnNewTrack.classList.add('hidden');
        btnChangeChar.classList.add('hidden');
      } else {
        champBox.classList.add('hidden');
        btnCont.textContent = 'RACE AGAIN';
        btnNewTrack.classList.remove('hidden');
        btnChangeChar.classList.remove('hidden');
      }
    }

    // -----------------------------------------------------------------------
    // High Scores & Settings rendering
    // -----------------------------------------------------------------------
    renderHighScores() {
      const d = this.storage.data;
      document.getElementById('hs-high-score').textContent = d.highScore.toLocaleString('en-US');
      document.getElementById('hs-total-races').textContent = d.totalRaces;
      document.getElementById('hs-total-wins').textContent = d.totalVictories;
      const wr = d.totalRaces > 0 ? Math.round((d.totalVictories / d.totalRaces) * 100) : 0;
      document.getElementById('hs-win-rate').textContent = wr + '%';

      const tbody = document.getElementById('hs-table-body');
      tbody.innerHTML = '';
      if (!d.highScores.length) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="6">No races recorded yet — hit the track and set a record!</td></tr>';
      } else {
        d.highScores.forEach((entry, idx) => {
          const ch = MM.getCharacter(entry.characterId);
          const trk = MM.getTrackDef(entry.trackId);
          const tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + (idx + 1) + '</td>' +
            '<td><strong style="color:#ffd400">' + entry.score.toLocaleString('en-US') + '</strong></td>' +
            '<td>' + ch.name + '</td>' +
            '<td>' + trk.name.split(' ')[0] + '</td>' +
            '<td>' + (entry.dnf ? 'DNF' : MM.ordinal(entry.position)) + '</td>' +
            '<td>' + (entry.dnf ? '—' : MM.formatTime(entry.time)) + '</td>';
          tbody.appendChild(tr);
        });
      }

      const c = d.championship;
      document.getElementById('hs-champ-played').textContent = c.played;
      document.getElementById('hs-champ-titles').textContent = c.titlesWon;
      document.getElementById('hs-champ-best').textContent = c.bestPoints;
      document.getElementById('hs-champ-last').textContent = c.lastWinner ? c.lastWinner.name : '—';

      const hist = document.getElementById('hs-champ-history');
      hist.innerHTML = '';
      if (!c.history || !c.history.length) {
        hist.innerHTML = '<div>No championship finals yet.</div>';
      } else {
        c.history.slice(0, 4).forEach((h) => {
          const div = document.createElement('div');
          div.className = 'champ-hist-item';
          div.innerHTML = '<b>' + h.winnerName + '</b> won (' + h.winnerPoints + ' pts) • You: ' + h.playerPoints + ' pts <span style="opacity:.7">(' + h.date + ')</span>';
          hist.appendChild(div);
        });
      }
    }

    refreshSettingsUI() {
      const s = this.storage.settings;
      this.refreshMuteButtons();

      const vol = document.getElementById('set-volume');
      const pct = Math.round((s.volume !== undefined ? s.volume : 0.7) * 100);
      if (vol) vol.value = pct;
      const lbl = document.getElementById('set-volume-label');
      if (lbl) lbl.textContent = pct + '%';

      document.querySelectorAll('[data-set-diff]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-set-diff') === s.difficulty);
      });
      document.querySelectorAll('[data-set-ai]').forEach((b) => {
        b.classList.toggle('active', parseInt(b.getAttribute('data-set-ai'), 10) === s.aiCount);
      });
      document.querySelectorAll('[data-set-touch]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-set-touch') === (s.touchControls || 'auto'));
      });

      const shake = document.getElementById('set-shake');
      if (shake) shake.textContent = s.screenShake ? 'ON' : 'OFF';
    }

    // -----------------------------------------------------------------------
    // Per-frame hook from Game
    // -----------------------------------------------------------------------
    onGameFrame(dt, latches, paused) {
      if (this.screen === 'charSelect') {
        this.drawCharShowcase(dt);
      } else if (this.screen === 'trackSelect') {
        this.drawTrackPreview(dt);
      }
    }
  }

  function playerEntryPoints(champ) {
    const p = champ.entries.find((e) => e.isPlayer);
    return p ? p.points : 0;
  }

  MM.App = App;

  function boot() {
    if (MM.app) return;
    MM.app = new App();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

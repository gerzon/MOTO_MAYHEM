/* =========================================================================
 * MOTO MAYHEM: ROAD WARRIORS - storage.js
 * LocalStorage persistence for scores, records, settings and championships.
 * ========================================================================= */
(function () {
  'use strict';

  window.MM = window.MM || {};

  const STORAGE_KEY = 'motoMayhem.roadWarriors.save.v1';

  const DEFAULT_DATA = {
    highScore: 0,
    highScores: [],
    totalRaces: 0,
    totalVictories: 0,
    championship: {
      played: 0,
      titlesWon: 0,
      bestPoints: 0,
      lastWinner: null,
      history: []
    },
    activeChampionship: null,
    settings: {
      muted: false,
      volume: 0.7,
      difficulty: 'rookie',
      touchControls: 'auto',
      screenShake: true,
      aiCount: 4
    },
    lastCharacterId: 'rocky',
    lastTrackId: 'city'
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  class StorageManager {
    constructor() {
      this.available = true;
      this.data = this.load();
    }

    load() {
      const base = cloneDefaults();
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;

        const merged = Object.assign(base, parsed);
        merged.settings = Object.assign(cloneDefaults().settings, parsed.settings || {});
        merged.championship = Object.assign(
          cloneDefaults().championship,
          parsed.championship || {}
        );
        if (!Array.isArray(merged.highScores)) merged.highScores = [];
        if (!Array.isArray(merged.championship.history)) merged.championship.history = [];
        return merged;
      } catch (err) {
        this.available = false;
        return base;
      }
    }

    save() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        this.available = true;
        return true;
      } catch (err) {
        this.available = false;
        return false;
      }
    }

    get settings() {
      return this.data.settings;
    }

    updateSettings(partial) {
      Object.assign(this.data.settings, partial || {});
      this.save();
      return this.data.settings;
    }

    setLastSelection(characterId, trackId) {
      if (characterId) this.data.lastCharacterId = characterId;
      if (trackId) this.data.lastTrackId = trackId;
      this.save();
    }

    /**
     * Records a completed race and returns updated career statistics.
     * @param {object} result { score, characterId, trackId, position, time, mode, won, dnf }
     */
    recordRace(result) {
      const d = this.data;
      d.totalRaces += 1;
      if (result.position === 1 && !result.dnf) d.totalVictories += 1;
      if (result.score > d.highScore) d.highScore = Math.round(result.score);

      const entry = {
        score: Math.round(result.score || 0),
        characterId: result.characterId || 'rocky',
        trackId: result.trackId || 'city',
        position: result.position || 1,
        totalRacers: result.totalRacers || 6,
        time: typeof result.time === 'number' ? result.time : 0,
        mode: result.mode || 'quick',
        dnf: !!result.dnf,
        date: new Date().toISOString().slice(0, 10)
      };

      d.highScores.push(entry);
      d.highScores.sort((a, b) => b.score - a.score || a.time - b.time);
      d.highScores = d.highScores.slice(0, 10);
      this.save();
      return d;
    }

    recordChampionship(summary) {
      const c = this.data.championship;
      c.played += 1;
      if (summary.playerWon) c.titlesWon += 1;
      if (summary.playerPoints > c.bestPoints) c.bestPoints = Math.round(summary.playerPoints);
      c.lastWinner = {
        characterId: summary.winnerCharacterId,
        name: summary.winnerName,
        isPlayer: !!summary.playerWon,
        points: Math.round(summary.winnerPoints)
      };
      c.history.unshift({
        winnerCharacterId: summary.winnerCharacterId,
        winnerName: summary.winnerName,
        playerWon: !!summary.playerWon,
        playerPoints: Math.round(summary.playerPoints),
        winnerPoints: Math.round(summary.winnerPoints),
        date: new Date().toISOString().slice(0, 10)
      });
      c.history = c.history.slice(0, 5);
      this.data.activeChampionship = null;
      this.save();
      return c;
    }

    saveActiveChampionship(champ) {
      this.data.activeChampionship = champ || null;
      this.save();
    }

    resetAll() {
      this.data = cloneDefaults();
      this.save();
    }

    resetScores() {
      const fresh = cloneDefaults();
      this.data.highScore = 0;
      this.data.highScores = [];
      this.data.totalRaces = 0;
      this.data.totalVictories = 0;
      this.data.championship = fresh.championship;
      this.save();
    }
  }

  MM.STORAGE_KEY = STORAGE_KEY;
  MM.StorageManager = StorageManager;
  MM.storage = new StorageManager();
})();

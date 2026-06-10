// hud.js — DOM-based HUD: score, health bar, wave counter, weapon pill,
// banners/messages, damage flash, and the menu / pause / win / lose screens.
// All elements live in index.html; this class just drives them.

export class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.root = $('hud');
    this.scoreEl = $('score');
    this.waveEl = $('wave');
    this.weaponEl = $('weapon');
    this.healthEl = $('healthbar');
    this.bannerEl = $('banner');
    this.messageEl = $('message');
    this.flashEl = $('flash');

    this.screens = {
      menu: $('menu'),
      pause: $('pause'),
      win: $('win'),
      lose: $('lose'),
    };
    this.winScoreEl = $('win-score');
    this.loseScoreEl = $('lose-score');

    this._lastScore = -1;
    this._lastHealth = -1;
    this._lastWeapon = '';
    this._bannerTimer = null;
    this._messageTimer = null;
    this._flashTimer = null;
  }

  // ---------- live HUD ----------

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  setScore(n) {
    if (n === this._lastScore) return;
    this._lastScore = n;
    this.scoreEl.textContent = `SCORE ${n}`;
  }

  setHealth(h, max) {
    const pct = Math.round((h / max) * 100);
    if (pct === this._lastHealth) return;
    this._lastHealth = pct;
    this.healthEl.style.width = `${Math.max(0, pct)}%`;
  }

  setWave(current, total, levelName) {
    this.waveEl.textContent = `WAVE ${current}/${total} — ${levelName}`;
  }

  // status: 'red' | 'blue' | 'blue-out'
  setWeapon(status) {
    if (status === this._lastWeapon) return;
    this._lastWeapon = status;
    if (status === 'red') {
      this.weaponEl.textContent = 'RED NOODLE';
      this.weaponEl.classList.remove('blue');
    } else if (status === 'blue') {
      this.weaponEl.textContent = 'BLUE NOODLE — READY';
      this.weaponEl.classList.add('blue');
    } else {
      this.weaponEl.textContent = 'BLUE NOODLE — IN FLIGHT';
      this.weaponEl.classList.add('blue');
    }
  }

  banner(text, seconds = 1.8) {
    clearTimeout(this._bannerTimer);
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('hidden');
    this._bannerTimer = setTimeout(
      () => this.bannerEl.classList.add('hidden'),
      seconds * 1000
    );
  }

  message(text, seconds = 2.5) {
    clearTimeout(this._messageTimer);
    this.messageEl.textContent = text;
    this.messageEl.classList.remove('hidden');
    this._messageTimer = setTimeout(
      () => this.messageEl.classList.add('hidden'),
      seconds * 1000
    );
  }

  flashDamage() {
    clearTimeout(this._flashTimer);
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = '0.45';
    // force reflow so the fade-out transition restarts
    void this.flashEl.offsetWidth;
    this.flashEl.style.transition = 'opacity .35s ease-out';
    this._flashTimer = setTimeout(() => { this.flashEl.style.opacity = '0'; }, 30);
  }

  // ---------- full-screen overlays ----------

  showScreen(name) {
    for (const key of Object.keys(this.screens)) {
      this.screens[key].classList.toggle('hidden', key !== name);
    }
  }

  hideScreens() {
    for (const key of Object.keys(this.screens)) {
      this.screens[key].classList.add('hidden');
    }
  }

  showWin(score) {
    this.winScoreEl.textContent = `SCORE ${score}`;
    this.showScreen('win');
  }

  showLose(score) {
    this.loseScoreEl.textContent = `SCORE ${score}`;
    this.showScreen('lose');
  }
}

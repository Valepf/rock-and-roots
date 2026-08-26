const BOARD_KEY = 'rockroots_board_v1';
const SAVE_KEY = 'rockroots_save_v1';
const SKINS_KEY = 'rockroots_skins_v1';
const NAME_KEY = 'rockroots_player_name';

const $ = (id) => document.getElementById(id);

function formatTime(ms = 0) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(t / 60)).padStart(2, '0');
  const s = String(t % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function safeJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch { return fallback; }
}

function loadBoard() { return safeJSON(BOARD_KEY, []); }
function saveBoard(arr) { try { localStorage.setItem(BOARD_KEY, JSON.stringify(arr.slice(0, 5))); } catch {} }
function loadSkins() { return safeJSON(SKINS_KEY, {}); }
function saveSkins(s) { try { localStorage.setItem(SKINS_KEY, JSON.stringify(s)); } catch {} }
function loadSave() { return safeJSON(SAVE_KEY, null); }
function writeSave(obj) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(obj)); } catch {} }
function getSavedName() { try { return localStorage.getItem(NAME_KEY) || 'Jugador'; } catch { return 'Jugador'; } }

function renderBoard() {
  const body = document.querySelector('#board tbody');
  if (!body) return;
  body.innerHTML = '';
  loadBoard().slice(0, 5).forEach((e, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${i + 1}</td><td>${e.name || '-'}</td><td>${e.mode}</td><td>${e.level}</td><td>${e.score}</td><td>${formatTime(e.time)}</td>`;
    body.appendChild(tr);
  });
}

function pushScore(entry) {
  const board = loadBoard();
  board.push(entry);
  board.sort((a, b) => b.score - a.score || a.time - b.time);
  saveBoard(board);
  const best = board[0]?.score || 0;
  const skins = loadSkins();
  if (best >= 500) {
    skins.valeria ||= [];
    skins.guitarist ||= [];
    if (!skins.valeria.includes('punk')) skins.valeria.push('punk');
    if (!skins.guitarist.includes('metal')) skins.guitarist.push('metal');
  }
  saveSkins(skins);
  renderBoard();
}

class MainScene extends Phaser.Scene {
  constructor() { super('main'); }

  init(data = {}) {
    this.mode = data.mode || 'versus';
    this.level = data.level || 'living';
    this.character = data.character || 'guitarist';
    this.difficulty = data.difficulty || 'normal';
    this.skin = data.skin || 'default';
    this.playerName = data.playerName || getSavedName();
    this.savedTime = Number(data.time || 0);
    this.score = Number(data.score || 0);
    this.rock = Number(data.rock || 0);
    this.green = Number(data.green || 0);
    this.energy = Number(data.energy ?? 60);
    this.gameEnded = false;
    this.plantsPaused = false;
    this.currentItem = null;
    this.cleanupFns = [];
    this.facing = { x: 1, y: 0 };
  }

  preload() {
    this.load.image('valeria', 'assets/valeria.png');
    this.load.image('valeria_punk', 'assets/valeria_punk.png');
    this.load.image('guitarist', 'assets/guitarist.png');
    this.load.image('guitarist_metal', 'assets/guitarist_metal.png');
    for (const key of ['plant','cactus','creeper','dormilona','veneno','rebote','espinas','amplificador','purificador','ventilador']) {
      this.load.image(key, `assets/${key}.png`);
    }
    for (const key of ['low','mid','high','solo']) this.load.audio(key, `assets/sfx/${key}.wav`);
    this.load.audio('amb_living', 'assets/sfx/ambient_living.wav');
    this.load.audio('amb_rain', 'assets/sfx/ambient_rain.wav');
    this.load.audio('amb_wind', 'assets/sfx/ambient_wind.wav');

    if (!this.textures.exists('ring')) {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.lineStyle(6, 0xffffff, 1);
      g.strokeCircle(32, 32, 28);
      g.generateTexture('ring', 64, 64);
      g.destroy();
    }
  }

  create() {
    const width = 960, height = 540;
    const diffMul = {
      easy: { spawn: 1.25, green: 0.8, regen: 1.2, hp: 0.9 },
      normal: { spawn: 1, green: 1, regen: 1, hp: 1 },
      hard: { spawn: 0.85, green: 1.25, regen: 0.8, hp: 1.2 }
    };
    this.dm = diffMul[this.difficulty] || diffMul.normal;
    this.biome = {
      living: { spawnDelay: Math.round(3600 / this.dm.spawn), greenPerSpawn: 3 * this.dm.green, waveBoost: 1, amb: 'amb_living' },
      cocina: { spawnDelay: Math.round(2600 / this.dm.spawn), greenPerSpawn: 4.5 * this.dm.green, waveBoost: 0.95, amb: 'amb_rain' },
      balcon: { spawnDelay: Math.round(3300 / this.dm.spawn), greenPerSpawn: 3.2 * this.dm.green, waveBoost: 1.2, amb: 'amb_wind' }
    };
    this.objectives = {
      living: { type: 'hold_green', threshold: 40, duration: 60000, text: 'Mantener Verde < 40 durante 60 s' },
      cocina: { type: 'survive', duration: 90000, text: 'Sobreviví 90 s' },
      balcon: { type: 'defeat_count', count: 30, text: 'Derrotá 30 plantas' }
    };
    this.goalState = { holdMs: 0, defeats: 0 };
    this.room = { x1: 24, y1: 24, x2: width - 24, y2: height - 24 };
    this.cameras.main.setBackgroundColor(0x101215);
    this.add.rectangle(width / 2, height / 2, width - 48, height - 48, 0x14181d).setStrokeStyle(2, 0x2a2f36);

    const skinKey = this.character === 'valeria'
      ? (this.skin === 'alt' ? 'valeria_punk' : 'valeria')
      : (this.skin === 'alt' ? 'guitarist_metal' : 'guitarist');
    this.player = this.physics.add.image(200, height / 2, skinKey).setScale(0.25).setCollideWorldBounds(true);
    this.player.body.setSize(this.player.width * 0.55, this.player.height * 0.55, true);
    this.baseSpeed = 210;
    this.playerSpeed = this.baseSpeed;
    this.energyMax = 100;
    this.startTime = this.time.now - this.savedTime;

    this.add.image(width - 85, 86, 'valeria').setScale(0.18).setAlpha(0.9);
    this.waves = this.physics.add.group();
    this.plants = this.physics.add.group();
    this.helpers = this.physics.add.group();

    this.keys = this.input.keyboard.addKeys({
      up: 'W', left: 'A', down: 'S', right: 'D',
      up2: 'UP', left2: 'LEFT', down2: 'DOWN', right2: 'RIGHT',
      low: 'J', mid: 'K', high: 'L', solo: 'SPACE'
    });

    this.mobile = { dx: 0, dy: 0 };
    this.setupMobileControls();
    this.bindUi();
    this.bindGameplay();
    this.playAmbience();
    this.updateLabels();
    this.updateHud();

    this.time.addEvent({
      delay: 400,
      loop: true,
      callback: () => {
        if (this.gameEnded) return;
        this.energy = Math.min(this.energyMax, this.energy + 2.5 * this.dm.regen);
        this.updateHud();
      }
    });

    this.time.addEvent({
      delay: this.biome[this.level].spawnDelay,
      loop: true,
      callback: () => { if (!this.plantsPaused && !this.gameEnded) this.spawnEdgePlant(); }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  bindUi() {
    const bind = (id, fn) => {
      const el = $(id); if (!el) return;
      el.onclick = fn;
      this.cleanupFns.push(() => { if (el.onclick === fn) el.onclick = null; });
    };
    bind('btnVersus', () => this.restart({ mode: 'versus' }));
    bind('btnCoop', () => this.restart({ mode: 'coop' }));
    bind('btnLiving', () => this.restart({ level: 'living' }));
    bind('btnCocina', () => this.restart({ level: 'cocina' }));
    bind('btnBalcon', () => this.restart({ level: 'balcon' }));
    bind('btnPausa', () => {
      this.plantsPaused = !this.plantsPaused;
      if ($('statusTag')) $('statusTag').textContent = this.plantsPaused ? 'Pausado' : '';
    });
    bind('btnOleada', () => this.spawnOleada(6));
    bind('btnGuardar', () => this.saveGame());
    bind('btnCargar', () => this.loadGame());
    bind('btnShowCredits', () => { if ($('credits')) $('credits').style.display = 'flex'; });

    for (const id of ['Cactus','Creeper','Dormilona','Veneno','Rebote','Espinas','Purificador','Amplificador','Ventilador']) {
      bind(`btn${id}`, () => { this.currentItem = id.toLowerCase(); });
    }
  }

  bindGameplay() {
    this.input.on('pointerdown', (p) => {
      if (!this.currentItem || this.gameEnded) return;
      const x = p.worldX, y = p.worldY;
      if (!this.insideRoom(x, y) || this.nearAny(x, y, 36)) return;
      const type = this.currentItem;
      const cost = this.getCost(type);
      if (this.energy < cost || !this.itemAllowed(type)) return;
      if (this.mode === 'versus') this.spawnVersusPlant(type, x, y);
      else this.spawnCoopItem(type, x, y);
      this.energy = Math.max(0, this.energy - cost);
      this.currentItem = null;
      this.updateHud();
    });

    this.physics.add.overlap(this.waves, this.plants, (wave, ent) => {
      if (!ent.active || !wave.active) return;
      const type = wave.getData('type') || 'mid';
      const damage = type === 'low' ? 8 : type === 'high' ? 18 : 12;
      ent.hp = Number(ent.hp || 24) - damage;
      wave.destroy();
      if (ent.hp <= 0) this.defeatPlant(ent);
    });

    this.physics.add.overlap(this.player, this.plants, (player, ent) => {
      if (ent.type !== 'espinas') return;
      const a = Phaser.Math.Angle.Between(ent.x, ent.y, player.x, player.y);
      player.body.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
      this.rock = Math.max(0, this.rock - 6);
    });
  }

  setupMobileControls() {
    const stick = $('stick'), knob = $('knob');
    if (!stick || !knob) return;
    let dragging = false, cx = 0, cy = 0;
    const center = () => {
      const r = stick.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    };
    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const mag = Math.min(40, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * mag, ky = Math.sin(ang) * mag;
      knob.style.left = `${33 + kx}px`; knob.style.top = `${33 + ky}px`;
      this.mobile.dx = Math.cos(ang) * (mag / 40);
      this.mobile.dy = Math.sin(ang) * (mag / 40);
      e.preventDefault();
    };
    const end = () => {
      dragging = false; this.mobile.dx = 0; this.mobile.dy = 0;
      knob.style.left = '33px'; knob.style.top = '33px';
    };
    center();
    stick.onpointerdown = (e) => { dragging = true; center(); move(e); };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('resize', center);
    this.cleanupFns.push(() => {
      stick.onpointerdown = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('resize', center);
    });

    const tap = (id, type) => {
      const el = $(id); if (!el) return;
      el.onpointerdown = (e) => { type === 'solo' ? this.trySolo() : this.emitWave(type); e.preventDefault(); };
      this.cleanupFns.push(() => { el.onpointerdown = null; });
    };
    tap('btnLow', 'low'); tap('btnMid', 'mid'); tap('btnHigh', 'high'); tap('btnSolo', 'solo');
  }

  cleanup() {
    this.cleanupFns.forEach(fn => { try { fn(); } catch {} });
    this.cleanupFns = [];
    if (this.amb) { try { this.amb.stop(); } catch {} }
  }

  playAmbience() {
    const key = this.biome[this.level].amb;
    this.amb = this.sound.add(key, { loop: true, volume: 0.18 });
    try { this.amb.play(); } catch {}
  }

  updateLabels() {
    if ($('hudName')) $('hudName').textContent = `Jugador: ${this.playerName}`;
    if ($('modeTag')) $('modeTag').textContent = `Modo: ${this.mode}`;
    if ($('levelTag')) $('levelTag').textContent = `Nivel: ${{ living:'Living', cocina:'Cocina', balcon:'Balcón' }[this.level]}`;
    if ($('goalText')) $('goalText').textContent = this.objectives[this.level].text;
    if ($('diffTag')) $('diffTag').textContent = this.difficulty[0].toUpperCase() + this.difficulty.slice(1);
  }

  restart(opts = {}) {
    this.scene.restart({
      mode: opts.mode || this.mode,
      level: opts.level || this.level,
      character: this.character,
      difficulty: this.difficulty,
      skin: this.skin,
      playerName: this.playerName
    });
  }

  itemAllowed(type) {
    return this.mode === 'versus'
      ? !['purificador','amplificador','ventilador'].includes(type)
      : ['purificador','amplificador','ventilador'].includes(type);
  }

  insideRoom(x, y) { return x > this.room.x1 && x < this.room.x2 && y > this.room.y1 && y < this.room.y2; }
  nearAny(x, y, d) {
    let near = false;
    this.plants.children.each(p => { if (p.active && Phaser.Math.Distance.Between(x, y, p.x, p.y) < d) near = true; });
    this.helpers.children.each(p => { if (p.active && Phaser.Math.Distance.Between(x, y, p.x, p.y) < d) near = true; });
    return near;
  }
  getCost(type) { return ({ cactus:35, creeper:25, dormilona:20, veneno:30, rebote:28, espinas:32, purificador:25, amplificador:30, ventilador:24 })[type] || 25; }
  scoreValue(type) { return ({ plant:10, cactus:12, creeper:15, dormilona:12, veneno:18, rebote:16, espinas:16 })[type] || 10; }

  spawnVersusPlant(type, x, y) {
    const p = this.physics.add.image(x, y, type).setScale(1.2);
    p.type = type; p.hp = Math.round(({ cactus:60, creeper:30, dormilona:26, veneno:34, rebote:40, espinas:42 })[type] * this.dm.hp);
    if (type !== 'creeper') p.body.immovable = true;
    this.plants.add(p);
    if (type === 'creeper') {
      this.time.addEvent({ delay: 300, loop: true, callback: () => {
        if (!p.active || this.plantsPaused) return;
        const a = Phaser.Math.Angle.Between(p.x, p.y, this.player.x, this.player.y);
        p.body.setVelocity(Math.cos(a) * 45, Math.sin(a) * 45);
      }});
    }
    if (type === 'veneno') {
      this.time.addEvent({ delay: 500, loop: true, callback: () => {
        if (p.active && !this.plantsPaused) this.green = Math.min(100, this.green + 0.8);
      }});
    }
    this.green = Math.min(100, this.green + 6);
  }

  spawnCoopItem(type, x, y) {
    const p = this.physics.add.image(x, y, type).setScale(1.2);
    p.type = type; p.body.immovable = true; this.helpers.add(p);
    if (type === 'purificador') {
      this.time.addEvent({ delay: 500, loop: true, callback: () => {
        if (p.active && !this.plantsPaused) this.green = Math.max(0, this.green - 1);
      }});
    }
  }

  spawnEdgePlant() {
    const w = 960, h = 540;
    const side = Phaser.Utils.Array.GetRandom(['top','bottom','left','right']);
    let x = Phaser.Math.Between(40, w - 40), y = Phaser.Math.Between(40, h - 40);
    if (side === 'top') y = 40; if (side === 'bottom') y = h - 40;
    if (side === 'left') x = 40; if (side === 'right') x = w - 40;
    const p = this.physics.add.image(x, y, 'plant').setScale(1.2);
    p.type = 'plant'; p.hp = Math.round(24 * this.dm.hp); this.plants.add(p);
    const a = Phaser.Math.Angle.Between(x, y, w / 2, h / 2);
    p.body.setVelocity(Math.cos(a) * Phaser.Math.Between(18, 42), Math.sin(a) * Phaser.Math.Between(18, 42));
    this.green = Math.min(100, this.green + this.biome[this.level].greenPerSpawn);
  }
  spawnOleada(n = 6) { for (let i = 0; i < n; i++) this.spawnEdgePlant(); }

  emitWave(type) {
    if (!this.player || this.gameEnded) return;
    const w = this.physics.add.image(this.player.x, this.player.y, 'ring').setScale(0.5).setAlpha(0.9);
    w.setData('type', type);
    let dx = this.facing.x, dy = this.facing.y;
    const p = this.input.activePointer;
    if (p && p.wasTouch === false && (p.x !== 0 || p.y !== 0)) {
      const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, p.worldX, p.worldY);
      dx = Math.cos(a); dy = Math.sin(a);
    }
    const base = type === 'low' ? 280 : type === 'high' ? 470 : 370;
    const speed = base * this.biome[this.level].waveBoost;
    w.body.setVelocity(dx * speed, dy * speed);
    this.tweens.add({ targets: w, alpha: 0.1, scale: 0.85, duration: 650, onComplete: () => { if (w.active) w.destroy(); } });
    this.rock = Math.max(0, this.rock - 1.5);
    try { this.sound.play(type, { volume: 0.55 }); } catch {}
  }

  defeatPlant(p) {
    const type = p.type || 'plant';
    if (p.aura) p.aura.destroy();
    p.destroy();
    this.rock = Math.min(100, this.rock + 7);
    this.green = Math.max(0, this.green - 4);
    this.score += this.scoreValue(type);
    if (this.objectives[this.level].type === 'defeat_count') this.goalState.defeats += 1;
    this.updateHud();
  }

  trySolo() {
    if (this.rock < 70 || this.gameEnded) return;
    this.rock = 0;
    try { this.sound.play('solo', { volume: 0.7 }); } catch {}
    this.cameras.main.shake(180, 0.004);
    const x = this.player.x, y = this.player.y;
    this.plants.children.each(p => {
      if (!p.active) return;
      if (Phaser.Math.Distance.Between(x, y, p.x, p.y) < 260) this.defeatPlant(p);
    });
  }

  update() {
    if (this.gameEnded || !this.player?.active) return;
    let vx = 0, vy = 0;
    if (this.keys.left.isDown || this.keys.left2.isDown) vx -= 1;
    if (this.keys.right.isDown || this.keys.right2.isDown) vx += 1;
    if (this.keys.up.isDown || this.keys.up2.isDown) vy -= 1;
    if (this.keys.down.isDown || this.keys.down2.isDown) vy += 1;
    vx += this.mobile.dx; vy += this.mobile.dy;
    const mag = Math.hypot(vx, vy);
    if (mag > 0) {
      vx /= mag; vy /= mag;
      this.facing = { x: vx, y: vy };
      this.player.body.setVelocity(vx * this.playerSpeed, vy * this.playerSpeed);
    } else this.player.body.setVelocity(0, 0);

    if (Phaser.Input.Keyboard.JustDown(this.keys.low)) this.emitWave('low');
    if (Phaser.Input.Keyboard.JustDown(this.keys.mid)) this.emitWave('mid');
    if (Phaser.Input.Keyboard.JustDown(this.keys.high)) this.emitWave('high');
    if (Phaser.Input.Keyboard.JustDown(this.keys.solo)) this.trySolo();

    this.updateGoal();
    this.updateHud();
    if (this.green >= 100) this.endRun(false);
  }

  updateGoal() {
    const obj = this.objectives[this.level];
    if (obj.type === 'hold_green') {
      this.goalState.holdMs = this.green < obj.threshold ? this.goalState.holdMs + this.game.loop.delta : 0;
      const p = Math.min(1, this.goalState.holdMs / obj.duration);
      if ($('goalProg')) $('goalProg').textContent = `${Math.round(p * 100)}%`;
      if (p >= 1) this.endRun(true);
    } else if (obj.type === 'survive') {
      const p = Math.min(1, (this.time.now - this.startTime) / obj.duration);
      if ($('goalProg')) $('goalProg').textContent = `${Math.round(p * 100)}%`;
      if (p >= 1) this.endRun(true);
    } else {
      if ($('goalProg')) $('goalProg').textContent = `${this.goalState.defeats}/${obj.count}`;
      if (this.goalState.defeats >= obj.count) this.endRun(true);
    }
  }

  updateHud() {
    if ($('rockBar')) $('rockBar').style.width = `${Math.min(100, this.rock)}%`;
    if ($('greenBar')) $('greenBar').style.width = `${Math.min(100, this.green)}%`;
    if ($('energyBar')) $('energyBar').style.width = `${Math.min(100, this.energy)}%`;
    if ($('score')) $('score').textContent = Math.round(this.score);
    if ($('time')) $('time').textContent = formatTime(this.time.now - this.startTime);
    const costs = { cactus:35, creeper:25, dormilona:20, veneno:30, rebote:28, espinas:32, purificador:25, amplificador:30, ventilador:24 };
    for (const id of ['Cactus','Creeper','Dormilona','Veneno','Rebote','Espinas','Purificador','Amplificador','Ventilador']) {
      const btn = $(`btn${id}`); if (!btn) continue;
      const key = id.toLowerCase();
      const allowed = this.itemAllowed(key);
      btn.disabled = !allowed || this.energy < costs[key];
      btn.style.opacity = allowed ? '1' : '.45';
    }
  }

  saveGame() {
    writeSave({
      mode: this.mode, level: this.level, character: this.character, difficulty: this.difficulty,
      skin: this.skin, playerName: this.playerName,
      time: this.time.now - this.startTime, score: this.score, rock: this.rock, green: this.green, energy: this.energy
    });
    if ($('statusTag')) $('statusTag').textContent = 'Guardado ✔';
  }

  loadGame() {
    const sv = loadSave();
    if (!sv) { if ($('statusTag')) $('statusTag').textContent = 'Sin guardado'; return; }
    this.scene.restart(sv);
  }

  endRun(win) {
    if (this.gameEnded) return;
    this.gameEnded = true;
    this.physics.pause();
    const total = this.time.now - this.startTime;
    pushScore({ name: this.playerName, mode: this.mode, level: this.level, score: Math.round(this.score), time: total });
    const msg = win ? '¡Hogar Perfecto!' : '¡Selva total!';
    this.add.rectangle(480, 270, 540, 170, 0x05070a, 0.9).setStrokeStyle(2, 0xffffff, 0.25).setDepth(50);
    this.add.text(480, 245, `${msg}\nPuntaje: ${Math.round(this.score)} · Tiempo: ${formatTime(total)}`, {
      fontSize: '28px', color: '#fff', align: 'center'
    }).setOrigin(0.5).setDepth(51);
    const restart = this.add.text(480, 315, 'REINICIAR', { fontSize: '20px', color: '#fff', backgroundColor: '#1f2937', padding: { x: 14, y: 8 } })
      .setOrigin(0.5).setDepth(51).setInteractive({ useHandCursor: true });
    restart.on('pointerdown', () => this.restart());
  }
}

const config = {
  type: Phaser.AUTO,
  width: 960,
  height: 540,
  parent: 'game',
  pixelArt: false,
  backgroundColor: '#101215',
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: []
};

const game = new Phaser.Game(config);
game.scene.add('main', MainScene, false);

(function bootUi() {
  renderBoard();
  const nameInput = $('playerName');
  if (nameInput) nameInput.value = getSavedName() === 'Jugador' ? '' : getSavedName();

  const hudHelp = document.querySelector('.hud div:nth-child(2)');
  if (hudHelp) hudHelp.innerHTML = '<b>Jugador 1:</b> WASD/Flechas · J/K/L notas · Espacio SOLO';
  const tutorial = document.querySelector('#start .opt ul li:first-child');
  if (tutorial) tutorial.innerHTML = '<b>WASD o flechas</b> para moverte, <b>J/K/L</b> para tocar notas y <b>Espacio</b> para SOLO.';
  if ($('btnLow')) $('btnLow').textContent = 'J';
  if ($('btnMid')) $('btnMid').textContent = 'K';
  if ($('btnHigh')) $('btnHigh').textContent = 'L';

  const refreshSkins = () => {
    const char = document.querySelector('input[name=char]:checked')?.value || 'guitarist';
    const unlocked = loadSkins();
    const hasAlt = char === 'valeria' ? (unlocked.valeria || []).includes('punk') : (unlocked.guitarist || []).includes('metal');
    const alt = document.querySelector('input[name=skin][value=alt]');
    if (alt) alt.disabled = !hasAlt;
    if ($('skinHint')) $('skinHint').style.display = hasAlt ? 'none' : 'inline';
  };
  document.querySelectorAll('input[name=char]').forEach(el => el.addEventListener('change', refreshSkins));
  refreshSkins();

  if ($('btnCredits')) $('btnCredits').onclick = () => { if ($('credits')) $('credits').style.display = 'flex'; };
  if ($('btnCloseCredits')) $('btnCloseCredits').onclick = () => { if ($('credits')) $('credits').style.display = 'none'; };

  if ($('btnStart')) $('btnStart').onclick = () => {
    const pname = nameInput?.value.trim() || 'Jugador';
    try { localStorage.setItem(NAME_KEY, pname); } catch {}
    const data = {
      mode: document.querySelector('input[name=mode]:checked')?.value || 'versus',
      level: document.querySelector('input[name=level]:checked')?.value || 'living',
      difficulty: document.querySelector('input[name=diff]:checked')?.value || 'normal',
      character: document.querySelector('input[name=char]:checked')?.value || 'guitarist',
      skin: document.querySelector('input[name=skin]:checked')?.value || 'default',
      playerName: pname
    };
    if ($('start')) $('start').style.display = 'none';
    game.scene.start('main', data);
  };

  if ($('btnLoad')) $('btnLoad').onclick = () => {
    const sv = loadSave();
    if (!sv) { alert('No hay partida guardada.'); return; }
    if ($('start')) $('start').style.display = 'none';
    game.scene.start('main', { ...sv, playerName: sv.playerName || getSavedName() });
  };
})();

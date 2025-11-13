
const BOARD_KEY = 'rockroots_board_v1';
const SAVE_KEY  = 'rockroots_save_v1';
const SKINS_KEY = 'rockroots_skins_v1';
const NAME_KEY  = 'rockroots_player_name';

function formatTime(ms){
  const t = Math.max(0, Math.floor(ms/1000));
  const m = String(Math.floor(t/60)).padStart(2,'0');
  const s = String(t%60).padStart(2,'0');
  return `${m}:${s}`;
}
function loadBoard(){ try{ return JSON.parse(localStorage.getItem(BOARD_KEY)||'[]'); }catch{ return []; } }
function saveBoard(arr){ localStorage.setItem(BOARD_KEY, JSON.stringify(arr.slice(0,5))); }
function pushScore(entry){
  const board = loadBoard();
  board.push(entry);
  board.sort((a,b)=> b.score - a.score || b.time - a.time);
  saveBoard(board);
  renderBoard();
  // Unlock skins by thresholds
  const best = board[0]?.score || 0;
  const skins = loadSkins();
  if(best >= 500){ skins.valeria ||= []; if(!skins.valeria.includes('punk')) skins.valeria.push('punk'); }
  if(best >= 500){ skins.guitarist ||= []; if(!skins.guitarist.includes('metal')) skins.guitarist.push('metal'); }
  saveSkins(skins);
}
function renderBoard(){
  const body = document.querySelector('#board tbody'); if(!body) return;
  body.innerHTML='';
  loadBoard().slice(0,5).forEach((e,i)=>{
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${i+1}</td><td>${e.name||'-'}</td><td>${e.mode}</td><td>${e.level}</td><td>${e.score}</td><td>${formatTime(e.time)}</td>`;
    body.appendChild(tr);
  });
}
function loadSkins(){ try{ return JSON.parse(localStorage.getItem(SKINS_KEY)||'{}'); }catch{ return {}; } }
function saveSkins(s){ localStorage.setItem(SKINS_KEY, JSON.stringify(s)); }

(function initStart(){
  const nameInput = document.getElementById('playerName');
  try{ const savedName = localStorage.getItem(NAME_KEY)||''; if(nameInput) nameInput.value = savedName; }catch{}
  const start = document.getElementById('start');
  const creds = document.getElementById('credits');
  const btnStart = document.getElementById('btnStart');
  const btnLoad = document.getElementById('btnLoad');
  const btnCredits = document.getElementById('btnCredits');
  const btnCloseCredits = document.getElementById('btnCloseCredits');

  // Skin availability UI
  const skinOptions = document.getElementById('skinOptions');
  const skinHint = document.getElementById('skinHint');
  const radiosChar = document.querySelectorAll('input[name=char]');
  function refreshSkins(){
    const c = document.querySelector('input[name=char]:checked').value;
    const unlocked = loadSkins();
    const hasAlt = (c==='valeria'? (unlocked.valeria||[]).includes('punk') : (unlocked.guitarist||[]).includes('metal'));
    skinOptions.querySelector('input[value=alt]').disabled = !hasAlt;
    skinHint.style.display = hasAlt ? 'none' : 'inline';
  }
  radiosChar.forEach(r=> r.addEventListener('change', refreshSkins));
  refreshSkins();

  btnStart.addEventListener('click', ()=>{
    const nameInput = document.getElementById('playerName');
    const pname = (nameInput && nameInput.value.trim()) || 'Jugador';
    try{ localStorage.setItem(NAME_KEY, pname); }catch{}
    const mode  = document.querySelector('input[name=mode]:checked').value;
    const level = document.querySelector('input[name=level]:checked').value;
    const diff  = document.querySelector('input[name=diff]:checked').value;
    const ch    = document.querySelector('input[name=char]:checked').value;
    const skin  = document.querySelector('input[name=skin]:checked').value;
    start.style.display='none';
    game.scene.start('main', {mode, level, character: ch, difficulty: diff, skin, playerName: pname});
  });
  btnLoad.addEventListener('click', ()=>{
    const sv = loadSave();
    if(!sv){ alert('No hay partida guardada.'); return; }
    start.style.display='none';
    if(!sv.playerName){ try{ sv.playerName = localStorage.getItem(NAME_KEY)||'Jugador'; }catch{ sv.playerName='Jugador'; }}
    game.scene.start('main', sv);
  });
  btnCredits.addEventListener('click', ()=>{ creds.style.display='flex'; });
  btnCloseCredits.addEventListener('click', ()=>{ creds.style.display='none'; });
})();

function loadSave(){ try{ return JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); }catch{ return null; } }
function writeSave(obj){ localStorage.setItem(SAVE_KEY, JSON.stringify(obj)); }
function getSavedName(){ try{ return localStorage.getItem(NAME_KEY)||'Jugador'; }catch{ return 'Jugador'; } }

class MainScene extends Phaser.Scene {
  constructor(){ super('main'); }
  init(data){
    this.startMode  = data.mode || 'versus';
    this.startLevel = data.level || 'living';
    this.character  = data.character || 'guitarist';
    this.difficulty = data.difficulty || 'normal';
    this.skin       = data.skin || 'default';
    this.playerName = data.playerName || (typeof getSavedName==='function'?getSavedName():'Jugador');
    this.savedTime  = data.time || 0;
    this.savedScore = data.score || 0;
    this.savedMeters= { rock: data.rock||0, green: data.green||0, energy: data.energy||60 };
  }

  preload(){
    this.load.image('valeria','assets/valeria.png');
    this.load.image('valeria_punk','assets/valeria_punk.png');
    this.load.image('guitarist','assets/guitarist.png');
    this.load.image('guitarist_metal','assets/guitarist_metal.png');
    for(const key of ['plant','cactus','creeper','dormilona','veneno','rebote','espinas','amplificador','purificador','ventilador']){
      this.load.image(key, 'assets/'+key+'.png');
    }
    this.load.audio('low','assets/sfx/low.wav');
    this.load.audio('mid','assets/sfx/mid.wav');
    this.load.audio('high','assets/sfx/high.wav');
    this.load.audio('solo','assets/sfx/solo.wav');
    this.load.audio('amb_living','assets/sfx/ambient_living.wav');
    this.load.audio('amb_rain','assets/sfx/ambient_rain.wav');
    this.load.audio('amb_wind','assets/sfx/ambient_wind.wav');

    const g = this.make.graphics({x:0,y:0,add:false});
    const size = 64;
    g.lineStyle(6, 0xffffff, 1);
    g.strokeCircle(size/2, size/2, size/2 - 4);
    g.generateTexture('ring', size, size);
    g.destroy();
  }

  create(){
    const width = 960, height = 540;
    this.cameras.main.setBackgroundColor(0x101215);
    this.room = { x1: 20, y1: 20, x2: width-20, y2: height-20 };
    this.bg = this.add.rectangle(width/2,height/2,width-40,height-40,0x14181d).setStrokeStyle(2,0x2a2f36);

    // difficulty multipliers
    const diffMul = { easy:{spawn:1.25, green:0.8, regen:1.2, hp:0.9}, normal:{spawn:1.0, green:1.0, regen:1.0, hp:1.0}, hard:{spawn:0.85, green:1.25, regen:0.8, hp:1.2} };
    const dm = diffMul[this.difficulty] || diffMul.normal;

    // biomes + objectives
    this.mode  = this.startMode;
    this.level = this.startLevel;
    this.biome = {
      living: { spawnDelay: Math.round(3600* (1/dm.spawn)), greenPerSpawn: 3*dm.green, waveBoost: 1.0, amb:'amb_living' },
      cocina: { spawnDelay: Math.round(2600* (1/dm.spawn)), greenPerSpawn: 4.5*dm.green, waveBoost: 0.95, amb:'amb_rain' },
      balcon: { spawnDelay: Math.round(3300* (1/dm.spawn)), greenPerSpawn: 3.2*dm.green, waveBoost: 1.2, amb:'amb_wind' }
    };
    this.objectives = {
      living: { type:'hold_green', threshold:40, duration:60000, text:'Mantener Verde < 40 por 60s' },
      cocina: { type:'survive', duration:90000, text:'Sobrevive 90s' },
      balcon: { type:'defeat_count', count:30, text:'Derrota 30 plantas' }
    };
    this.goalState = { hold_ms:0, defeats:0 };

    // character + skin
    const skinKey = (this.character==='valeria')
      ? (this.skin==='alt' ? 'valeria_punk' : 'valeria')
      : (this.skin==='alt' ? 'guitarist_metal' : 'guitarist');

    this.player = this.physics.add.image(200, height/2, skinKey).setScale(0.35).setCollideWorldBounds(true);
    this.player.body.setSize(this.player.width*0.6, this.player.height*0.6);
    this.baseSpeed = 200; this.playerSpeed = this.baseSpeed;
    this.tweens.add({ targets:this.player, y:this.player.y-4, duration:800, yoyo:true, repeat:-1, ease:'Sine.easeInOut' });

    // Avatar de ella (para flavor UI)
    this.add.image(width-80, 86, 'valeria').setScale(0.32);

    // groups
    this.waves = this.physics.add.group();
    this.plants = this.physics.add.group();
    this.helpers= this.physics.add.group();

    // meters & scoring
    this.rock   = this.savedMeters.rock;
    this.green  = this.savedMeters.green;
    this.energy = this.savedMeters.energy;
    this.energyMax = 100;
    this.score  = this.savedScore;
    this.startTime = this.time.now - this.savedTime;
    this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }

    // input
    this.cursors = this.input.keyboard.addKeys({ up:'W',left:'A',down:'S',right:'D', solo:'SPACE' });
    this.keyQ = this.input.keyboard.addKey('Q');
    this.keyW = this.input.keyboard.addKey('W');
    this.keyE = this.input.keyboard.addKey('E');

    // UI binds
    const bind = (id, fn)=> document.getElementById(id).addEventListener('click', fn);
    bind('btnVersus', ()=> this.restartKeepChar({mode:'versus'}));
    bind('btnCoop',   ()=> this.restartKeepChar({mode:'coop'}));
    bind('btnPausa',  ()=> { this.plantsPaused = !this.plantsPaused; document.getElementById('statusTag').textContent = this.plantsPaused?'Pausado':''; });
    bind('btnOleada', ()=> this.spawnOleada(6));
    bind('btnLiving', ()=> this.restartKeepChar({level:'living'}));
    bind('btnCocina', ()=> this.restartKeepChar({level:'cocina'}));
    bind('btnBalcon', ()=> this.restartKeepChar({level:'balcon'}));
    bind('btnGuardar',()=> this.saveGame());
    bind('btnCargar', ()=> this.loadGame());
    bind('btnShowCredits', ()=> { document.getElementById('credits').style.display='flex'; });

    // planting
    this.currentItem = null;
    const ids = ['Cactus','Creeper','Dormilona','Veneno','Rebote','Espinas','Purificador','Amplificador','Ventilador'];
    ids.forEach(id=> bind('btn'+id,()=> this.currentItem = id.toLowerCase()));

    this.input.on('pointerdown', (p)=>{
      if (p.x > 960-360) return;
      if (!this.currentItem) return;
      if (!this.insideRoom(p.worldX, p.worldY)) return;
      if (this.nearAny(p.worldX, p.worldY, 36)) return;

      const type = this.currentItem;
      const cost = this.getCost(type);
      if (this.energy < cost) return;

      if(this.mode === 'versus'){
        if(['purificador','amplificador','ventilador'].includes(type)) return;
        this.spawnVersusPlant(type, p.worldX, p.worldY, dm);
      }else{
        if(['cactus','creeper','dormilona','veneno','rebote','espinas'].includes(type)) return;
        this.spawnCoopItem(type, p.worldX, p.worldY);
      }
      this.energy = Math.max(0, this.energy - cost);
      this.currentItem = null;
      this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
    });

    // regen & neutral spawns
    this.time.addEvent({ delay: 400, loop: true, callback: ()=>{
      this.energy = Math.min(this.energyMax, this.energy + 2.5*dm.regen);
      this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
    }});
    this.spawnTimer = this.time.addEvent({ delay: this.biome[this.level].spawnDelay, loop: true, callback: ()=>{
      if(!this.plantsPaused) this.spawnEdgePlant(dm);
    }});

    // collisions
    this.physics.add.overlap(this.waves, this.plants, (wave, ent)=>{
      if(!ent.active) return;
      const wtype = wave.getData('type')||'mid';
      let dmg = 10, force = 180;
      if(wtype==='low'){ dmg = 6; force = 240; }
      if(wtype==='high'){ dmg = 14; force = 120; }

      this.helpers.children.each(h=>{
        if(h.type==='amplificador'){
          const d = Phaser.Math.Distance.Between(h.x,h.y,wave.x,wave.y);
          if(d < 80) dmg = Math.round(dmg*1.5);
        }
      });

      if(ent.type==='rebote'){
        if(!wave.getData('reflected')){
          wave.body.velocity.x *= -1; wave.body.velocity.y *= -1;
          wave.setData('reflected', true);
          return;
        }
      }

      ent.hp -= dmg;
      const angle = Phaser.Math.Angle.Between(wave.x, wave.y, ent.x, ent.y);
      ent.body.velocity.x += Math.cos(angle)*force;
      ent.body.velocity.y += Math.sin(angle)*force;
      wave.destroy();

      if(ent.hp <= 0){
        if(ent.aura) ent.aura.destroy();
        ent.destroy();
        this.rock = Math.min(100, this.rock + 6);
        this.green = Math.max(0, this.green - 3);
        this.addScore(this.scoreValue(ent.type||'plant'));
        this.goalOnDefeat();
        this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
      }
    });
    this.physics.add.overlap(this.player, this.plants, (pl, ent)=>{
      if(ent.type==='espinas'){
        const angle = Phaser.Math.Angle.Between(ent.x, ent.y, pl.x, pl.y);
        pl.body.velocity.x = Math.cos(angle)*260;
        pl.body.velocity.y = Math.sin(angle)*260;
        this.rock = Math.max(0, this.rock - 8);
        this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
      }
    });

    // ambience
    this.playAmbience();

    // mobile controls
    this.mobile = {dx:0,dy:0};
    this.setupMobileControls();

    // tags
    document.getElementById('modeTag').textContent = `Modo: ${this.mode}`;
    const lvlMap = {living:'Living', cocina:'Cocina', balcon:'Balcón'};
    document.getElementById('levelTag').textContent = `Nivel: ${lvlMap[this.level]}`;
    document.getElementById('goalText').textContent = this.objectives[this.level].text;
    document.getElementById('diffTag').textContent = this.difficulty[0].toUpperCase()+this.difficulty.slice(1);
  }

  playAmbience(){
    if(this.amb) this.amb.stop();
    const key = this.biome[this.level].amb;
    this.amb = this.sound.add(key, { loop:true, volume:0.25 });
    this.amb.play();
  }

  restartKeepChar(opts){
    const mode = opts.mode || this.mode;
    const level= opts.level|| this.level;
    const ch   = this.character;
    const diff = this.difficulty;
    const skin = this.skin;
    this.scene.restart({mode, level, character: ch, difficulty: diff, skin});
  }

  setupMobileControls(){
    const stick = document.getElementById('stick');
    const knob = document.getElementById('knob');
    if(!stick) return;
    let dragging=false, cx=0,cy=0;
    const center = ()=>{
      const rect=stick.getBoundingClientRect();
      cx = rect.left + rect.width/2; cy = rect.top + rect.height/2;
    };
    center(); window.addEventListener('resize', center);
    const onMove = (ev)=>{
      if(!dragging) return;
      const t = ev.touches? ev.touches[0] : ev;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const mag = Math.min(40, Math.hypot(dx,dy));
      const ang = Math.atan2(dy,dx);
      const kx = Math.cos(ang)*mag, ky = Math.sin(ang)*mag;
      knob.style.left = (33 + kx) + 'px'; knob.style.top = (33 + ky) + 'px';
      this.mobile.dx = Math.cos(ang)*(mag/40);
      this.mobile.dy = Math.sin(ang)*(mag/40);
      ev.preventDefault();
    };
    const end = ()=>{ dragging=false; knob.style.left='33px'; knob.style.top='33px'; this.mobile.dx=0; this.mobile.dy=0; };
    stick.addEventListener('pointerdown', (e)=>{ dragging=true; onMove(e); });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);

    const tap = (id, fn)=>{
      const el = document.getElementById(id); if(!el) return;
      el.addEventListener('pointerdown', (e)=>{ fn(); e.preventDefault(); });
    };
    tap('btnLow', ()=> this.emitWave('low'));
    tap('btnMid', ()=> this.emitWave('mid'));
    tap('btnHigh',()=> this.emitWave('high'));
    tap('btnSolo',()=>{ if(this.rock>=70){ this.rock=0; this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; } this.guitarSolo(); }});
  }

  insideRoom(x,y){ return x>this.room.x1 && x<this.room.x2 && y>this.room.y1 && y<this.room.y2; }
  nearAny(x,y,dist){
    let n=false;
    this.plants.children.each(p=>{ if(Phaser.Math.Distance.Between(x,y,p.x,p.y) < dist) n=true; });
    this.helpers.children.each(p=>{ if(Phaser.Math.Distance.Between(x,y,p.x,p.y) < dist) n=true; });
    return n;
  }

  getCost(type){
    const costs = {
      cactus:35, creeper:25, dormilona:20, veneno:30, rebote:28, espinas:32,
      purificador:25, amplificador:30, ventilador:24
    };
    return costs[type] || 25;
  }
  scoreValue(type){
    return { creeper:15, cactus:12, dormilona:12, veneno:18, rebote:16, espinas:16, plant:10 }[type] || 10;
  }
  addScore(v){ this.score += v; const sc=document.getElementById('score'); if(sc) sc.textContent = this.score; }

  spawnVersusPlant(type, x, y, dm){
    const p = this.physics.add.image(x,y,type).setScale(1.2);
    p.type = type; p.setCircle(12);
    const hpMul = dm?.hp || 1.0;
    if(type==='cactus'){ p.hp=Math.round(60*hpMul); p.body.immovable=true; }
    if(type==='creeper'){ p.hp=Math.round(30*hpMul); this.time.addEvent({ delay: 300, loop:true, callback:()=>{
      if(!p.active || this.plantsPaused) return;
      const ang = Phaser.Math.Angle.Between(p.x,p.y,this.player.x,this.player.y);
      p.body.velocity.x = Math.cos(ang)*40;
      p.body.velocity.y = Math.sin(ang)*40;
    }}); }
    if(type==='dormilona'){ p.hp=Math.round(26*hpMul); p.body.immovable=true;
      const aura = this.add.circle(x,y,56,0x9dc9ff,0.15); p.aura=aura;
      this.time.addEvent({ delay: 120, loop:true, callback:()=>{
        if(!p.active || this.plantsPaused) return;
        const d = Phaser.Math.Distance.Between(this.player.x,this.player.y,p.x,p.y);
        this.playerSpeed = (d<56)?120:this.baseSpeed; aura.x=p.x; aura.y=p.y;
      }}); }
    if(type==='veneno'){ p.hp=Math.round(34*hpMul); p.body.immovable=true;
      const aura = this.add.circle(x,y,60,0x22c55e,0.12); p.aura=aura;
      this.time.addEvent({ delay: 250, loop:true, callback:()=>{
        if(!p.active || this.plantsPaused) return;
        this.green = Math.min(100, this.green + 1.2); this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
        aura.x=p.x; aura.y=p.y;
      }}); }
    if(type==='rebote'){ p.hp=Math.round(40*hpMul); p.body.immovable=true; }
    if(type==='espinas'){ p.hp=Math.round(42*hpMul); p.body.immovable=true; }

    this.green = Math.min(100, this.green + 6);
    this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
    this.plants.add(p);
  }

  spawnCoopItem(type, x, y){
    const p = this.physics.add.image(x,y,type).setScale(1.2);
    p.type = type; p.setCircle(12); p.body.immovable=true;
    if(type==='purificador'){
      this.time.addEvent({ delay: 400, loop:true, callback:()=>{
        if(!p.active || this.plantsPaused) return;
        this.green = Math.max(0, this.green - 1.2); this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
      }});
    }
    if(type==='amplificador'){
      const aura = this.add.circle(x,y,80,0xfbbf24,0.12); p.aura=aura;
      this.time.addEvent({ delay: 120, loop:true, callback:()=>{ if(p.active){ aura.x=p.x; aura.y=p.y; }}});
    }
    if(type==='ventilador'){
      this.time.addEvent({ delay: 450, loop:true, callback:()=>{
        if(!p.active || this.plantsPaused) return;
        this.plants.children.each(e=>{
          const ang = Phaser.Math.Angle.Between(p.x,p.y,e.x,e.y);
          e.body.velocity.x += Math.cos(ang)*-60;
          e.body.velocity.y += Math.sin(ang)*-60;
        });
      }});
    }
    this.helpers.add(p);
  }

  spawnEdgePlant(dm){
    const w=this.scale.width, h=this.scale.height;
    const edges=['top','bottom','left','right']; const side=Phaser.Utils.Array.GetRandom(edges);
    let x=Phaser.Math.Between(40,w-40), y=Phaser.Math.Between(40,h-40);
    if(side==='top') y=40; if(side==='bottom') y=h-40; if(side==='left') x=40; if(side==='right') x=w-40;
    const p = this.physics.add.image(x,y,'plant').setScale(1.2); p.hp=Math.round(24*(dm?.hp||1)); p.setCircle(12); this.plants.add(p);
    const angle = Phaser.Math.Angle.Between(x,y, w/2,h/2);
    p.body.velocity.x = Math.cos(angle)*Phaser.Math.Between(15,40);
    p.body.velocity.y = Math.sin(angle)*Phaser.Math.Between(15,40);
    this.green = Math.min(100, this.green + (this.biome[this.level].greenPerSpawn || 3));
    this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
  }

  spawnOleada(n=6){ for(let i=0;i<n;i++) this.spawnEdgePlant({hp:1}); }

  emitWave(type){
    const boost = this.biome[this.level].waveBoost || 1.0;
    const x=this.player.x, y=this.player.y;
    const w = this.physics.add.image(x,y,'ring').setScale(0.5).setAlpha(0.9);
    w.setData('type', type);
    const pointer = this.input.activePointer;
    const angle = Phaser.Math.Angle.Between(x,y, pointer.worldX, pointer.worldY);
    const base = (type==='low')?260:(type==='high')?460:360;
    const speed = base*boost;
    w.body.velocity.x = Math.cos(angle)*speed;
    w.body.velocity.y = Math.sin(angle)*speed;
    this.tweens.add({ targets:w, alpha:0.2, scale:0.8, duration:500, onComplete:()=>w.destroy() });
    this.rock = Math.max(0, this.rock - 1.5); this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
    this.sound.play(type==='low'?'low':(type==='high'?'high':'mid'), {volume:0.6});
    this.tweens.add({ targets:this.player, angle: (type==='high'?4:(type==='low'?-4:2)), duration:70, yoyo:true });
  }

  update(time){
    this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }

    const sp = this.playerSpeed;
    this.player.body.setVelocity(0);
    let vx=0,vy=0;
    if(this.cursors.left.isDown) vx -= 1;
    if(this.cursors.right.isDown) vx += 1;
    if(this.cursors.up.isDown) vy -= 1;
    if(this.cursors.down.isDown) vy += 1;
    vx += (this.mobile?.dx||0); vy += (this.mobile?.dy||0);
    const mag = Math.hypot(vx,vy)||1;
    this.player.body.setVelocity((vx/mag)*sp, (vy/mag)*sp);

    if(Phaser.Input.Keyboard.JustDown(this.keyQ)) this.emitWave('low');
    if(Phaser.Input.Keyboard.JustDown(this.keyW)) this.emitWave('mid');
    if(Phaser.Input.Keyboard.JustDown(this.keyE)) this.emitWave('high');
    if(Phaser.Input.Keyboard.JustDown(this.cursors.solo)){
      if(this.rock >= 70){
        this.rock = 0; this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; } this.guitarSolo();
      }
    }

    this.updateGoal();

    if(this.green >= 100) this.endRun(false);
  }

  guitarSolo(){
    const x=this.player.x, y=this.player.y;
    const ring = this.add.image(x,y,'ring').setScale(0.4).setAlpha(1);
    this.tweens.add({
      targets:ring, scale:4.5, alpha:0, duration:700, ease:'Cubic.easeOut',
      onUpdate:()=>{
        const radius = 64*ring.scale;
        this.plants.children.each(p=>{
          if(!p.active) return;
          const dist = Phaser.Math.Distance.Between(x,y,p.x,p.y);
          if(dist < radius){
            p.hp -= 50;
            if(p.hp<=0){
              if(p.aura) p.aura.destroy();
              p.destroy();
              this.green = Math.max(0, this.green - 4);
              this.addScore(this.scoreValue(p.type||'plant'));
              this.goalOnDefeat();
              this.updateHud();

    const hudName = document.getElementById('hudName'); if(hudName){ hudName.textContent = `Jugador: ${this.playerName}`; }
            }
          }
        });
      },
      onComplete:()=> ring.destroy()
    });
    this.sound.play('solo', {volume:0.7});
    this.cameras.main.shake(200, 0.004);
  }

  updateGoal(){
    const obj = this.objectives[this.level];
    if(obj.type==='hold_green'){
      if(this.green < obj.threshold){
        this.goalState.hold_ms += this.game.loop.delta;
      }
      const prog = Math.min(1, this.goalState.hold_ms / obj.duration);
      document.getElementById('goalProg').textContent = `${Math.round(prog*100)}%`;
      if(prog>=1) this.endRun(true);
    }else if(obj.type==='survive'){
      const t = this.time.now - this.startTime;
      const prog = Math.min(1, t / obj.duration);
      document.getElementById('goalProg').textContent = `${Math.round(prog*100)}%`;
      if(prog>=1) this.endRun(true);
    }else if(obj.type==='defeat_count'){
      const need = obj.count;
      const got = this.goalState.defeats||0;
      document.getElementById('goalProg').textContent = `${got}/${need}`;
      if(got>=need) this.endRun(true);
    }
  }
  goalOnDefeat(){ if(this.objectives[this.level].type==='defeat_count'){ this.goalState.defeats = (this.goalState.defeats||0)+1; } }

  updateHud(){
    const rb = document.getElementById('rockBar');
    const gb = document.getElementById('greenBar');
    const eb = document.getElementById('energyBar');
    if(rb) rb.style.width = Math.min(100,this.rock)+'%';
    if(gb) gb.style.width = Math.min(100,this.green)+'%';
    if(eb) eb.style.width = Math.max(0, Math.min(100,(this.energy/this.energyMax)*100)) + '%';
    const t = document.getElementById('time'); if(t) t.textContent = formatTime(this.time.now - (this.startTime||this.time.now));
    const s = document.getElementById('score'); if(s) s.textContent = this.score;

    const costs = { cactus:35, creeper:25, dormilona:20, veneno:30, rebote:28, espinas:32, purificador:25, amplificador:30, ventilador:24 };
    for(const id of ['Cactus','Creeper','Dormilona','Veneno','Rebote','Espinas','Purificador','Amplificador','Ventilador']){
      const btn = document.getElementById('btn'+id);
      if(!btn) continue;
      const key = id.toLowerCase();
      const allowed = (this.mode==='versus' ? !['purificador','amplificador','ventilador'].includes(key) : ['purificador','amplificador','ventilador'].includes(key));
      btn.disabled = (this.energy < costs[key]) || !allowed;
      btn.style.opacity = allowed ? 1 : 0.5;
    }
  }

  saveGame(){
    const sv = {
      mode: this.mode, level: this.level, character: this.character, difficulty: this.difficulty, skin: this.skin,
      time: this.time.now - (this.startTime||this.time.now),
      score: this.score, rock: this.rock, green: this.green, energy: this.energy, playerName: this.playerName
    };
    writeSave(sv);
    const s = document.getElementById('statusTag'); if(s){ s.textContent='Guardado ✔'; setTimeout(()=> s.textContent='', 1200); }
  }
  loadGame(){
    const sv = loadSave();
    const s = document.getElementById('statusTag');
    if(!sv){ if(s){ s.textContent='Sin guardado'; setTimeout(()=> s.textContent='', 1200);} return; }
    this.scene.restart(sv);
  }

  endRun(win){
    this.scene.pause();
    const total = this.time.now - (this.startTime||this.time.now);
    pushScore({ name:this.playerName, mode:this.mode, level:this.level, score:this.score, time: total });
    const msg = win ? '¡Hogar Perfecto!' : '¡Selva total!';
    this.add.text(this.scale.width/2, this.scale.height/2, `${msg}\nPuntaje: ${this.score} • Tiempo: ${formatTime(total)}`, {fontSize:'28px', color:'#fff', align:'center'}).setOrigin(0.5);
  }
}

const config = {
  type: Phaser.AUTO,
  width: 960, height: 540,
  parent: 'game',
  pixelArt: true,
  backgroundColor: '#101215',
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [MainScene]
};

const game = new Phaser.Game(config);

// Render initial records
renderBoard();

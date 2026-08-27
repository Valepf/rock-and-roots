const BOARD_KEY = 'rockroots_arcade_board_v2';
const NAME_KEY = 'rockroots_player_name';
const $ = (id) => document.getElementById(id);

function safeJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch { return fallback; }
}
function formatTime(ms = 0) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;
}
function getBoard(){ return safeJSON(BOARD_KEY, []); }
function addScore(entry){
  const board = getBoard();
  board.push(entry);
  board.sort((a,b)=> b.score-a.score || a.time-b.time);
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(board.slice(0,8))); } catch {}
}
function renderRecords(){
  const body = $('recordsBody'); if (!body) return;
  const board = getBoard();
  body.innerHTML = board.length ? board.map((e,i)=>`<tr><td>${i+1}</td><td>${e.name||'Jugador'}</td><td>${e.score}</td><td>${formatTime(e.time)}</td></tr>`).join('') : '<tr><td colspan="4">Todavía no hay partidas terminadas.</td></tr>';
}
function showOverlay(id){ $(id)?.classList.remove('hidden'); }
function hideOverlay(id){ $(id)?.classList.add('hidden'); }

class LivingScene extends Phaser.Scene {
  constructor(){ super('living'); }

  init(data={}){
    this.playerName = data.playerName || 'Jugador';
    this.green = 0;
    this.rock = 0;
    this.dogPower = 0;
    this.score = 0;
    this.destroyedCount = 0;
    this.goal = 18;
    this.gameEnded = false;
    this.startMs = 0;
    this.facing = {x:1,y:0};
    this.nextAttackAt = 0;
    this.nextPlantAt = 0;
    this.commentAt = 0;
    this.mobile = {dx:0,dy:0};
    this.plantSlots = [
      {x:105,y:175},{x:255,y:170},{x:420,y:170},{x:720,y:175},{x:850,y:185},
      {x:135,y:410},{x:315,y:400},{x:500,y:405},{x:690,y:405},{x:845,y:405}
    ];
    this.occupied = new Array(this.plantSlots.length).fill(null);
  }

  preload(){
    this.load.image('guitarist','assets/guitarist.png');
    this.load.image('valeria','assets/valeria.png');
    this.load.image('plant','assets/plant.png');
    this.load.image('cactus','assets/cactus.png');
    this.load.image('creeper','assets/creeper.png');
    this.load.image('veneno','assets/veneno.png');
    for (const key of ['low','mid','high','solo']) this.load.audio(key,`assets/sfx/${key}.wav`);
    this.load.audio('amb','assets/sfx/ambient_living.wav');
  }

  create(){
    this.startMs = this.time.now;
    this.drawLiving();
    this.makeWaveTexture();
    this.makeDogTextures();

    this.plants = this.physics.add.group();
    this.waves = this.physics.add.group();

    this.player = this.physics.add.image(470,300,'guitarist').setScale(.18).setDepth(8).setCollideWorldBounds(true);
    this.player.body.setSize(this.player.width*.50,this.player.height*.55,true);
    this.valeria = this.add.image(820,285,'valeria').setScale(.15).setDepth(7);

    this.keys = this.input.keyboard.addKeys({
      up:'W',down:'S',left:'A',right:'D',up2:'UP',down2:'DOWN',left2:'LEFT',right2:'RIGHT',
      low:'J',mid:'K',high:'L',solo:'SPACE',dogs:'P'
    });

    this.physics.add.overlap(this.waves,this.plants,(wave,plant)=>this.hitPlant(wave,plant));

    this.amb = this.sound.add('amb',{loop:true,volume:.12});
    try { this.amb.play(); } catch {}

    this.bindMobile();
    this.setHudVisible(true);
    this.updateHud('Ella ya está buscando dónde poner la primera maceta…');

    this.time.delayedCall(1200,()=>this.scheduleValeriaPlant(true));
    this.time.addEvent({delay:1000,loop:true,callback:()=>this.greenTick()});
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>this.cleanup());
  }

  drawLiving(){
    this.cameras.main.setBackgroundColor('#171217');
    this.add.rectangle(480,270,960,540,0x1a1418).setDepth(-10);
    this.add.rectangle(480,120,960,240,0x362733).setDepth(-9);
    this.add.rectangle(480,390,960,300,0x5a4438).setDepth(-9);
    for(let x=0;x<960;x+=80) this.add.line(0,0,x,250,x-90,540,0x6e5546,.28).setOrigin(0).setDepth(-8);
    this.add.rectangle(480,340,430,165,0x26202c).setStrokeStyle(4,0x4c3658).setDepth(-7);
    this.add.rectangle(190,270,235,95,0x3f273b).setStrokeStyle(4,0x6b3c61).setDepth(-6);
    this.add.rectangle(190,316,270,25,0x261a24).setDepth(-5);
    this.add.rectangle(790,110,180,115,0x172231).setStrokeStyle(7,0x463542).setDepth(-6);
    this.add.line(0,0,790,52,790,168,0x64748b,.55).setOrigin(0).setDepth(-5);
    this.add.line(0,0,700,110,880,110,0x64748b,.55).setOrigin(0).setDepth(-5);
    this.add.rectangle(480,62,290,42,0x111217).setStrokeStyle(2,0x4b5563).setDepth(-5);
    this.add.text(480,62,'ROCK & ROOTS · EL LIVING',{fontFamily:'system-ui',fontSize:'20px',fontStyle:'bold',color:'#f0abfc'}).setOrigin(.5).setDepth(-4);
    this.plantSlots.forEach((p,i)=>{
      const c=this.add.circle(p.x,p.y,24,0x84cc16,.06).setStrokeStyle(1,0x84cc16,.16).setDepth(-4);
      c.setData('slot',i);
    });
  }

  makeWaveTexture(){
    if (this.textures.exists('waveRing')) return;
    const g=this.make.graphics({x:0,y:0,add:false});
    g.lineStyle(6,0xffffff,1); g.strokeCircle(34,34,27); g.generateTexture('waveRing',68,68); g.destroy();
  }

  makeDogTextures(){
    const draw=(key,body,patch,raised=false)=>{
      if(this.textures.exists(key)) return;
      const g=this.make.graphics({x:0,y:0,add:false});
      g.fillStyle(body,1); g.fillRoundedRect(17,17,43,24,9); g.fillCircle(17,23,14);
      g.fillTriangle(8,14,12,3,18,13); g.fillTriangle(19,12,25,3,27,17);
      g.fillStyle(patch,1); g.fillCircle(14,22,7); g.fillRoundedRect(36,18,17,12,5);
      g.fillStyle(0x171717,1); g.fillCircle(11,22,2); g.fillCircle(15,28,2);
      g.fillStyle(body,1); g.fillRect(24,38,7,12); g.fillRect(50,38,7,12);
      if(raised){ g.fillRect(54,31,15,6); } else { g.fillRect(40,38,7,12); }
      g.lineStyle(5,body,1); g.beginPath(); g.moveTo(58,21); g.lineTo(71,12); g.strokePath();
      g.generateTexture(key,78,54); g.destroy();
    };
    draw('dogBW',0xf3f4f6,0x111111,false); draw('dogBWup',0xf3f4f6,0x111111,true);
    draw('dogBT',0x171717,0xb77935,false); draw('dogBTup',0x171717,0xb77935,true);
  }

  greenTick(){
    if(this.gameEnded) return;
    let creep=0;
    this.plants.children.each(p=>{ if(p?.active) creep += p.plantType==='veneno' ? 1.05 : .38; });
    this.green=Math.min(100,this.green+creep);
    if(this.green>=100) this.endRun(false,'¡SELVA TOTAL! La casa llegó al 100% verde.');
    this.updateHud();
  }

  scheduleValeriaPlant(first=false){
    if(this.gameEnded) return;
    const delay=first?0:Phaser.Math.Between(2600,3900);
    this.time.delayedCall(delay,()=>this.valeriaPlant());
  }

  valeriaPlant(){
    if(this.gameEnded) return;
    const free=[]; this.occupied.forEach((v,i)=>{if(!v)free.push(i);});
    if(!free.length){
      this.green=Math.min(100,this.green+7);
      this.say('¡No entra una más… pero voy a intentar!');
      this.scheduleValeriaPlant(); return;
    }
    const slotIndex=Phaser.Utils.Array.GetRandom(free);
    const spot=this.plantSlots[slotIndex];
    this.tweens.add({targets:this.valeria,x:spot.x+38,y:spot.y-38,duration:700,ease:'Sine.easeInOut',onComplete:()=>{
      if(this.gameEnded)return;
      this.placePlant(slotIndex);
      this.tweens.add({targets:this.valeria,x:Phaser.Math.Between(720,870),y:Phaser.Math.Between(245,330),duration:650,ease:'Sine.easeInOut',onComplete:()=>this.scheduleValeriaPlant()});
    }});
  }

  placePlant(slotIndex){
    const spot=this.plantSlots[slotIndex];
    const r=Math.random();
    const type=r<.48?'plant':r<.68?'cactus':r<.86?'creeper':'veneno';
    const stats={plant:{hp:3,green:9,label:'maceta'},cactus:{hp:6,green:11,label:'cactus'},creeper:{hp:4,green:12,label:'trepadora'},veneno:{hp:4,green:15,label:'planta venenosa'}}[type];
    const pot=this.add.triangle(spot.x,spot.y+17, -18,-10, 18,-10, 13,13,0x9a5b35).setDepth(4);
    const rim=this.add.rectangle(spot.x,spot.y+6,39,9,0xb76d3e).setDepth(5);
    const p=this.physics.add.image(spot.x,spot.y-5,type).setScale(type==='plant'?1.7:1.35).setDepth(6);
    p.body.setAllowGravity(false); p.body.immovable=true;
    p.hp=stats.hp; p.maxHp=stats.hp; p.plantType=type; p.slotIndex=slotIndex; p.potDeco=[pot,rim];
    this.plants.add(p); this.occupied[slotIndex]=p;
    this.green=Math.min(100,this.green+stats.green);
    this.say(Phaser.Utils.Array.GetRandom(['¡Esta queda perfecta acá!','¡Una más no hace nada!','No me rompas esta…','Mirá qué linda maceta.']));
    this.popText(spot.x,spot.y-55,`+${stats.green}% 🌿`,'#bef264');
    this.updateHud();
  }

  say(text){
    if(this.commentBubble?.active) this.commentBubble.destroy();
    this.commentBubble=this.add.text(this.valeria.x,this.valeria.y-75,text,{fontSize:'14px',fontStyle:'bold',color:'#fff',backgroundColor:'#5b214e',padding:{x:9,y:6},wordWrap:{width:210}}).setOrigin(.5).setDepth(20);
    this.tweens.add({targets:this.commentBubble,alpha:0,y:this.commentBubble.y-16,delay:1300,duration:450,onComplete:()=>this.commentBubble?.destroy()});
  }

  popText(x,y,text,color='#fff'){
    const t=this.add.text(x,y,text,{fontSize:'16px',fontStyle:'bold',color,stroke:'#000',strokeThickness:4}).setOrigin(.5).setDepth(30);
    this.tweens.add({targets:t,y:y-35,alpha:0,duration:800,onComplete:()=>t.destroy()});
  }

  attack(type){
    if(this.gameEnded || this.time.now<this.nextAttackAt) return;
    const cfg={low:{speed:280,damage:1.5,scale:.72,cool:430,tint:0x60a5fa,sfx:'low'},mid:{speed:390,damage:2,scale:.56,cool:300,tint:0xd946ef,sfx:'mid'},high:{speed:520,damage:3,scale:.42,cool:540,tint:0xfbbf24,sfx:'high'}}[type];
    this.nextAttackAt=this.time.now+cfg.cool;
    const w=this.physics.add.image(this.player.x,this.player.y,'waveRing').setScale(cfg.scale).setTint(cfg.tint).setDepth(10);
    w.damage=cfg.damage; w.body.setCircle(25); this.waves.add(w);
    w.body.setVelocity(this.facing.x*cfg.speed,this.facing.y*cfg.speed);
    try{this.sound.play(cfg.sfx,{volume:.45});}catch{}
    this.time.delayedCall(1100,()=>{if(w.active)w.destroy();});
  }

  hitPlant(wave,plant){
    if(!wave.active||!plant.active)return;
    plant.hp-=wave.damage; wave.destroy();
    plant.setTint(0xffffff); this.time.delayedCall(70,()=>plant.active&&plant.clearTint());
    this.popText(plant.x,plant.y-30,`-${wave.damage}`,'#fef3c7');
    if(plant.hp<=0)this.destroyPlant(plant,'guitar');
  }

  destroyPlant(plant,source='guitar'){
    if(!plant?.active)return;
    const x=plant.x,y=plant.y;
    this.occupied[plant.slotIndex]=null;
    (plant.potDeco||[]).forEach(o=>o?.destroy());
    plant.destroy();
    this.destroyedCount++;
    const bonus=source==='dogs'?130:100;
    this.score+=bonus;
    this.green=Math.max(0,this.green-(source==='dogs'?10:6));
    if(source!=='dogs'){
      this.rock=Math.min(100,this.rock+14);
      this.dogPower=Math.min(100,this.dogPower+25);
    }
    for(let i=0;i<4;i++){
      const leaf=this.add.text(x,y,'🍃',{fontSize:'16px'}).setDepth(25);
      this.tweens.add({targets:leaf,x:x+Phaser.Math.Between(-55,55),y:y+Phaser.Math.Between(-45,35),alpha:0,angle:Phaser.Math.Between(-100,100),duration:650,onComplete:()=>leaf.destroy()});
    }
    this.popText(x,y-45,source==='dogs'?'¡SECA! +130':'¡CRASH! +100',source==='dogs'?'#fde68a':'#f0abfc');
    if(this.destroyedCount>=this.goal) this.endRun(true,'¡LIVING RECUPERADO! El rock ganó esta ronda.');
    this.updateHud();
  }

  solo(){
    if(this.gameEnded||this.rock<100)return;
    this.rock=0; try{this.sound.play('solo',{volume:.7});}catch{}
    this.cameras.main.shake(220,.007);
    const flash=this.add.circle(this.player.x,this.player.y,40,0xd946ef,.18).setDepth(18);
    this.tweens.add({targets:flash,scale:13,alpha:0,duration:520,onComplete:()=>flash.destroy()});
    const targets=[]; this.plants.children.each(p=>{if(p?.active)targets.push(p);});
    targets.forEach(p=>{p.hp-=4;if(p.hp<=0)this.destroyPlant(p,'guitar');else{p.setTint(0xf0abfc);this.time.delayedCall(160,()=>p.active&&p.clearTint());}});
    this.updateHud('🎸 ¡SOLO DE GUITARRA! Todas las macetas recibieron daño.');
  }

  dogPowerUp(){
    if(this.gameEnded||this.dogPower<100)return;
    const plants=[]; this.plants.children.each(p=>{if(p?.active)plants.push(p);});
    if(!plants.length){this.updateHud('🐾 Las perras entraron… pero no encontraron ninguna planta.');return;}
    this.dogPower=0; this.updateHud('🐾 ¡POWER PERRAS! Van directo a las macetas.');
    const targets=Phaser.Utils.Array.Shuffle(plants.slice()).slice(0,Math.min(2,plants.length));
    const dogs=[{normal:'dogBW',up:'dogBWup',y:470},{normal:'dogBT',up:'dogBTup',y:500}];
    dogs.forEach((d,i)=>{
      const target=targets[i%targets.length];
      const dog=this.add.image(-55,d.y,d.normal).setScale(1.05).setDepth(22);
      const tx=Phaser.Math.Clamp(target.x-45,55,875),ty=target.y+24;
      this.tweens.add({targets:dog,x:tx,y:ty,duration:720+i*120,ease:'Sine.easeOut',onComplete:()=>{
        dog.setTexture(d.up);
        const stream=this.add.line(0,0,dog.x+28,dog.y-2,target.x,target.y+8,0xfacc15,.85).setLineWidth(3).setOrigin(0).setDepth(21);
        const splash=this.add.text(target.x,target.y-35,'💦',{fontSize:'24px'}).setOrigin(.5).setDepth(25);
        if(target.active)target.setTint(0x8b6f47);
        this.time.delayedCall(850,()=>{
          stream.destroy();splash.destroy();
          if(target.active)this.destroyPlant(target,'dogs');
          dog.setTexture(d.normal);
          this.tweens.add({targets:dog,x:1010,duration:650,onComplete:()=>dog.destroy()});
        });
      }});
    });
  }

  update(){
    if(this.gameEnded||!this.player?.active)return;
    let vx=0,vy=0;
    if(this.keys.left.isDown||this.keys.left2.isDown)vx--;
    if(this.keys.right.isDown||this.keys.right2.isDown)vx++;
    if(this.keys.up.isDown||this.keys.up2.isDown)vy--;
    if(this.keys.down.isDown||this.keys.down2.isDown)vy++;
    vx+=this.mobile.dx;vy+=this.mobile.dy;
    const mag=Math.hypot(vx,vy);
    if(mag>.05){vx/=mag;vy/=mag;this.facing={x:vx,y:vy};this.player.body.setVelocity(vx*225,vy*225);}else this.player.body.setVelocity(0,0);
    if(Phaser.Input.Keyboard.JustDown(this.keys.low))this.attack('low');
    if(Phaser.Input.Keyboard.JustDown(this.keys.mid))this.attack('mid');
    if(Phaser.Input.Keyboard.JustDown(this.keys.high))this.attack('high');
    if(Phaser.Input.Keyboard.JustDown(this.keys.solo))this.solo();
    if(Phaser.Input.Keyboard.JustDown(this.keys.dogs))this.dogPowerUp();
    this.updateHud();
  }

  updateHud(message){
    const set=(id,v)=>{const el=$(id);if(el)el.textContent=v;};
    const width=(id,v)=>{const el=$(id);if(el)el.style.width=`${Phaser.Math.Clamp(v,0,100)}%`;};
    width('greenBar',this.green);width('rockBar',this.rock);width('dogBar',this.dogPower);
    set('greenText',`${Math.round(this.green)}%`);set('rockText',`${Math.round(this.rock)}%`);set('dogText',`${Math.round(this.dogPower)}%`);
    set('destroyed',this.destroyedCount);set('score',this.score);set('time',formatTime(this.time.now-this.startMs));
    if(message!==undefined)set('status',message);
    const hint=$('powerHint'); if(hint)hint.classList.toggle('ready',this.dogPower>=100);
  }

  setHudVisible(on){
    ['hud','controlsHelp','powerHint'].forEach(id=>$(id)?.classList.toggle('hidden',!on));
  }

  endRun(win,message){
    if(this.gameEnded)return;
    this.gameEnded=true;this.physics.pause();try{this.amb?.stop();}catch{}
    const total=this.time.now-this.startMs;
    if(win)addScore({name:this.playerName,score:this.score,time:total});
    this.updateHud(message);
    const panel=this.add.rectangle(480,270,620,240,0x06070a,.94).setStrokeStyle(3,win?0xa3e635:0xef4444).setDepth(60);
    this.add.text(480,210,win?'🎸 ¡LIVING RECUPERADO!':'🌿 ¡SELVA TOTAL!',{fontSize:'34px',fontStyle:'bold',color:win?'#d9f99d':'#fecaca'}).setOrigin(.5).setDepth(61);
    this.add.text(480,258,`${message}\nPuntaje: ${this.score} · Tiempo: ${formatTime(total)}`,{fontSize:'17px',align:'center',color:'#fff',wordWrap:{width:530}}).setOrigin(.5).setDepth(61);
    const again=this.add.text(390,335,'REINTENTAR',{fontSize:'18px',fontStyle:'bold',color:'#fff',backgroundColor:'#7c3aed',padding:{x:14,y:9}}).setOrigin(.5).setDepth(61).setInteractive({useHandCursor:true});
    const menu=this.add.text(570,335,'MENÚ',{fontSize:'18px',fontStyle:'bold',color:'#fff',backgroundColor:'#374151',padding:{x:20,y:9}}).setOrigin(.5).setDepth(61).setInteractive({useHandCursor:true});
    again.on('pointerdown',()=>this.scene.restart({playerName:this.playerName}));
    menu.on('pointerdown',()=>{this.setHudVisible(false);this.scene.stop();renderRecords();showOverlay('start');});
  }

  bindMobile(){
    const stick=$('stick'),knob=$('knob');
    if(stick&&knob){
      let drag=false,cx=0,cy=0;
      const center=()=>{const r=stick.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;};
      const move=e=>{if(!drag)return;const dx=e.clientX-cx,dy=e.clientY-cy,mag=Math.min(39,Math.hypot(dx,dy)),a=Math.atan2(dy,dx);this.mobile.dx=Math.cos(a)*(mag/39);this.mobile.dy=Math.sin(a)*(mag/39);knob.style.left=`${31+Math.cos(a)*mag}px`;knob.style.top=`${31+Math.sin(a)*mag}px`;e.preventDefault();};
      const end=()=>{drag=false;this.mobile.dx=0;this.mobile.dy=0;knob.style.left='31px';knob.style.top='31px';};
      this._move=move;this._end=end;stick.onpointerdown=e=>{drag=true;center();move(e);};window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',end);
    }
    const bind=(id,fn)=>{const el=$(id);if(!el)return;el.onpointerdown=e=>{fn();e.preventDefault();};};
    bind('mJ',()=>this.attack('low'));bind('mK',()=>this.attack('mid'));bind('mL',()=>this.attack('high'));bind('mSolo',()=>this.solo());bind('mDog',()=>this.dogPowerUp());
  }

  cleanup(){
    if(this._move)window.removeEventListener('pointermove',this._move);if(this._end)window.removeEventListener('pointerup',this._end);
    ['mJ','mK','mL','mSolo','mDog'].forEach(id=>{const el=$(id);if(el)el.onpointerdown=null;});
    const stick=$('stick');if(stick)stick.onpointerdown=null;try{this.amb?.stop();}catch{}
  }
}

const config={type:Phaser.AUTO,width:960,height:540,parent:'game',backgroundColor:'#111',physics:{default:'arcade',arcade:{debug:false}},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[]};
const game=new Phaser.Game(config);game.scene.add('living',LivingScene,false);

(function boot(){
  const input=$('playerName');
  try{const saved=localStorage.getItem(NAME_KEY);if(saved)input.value=saved;}catch{}
  $('btnPlay').onclick=()=>{
    const name=input.value.trim()||'Jugador';try{localStorage.setItem(NAME_KEY,name);}catch{}
    hideOverlay('start');game.scene.start('living',{playerName:name});
  };
  $('btnHow').onclick=()=>showOverlay('how');
  $('btnRecords').onclick=()=>{renderRecords();showOverlay('records');};
  $('btnCredits').onclick=()=>showOverlay('credits');
  document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>hideOverlay(btn.dataset.close));
  renderRecords();
})();

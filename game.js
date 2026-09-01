const BOARD_KEY = 'rockroots_arcade_board_v2';
const NAME_KEY = 'rockroots_player_name';
const SOUND_KEY = 'rockroots_sound_muted';
const $ = (id) => document.getElementById(id);

function setSoundMuted(muted, announce=false){
  game.sound.mute=muted;
  try{localStorage.setItem(SOUND_KEY,muted?'1':'0');}catch{}
  const label=muted?'🔇 SONIDO OFF':'🔊 SONIDO ON';
  [$('soundToggle'),$('btnSoundMenu')].forEach(button=>{
    if(!button)return;
    button.textContent=label;
    button.classList.toggle('sound-off',muted);
    button.setAttribute('aria-pressed',String(!muted));
    button.setAttribute('aria-label',muted?'Activar todo el sonido':'Silenciar todo el sonido');
    button.title=muted?'Activar sonido':'Silenciar sonido';
  });
  if(announce){
    const scene=game.scene.getScene('living');
    if(scene?.scene?.isActive())scene.updateHud(muted?'🔇 Sonido desactivado. Volvé a tocar el botón o presioná M para activarlo.':'🔊 Sonido activado. Los riffs vuelven a sonar.');
  }
}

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
    this.level = data.level || 1;
    this.carriedTime = data.carriedTime || 0;
    this.levelStartScore = data.score || 0;
    this.green = 0;
    this.rock = 0;
    this.dogPower = 0;
    this.stunPower = 50;
    this.valeriaStunned = false;
    this.score = this.levelStartScore;
    this.destroyedCount = 0;
    this.goal = this.level===1 ? 18 : this.level===2 ? 12 : 14;
    this.combo = 0;
    this.comboUntil = 0;
    this.bossMode = false;
    this.boss = null;
    this.windX = 0;
    this.vinyls = null;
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
    this.load.image('livingFamily','assets/living-family-90s.png');
    this.load.image('kitchenFamily','assets/kitchen-family-90s.png');
    this.load.image('balconyFamily','assets/balcony-family-90s.png');
    this.load.image('vineBoss','assets/vine-boss.png');
    this.load.image('monsteraQueen','assets/monstera-queen.png');
    this.load.image('vinyl','assets/vinyl-collectible.png');
    this.load.image('guitarist','assets/guitarist.png');
    this.load.image('valeria','assets/valeria.png');
    this.load.image('plant','assets/plant.png');
    this.load.image('cactus','assets/cactus.png');
    this.load.image('creeper','assets/creeper.png');
    this.load.image('veneno','assets/veneno.png');
    this.load.image('dogBW','assets/dog-bw-run.png');
    this.load.image('dogBWup','assets/dog-bw-stun.png');
    this.load.image('dogBT','assets/dog-bt-run.png');
    this.load.image('dogBTup','assets/dog-bt-stun.png');
    for (const key of ['low','mid','high','solo']) this.load.audio(key,`assets/sfx/${key}.wav`);
    this.load.audio('amb','assets/sfx/ambient_living.wav');
    this.load.audio('ambRain','assets/sfx/ambient_rain.wav');
  }

  create(){
    this.startMs = this.time.now;
    this.drawStage();
    this.makeWaveTexture();

    this.plants = this.physics.add.group();
    this.waves = this.physics.add.group();
    this.vinyls = this.physics.add.group();

    this.player = this.physics.add.image(470,300,'guitarist').setScale(.18).setDepth(8).setCollideWorldBounds(true);
    this.player.body.setSize(this.player.width*.50,this.player.height*.55,true);
    this.valeria = this.add.image(820,285,'valeria').setScale(.15).setDepth(7);

    this.keys = this.input.keyboard.addKeys({
      up:'W',down:'S',left:'A',right:'D',up2:'UP',down2:'DOWN',left2:'LEFT',right2:'RIGHT',
      low:'J',mid:'K',high:'L',solo:'SPACE',dogs:'P',stun:'F',mute:'M'
    });

    this.physics.add.overlap(this.waves,this.plants,(wave,plant)=>this.hitPlant(wave,plant));
    this.physics.add.overlap(this.player,this.vinyls,(_,vinyl)=>this.collectVinyl(vinyl));

    this.amb = this.sound.add(this.level===3?'ambRain':'amb',{loop:true,volume:.08});
    try { this.amb.play(); } catch {}

    this.bindMobile();
    this.setHudVisible(true);
    $('bossWrap')?.classList.add('hidden');
    $('windWrap')?.classList.toggle('hidden',this.level!==3);
    $('mission').textContent=this.level===1
      ?'NIVEL 1 · LIVING: destruí 18 macetas antes del 100% verde'
      :this.level===2
        ?'NIVEL 2 · COCINA: destruí 12 macetas y vencé a la Trepadora Mayor'
        :'NIVEL 3 · BALCÓN: vencé al viento y destruí 14 macetas';
    this.updateHud(this.level===1?'Ella ya está buscando dónde poner la primera maceta…':this.level===2?'La cocina parece tranquila… por ahora.':'La tormenta desvía tus riffs. Mirá la dirección del viento.');

    this.time.delayedCall(1800,()=>this.scheduleValeriaPlant(true));
    this.time.addEvent({delay:1000,loop:true,callback:()=>this.greenTick()});
    if(this.level===3){
      this.changeWind();
      this.time.addEvent({delay:5200,loop:true,callback:()=>this.changeWind()});
      this.time.delayedCall(8000,()=>this.spawnVinyl());
      this.time.addEvent({delay:13500,loop:true,callback:()=>this.spawnVinyl()});
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>this.cleanup());
  }

  drawStage(){
    this.cameras.main.setBackgroundColor('#171217');
    const background=this.level===1?'livingFamily':this.level===2?'kitchenFamily':'balconyFamily';
    this.add.image(480,270,background).setDisplaySize(960,540).setDepth(-10);
    this.add.rectangle(480,270,960,540,0x190c20,.04).setDepth(-9);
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

  changeWind(){
    if(this.level!==3||this.gameEnded)return;
    this.windX=Phaser.Utils.Array.GetRandom([-105,-75,75,105]);
    const arrow=this.windX<0?'◀':'▶';
    const text=$('windText');if(text)text.textContent=`${arrow} ${Math.abs(this.windX)}`;
    this.updateHud(`💨 El viento sopla hacia ${this.windX<0?'la izquierda':'la derecha'}.`);
  }

  spawnVinyl(){
    if(this.level!==3||this.gameEnded||this.bossMode||this.vinyls.countActive(true)>0)return;
    const vinyl=this.physics.add.image(Phaser.Math.Between(150,810),Phaser.Math.Between(235,420),'vinyl').setScale(.72).setDepth(16);
    vinyl.body.setAllowGravity(false);
    this.vinyls.add(vinyl);
    this.tweens.add({targets:vinyl,y:vinyl.y-12,angle:360,yoyo:true,repeat:-1,duration:900,ease:'Stepped'});
    this.time.delayedCall(7500,()=>{if(vinyl.active)vinyl.destroy();});
    this.updateHud('💿 ¡Apareció un vinilo! Recogelo antes de que desaparezca.');
  }

  collectVinyl(vinyl){
    if(!vinyl?.active)return;
    const x=vinyl.x,y=vinyl.y;vinyl.destroy();
    this.score+=250;this.rock=Math.min(100,this.rock+35);this.dogPower=Math.min(100,this.dogPower+15);this.stunPower=Math.min(100,this.stunPower+15);
    this.popText(x,y,'💿 +250 · PODER','#fde047');
    try{this.sound.play('high',{volume:.65});}catch{}
    this.updateHud('💿 Vinilo recogido: recargaste tus tres poderes.');
  }

  greenTick(){
    if(this.gameEnded) return;
    let creep=0;
    this.plants.children.each(p=>{ if(p?.active) creep += p.plantType==='veneno' ? .48 : .16; });
    this.green=Math.min(100,this.green+creep);
    if(this.green>=100) this.endRun(false,'¡SELVA TOTAL! La casa llegó al 100% verde.');
    this.updateHud();
  }

  scheduleValeriaPlant(first=false){
    if(this.gameEnded) return;
    const delay=first?0:Phaser.Math.Between(4400,6200);
    this.time.delayedCall(delay,()=>this.valeriaPlant());
  }

  valeriaPlant(){
    if(this.gameEnded) return;
    if(this.valeriaStunned){
      this.scheduleValeriaPlant();
      return;
    }
    if(this.bossMode){
      if(this.boss?.active){
        this.boss.hp=Math.min(this.boss.maxHp,this.boss.hp+2);
        this.green=Math.min(100,this.green+2);
        this.say(`¡Un poco de agua para mi ${this.bossName||'planta'}!`);
        this.popText(this.boss.x,this.boss.y-110,'+2 VIDA','#bef264');
        this.updateBossHud();
        this.updateHud();
      }
      this.time.delayedCall(Phaser.Math.Between(4800,6200),()=>this.valeriaPlant());
      return;
    }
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
    const hanging=this.level===3&&slotIndex<5;
    const r=Math.random();
    const type=r<.48?'plant':r<.68?'cactus':r<.86?'creeper':'veneno';
    const stats={plant:{hp:3,green:9,label:'maceta'},cactus:{hp:6,green:11,label:'cactus'},creeper:{hp:4,green:12,label:'trepadora'},veneno:{hp:4,green:15,label:'planta venenosa'}}[type];
    const rope=hanging?this.add.line(0,0,spot.x,0,spot.x,spot.y+8,0xd6b58a,.9).setOrigin(0).setDepth(3):null;
    const pot=this.add.triangle(spot.x,spot.y+17, -18,-10, 18,-10, 13,13,hanging?0x6b2a78:0x9a5b35).setDepth(4);
    const rim=this.add.rectangle(spot.x,spot.y+6,39,9,hanging?0x9d4cab:0xb76d3e).setDepth(5);
    const p=this.physics.add.image(spot.x,spot.y-5,type).setScale(type==='plant'?1.7:1.35).setDepth(6);
    p.body.setAllowGravity(false); p.body.immovable=true;
    p.hp=stats.hp+(hanging?1:0); p.maxHp=p.hp; p.plantType=type; p.slotIndex=slotIndex; p.potDeco=[pot,rim,rope].filter(Boolean);
    this.plants.add(p); this.occupied[slotIndex]=p;
    if(hanging){
      this.tweens.add({targets:p,x:spot.x+10,angle:3,yoyo:true,repeat:-1,duration:850,ease:'Sine.easeInOut'});
      this.tweens.add({targets:[pot,rim],x:spot.x+10,yoyo:true,repeat:-1,duration:850,ease:'Sine.easeInOut'});
    }
    this.green=Math.min(100,this.green+stats.green);
    this.say(hanging?'¡Esta va colgada, a ver si la alcanzás!':Phaser.Utils.Array.GetRandom(['¡Esta queda perfecta acá!','¡Una más no hace nada!','No me rompas esta…','Mirá qué linda maceta.']));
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
    const cfg={
      low:{speed:280,damage:1.5,scale:.72,cool:430,tint:0x60a5fa,sfx:'low',volume:.86,rate:.92},
      mid:{speed:390,damage:2,scale:.56,cool:300,tint:0xd946ef,sfx:'mid',volume:.92,rate:1},
      high:{speed:520,damage:3,scale:.42,cool:540,tint:0xfbbf24,sfx:'high',volume:.98,rate:1.08}
    }[type];
    this.nextAttackAt=this.time.now+cfg.cool;
    const w=this.physics.add.image(this.player.x,this.player.y,'waveRing').setScale(cfg.scale).setTint(cfg.tint).setDepth(10);
    w.damage=cfg.damage; w.body.setCircle(25); this.waves.add(w);
    w.body.setVelocity(this.facing.x*cfg.speed+(this.level===3?this.windX:0),this.facing.y*cfg.speed);
    try{this.sound.play(cfg.sfx,{volume:cfg.volume,rate:cfg.rate});}catch{}
    this.time.delayedCall(1100,()=>{if(w.active)w.destroy();});
  }

  hitPlant(wave,plant){
    if(!wave.active||!plant.active)return;
    plant.hp-=wave.damage; wave.destroy();
    plant.setTint(0xffffff); this.time.delayedCall(70,()=>plant.active&&plant.clearTint());
    this.popText(plant.x,plant.y-30,`-${wave.damage}`,'#fef3c7');
    if(plant.isBoss)this.updateBossHud();
    if(plant.hp<=0)this.destroyPlant(plant,'guitar');
  }

  destroyPlant(plant,source='guitar'){
    if(!plant?.active)return;
    const x=plant.x,y=plant.y;
    if(plant.isBoss){
      plant.destroy();this.boss=null;this.bossMode=false;
      this.score+=this.level===3?1800:1000;
      $('bossWrap')?.classList.add('hidden');
      for(let i=0;i<18;i++){
        const leaf=this.add.text(x,y,'🍃',{fontSize:`${Phaser.Math.Between(16,28)}px`}).setDepth(35);
        this.tweens.add({targets:leaf,x:x+Phaser.Math.Between(-180,180),y:y+Phaser.Math.Between(-150,130),alpha:0,angle:Phaser.Math.Between(-180,180),duration:1000,onComplete:()=>leaf.destroy()});
      }
      this.cameras.main.shake(500,.012);
      this.endRun(true,this.level===3?'¡MONSTERA REINA DERROTADA! Recuperaste toda la casa.':'¡TREPADORA MAYOR DERROTADA! La batalla sigue en el balcón.');
      return;
    }
    if(plant.slotIndex>=0)this.occupied[plant.slotIndex]=null;
    (plant.potDeco||[]).forEach(o=>o?.destroy());
    plant.destroy();
    this.destroyedCount++;
    if(source==='guitar'){
      this.combo=this.time.now<this.comboUntil?Math.min(5,this.combo+1):1;
      this.comboUntil=this.time.now+3500;
    }
    const multiplier=source==='guitar'?Math.max(1,this.combo):1;
    const bonus=(source==='dogs'?130:100)*multiplier;
    this.score+=bonus;
    this.green=Math.max(0,this.green-(source==='dogs'?10:6));
    if(source!=='dogs'){
      this.rock=Math.min(100,this.rock+14);
      this.dogPower=Math.min(100,this.dogPower+25);
      this.stunPower=Math.min(100,this.stunPower+20);
    }
    for(let i=0;i<4;i++){
      const leaf=this.add.text(x,y,'🍃',{fontSize:'16px'}).setDepth(25);
      this.tweens.add({targets:leaf,x:x+Phaser.Math.Between(-55,55),y:y+Phaser.Math.Between(-45,35),alpha:0,angle:Phaser.Math.Between(-100,100),duration:650,onComplete:()=>leaf.destroy()});
    }
    this.popText(x,y-45,source==='dogs'?`¡SECA! +${bonus}`:`¡COMBO x${multiplier}! +${bonus}`,source==='dogs'?'#fde68a':'#f0abfc');
    if(this.destroyedCount>=this.goal){
      if(this.level===1)this.endRun(true,'¡LIVING RECUPERADO! La batalla sigue en la cocina.');
      else if(!this.bossMode)this.spawnBoss();
    }
    this.updateHud();
  }

  spawnBoss(){
    this.bossMode=true;
    this.combo=0;
    const finalBoss=this.level===3;
    this.bossName=finalBoss?'Monstera Reina':'Trepadora Mayor';
    const bossHp=finalBoss?52:34;
    const extras=[];this.plants.children.each(p=>{if(p?.active&&!p.isBoss)extras.push(p);});
    extras.forEach(p=>{if(p.slotIndex>=0)this.occupied[p.slotIndex]=null;(p.potDeco||[]).forEach(o=>o?.destroy());p.destroy();});
    $('mission').textContent=finalBoss?'JEFE FINAL · MONSTERA REINA: derrotala con tus mejores riffs':'MINIJEFE · TREPADORA MAYOR: frenala antes de que recupere vida';
    const bossName=$('bossName');if(bossName)bossName.textContent=this.bossName.toUpperCase();
    $('bossWrap')?.classList.remove('hidden');
    this.cameras.main.flash(350,126,34,206);
    this.cameras.main.shake(320,.01);
    this.boss=this.physics.add.image(480,270,finalBoss?'monsteraQueen':'vineBoss').setScale(finalBoss ? .92 : .88).setDepth(9);
    this.boss.body.setAllowGravity(false);this.boss.body.immovable=true;
    this.boss.hp=bossHp;this.boss.maxHp=bossHp;this.boss.isBoss=true;this.boss.plantType='boss';this.boss.slotIndex=-1;this.boss.potDeco=[];
    this.plants.add(this.boss);
    this.tweens.add({targets:this.boss,angle:{from:-2,to:2},yoyo:true,repeat:-1,duration:500,ease:'Stepped'});
    this.updateBossHud();
    this.updateHud(`🌿 ¡APARECIÓ LA ${this.bossName.toUpperCase()}! Valeria intentará regarla.`);
  }

  updateBossHud(){
    if(!this.boss?.active)return;
    const pct=Phaser.Math.Clamp((this.boss.hp/this.boss.maxHp)*100,0,100);
    const bar=$('bossBar');if(bar)bar.style.width=`${pct}%`;
    const text=$('bossText');if(text)text.textContent=`${Math.ceil(this.boss.hp)}/${this.boss.maxHp}`;
  }

  solo(){
    if(this.gameEnded||this.rock<100)return;
    this.rock=0; try{this.sound.play('solo',{volume:.7});}catch{}
    this.cameras.main.shake(220,.007);
    const flash=this.add.circle(this.player.x,this.player.y,40,0xd946ef,.18).setDepth(18);
    this.tweens.add({targets:flash,scale:13,alpha:0,duration:520,onComplete:()=>flash.destroy()});
    const targets=[]; this.plants.children.each(p=>{if(p?.active)targets.push(p);});
    targets.forEach(p=>{p.hp-=4;if(p.hp<=0)this.destroyPlant(p,'guitar');else{p.setTint(0xf0abfc);this.time.delayedCall(160,()=>p.active&&p.clearTint());}});
    if(this.boss?.active)this.updateBossHud();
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
      const dog=this.add.image(-55,d.y,d.normal).setScale(.95).setDepth(22);
      const tx=Phaser.Math.Clamp(target.x-45,55,875),ty=target.y+24;
      this.tweens.add({targets:dog,x:tx,y:ty,duration:720+i*120,ease:'Sine.easeOut',onComplete:()=>{
        dog.setTexture(d.up);
        const stream=this.add.line(0,0,dog.x+28,dog.y-2,target.x,target.y+8,0xfacc15,.85).setLineWidth(3).setOrigin(0).setDepth(21);
        const splash=this.add.text(target.x,target.y-35,'💦',{fontSize:'24px'}).setOrigin(.5).setDepth(25);
        if(target.active)target.setTint(0x8b6f47);
        this.time.delayedCall(850,()=>{
          stream.destroy();splash.destroy();
          if(target.active){
            if(target.isBoss){
              target.hp-=6;
              this.popText(target.x,target.y-100,'🐾 -6 VIDA','#fde68a');
              if(target.hp<=0)this.destroyPlant(target,'dogs');else this.updateBossHud();
            }else this.destroyPlant(target,'dogs');
          }
          dog.setTexture(d.normal);
          this.tweens.add({targets:dog,x:1010,duration:650,onComplete:()=>dog.destroy()});
        });
      }});
    });
  }

  stunValeria(){
    if(this.gameEnded||this.valeriaStunned||this.stunPower<100)return;
    this.stunPower=0;
    this.valeriaStunned=true;
    const travelTweens=this.tweens.getTweensOf(this.valeria);
    travelTweens.forEach(t=>t.pause());
    const baseY=this.valeria.y;
    try{
      this.sound.play('solo',{volume:.82,detune:-420});
      this.time.delayedCall(120,()=>this.sound.play('high',{volume:.65}));
      this.time.delayedCall(240,()=>this.sound.play('mid',{volume:.6}));
    }catch{}
    for(let i=0;i<3;i++){
      const ring=this.add.image(this.player.x,this.player.y,'waveRing').setTint(0xfacc15).setDepth(19).setAlpha(.72).setScale(.5);
      this.tweens.add({targets:ring,scale:10+i*2,alpha:0,duration:650+i*130,onComplete:()=>ring.destroy()});
    }
    this.valeria.setTint(0xfde047).setScale(.17,.11).setY(baseY+18).setAngle(-16);
    const stunTween=this.tweens.add({targets:this.valeria,angle:16,y:baseY+22,yoyo:true,repeat:-1,duration:115,ease:'Stepped'});
    const notes=this.add.text(this.valeria.x,this.valeria.y-82,'♪  ♫  ⚡  ♫  ♪',{fontSize:'25px',fontStyle:'bold',color:'#fde047',stroke:'#3b0764',strokeThickness:5}).setOrigin(.5).setDepth(26);
    const notesTween=this.tweens.add({targets:notes,angle:8,y:notes.y-8,yoyo:true,repeat:-1,duration:230,ease:'Stepped'});
    this.cameras.main.shake(260,.006);
    this.updateHud('🔊 ¡RIFF ATURDIDOR! Ella queda mareada durante 6 segundos.');
    this.time.delayedCall(6000,()=>{
      if(this.gameEnded)return;
      this.valeriaStunned=false;
      stunTween.stop();notesTween.stop();notes.destroy();
      this.valeria.clearTint().setScale(.15).setAngle(0).setY(baseY);
      travelTweens.forEach(t=>t.resume());
      this.updateHud('La plantadora se recuperó del riff.');
    });
  }

  update(){
    if(this.gameEnded||!this.player?.active)return;
    if(this.combo&&this.time.now>=this.comboUntil)this.combo=0;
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
    if(Phaser.Input.Keyboard.JustDown(this.keys.stun))this.stunValeria();
    if(Phaser.Input.Keyboard.JustDown(this.keys.mute)){
      setSoundMuted(!this.sound.mute,true);
    }
    this.updateHud();
  }

  updateHud(message){
    const set=(id,v)=>{const el=$(id);if(el)el.textContent=v;};
    const width=(id,v)=>{const el=$(id);if(el)el.style.width=`${Phaser.Math.Clamp(v,0,100)}%`;};
    width('greenBar',this.green);width('rockBar',this.rock);width('dogBar',this.dogPower);width('stunBar',this.stunPower);
    set('greenText',`${Math.round(this.green)}%`);set('rockText',`${Math.round(this.rock)}%`);set('dogText',`${Math.round(this.dogPower)}%`);set('stunText',`${Math.round(this.stunPower)}%`);
    set('destroyed',this.destroyedCount);set('goal',this.goal);set('combo',Math.max(1,this.combo));set('score',this.score);set('time',formatTime(this.carriedTime+this.time.now-this.startMs));
    if(message!==undefined)set('status',message);
    const hint=$('powerHint'); if(hint)hint.classList.toggle('ready',this.dogPower>=100);
    const stunHint=$('stunHint'); if(stunHint)stunHint.classList.toggle('ready',this.stunPower>=100);
  }

  setHudVisible(on){
    ['hud','controlsHelp','powerHint','stunHint','soundToggle'].forEach(id=>$(id)?.classList.toggle('hidden',!on));
  }

  finalCelebration(){
    this.cameras.main.flash(500,217,70,239);
    const dogA=this.add.image(-70,430,'dogBW').setDepth(64);
    const dogB=this.add.image(1030,455,'dogBT').setDepth(64).setFlipX(true);
    this.tweens.add({targets:dogA,x:300,duration:900,ease:'Sine.easeOut'});
    this.tweens.add({targets:dogB,x:660,duration:900,ease:'Sine.easeOut'});
    for(let i=0;i<18;i++){
      const icon=this.add.text(Phaser.Math.Between(120,840),Phaser.Math.Between(-80,-15),Phaser.Utils.Array.GetRandom(['♪','♫','★','🤘']),{fontSize:`${Phaser.Math.Between(18,30)}px`,color:Phaser.Utils.Array.GetRandom(['#fde047','#f0abfc','#bef264','#fff'])}).setDepth(63);
      this.tweens.add({targets:icon,y:Phaser.Math.Between(330,500),angle:Phaser.Math.Between(-180,180),duration:Phaser.Math.Between(900,1600),delay:i*45,ease:'Bounce.easeOut'});
    }
  }

  endRun(win,message){
    if(this.gameEnded)return;
    this.gameEnded=true;this.physics.pause();try{this.amb?.stop();}catch{}
    const total=this.carriedTime+this.time.now-this.startMs;
    const continues=win&&this.level<3;
    if(win&&this.level===3)addScore({name:this.playerName,score:this.score,time:total});
    this.updateHud(message);
    const panel=this.add.rectangle(480,270,620,240,0x06070a,.94).setStrokeStyle(3,win?0xa3e635:0xef4444).setDepth(60);
    if(win&&this.level===3)this.finalCelebration();
    const title=continues?`🎸 ¡NIVEL ${this.level} SUPERADO!`:win?'🏆 ¡CASA RECUPERADA!':'🌿 ¡SELVA TOTAL!';
    this.add.text(480,210,title,{fontSize:'34px',fontStyle:'bold',color:win?'#d9f99d':'#fecaca'}).setOrigin(.5).setDepth(61);
    this.add.text(480,258,`${message}\nPuntaje: ${this.score} · Tiempo: ${formatTime(total)}`,{fontSize:'17px',align:'center',color:'#fff',wordWrap:{width:530}}).setOrigin(.5).setDepth(61);
    const nextLabel=this.level===1?'IR A LA COCINA':'IR AL BALCÓN';
    const again=this.add.text(390,335,continues?nextLabel:'REINTENTAR',{fontSize:'18px',fontStyle:'bold',color:'#fff',backgroundColor:'#7c3aed',padding:{x:14,y:9}}).setOrigin(.5).setDepth(61).setInteractive({useHandCursor:true});
    const menu=this.add.text(570,335,'MENÚ',{fontSize:'18px',fontStyle:'bold',color:'#fff',backgroundColor:'#374151',padding:{x:20,y:9}}).setOrigin(.5).setDepth(61).setInteractive({useHandCursor:true});
    again.on('pointerdown',()=>{
      if(continues)this.scene.restart({playerName:this.playerName,level:this.level+1,score:this.score,carriedTime:total});
      else this.scene.restart({playerName:this.playerName,level:this.level,score:this.levelStartScore,carriedTime:this.carriedTime});
    });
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
    bind('mJ',()=>this.attack('low'));bind('mK',()=>this.attack('mid'));bind('mL',()=>this.attack('high'));bind('mSolo',()=>this.solo());bind('mDog',()=>this.dogPowerUp());bind('mStun',()=>this.stunValeria());
  }

  cleanup(){
    if(this._move)window.removeEventListener('pointermove',this._move);if(this._end)window.removeEventListener('pointerup',this._end);
    ['mJ','mK','mL','mSolo','mDog','mStun'].forEach(id=>{const el=$(id);if(el)el.onpointerdown=null;});
    const stick=$('stick');if(stick)stick.onpointerdown=null;try{this.amb?.stop();}catch{}
  }
}

const config={type:Phaser.AUTO,width:960,height:540,parent:'game',backgroundColor:'#111',pixelArt:true,antialias:false,roundPixels:true,physics:{default:'arcade',arcade:{debug:false}},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[]};
const game=new Phaser.Game(config);game.scene.add('living',LivingScene,false);

(function boot(){
  const input=$('playerName');
  try{const saved=localStorage.getItem(NAME_KEY);if(saved)input.value=saved;}catch{}
  let muted=false;try{muted=localStorage.getItem(SOUND_KEY)==='1';}catch{}
  setSoundMuted(muted);
  $('soundToggle').onclick=()=>setSoundMuted(!game.sound.mute,true);
  $('btnSoundMenu').onclick=()=>setSoundMuted(!game.sound.mute);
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

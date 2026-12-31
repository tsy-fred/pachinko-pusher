// One journey occupies one save slot. Rooms are rolled once when a floor
// settles, never when a menu opens. A route carries the pile and the build.
(function(root) {
  'use strict';
  const fate=typeof module!=='undefined'?require('./fate.js'):root.GoldFate;
  const E=typeof module!=='undefined'?require('./expedition.js'):root.GoldExpedition;
  const G=typeof module!=='undefined'?require('./guardian.js'):root.GoldGuardian;
  const LEVEL=4, REVISION=2;
  const rooms=[
    ['双灯の坂','福','月・日を灯し、福を狙え'],
    ['鋳物横丁','鋳造','左右の鋳造輪に金か鉛を当てろ'],
    ['月影の池','月先','月 → 日 → 福の順に当てろ'],
    ['陽炎市場','日先','日 → 月 → 福の順に当てろ'],
    ['宝船','宝物','鈴・鍵・小槌・砂時計を手前へ落とせ'],
    ['金の回廊','特殊貨','特殊貨を手前へ落とせ'],
    ['門番・朱鬼','福','福の開門時間は半分。交互に灯せ'],
    ['門番・鉄鼠','鋳造','四投ごとに鉛。左右の輪で鋳直せ'],
    ['門番・雷神','金貨塔','雷か「力」で塔を崩せ。手前でも崩れる'],
    ['門番・大蛇','蛇頭','動く蛇の頭に投入した金貨を当てろ'],
    ['門番・招き猫','金貨塔','四十五秒以内に回収。十五秒ごとに塔が増える'],
    ['門番・黄金機関','機関','鋳造 → 福 → 金貨塔の順に突破せよ'],
  ];
  const gifts=[
    ['路銀','毎階の支給額＋四。最大五段。'],
    ['筆','鈴を一つ落とす。'],
    ['鍛冶','改造進度＋六十。上階に小槌が落ちる。'],
    ['金庫','上階に伍が三枚降る。'],
  ];
  // After each guardian, pick one carried charm together with the next road.
  const charms={
    moon:['月の鏡','会心打で四秒間閉門',18],
    star:['星の砂','十投ごとに祭を一枚落とす',17],
    bell:['神楽鈴','宝物回収で札を一枚補充',2],
    coin:['招き猫','鋳造で冠を一枚落とす',4],
    fox:['稲荷の鍵','札を使うたび三秒閉門',0],
    hammer:['打出の小槌','宝物回収で伍を二枚落とす',10],
    wing:['鶴の羽','福の命中で札を一枚引く',6],
    claw:['虎の爪','打撃で照準の列の塔を崩す',8],
    drum:['雷太鼓','十二投ごとに雷を一枚落とす',16],
    mirror:['八咫鏡','札を二枚使うたび祭を三枚落とす',19],
  };
  const has=(s,id)=>!!s.run?.charms.includes(id);
  function invoke(m,action) {
    const s=m.s;
    if(!s.run) return;
    if(action==='strike'&&has(s,'moon')) s.gate=Math.max(240,s.gate);
    if(action==='fire'&&has(s,'star')&&s.stats.shots%10===0) m.release('festival',s.aim);
    if(action==='item'&&has(s,'bell')) fate.deal(s.fate,1);
    if(action==='forge'&&has(s,'coin')) m.release('crown',s.aim);
    if(action==='card') {
      if(has(s,'fox')) s.gate=Math.max(s.gate,180);
      if(has(s,'mirror')&&s.fate.used%2===0) for(const dx of [-30,0,30]) m.release('festival',s.aim+dx);
    }
    if(action==='spin'&&has(s,'wing')) fate.deal(s.fate,1);
    if(action==='item'&&has(s,'hammer')) for(const x of [270,690]) m.release('five',x);
    if(action==='bump'&&has(s,'claw')) m.topple(s.aim,180);
    if(action==='fire'&&has(s,'drum')&&s.stats.shots%12===0) m.release('thunder',s.aim);
  }
  const natural=x=>Number.isSafeInteger(x)&&x>=0;
  const boss=r=>r.room>=6;
  // Double the old integer shown on the ticket, after rounding. Keep old
  // in-progress and completed floors valid, including saved forks and vaults.
  function target(r) {
    const extra=Math.max(0,r.floor-16)*1.4,steps=Math.min(15,r.floor-1);
    if(!r.revision) return Math.round((40+steps*4+extra)*(boss(r)?1.35:r.elite?1.22:1));
    const base=Math.round((46+steps*6+extra)*(boss(r)?1.38:r.elite?1.36:1));
    return r.revision===1?base:base*2;
  }
  const firstGoal=target({floor:1,room:0,revision:REVISION});
  const need=r=>r.room===11?3:[1,2,1,1,1,5,2,3,2,2,2][r.room]+(r.floor>(r.revision?6:12)&&r.room!==8?1:0);
  const score=s=>s.earned-s.run.startEarned;
  const challenge=r=>r?.revision&&r.elite?Math.min(3,1+Math.floor(r.floor/5)):0;
  const remaining=r=>Math.max(0,challenge(r)-(r?.skill||0));
  const won=s=>!remaining(s.run)&&score(s)>=target(s.run)&&s.run.done>=need(s.run);
  function install(s) {
    if(s.level!==LEVEL||s.run) return;
    s.run={revision:REVISION,floor:1,room:0,elite:false,layout:0,seed:(s.seed^0x1fadb7c5)>>>0||1,
      gifts:[0,0,0,0],charms:[],startShot:0,startEarned:0,done:0,choices:[]};
  }
  // Floor-entry checkpoint for retrying a failed floor without restarting the
  // pilgrimage. Rewards already granted when entering the floor stay; coins
  // and progress earned during the failed attempt are discarded.
  function capture(s) {
    if(!s.run) return;
    const copy=JSON.parse(JSON.stringify(s));
    delete copy.run.retry;
    s.run.retry={floor:s.run.floor,state:copy};
  }
  function valid(s) {
    const r=s.run;
    if(!E.valid(s)||!G.valid(s)) return false;
    if(s.level!==LEVEL) return r===undefined&&s.status!=='route';
    const room=x=>x&&natural(x.room)&&x.room<rooms.length&&typeof x.elite==='boolean'&&
      natural(x.layout)&&x.layout<6;
    if(!r) return false;
    if(r.history!==undefined&&(!Array.isArray(r.history)||r.history.length>4||!r.history.every(i=>natural(i)&&i<rooms.length))) return false;
    return room(r)&&(r.skill===undefined||natural(r.skill))&&[undefined,1,REVISION].includes(r.revision)&&natural(r.floor)&&r.floor>0&&natural(r.done)&&natural(r.seed)&&r.seed>0&&r.seed<=4294967295&&
      Array.isArray(r.gifts)&&r.gifts.length===4&&r.gifts.every(natural)&&
      Array.isArray(r.charms)&&r.charms.length<=3&&new Set(r.charms).size===r.charms.length&&
      r.charms.every(id=>typeof id==='string'&&Object.hasOwn(charms,id))&&
      natural(r.startShot)&&r.startShot<=s.stats.shots&&natural(r.startEarned)&&r.startEarned<=s.earned&&
      Array.isArray(r.choices)&&r.choices.length===(['route','vault'].includes(s.status)?2:0)&&
      r.choices.every(c=>room(c)&&natural(c.gift)&&c.gift<gifts.length&&
        (boss(r)?typeof c.charm==='string'&&Object.hasOwn(charms,c.charm):c.charm===undefined))&&
      (r.retry===undefined||(!!r.retry&&typeof r.retry==='object'&&natural(r.retry.floor)&&r.retry.floor>0&&
        !!r.retry.state&&typeof r.retry.state==='object'&&!Array.isArray(r.retry.state)&&
        ['play','clearing'].includes(s.status)))&&
      (s.status==='play'||won(s));
  }
  function random(r,n) {
    let x=r.seed;
    x^=x<<13;x^=x>>>17;x^=x<<5;
    return Math.floor(((r.seed=x>>>0)/4294967296)*n);
  }
  function progress(s,event,first) {
    const r=s.run;
    if(!r||s.status!=='play'||s.overtime?.active) return;
    if((event==='strike'||event==='link')&&remaining(r)) r.skill=(r.skill||0)+1;
    if([event==='spin',event==='forge',event==='spin'&&first===1,event==='spin'&&first===2,
        event==='item',event==='special',event==='spin',event==='forge',event==='tower',
        event==='guardian',event==='tower',event===['forge','spin','tower'][r.done]][r.room]) r.done++;
    if(won(s)) s.status='clearing';
  }
  const guardian=floor=>6+(floor/4-1)%6;
  function rollRoads(r){
    const next=r.floor+1;
    const list=[0,1,2,3,4,5].filter(id=>id!==r.room);
    const rewards=[0,1,2,3].filter(id=>id===0?r.gifts[0]<5:id===1?!r.gifts[1]:true);
    const relics=Object.keys(charms).filter(id=>!r.charms.includes(id));
    const layouts=[0,1,2,3,4,5].filter(id=>id!==r.layout);
    for(let i=0;i<2;i++) {
      const room=next%4===0?guardian(next):list.splice(random(r,list.length),1)[0];
      const gift=rewards.splice(random(r,rewards.length),1)[0];
      const layout=layouts.splice(random(r,layouts.length),1)[0];
      const route={room,gift,layout,elite:!!i&&room<6};
      if(boss(r)) route.charm=relics.splice(random(r,relics.length),1)[0];
      r.choices.push(route);
    }
  }
  // Forecast from a copy, including the same reward exclusions and RNG draws.
  function branch(r,index){
    const n=preview(r,index);
    const next={...n,seed:r.seed,choices:[],charms:r.charms.slice()};
    if(n.charm) next.charms=[...next.charms,n.charm].slice(-3);
    rollRoads(next);
    return next;
  }
  const forecast=(r,index)=>branch(r,index).choices;
  function settle(m) {
    const s=m.s,r=s.run;
    if(s.status!=='clearing'||!won(s)||r.choices.length) return;
    rollRoads(r);
    s.status='route';
    delete r.retry;
    s.settling=null;
    // Keep the stage transition serializable even between browser sessions.
    m.emit('floor',r.floor);
  }
  function preview(r,index) {
    const c=r.choices[index];
    const counts=r.gifts.slice();
    counts[c.gift]++;
    return {...c,revision:REVISION,floor:r.floor+1,gifts:counts};
  }
  // Offer a missing partner first. The sign and the actual draw use the
  // same pure function, including when the fork is loaded from a save.
  function rewardCard(f,n) {
    if(f.hand.length===fate.CAP) return;
    const [open,finish]=fate.chains[(n.layout+n.floor)%3];
    const suit=open.some(id=>f.hand.includes(id))?finish:open;
    return [...suit,...finish,...open].find(id=>fate.pool(f).includes(id)&&!f.hand.includes(id));
  }
  // A stipend goes straight into the bank. The other coins enter the field.
  function rewards(s,n) {
    const full=s.build.cards.length===6,smith=n.gift===2;
    return {
      stipend:(n.elite?8:12)+4*Math.min(5,n.gifts[0]),
      xp:full?0:(smith?60:0)+(n.elite?50:0),
      bell:n.gift===1,mallet:smith&&fate.canDrop(s),
      ten:smith&&full, five:(n.gift===3?3:0)+(n.elite&&full?1:0)
    };
  }
  function giveCards(f,n) {
    const id=rewardCard(f,n);
    if(id!==undefined) fate.acquire(f,id);
    if(n.elite) fate.deal(f,1);
  }
  // Shop visits can change both the partner and the extra draw. Never advance
  // the live deck, reservation count or seed when looking at a sign.
  function previewCards(f,n) {
    const copy={...f,hand:f.hand.slice(),pool:f.pool?.slice(),deck:f.deck.slice()};
    giveCards(copy,n);
    return {cards:copy.hand.slice(f.hand.length),held:copy.held-f.held};
  }
  function advance(m,index) {
    const s=m.s,r=s.run,b=s.build;
    if(s.status!=='route'||!r?.choices[index]) return false;
    const n=preview(r,index);
    r.history=[...(r.history||[]),r.room].slice(-4);
    Object.assign(r,n,{skill:0,startShot:s.stats.shots,startEarned:s.earned,done:0,choices:[]});
    delete r.gift;delete r.visit;delete r.purchase;delete r.prize;delete r.guard;
    delete s.overtime;
    if(n.charm) {
      r.charms.push(n.charm);
      if(r.charms.length>3) r.charms.shift();
      delete r.charm;
    }
    Object.assign(b,{marks:0,first:0,open:0,cooldown:0,repeat:0,lastShot:s.t-200});
    delete b.lastSeal;delete b.glide;delete b.solo;
    b.timers.wheel0=b.timers.wheel1=0;
    s.hits={};
    s.status='play';
    s.nextShot=s.t;
    s.locked=0;s.heat=[];
    // This credit is a floor stipend, outside the next quota.
    const loot=rewards(s,n);
    m.credit(loot.stipend,0,null);
    r.startEarned=s.earned;
    giveCards(s.fate,n);
    if(loot.bell) fate.drop(m,'bell',350,true);
    if(root.GoldForge.canBlast(b)) b.pressure=Math.max(root.GoldForge.PRECHARGE,b.pressure);
    b.xp+=loot.xp;
    if(loot.ten) m.release('ten',480);
    if(loot.mallet) fate.drop(m,'mallet',480);
    if(loot.five>=3) for(const x of [205,480,755]) m.release('five',x);
    if(loot.five%3) m.release('five',480);
    if(n.room===4) { fate.drop(m,'hourglass',285,true);fate.drop(m,'key',675,true); }
    if(n.room===8) {
      for(const x of [245,480,715]) fate.drop(m,'tower',x,true);
      b.next='thunder';
    }
    if(boss(r)) G.enter(m);
    m.notice(rooms[n.room][2],220);
    capture(s);
    m.emit('route',r.floor);
    return true;
  }
  const practiceRoom=room=>({room,floor:(room-5)*4,revision:REVISION,elite:false});
  function practice(m,room){
    const s=m.s;
    if(!s.run||s.t||!Number.isInteger(room)||room<6||room>=rooms.length) return false;
    s.run.floor=practiceRoom(room).floor-1;
    rollRoads(s.run);
    s.status='route';
    s.build.xp=560;
    return advance(m,0);
  }
  const api={practice,practiceRoom,guardian,branch,forecast,challenge,remaining,rewardCard,previewCards,rewards,LEVEL,rooms,gifts,charms,invoke,boss,need,score,target,firstGoal,won,install,capture,valid,settle,progress,preview,advance};
  root.GoldJourney=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

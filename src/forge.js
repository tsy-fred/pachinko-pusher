// Shared, local-only catalogue. The simulation owns the inventory, not the menu.
(function (root) {
  'use strict';
  const { W, clamp, hasReels, swinging, luckX } = typeof module!=='undefined' ? require('./board.js') : root.GoldBoard;
  const alloy=typeof module!=='undefined'?require('./alloy.js'):root.GoldAlloy;
  const coins = {
    gold:     ['金',1,'#dfb669','手前に落ちると一枚。'],
    lead:     ['鉛',0,'#9da5b9','異なる釘三本で金に。同じ位置で六連射後は精錬休止。未精錬は零枚。'],
    thunder:  ['雷',1,'#eec45e','着地時に周囲を弾き、手前に押す。'],
    magnet:   ['磁',1,'#71bce6','着地時に近くの金貨を着地点の列へ引く。'],
    seal:     ['門',1,'#7ad5bb','着地時に両脇の穴を二秒間閉じる。'],
    twin:     ['双',1,'#f0a4c6','異なる釘に三度当てると金貨を一枚追加。'],
    link:     ['連',1,'#c6a4ff','一秒以内の連続回収で最大五枚に。'],
    five:     ['伍',5,'#f78860','五枚分。'],
    ten:      ['拾',10,'#ffda7c','十枚分の大判。'],
    double:   ['倍',1,'#7bf6e5','八秒間、手前の回収が二倍に。'],
    festival: ['祭',3,'#ffb984','祭りの金貨。三枚分。'],
    ...alloy.catalog,
    heavy:    ['命',0,'#d4e8e4','最後の一押しを助ける重い金貨。'],
  };
  const schools = [
    {name:'雷火',color:'#f18565',seal:'雷',pair:'大放電',full:'天照砲',
      note:'圧力満タンで放電。三枚で全台を揺らし、前列を大判に変える。'},
    {name:'機巧',color:'#83c9ca',seal:'機',pair:'磁力陣',full:'千引門',
      note:'会心打で加圧。奥義で狙い列へ吸引し閉門。三枚で両輪再起動・追撃。'},
    {name:'錬金',color:'#efca78',seal:'錬',pair:'金の鋳型',full:'黄金律',
      note:'特殊貨十二枚で次弾が伍。奥義で鉛優先で二枚を伍に。三枚で拾と二倍。'},
  ];
  const cards = {
    coil:    [0,'誘導線輪','異なる釘に四度当てると圧力＋三。'],
    fuse:    [0,'雷管','精錬した鉛を四枚ごとに雷へ。圧力＋五。'],
    hammer:  [0,'鳴神槌','雷の届く範囲が広がる。雷の着地で圧力＋四。'],
    valve:   [0,'加圧弁','月・日を灯すと圧力＋四。押・門・命でも有効。'],
    cam:     [1,'自在歯車','福の開放が四秒延長。抽選後の休止が半分に。'],
    clutch:  [1,'二重歯車','左右の鋳造輪の冷却時間が半分に。'],
    latch:   [1,'防波弁','打撃で側門を一秒閉鎖。十秒ごとに作動。'],
    pull:    [1,'電磁軸','磁の範囲が拡大。鋳造輪に触れた金貨を中央に寄せる。'],
    sieve:   [2,'銀の篩','鉛と双は異なる釘二本で発動。'],
    row:     [2,'連判状','連の受付が二秒に延長。最大九枚を回収。'],
    mold:    [2,'大判型','回収した伍が拾に変わる。四十五秒ごとに一枚。'],
    furnace: [2,'朱の炉','福を三回開くごとに祭を二枚追加。'],
    spark:   [0,'火花筒','十八投ごとに爆を一枚放つ。'],
    storm:   [0,'落雷針','投入後の会心打で雷を一枚放つ。'],
    relay:   [1,'連結軸','十二投ごとに鎖を一枚放つ。'],
    pump:    [1,'給札機','鋳造輪で一枚補充。無限遊戯では十二秒に一度。'],
    vault:   [2,'王冠型','十二投ごとに冠を一枚放つ。'],
    mirror:  [2,'虹の鏡','福に当てると虹を一枚放つ。'],
  };
  const ranks = [0,32,84,165,285,450];
  const has=(b,id)=>b.cards.includes(id);
  const count=(b,school)=>b.cards.reduce((n,id)=>n+Number(cards[id][0]===school),0);
  const combos=[
    [[2,0,2],'黄金雷','雷の近くの金を一枚、伍に変える。'],
    [[2,2,0],'連装砲','八投ごとに塔を狙って雷を放つ。'],
    [[0,2,2],'自動鋳造所','六投ごとに台上の鉛を一枚、伍に変える。'],
    [[2,2,2],'永久機関','五連ごとに強押・閉門・二倍を一秒延長。休止二秒。'],
    [[6,0,0],'天雷神','天照砲で爆を五枚放つ。'],
    [[0,6,0],'千手観音','八投ごとに幽を二枚放つ。'],
    [[0,0,6],'黄金郷','冠・伍・拾の回収額＋五。']
  ];
  function synergies(b) {
    const ranks=schools.map((_,i)=>count(b,i));
    return combos.filter(([need])=>need.every((n,i)=>ranks[i]>=n));
  }
  const points=b=>Math.max(0,Math.min(6,Math.floor(b.xp/300)+(b.bonus||0))-(b.upgrades?.length||0));
  const boost=(b,i)=>(b.upgrades||[]).filter(id=>cards[id][0]===i).length;
  const effects=['雷火は加圧量＋一','機巧は鋳造休止を0.5秒短縮','錬金は特殊貨六枚ごとに金を一枚放つ'];
  const replacement=(b,id)=>Object.keys(cards).find(k=>cards[k][0]===cards[id][0]&&!has(b,k));
  function swap(b,id){
    const next=replacement(b,id);
    if(!has(b,id)||!next) return false;
    b.cards[b.cards.indexOf(id)]=next;
    if(b.upgrades?.includes(id)) b.upgrades[b.upgrades.indexOf(id)]=next;
    if(b.offer.includes(next)) b.offer[b.offer.indexOf(next)]=id;
    return true;
  }
  function upgrade(m,id) {
    const b=m.s.build;
    if(!['play','route'].includes(m.s.status)||!has(b,id)||b.upgrades?.includes(id)||!points(b)) return false;
    (b.upgrades??=[]).push(id);
    m.emit('upgrade',id);
    return true;
  }
  const canChoose=b=>b.cards.length<ranks.length && b.xp>=ranks[b.cards.length];
  // A mixed build can route the same stored charge to any installed pair.
  // Stable save IDs 3–5 correspond to the three two-school recipes.
  const mixed=[
    {name:'雷金雨',recipe:'黄金雷',note:'狙い列に雷・伍・雷を落とす',cast(m){
      for(const dx of [-74,0,74]) m.release(dx?'thunder':'five',clamp(m.s.aim+dx,30,W-30));
    }},
    {name:'破城槌',recipe:'連装砲',note:'全ての塔を崩し、四秒間強押',cast(m){
      m.topple(W/2,W);
      m.s.power=Math.max(m.s.power,240);
    }},
    {name:'転生炉',recipe:'自動鋳造所',note:'二枚補充し、次の十二投を浄化',cast(m){
      root.GoldFate.deal(m.s.fate,2);
      m.s.fate.purify=Math.max(m.s.fate.purify,12);
    }},
  ];
  function arts(b){
    const unlocked=schools.map((_,i)=>i).filter(i=>count(b,i)>=2);
    const active=synergies(b);
    mixed.forEach(({recipe},i)=>{
      if(active.some(row=>row[1]===recipe)) unlocked.push(i+3);
    });
    return unlocked;
  }
  const core=b=>b.core??schools.findIndex((_,i)=>count(b,i)>=2);
  const canBlast=b=>core(b)>=0;
  const artName=(b,i=core(b))=>i<0?'奥義':i>=3?mixed[i-3].name:schools[i][count(b,i)>=3?'full':'pair'];
  const artNotes=['前列を大判化し強押。三枚で全台へ','狙い列に吸引・閉門。三枚で両輪復帰と追撃','鉛優先で伍に鋳直す。三枚で拾と回収二倍',...mixed.map(a=>a.note)];
  function selectCore(s,i) {
    if(s.status!=='play'||!arts(s.build).includes(i)) return false;
    s.build.core=i;
    return true;
  }
  const LIMIT=320, PRECHARGE=296;
  const RENGEKI={window:480,threshold:3,burst:360,extend:90,cap:600,mult:1.5};
  const ready=b=>canBlast(b)&&b.pressure>=LIMIT&&!b.wave;
  const activeCoin=k=>!['heavy','gold','lead'].includes(k);
  const timeLeft=s=>Math.max(0,s.build.open-s.t);
  const isHot=s=>s.fever>0 || s.build.festival>0;

  // These two streams do not change the outcome of the reels or any bounce.
  function random(b,key) {
    let x=b[key];
    x^=x<<13; x^=x>>>17; x^=x<<5;
    b[key]=x>>>0;
    return b[key]/4294967296;
  }
  function draw(b,exclude=[]) {
    b.offer=[];
    if(b.cards.length>=ranks.length) return;
    for(let school=0;school<schools.length;school++) {
      const pool=Object.keys(cards).filter(k=>!has(b,k)&&!exclude.includes(k)&&cards[k][0]===school);
      if(pool.length) b.offer.push(pool[Math.floor(random(b,'deckSeed')*pool.length)]);
    }
    // A reroll can exclude the last remaining part of one school.
    while(b.offer.length<3) {
      const pool=Object.keys(cards).filter(k=>!has(b,k)&&!exclude.includes(k)&&!b.offer.includes(k));
      b.offer.push(pool[Math.floor(random(b,'deckSeed')*pool.length)]);
    }
  }
  function install(s) {
    if(s.build) {
      // A missing redraw flag means unused. Keep older runs byte-identical until play.
      s.build.first??=0;
      s.build.origin??=-1;
      s.build.lastLane??=-1;
      s.build.repeat??=0;
      s.build.lastShot??=-200;
      return;
    }
    const b=s.build={
      deckSeed:(s.seed^0x7ca9ef63)>>>0||1, mintSeed:(s.seed^0xd21f3e61)>>>0||1,
      xp:0, cards:[], offer:[], redrawn:false, marks:0, open:0, openedAt:-1, cooldown:0,
      timers:{}, wheel:['thunder','magnet'], bag:[], next:'gold',
      pressure:0, wave:null, chain:0, lastDrop:-1000, festival:0, lights:0,
      stamped:0, refined:0, collected:0, cycles:0, blasts:0, burst:0, burstUntil:0, biggest:0,
      nextAuto:0, autoSide:0, steer:0, target:0, first:0, origin:-1, lastLane:-1, repeat:0, lastShot:-200,
    };
    draw(b);
    for(const c of s.air) {
      if(c.paid&&c.origin===undefined) c.origin=c.x;
    }
  }
  function valid(b, time) {
    if(b===undefined) return true; // v1
    if(!b || !Array.isArray(b.cards) || !Array.isArray(b.offer) || b.cards.length>ranks.length) return false;
    const ids=[...b.cards,...b.offer];
    if(b.offer.length!==(b.cards.length<6?3:0)) return false;
    if(ids.some(k=>!Object.hasOwn(cards,k)) || new Set(ids).size!==ids.length) return false;
    if(b.core!==undefined&&!arts(b).includes(b.core)) return false;
    if(b.upgrades!==undefined&&(!Array.isArray(b.upgrades)||new Set(b.upgrades).size!==b.upgrades.length||
      b.upgrades.some(id=>!has(b,id))||b.upgrades.length>Math.floor(b.xp/300)+(b.bonus||0))) return false;
    if(['bonus','combo','record'].some(k=>b[k]!==undefined&&(!Number.isSafeInteger(b[k])||b[k]<0))) return false;
    if(!Array.isArray(b.wheel)||b.wheel.length!==2||!Array.isArray(b.bag)||!b.timers) return false;
    if(![b.next,...b.wheel,...b.bag].every(k=>Object.hasOwn(coins,k))) return false;
    if(b.wave && ![b.wave.age,b.wave.power,b.wave.x].every(Number.isFinite)) return false;
    if(b.lastSeal!==undefined && ![1,2].includes(b.lastSeal)) return false;
    if(b.solo!==undefined && (!swinging(b)||!Number.isSafeInteger(b.solo)||b.solo<1)) return false;
    if(b.glide && (![b.glide.t,b.glide.offset].every(Number.isFinite)||Math.abs(b.glide.offset)>60)) return false;
    if(b.rengeki!==undefined) {
      const r=b.rengeki;
      if(!r||typeof r!=='object'||!['count','until','burstUntil','best'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)||r.best<r.count) return false;
      if(r.burstStart!==undefined&&(!Number.isSafeInteger(r.burstStart)||r.burstStart<0)) return false;
      if(r.carry!==undefined&&![0,1].includes(r.carry)) return false;
      if(r.until===0&&r.count!==0) return false;
      if(r.count>0&&r.until===0) return false;
      if(r.count>=RENGEKI.threshold&&r.burstUntil===0) return false;
      if(r.burstUntil===0) {
        if(r.carry) return false;
        if(r.burstStart!==undefined&&r.burstStart!==0) return false;
      } else {
        if(!Number.isSafeInteger(r.burstStart)||r.burstStart<0) return false;
        if(r.count<RENGEKI.threshold||r.until<r.burstUntil) return false;
        if(r.burstUntil<r.burstStart+RENGEKI.burst||r.burstUntil>r.burstStart+RENGEKI.cap) return false;
      }
      if(time!==undefined) {
        if(!Number.isFinite(time)||time<0) return false;
        const horizon=r.burstUntil>0?RENGEKI.cap:RENGEKI.window;
        if(r.until>0&&(r.until<=time||r.until>time+horizon)) return false;
        if(r.burstUntil>0&&(r.burstUntil<=time||r.burstUntil>time+RENGEKI.cap)) return false;
        if(r.burstStart!==undefined&&r.burstStart>time) return false;
      }
    }
    return ['deckSeed','mintSeed','xp','marks','open','openedAt','cooldown','pressure','chain','lastDrop',
      'festival','lights','stamped','refined','collected','cycles','blasts','burst','burstUntil','biggest',
      'nextAuto','autoSide','steer','target'].every(k=>Number.isFinite(b[k]));
  }
  function canRedraw(s) {
    const b=s.build;
    return s.status==='play'&&canChoose(b)&&!b.redrawn&&(b.marks===1||b.marks===2);
  }
  function redraw(m) {
    const s=m.s,b=s.build;
    if(!canRedraw(s)) return false;
    b.marks=b.first=0;
    b.redrawn=true;
    draw(b,b.offer);
    m.emit('draft');
    return true;
  }
  function choose(m,id) {
    const s=m.s,b=s.build;
    if(s.status!=='play'||!canChoose(b)||!b.offer.includes(id)) return false;
    const before=synergies(b);
    b.cards.push(id);
    b.redrawn=false;
    draw(b);
    const type=cards[id][0], n=count(b,type);
    if(m.s.level&&n===2&&!b.blasts) b.pressure=Math.max(b.pressure,PRECHARGE);
    const label=n===2?schools[type].pair:n===3?schools[type].full:cards[id][1];
    const linked=synergies(b).filter(k=>!before.includes(k));
    m.notice(linked.length?linked.map(k=>k[1]).join('・')+' 解禁':label+'・装着',128);
    m.emit('card',{id,type,n});
    return true;
  }
  function gain(m,amount) {
    const b=m.s.build;
    if(!b.cards.length||m.s.t<(b.timers.vent||0)) return;
    const was=ready(b);
    b.pressure=Math.min(LIMIT,b.pressure+amount+boost(b,0));
    if(!was&&ready(b)) {
      m.notice(artName(b)+'・発動可能',116);
      m.emit('charged');
    }
  }
  const sprint=level=>[1,5,4,3,2][level];
  function progress(m,n) {
    const b=m.s.build;
    const before=canChoose(b);
    b.xp+=sprint(m.s.level)*n;
    if(!before&&canChoose(b)) {
      m.notice('改造札・選択可能',110);
      m.emit('draft');
    }
  }
  // Endless supply depends only on play milestones, never on balance or winnings.
  function load(s,n=s.stats.shots+1) {
    if(s.level) return 0;
    if(s.build.cards.length>=3) return 2;
    return Number(s.build.cycles>=4||n>900);
  }
  function slag(s,n=s.stats.shots+1) {
    if(s.fever||s.build.next!=='gold') return false;
    const tier=load(s,n);
    return tier===2?n%8<(s.build.cards.length===6?7:6):tier===1&&n%3===0;
  }
  function next(s,n) {
    const b=s.build, busy=load(s,n)>0, period=busy?23:11;
    if(n%period===0) return alloy.types[(n/period-1)%alloy.types.length];
    if(n%5===0) return 'lead';
    if(n%(busy?17:7)!==0) return 'gold';
    if(!b.bag.length) {
      b.bag=['thunder','magnet','link','twin','seal','magnet','thunder','link','twin','seal','thunder',
        'magnet','link','thunder','seal',!s.level&&random(b,'mintSeed')<.75?'seal':random(b,'mintSeed')<.12?'ten':random(b,'mintSeed')<.22?'double':'five'];
    }
    return b.bag.splice(Math.floor(random(b,'mintSeed')*b.bag.length),1)[0];
  }
  const lane=x=>x<=360?0:x>=600?2:1;
  const stationary=s=>s.t-s.build.lastShot<150 && s.build.lastLane===lane(s.aim) && Math.abs(s.build.origin-s.aim)<84;
  const overheated=s=>s.build.repeat>=6 && stationary(s) && !isHot(s)&&!s.fate?.purify&&
    !(s.fate?.rapid>s.t)&&s.build.cards.length<3;
  function shot(m,c) {
    const s=m.s,b=s.build;
    c.origin=s.aim;
    c.overheated=overheated(s)||slag(s,s.stats.shots);
    // Only the first paid coin after a repeat opening can claim this swing.
    if(swinging(b)&&!b.solo) b.solo=c.id;
    const zone=lane(c.origin);
    b.repeat=stationary(s)?Math.min(6,b.repeat+1):1;
    if(b.repeat===1) b.origin=s.aim;
    b.lastLane=zone;
    b.lastShot=s.t;
    b.next=next(s,s.stats.shots+1);
    if(c.overheated) c.kind='lead';
    else progress(m,1);
    const n=s.stats.shots;
    if(n%4===0) gain(m,5);
    if(n%8===0&&count(b,1)===6) for(const x of [270,690]) m.release('ghost',x);
    if(n%(s.level?18:48)===0&&has(b,'spark')) m.release('bomb',s.aim);
    if(n%(s.level?12:60)===0&&has(b,'relay')) m.release('tether',s.aim);
    if(n%(s.level?12:60)===0&&has(b,'vault')) m.release('crown',s.aim);
    if(n%8===0&&count(b,0)>=2&&count(b,1)>=2){
      const tower=s.bed.find(c=>c.item==='tower');
      if(tower) m.release('thunder',tower.x);
    }
    if(n%(s.level?6:120)===0&&count(b,1)>=2&&count(b,2)>=2){
      const lead=s.bed.find(c=>c.kind==='lead');
      if(lead){lead.kind='five';m.emit('mintBed',lead);}
    }
  }
  function transform(m,c,kind) {
    c.kind=kind;
    c.minted=m.s.t;
    m.emit('mint',c);
  }
  function contact(m,c) {
    const s=m.s,b=s.build,n=c.touched.length+1;
    if(n===4 && has(b,'coil')) gain(m,3);
    if(n!==(has(b,'sieve')?2:3)) return;
    if(c.kind==='lead'&&!c.overheated) {
      b.refined++;
      const charged=has(b,'fuse') && b.refined%4===0;
      transform(m,c,charged?'thunder':'gold');
      if(charged) gain(m,5);
    } else if(c.kind==='twin'&&!c.split) {
      c.split=true;
      m.release('gold',clamp(c.x+38,40,W-40));
      m.emit('split',c);
    }
  }

  function hit(m,kind,i,c,p) {
    const s=m.s,b=s.build,t=s.t;
    // The lane is determined when the coin is fired. A lucky ricochet cannot
    // collect both keys, and holding one aim forever never opens the centre.
    if(kind==='moon'||kind==='sun') {
      const left=kind==='moon', bit=left?1:2;
      if(t<b.cooldown || b.marks&bit) return false;
      if(!c || (left ? c.origin>360 : c.origin<600)) {
        m.notice(left?'月は左の青帯から':'日は右の金帯から',82);
        return false;
      }
      if(!b.marks) b.first=bit;
      b.marks|=bit;
      progress(m,2);
      gain(m,has(b,'valve')?5:1);
      if(b.marks===3) {
        const seconds=((b.first===b.lastSeal?4:8)+(has(b,'cam')?4:0))*(s.run?.room===6?.5:1);
        b.open=t+seconds*60;
        b.openedAt=t;
        m.notice(swinging(b)?'振り子・動く福を狙え！':'福・開門　中央を狙え！',100);
        m.emit('open');
      } else m.notice(left?'月・点灯　次は右の日':'日・点灯　次は左の月',92);
      return true;
    }
    if(kind==='spin') {
      if(!timeLeft(s)||b.marks!==3||s.roll||s.queue||s.reelWait||!c||c.born<b.openedAt) {
        if(!b.open && t>=b.cooldown && (b.timers.hint||0)<=t) {
          m.notice(b.marks===1?'右から日を灯せ':b.marks===2?'左から月を灯せ':'左右の帯から月と日を灯せ',80);
          b.timers.hint=t+120;
        }
        return false;
      }
      const moving=swinging(b);
      if(moving) {
        if(!b.solo||c.id!==b.solo) return false;
        b.glide={t,offset:luckX(s)-W/2};
        delete b.solo;
      }
      if(b.first) b.lastSeal=b.first;
      b.open=0;
      b.marks=0;
      b.cooldown=t+(has(b,'cam')?270:540);
      b.cycles++;
      if(has(b,'mirror')) m.release('prism',480);
      if(b.first===1) {
        s.gate=Math.max(s.gate,120);
        m.notice('月護・両門を閉鎖',92);
      } else {
        if(!c.cursed&&(c.kind==='gold'||c.kind==='lead')) transform(m,c,'thunder');
        gain(m,12);
        m.notice('日輪・雷撃と加圧',92);
      }
      b.first=0;
      progress(m,3);
      gain(m,moving?21:9);
      if(moving&&b.cards.length&&t>=(b.timers.vent||0)&&!ready(b)) {
        m.notice('振り子命中・圧力追加 ＋12',92);
      }
      if(has(b,'furnace')&&b.cycles%(s.level?3:9)===0) {
        m.release('festival',305);
        m.release('festival',655);
      }
      s.queue=1;
      m.startRoll();
      return true;
    }
    if(kind==='forge') {
      if(!c || !p) return false;
      if(has(b,'pull')) c.vx=clamp(c.vx+(c.x<480?155:-155),-440,440);
      const side=p.x<480?0:1;
      const key='wheel'+side;
      if((b.timers[key]||0)>t || c.cursed || !['gold','lead'].includes(c.kind)) return false;
      const k=b.wheel[side];
      transform(m,c,k);
      b.stamped++;
      b.timers[key]=t+(has(b,'clutch')?300:600)-boost(b,1)*30;
      if(has(b,'pump') && (s.level || (b.timers.pump||0)<=t)) {
        root.GoldFate.deal(s.fate,1);
        if(!s.level) b.timers.pump=t+720;
      }
      // The two wheels draw from different sets, so the side you play matters.
      const pool=side?['magnet','twin','seal','magnet','link']:['thunder','link','thunder','seal','twin'];
      b.wheel[side]=pool[Math.floor(random(b,'mintSeed')*pool.length)];
      if(b.stamped%17===0) b.wheel[side]=b.stamped%51===0?'double':'five';
      progress(m,2);
      gain(m,2);
      return true;
    }
    if((b.timers[kind]||0)>t) return false;
    if (kind==='charge'&&!s.level&&s.charge<4&&!s.rescue) {
      s.charge++;
      m.notice(s.charge===4?'救命金貨・装填完了':'救命金貨  '+s.charge+' / 4',84);
      b.timers[kind]=t+300;
    } else if(kind==='power') {
      s.power=Math.max(s.power,228);
      b.timers[kind]=t+630;
      m.notice('押し台強化',72);
    } else if(kind==='gate') {
      s.gate=Math.max(s.gate,360);
      b.timers[kind]=t+720;
      m.notice('両門閉鎖  六秒');
    } else return false;
    if(has(b,'valve')) gain(m,4);
    return true;
  }
  function miss(m,c) {
    const s=m.s,b=s.build;
    if(b.solo===c.id) {
      b.glide={t:s.t,offset:luckX(s)-W/2};
      delete b.solo;
      b.marks=b.open=b.first=0;
      b.cooldown=s.t+120;
      m.notice('振り子・外れ　冷却二秒',95);
      m.emit('shut');
    }
  }
  function landed(m,c) {
    const s=m.s,b=s.build;
    miss(m,c);
    if (c.kind==='seal') s.gate=Math.max(s.gate,120);
    if (c.kind!=='thunder'&&c.kind!=='magnet') return;
    const thunder=c.kind==='thunder';
    const big=has(b,thunder?'hammer':'pull');
    const radius=thunder?(big?340:200):(big?460:265);
    for (const n of s.bed) {
      const dx=n.x-c.x,dz=n.z-c.z;
      const d=Math.hypot(dx,dz);
      if(d>=radius) continue;
      const f=(1-d/radius)/n.mass;
      if(thunder) {
        n.vz+=210*f;
        n.vx+=dx*1.05*f;
      } else {
        n.vx-=dx*3.6*f;
        n.vz+=48*f;
      }
    }
    if(thunder&&(s.level||s.t>=(b.timers.gild||0))&&count(b,0)>=2&&count(b,2)>=2){
      const gold=s.bed.find(n=>!n.item&&n.kind==='gold'&&Math.hypot(n.x-c.x,n.z-c.z)<radius);
      if(gold){
        if(!s.level) b.timers.gild=s.t+900;
        gold.kind='five';
        m.emit('mintBed',gold);
      }
    }
    if(thunder&&big) gain(m,4);
    m.emit('pulse',{x:c.x,z:c.z,radius,thunder});
  }
  function value(m,c) {
    const s=m.s,b=s.build;
    let face=coins[c.kind][1];
    if(c.born<0) {
      landed(m,c);
      if(c.kind==='twin') face=2;
      s.motion=25;
    }
    if(!face) return 0;
    const row=has(b,'row');
    b.chain=s.t-b.lastDrop<=(row?120:60)?b.chain+1:1;
    b.lastDrop=s.t;
    if(c.kind==='crown') face=Math.min(s.level?12:4,b.chain);
    if(c.kind==='eater') face=1+(load(s)?1:3)*(c.meals||0);
    if(c.kind==='brood') for(const dx of [-45,0,45]) m.release('gold',clamp(c.x+dx,24,936));
    if(c.kind==='link') face=Math.min(s.level?(row?9:5):(row?3:2),b.chain);
    if(c.kind==='five'&&has(b,'mold')&&(b.timers.mold||0)<=s.t) {
      face=10;
      b.timers.mold=s.t+2700;
    }
    if(b.chain%5===0&&[0,1,2].every(i=>count(b,i)===2)&&(b.timers.extend||0)<=s.t) {
      for(const k of ['gate','power','double']) if(s[k]) s[k]+=60;
      b.timers.extend=s.t+120;
    }
    if(activeCoin(c.kind)) {
      b.collected++;
      if(count(b,2)>=2&&b.chain>=3) gain(m,6);
      gain(m,2);
      const rank=count(b,2);
      if(rank===6&&['crown','five','ten'].includes(c.kind)) face+=5;
      if(b.collected%(s.level?6:30)===0) for(let i=0;i<boost(b,2);i++) m.release('gold',c.x);
      if(rank>=2 && b.collected%(s.level?12:60)===0) {
        b.next=rank>=3?'ten':'five';
        m.notice('黄金鋳造・次は'+coins[b.next][0],84);
      }
    }
    return face;
  }
  function payout(m,amount) {
    const s=m.s,b=s.build;
    if(b.burstUntil<=s.t) {
      b.burst=0;
      b.burstUntil=s.t+150;
    }
    b.burst+=amount;
    b.biggest=Math.max(b.biggest,b.burst);
  }
  function onRoll(m,prize) {
    const s=m.s,b=s.build;
    if(prize==='grand') { b.lights=0; b.festival=0; return; }
    if(++b.lights===6) {
      b.lights=0;
      b.festival=360;
      m.notice('前夜祭・六秒間 特殊貨二倍',155);
      m.emit('festival');
    }
  }
  function blast(m) {
    const s=m.s,b=s.build;
    if(s.status!=='play'||!ready(b)) return false;
    const school=core(b), power=count(b,school)>=3?2:1;
    b.pressure=0;
    b.blasts++;
    b.timers.vent=s.t+20*60;
    if(school>=3) {
      const art=mixed[school-3];
      art.cast(m);
      m.emit('pulse',{x:s.aim,z:180,radius:360,thunder:school!==5});
      m.notice(art.name+'・'+art.note,110);
      return true;
    }
    if(school===1) {
      b.focusX=s.aim;b.focusUntil=s.t+power*180;
      s.gate=Math.max(s.gate,power*180);
      for(const c of s.bed) {
        c.vx+=clamp((s.aim-c.x)*2,-370,370)/c.mass;
        if(power===2) c.vz+=280/c.mass;
      }
      if(power===2) b.timers.wheel0=b.timers.wheel1=s.t;
      s.motion=42;
      m.emit('pulse',{x:s.aim,z:180,radius:390,thunder:false});
      m.notice(artName(b)+'・集結と閉門',100);
      return true;
    }
    if(school===2) {
      const front=s.bed.filter(c=>!c.item&&['gold','lead'].includes(c.kind))
        .sort((a,b)=>Number(b.kind==='lead')-Number(a.kind==='lead')||b.z-a.z);
      for(const c of front.slice(0,s.level?2:1)) {
        transform(m,c,power===2?'ten':'five');
        c.stamped=s.t;m.emit('mintBed',c);
      }
      if(power===2) s.double=Math.max(s.double,150);
      m.notice(artName(b)+'・前列鋳造',100);
      return true;
    }
    b.wave={age:0,power,x:power===2?480:s.aim};
    m.notice(power===2?'天照砲・全台放電':'大放電',130);
    m.emit('ignite',power);
    return true;
  }
  function wave(m) {
    const s=m.s,b=s.build,w=b.wave;
    const big=w.power===2;
    const age=++w.age;
    if(age===28) {
      s.power=Math.max(s.power,big?300:165);
      s.gate=Math.max(s.gate,big?180:60);
      // Only existing coins are gilded. They can still miss the front edge.
      const front=s.bed.filter(c=>!c.item&&c.kind==='gold'&&Math.abs(c.x-w.x)<(big?470:175))
        .sort((a,b)=>b.z-a.z).slice(0,s.level?(big?6:2):(big?2:1));
      front.forEach((coin,i)=>transform(m,coin,i===0&&big?'ten':'five'));
      if(count(b,0)===6) for(const x of [130,305,480,655,830]) m.release('bomb',x);
      m.emit('blast',w.power);
    }
    if(age>=28&&age<64) {
      const radius=(age-27)*(big?15:8);
      for(const c of s.bed) {
        if(c.wave===b.blasts||Math.abs(c.x-w.x)>radius) continue;
        c.wave=b.blasts;
        c.vz+=(big?400:268)/c.mass;
        c.vx+=Math.sign(c.x-w.x)*57;
      }
      s.motion=35;
    }
    if(age>=105) b.wave=null;
  }
  function tick(m) {
    const s=m.s,b=s.build;
    tickRengeki(m);
    if(b.glide&&s.t-b.glide.t>=20) delete b.glide;
    if(b.open&&s.t>=b.open) {
      delete b.solo;
      b.open=0;
      b.marks=0;
      b.first=0;
      m.notice('福・時間切れ　月と日を再点灯',83);
      m.emit('shut');
    }
    if(b.festival&&!--b.festival) m.emit('expire','festival');
    if(b.wave) wave(m);
  }
  function precision(m,kind) {
    const s=m.s,b=s.build;
    if(!s||!b||s.status!=='play') return false;
    const r=b.rengeki??=( {count:0,until:0,burstUntil:0,best:0});
    if(!Number.isSafeInteger(r.carry)) r.carry=0;
    // The burst and the combo window end together. Once the absolute burst
    // cap is spent, the old count cannot be recycled into another burst.
    if(r.burstUntil&&r.burstUntil<=s.t) {
      r.burstUntil=0;r.burstStart=0;r.carry=0;r.count=0;r.until=0;
    }
    const live=r.until>s.t;
    r.count=live?r.count+1:1;
    r.until=s.t+RENGEKI.window;
    r.best=Math.max(r.best||0,r.count);
    let burst=false,extended=false;
    if(r.count>=RENGEKI.threshold) {
      if(r.burstUntil>s.t) {
        if(!Number.isSafeInteger(r.burstStart)||r.burstStart<0) r.burstStart=Math.max(0,r.burstUntil-RENGEKI.burst);
        r.burstUntil=Math.min(r.burstUntil+RENGEKI.extend,r.burstStart+RENGEKI.cap);
        r.until=Math.max(r.until,r.burstUntil);
        extended=true;
      } else {
        r.burstStart=s.t;
        r.burstUntil=s.t+RENGEKI.burst;
        r.until=Math.max(r.until,r.burstUntil);
        r.carry=0;
      }
      burst=r.burstUntil>s.t;
    }
    m.emit('rengeki',{kind,count:r.count,burst,extended});
    return true;
  }
  function rengeki(s) {
    const r=s.build?.rengeki;
    const live=!!r&&r.until>s.t;
    const burst=!!r&&r.burstUntil>s.t;
    return {count:live?r.count:0,until:live?Math.max(0,r.until-s.t):0,
      burst:burst?Math.max(0,r.burstUntil-s.t):0,best:r?.best||0,
      threshold:RENGEKI.threshold,mult:RENGEKI.mult,window:RENGEKI.window,cap:RENGEKI.cap};
  }
  function rengekiMultiplier(s) {
    return s.build?.rengeki?.burstUntil>s.t ? RENGEKI.mult : 1;
  }
  function tickRengeki(m) {
    const s=m.s,r=s.build?.rengeki;
    if(!r) return;
    if(r.burstUntil && s.t>=r.burstUntil) {
      r.burstUntil=0;r.burstStart=0;r.carry=0;r.count=0;r.until=0;
      m.emit('rengekiBurstEnd');
      return;
    }
    if(r.until && s.t>=r.until) {
      const hadBurst=r.burstUntil>s.t;
      r.count=0;r.until=0;
      m.emit('rengekiEnd',{burst:hadBurst});
    }
  }
  function bump(s) {
    const b=s.build;
    if(has(b,'latch')&&(b.timers.latch||0)<=s.t) {
      s.gate=Math.max(s.gate,60);
      b.timers.latch=s.t+600;
    }
  }
  // Reuses the player's gun, aiming, wallet and nudge lock. No virtual hits.
  function drive(m,full=false) {
    const s=m.s,b=s.build;
    if(s.status!=='play') return;
    if(full) {
      if(ready(b)) blast(m);
      if(s.t>=(b.timers.slap||0)&&s.phase>.36&&s.phase<.55&&!s.locked) {
        m.bump(b.autoSide?-1:1);
        b.autoSide=1-b.autoSide;
        b.timers.slap=s.t+550;
      }
    }
    if(!s.bank) return;
    const free=!hasReels(s.level)||b.cooldown>s.t;
    const attack=canBlast(b)&&s.bank>45&&(b.timers.vent||0)<=s.t;
    // Lead a moving target by the approximate fall time. No collision is forced.
    const sight=Math.round(luckX(s,s.rise>1.5?26:23));
    const startRight=s.run?.room===3||s.run?.room!==2&&(attack||(s.bank>25&&b.lastSeal===1));
    const target=free?Math.round(480+345*Math.sin(s.stats.shots*1.62)):
      b.open?sight:b.marks===1?720:b.marks===2?240:startRight?720:240;
    b.target=target;
    m.aim(s.aim+clamp(target-s.aim,-15,15),s.angle+clamp(-s.angle,-2,2));
    if(!full||b.solo||(!free&&Math.abs(target-s.aim)>7)||s.t<b.nextAuto) return;
    const waiting=s.air.some(c=>c.paid&&c.autoTarget===target&&c.age<35);
    if(!free&&waiting) return;
    if(m.fire()) {
      s.air.find(c=>c.id===s.lastPaid).autoTarget=target;
      b.nextAuto=s.t+(free?8:13);
      b.steer++;

    }
  }

  const api={PRECHARGE,load,slag,replacement,swap,combos,synergies,points,effects,upgrade,LIMIT,RENGEKI,overheated,coins,schools,cards,ranks,has,count,canChoose,arts,core,artName,artNotes,selectCore,gain,canRedraw,redraw,canBlast,ready,activeCoin,timeLeft,isHot,
    install,valid,choose,shot,contact,hit,miss,landed,value,payout,onRoll,blast,tick,bump,drive,precision,rengeki,rengekiMultiplier};
  root.GoldForge=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

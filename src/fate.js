// A hand is independent of the six permanent machine parts. Drawing never
// consumes the physics, mint, workshop or slot-machine random streams.
(function(root) {
  'use strict';
  const {W,END,clamp}=typeof module!=='undefined'?require('./board.js'):root.GoldBoard;
  const CAP=5, COST=18;
  const cards=[
    ['愚者','手札交換','残りの手札を捨て、解禁済みの他の札を最大五枚引く。'],
    ['魔術師','鉛を伍に','台上の鉛を手前から最大五枚、伍に変える。'],
    ['女教皇','釘を収納','八秒間、青い可動釘を収納。福の扉はそのまま。'],
    ['女帝','宝物三個','鈴・鍵・小槌を一つずつ台に落とす。手前へ押し出すと発動。'],
    ['皇帝','十秒強押','十秒間強く押す。代償に六秒間、台を叩けない。'],
    ['教皇','浄化','過熱と打撃制限を解除。次の十二投は鉛を金にし、連射しても過熱しない。'],
    ['恋人','特殊貨複製','手前に近い特殊貨を二枚まで複製し、同じ列へ落とす。'],
    ['戦車','高速連射','十秒間、毎秒十発の連射。投入は有料。過熱せず、強押も発動。'],
    ['力','一斉押出','照準の列を強く押す。列にある金貨塔はその場で崩れる。'],
    ['隠者','中央吸引','台上のすべての金貨と宝物を中央に引き寄せる。'],
    ['運命の輪','再鋳造','両輪の冷却を解除。次の左右の鋳造は必ず伍になる。'],
    ['正義','左右均衡','両脇の金貨を寄せて十秒間閉門。台上の鉛も金に戻す。'],
    ['吊るされた男','半減と金雨','台上の金貨を半分失い、失った数に十二枚を加えた金雨を呼ぶ。宝物と塔は残る。'],
    ['死神','前列を拾に','後方の金貨十二枚を失い、最前列の普通金貨を最大三枚、拾に変える。'],
    ['節制','時間延長','閉門・強押・回収二倍のうち、発動中の効果をそれぞれ六秒延ばす。'],
    ['悪魔','八秒二倍','回収二倍を八秒間発動。次の八投は精錬できない鉛になる。'],
    ['塔','金貨塔出現','狙った列に六列四十八段の金貨塔を落とす。手前まで押すか「力」で崩せ。'],
    ['星','星の雨','天から祭が六枚降る。手前に落とせば一枚につき三枚。'],
    ['月','閉門と磁力','両脇を八秒間閉じ、狙った列に磁を二枚落とす。'],
    ['太陽','雷と強押','狙った列に雷を三枚落とし、五秒間強く押す。'],
    ['審判','没収を奪還','前回の審判以降に両脇へ落ちた数だけ金貨を降らせる。最大二十四枚。'],
    ['世界','大判の雨','ほかの手札をすべて捨てる。捨てた一枚ごとに伍が二枚降る。'],
  ];
  const items={
    bell:['鈴','新しい札を一枚発見。巡礼一階の初回は塔と力。','#95efdf'],
    key:['鍵','九秒間、左右の穴を閉じる。','#ffdd80'],
    mallet:['小槌','八秒間強押。手前の普通金貨二枚を伍に。','#ff9869'],
    hourglass:['砂時計','六秒間、手前の回収が二倍に。','#bca3ff'],
    tower:['金貨塔','手前で十二枚に崩れる。先頭は伍。雷や「力」でも崩せる。','#ffdb68'],
  };
  const names=Object.keys(items);
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const byLip=(a,b)=>b.z-a.z;
  const plain=c=>!c.item&&c.kind==='gold';
  const metal=c=>!c.item&&c.kind!=='heavy';
  const special=c=>metal(c)&&!['lead','gold'].includes(c.kind);
  const loot=s=>s.bed.filter(c=>c.item).length;
  // The first card sets up a six-second window. A matching finisher
  // cashes it in, scaled by the corresponding installed parts.
  const chains=[
    [[16,18,9],[8,19],'雷火','雷を落とす'],
    [[2,10,5],[7,4,14],'機巧','浄化と補充'],
    [[3,17,15],[6,1,11,13],'錬金','前列を伍に'],
  ];
  const family=id=>chains.findIndex(([a,b])=>a.includes(id)||b.includes(id));
  const active=s=>s.fate.until>s.t?chains[family(s.fate.setup)]:undefined;
  function link(s,id) {
    const group=active(s);
    return group?.[1].includes(id)?chains.indexOf(group):-1;
  }
  // One recommendation drives the hand, the instant-use button and the host.
  // An active window always wins. Illegal finishers stay in the reference book.
  function pairing(s) {
    const {hand}=s.fate,group=active(s);
    const held=list=>hand.find(id=>list.includes(id)&&!blocked(s,id));
    if(group) return {group,from:s.fate.setup,to:held(group[1]),seconds:Math.ceil((s.fate.until-s.t)/60)};
    for(const row of chains) {
      const from=held(row[0]);
      if(from===undefined) continue;
      const to=held(row[1]);
      if(to!==undefined) return {group:row,from,to,seconds:0};
    }
  }
  function hint(s) {
    const group=active(s);
    if(!group) return '';
    const [,finish,name]=group;
    // This notice can outlast a second. The live clock is on the hand.
    return name+'候補　'+finish.map(i=>cards[i][0]).join('・');
  }
  function valid(s) {
    const f=s.fate;
    if(f===undefined) return s.level!==4;
    if(!f||!Array.isArray(f.hand)||!Array.isArray(f.deck)||!Array.isArray(f.rain)||f.hand.length>CAP) return false;
    if(f.tutorial!==undefined&&typeof f.tutorial!=='boolean') return false;
    if((f.setup!==undefined||f.until!==undefined)&&
       (!natural(f.until)||!chains.some(([a])=>a.includes(f.setup)))) return false;
    if(f.pool!==undefined&&(!Array.isArray(f.pool)||new Set(f.pool).size!==f.pool.length||
       !f.pool.every(i=>natural(i)&&i<cards.length))) return false;
    const ids=[...f.hand,...f.deck];
    return ids.every(n=>natural(n)&&n<cards.length)&&new Set(ids).size===ids.length&&
      ['ink','held','used','drawn','purify','debt','rapid','fold','lost','items','towers','nextItem','turn','seed'].every(k=>natural(f[k]))&&
      f.seed>0&&f.seed<=4294967295&&f.nextItem>0&&f.nextItem<=(s.level?32:64)&&f.ink<COST&&f.held<=2&&f.purify<=12&&f.debt<=8&&
      f.rain.length<=16&&f.rain.every(q=>q&&['gold','five','festival'].includes(q.kind)&&natural(q.left)&&q.left>0&&q.left<=336&&natural(q.next));
  }
  function rng(f) {
    let x=f.seed;
    x^=x<<13; x^=x>>>17; x^=x<<5;
    return (f.seed=x>>>0)/4294967296;
  }
  function pool(f) { return f.pool??=[...f.hand]; }
  function acquire(f,id) {
    if(!Number.isInteger(id)||!cards[id]||f.hand.includes(id)||f.hand.length>=CAP) return false;
    if(!pool(f).includes(id)) f.pool.push(id);
    f.deck=f.deck.filter(i=>i!==id);
    f.hand.push(id);f.drawn++;
    return true;
  }
  const price=(f,id)=>pool(f).includes(id)?6:12;
  function buy(s,id) {
    const f=s.fate,cost=price(f,id);
    if(s.level||s.status!=='play'||s.bank<cost||!acquire(f,id)) return false;
    s.bank-=cost;s.stats.spent=(s.stats.spent||0)+cost;
    return true;
  }
  function deal(f,count,exclude) {
    const unlocked=pool(f);
    f.deck=f.deck.filter(i=>i!==exclude&&unlocked.includes(i)&&!f.hand.includes(i));
    while(count-->0) {
      if(f.hand.length===CAP) { f.held=Math.min(2,f.held+1); continue; }
      if(!f.deck.length) f.deck=unlocked.filter(i=>i!==exclude&&!f.hand.includes(i));
      if(!f.deck.length) break;
      acquire(f,f.deck[Math.floor(rng(f)*f.deck.length)]);
    }
  }
  function discover(f) {
    if(f.hand.length===CAP) { f.held=Math.min(2,f.held+1);return; }
    const options=cards.map((_,i)=>i).filter(i=>!pool(f).includes(i));
    if(options.length) acquire(f,options[Math.floor(rng(f)*options.length)]);
    else deal(f,1);
  }
  function install(s,fresh=false) {
    if(s.fate) { pool(s.fate);return; }
    const f=s.fate={seed:(s.seed^0xa7b51284)>>>0||1,hand:[],pool:[],deck:[],ink:0,held:0,used:0,drawn:0,
      purify:0,debt:0,rapid:0,fold:0,lost:0,items:0,towers:0,nextItem:32,turn:0,rain:[]};
    if(!fresh) return;
    // Keep every stock position and seed. Only replace ordinary pieces.
    for(const [id,x,z] of [['tower',648,211],['bell',257,s.level===4?292:263],['key',785,247]]) {
      const d=c=>(c.x-x)**2+(c.z-z)**2;
      const c=s.bed.filter(plain).sort((a,b)=>d(a)-d(b))[0];
      c.item=id;
      if(id!=='tower') c.r=36;
      if(id==='tower') c.mass=3;
    }
  }
  const canDrop=s=>loot(s)<10;
  function drop(m,id,x,objective=false) {
    const s=m.s;
    if(!objective&&!canDrop(s)) return false;
    const c=m.coin('gold',clamp(x,60,W-60));
    Object.assign(c,{item:id,r:id==='tower'?20:36,mass:id==='tower'?3:1,z:s.face+33,vz:125,landed:s.t});
    s.bed.push(c);
    s.motion=42;
    m.emit('treasure',c);
    return true;
  }
  function supply(m) {
    const s=m.s,f=s.fate;
    const i=f.turn++%5;
    const id=i===4?'tower':names[Math.floor(rng(f)*4)];
    drop(m,id,150+rng(f)*660);
  }
  function shower(s,kind,left) {
    s.fate.rain.push({kind,left,next:s.t+1});
    s.settling=null;
  }
  function gild(m,list,kind,count) {
    list.slice(0,count).forEach(c=>{
      c.kind=kind;
      c.minted=m.s.t;
      m.emit('mintBed',c);
    });
  }
  function breakTower(m,c) {
    const s=m.s,i=s.bed.indexOf(c);
    if(i<0) return;
    s.bed.splice(i,1);
    s.fate.towers++;
    m.onTower();
    for(let j=0;j<12;j++) {
      const side=j%2?1:-1,a=(j+1)*2.4;
      const b=m.coin(j===0?'five':'gold',clamp(c.x+Math.cos(a)*j*5,22,W-22));
      Object.assign(b,{z:Math.min(END-1,c.z-j*3),vx:side*(55+14*j),vz:220-j*26,scatter:s.t});
      // All pieces collide from frame one. Higher tiers strike in two later waves.
      if(j>=4) b.kick=s.t+Math.floor(j/4)*9;
      s.bed.push(b);
    }
    s.motion=42;
    m.emit('topple',c);
  }
  function impact(m,x,radius) {
    for(const c of m.s.bed.slice()) if(c.item==='tower'&&Math.abs(c.x-x)<radius) breakTower(m,c);
  }
  function collect(m,c) {
    const s=m.s,f=s.fate;
    if(c.item==='tower') {
      // A tower forced across in a single stroke still scatters into real coins.
      s.bed.push(c);
      breakTower(m,c);
      return;
    }
    f.items++;
    if(c.item==='bell') {
      if(!f.tutorial&&s.run?.floor===1) {
        f.tutorial=true;
        for(const id of [16,8]) if(!f.hand.includes(id)) acquire(f,id);
      } else discover(f);
    }
    if(c.item==='key') s.gate=Math.max(s.gate,540);
    if(c.item==='mallet') {
      s.power=Math.max(s.power,480);
      gild(m,s.bed.filter(plain).sort(byLip),'five',2);
    }
    if(c.item==='hourglass') s.double=Math.max(s.double,360);
    m.notice(items[c.item][0]+'・'+({bell:'運命札',key:'九秒閉門',mallet:'強押と大判',hourglass:'六秒二倍'})[c.item]);
    m.emit('pickup',c);
  }
  function shot(m,c) {
    const s=m.s,f=s.fate;
    if(f.debt) {
      f.debt--; c.kind='lead';c.overheated=true;c.cursed=true;
    } else if(f.purify) {
      f.purify--; c.overheated=false;
      if(c.kind==='lead') c.kind='gold';
    }
  }
  function hit(m,kind) {
    const s=m.s;
    if(kind==='spin') {
      if(!s.bed.some(c=>c.item==='bell')) drop(m,'bell',s.aim);
      const spins=s.build.cycles;
      if(s.level||spins<=3||spins%5===0) supply(m);
    }
    else if(kind==='forge'&&!s.bed.some(c=>c.item==='bell')) drop(m,'bell',s.aim);
  }
  function blocked(s,id) {
    const f=s.fate;
    if(!f.hand.includes(id)||s.status!=='play') return '使用不可';
    if((id===3&&loot(s)>7)||(id===16&&loot(s)>=10)) return '台上の宝物が多すぎる';
    if(id===1&&!s.bed.some(c=>c.kind==='lead')) return '台上に鉛が必要';
    if(id===6&&!s.bed.some(special)) return '台上に特殊貨が必要';
    if(id===12&&s.bed.filter(metal).length<2) return '金貨が二枚必要';
    if(id===13&&(s.bed.filter(metal).length<15||!s.bed.filter(metal).sort(byLip).slice(0,-12).some(plain))) return '後方十二枚のほかに普通金貨が必要';
    if(id===14&&!(s.gate||s.power||s.double)) return '閉門・強押・二倍の発動中のみ';
    if(id===15&&f.debt) return '鉛の代償が残っている';
    if(id===20&&!f.lost) return '没収された金貨なし';
    if(id===21&&f.hand.length<2) return 'もう一枚必要';
    if([12,17,20,21].includes(id)&&f.rain.length>=16) return '金雨の終了を待て';
    return '';
  }
  function sacrifice(pile,id){
    if(id===12) return pile.filter((_,i)=>i%2===1);
    if(id===13) return pile.slice(-12);
    return [];
  }
  function preview(s,id) {
    return sacrifice(s.bed.filter(metal).sort(byLip),id);
  }
  function play(m,id,discard=false) {
    const s=m.s,f=s.fate;
    if(s.status!=='play'||!f.hand.includes(id)||(!discard&&blocked(s,id))) return false;
    pool(f);
    f.hand.splice(f.hand.indexOf(id),1);
    const pile=s.bed.filter(metal).sort(byLip);
    const remove=list=>{ const gone=new Set(list);s.bed=s.bed.filter(c=>!gone.has(c)); };
    const stretch=(key,n)=>{ s[key]=Math.max(n,s[key]); };
    let message='';
    if(!discard) {
      f.used++;
      switch(id) {
        case 0: f.hand=[];deal(f,CAP,0);break;
        case 1: gild(m,pile.filter(c=>c.kind==='lead'),'five',5);break;
        case 2: f.fold=s.t+480;break;
        case 3: ['bell','key','mallet'].forEach((k,i)=>drop(m,k,210+270*i));break;
        case 4: stretch('power',600); stretch('locked',360);break;
        case 5: s.heat=[];s.locked=0;s.build.repeat=0;f.purify=12;break;
        case 6: for(const c of pile.filter(special).slice(0,2)) m.release(c.kind,c.x);break;
        case 7: f.rapid=s.t+600;stretch('power',600);break;
        case 8:
          impact(m,s.aim,180);
          for(const c of s.bed) c.vz+=480*Math.max(0,1-Math.abs(c.x-s.aim)/180)/c.mass;
          break;
        case 9: for(const c of s.bed) c.vx+=(480-c.x)*3.9;break;
        case 10: s.build.timers.wheel0=s.build.timers.wheel1=0;s.build.wheel=['five','five'];break;
        case 11:
          stretch('gate',600);
          for(const c of s.bed) {
            if(c.x<170||c.x>790) c.vx+=(480-c.x)*.8;
            if(c.kind==='lead') c.kind='gold';
          }
          break;
        case 12: {
          const gone=sacrifice(pile,id);
          remove(gone);
          shower(s,'gold',gone.length+12);
          break;
        }
        case 13: remove(sacrifice(pile,id));gild(m,pile.slice(0,-12).filter(plain),'ten',3);break;
        case 14: for(const k of ['power','gate','double']) if(s[k]) s[k]+=360;break;
        case 15: stretch('double',480);f.debt=8;break;
        case 16: drop(m,'tower',s.aim);break;
        case 17: shower(s,'festival',6);break;
        case 18: stretch('gate',480);for(const dx of [-26,26]) m.release('magnet',s.aim+dx);break;
        case 19: stretch('power',300);for(const dx of [-30,0,30]) m.release('thunder',s.aim+dx);break;
        case 20: shower(s,'gold',Math.min(24,f.lost));f.lost=0;break;
        case 21: shower(s,'five',f.hand.length*2);f.hand=[];break;
      }
      const school=link(s,id);
      if(school>=0) {
        const rank=Math.min(3,root.GoldForge.count(s.build,school));
        if(rank>=2) root.GoldForge.gain(m,80);
        if(school===0) for(let j=0;j<=rank;j++) m.release('thunder',s.aim+(j-rank/2)*42);
        if(school===1) { f.purify=12;deal(f,1+Math.floor(rank/2),id);s.power+=90*rank; }
        if(school===2) gild(m,s.bed.filter(plain).sort(byLip),'five',1+rank);
        message=chains[school][2]+'連携'+(rank?' ＋'+rank:'')+'・'+chains[school][3];
        delete f.setup;delete f.until;
        m.emit('link',school);
      } else if(chains.some(([a])=>a.includes(id))) {
        f.setup=id;f.until=s.t+360;
        message=hint(s);
      }
      s.motion=42;
      s.settling=null;
    }
    while(f.hand.length<CAP&&f.held) { f.held--;deal(f,1); }
    m.notice(message||cards[id][0]+'・'+(discard?'札を捨てた':cards[id][1]),90);
    m.emit(discard?'discard':'arcana',id);
    return true;
  }
  function tick(m) {
    const s=m.s,f=s.fate;
    const q=f.rain[0];
    if(q&&s.t>=q.next&&s.air.length<60) {
      m.release(q.kind,70+820*rng(f));
      q.next=s.t+3;
      if(!--q.left) f.rain.shift();
    }
    for(let i=s.bed.length-1;i>=0;i--) {
      const c=s.bed[i];
      if(c.item==='tower'&&c.z>=END-14) breakTower(m,c);
    }
  }
  const api={preview,chains,family,pairing,hint,link,CAP,COST,cards,items,install,valid,play,blocked,shot,hit,tick,canDrop,drop,collect,impact,deal,pool,price,buy,acquire,supply};
  root.GoldFate=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

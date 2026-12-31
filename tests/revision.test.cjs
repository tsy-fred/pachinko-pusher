'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Machine}=require('../src/machine.js');
const {Save,KEY,fileData,readFile,validState}=require('../src/storage.js');
const F=require('../src/forge.js'),J=require('../src/journey.js'),G=require('../src/guardian.js');
const E=require('../src/expedition.js'),A=require('../src/alloy.js');
const run=(level=0,seed=3309)=>new Machine({seed,level});
function ticks(m,n){for(let i=0;i<n;i++)m.tick();}
function roundtrip(m,n=0){
  const other=new Machine({state:readFile(fileData(m.s))});
  ticks(m,n);ticks(other,n);
  assert.deepEqual(JSON.parse(JSON.stringify(other.s)),JSON.parse(JSON.stringify(m.s)));
}
function place(m,kind,x=480,z=210){
  const c=Object.assign(m.coin(kind,x),{z});
  m.s.bed.push(c);
  A.activate(m,c);
  return c;
}
function done(m){
  const r=m.s.run;
  r.done=J.need(r);r.skill=J.challenge(r);
  m.credit(J.target(r),0,null);
  for(let i=0;i<900&&m.s.status!=='route';i++)m.tick();
  assert.equal(m.s.status,'route');
}
function fork(floor=1,seed){
  const m=run(4,seed);
  m.s.run.floor=floor;
  done(m);
  return m;
}
function build(m,schools){
  const b=m.s.build;
  b.xp=1800;
  for(const school of schools) assert.ok(m.choose(b.offer.find(id=>F.cards[id][0]===school)));
  return b;
}
test('R1 rejects unearned clears and preserves active and backup snapshots with cached writes',()=>{
  for(const i of [0,1,2,3]){
    const m=run(i);
    const file=JSON.parse(fileData(m.s));
    file.run.status='clearing';
    assert.throws(()=>readFile(JSON.stringify(file)));
    if(i){m.credit(125,0,null);roundtrip(m);}
  }
  const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const save=new Save(()=>store);
  for(let n=0;n<10;n++){
    const m=run(n%5,n+10);
    save.use(m.s);save.write(m.s);
    m.fire();ticks(m,15);save.write(m.s);
    assert.deepEqual(JSON.parse(map.get(KEY)),JSON.parse(JSON.stringify(save.data)));
  }
  save.use(save.data.previous[1]);save.write(save.latest);
  assert.deepEqual(new Save(()=>store).data,JSON.parse(JSON.stringify(save.data)));
});
test('R2 bomb, chained fuses, crown, split, frost, tether, prism and eater',()=>{
  const m=run(),s=m.s;
  s.bed=[];
  const bomb=place(m,'bomb',390),near=place(m,'bomb',510);
  near.fuse=70;s.t=10;
  roundtrip(m,49);
  assert.ok(bomb.fuse);
  m.tick();
  assert.equal(bomb.fuse,undefined);assert.equal(near.fuse,68);
  assert.ok(near.vx>0);
  for(const k of ['frost','tether']){
    s.bed=[];
    const coin=place(m,'gold',445),source=place(m,k,490);
    assert.equal(coin.bond.id,source.id);
    assert.equal(coin.bond.ice,k==='frost');
    source.vz=100;
    roundtrip(m,2);assert.ok(coin.vz>0);
    ticks(m,240);assert.equal(coin.bond,undefined);
  }
  s.bed=[];
  const prism=place(m,'prism');place(m,'bomb',520);
  m.tick();assert.equal(prism.kind,'bomb');assert.ok(prism.fuse);
  s.bed=[];
  const eater=place(m,'eater');
  for(let i=1;i<=3;i++){
    place(m,'gold',525);ticks(m,18);
    assert.equal(eater.meals,i);roundtrip(m);
  }
  assert.equal(F.value(m,eater),10);
  assert.equal(F.value(m,m.coin('crown',480)),2);
  const before=s.air.length;
  F.value(m,m.coin('brood',480));assert.equal(s.air.length,before+3);
  assert.equal(A.valid({bond:{id:1,ice:true,dx:800,dz:0,until:s.t}},s.t),false);
});
test('R2 all eight issued, ghost bypasses ordinary pegs, charge fires once and chain pays once',()=>{
  const m=run(),s=m.s,issued=[];
  m.credit(40,40,null);
  for(let i=0;i<88;i++){
    s.nextShot=0;m.aim(i%2?230:730);m.fire();
    issued.push(s.air.find(c=>c.id===s.lastPaid).kind);s.air=[];
  }
  assert.ok(A.types.every(k=>issued.includes(k)));
  const peg=GoldBoard.boardFor(s).pegs.find(p=>!p.kind&&!p.cam&&!p.spring&&p.y<280);
  for(const kind of ['ghost','gold']){
    const c=m.release(kind,peg.x);c.y=peg.y-24/s.rise;c.vx=0;
    GoldBoard.advanceAir(m);
    assert.equal(c.vy>0,kind==='ghost');s.air=[];
  }
  s.bed=[];const c=place(m,'gold');
  m.aim(480);ticks(m,24);
  assert.ok(m.bump(1,1000));assert.ok(c.vz>200);assert.ok(!m.bump(1,1000));
  assert.equal(s.lastCharge,s.lastBump);assert.equal(s.stats.bumps,1);
  for(let i=0;i<8;i++) s.drops.push(Object.assign(m.coin('five',220),{z:314,fall:22,exit:1}));
  m.collect();assert.equal(s.earned,80);assert.equal(s.build.record,40);
  roundtrip(m,4);
});
test('R3 all seven recipes are reachable, upgrade limits and school effects persist',()=>{
  for(const row of F.combos){
    const m=run();
    const b=build(m,row[0].flatMap((n,i)=>Array(n).fill(i)));
    assert.ok(F.synergies(b).includes(row));
    assert.ok(F.upgrade(m,b.cards[0]));
    assert.ok(!F.upgrade(m,b.cards[0]));
    roundtrip(m);
    if(row===F.combos[4]){
      b.pressure=F.LIMIT;assert.ok(m.blast());ticks(m,28);
      assert.equal(m.s.air.filter(c=>c.kind==='bomb').length,5);
    }
    if(row===F.combos[5]){
      m.s.stats.shots=7;m.s.bank-=7;m.aim(240);m.fire();
      assert.equal(m.s.air.filter(c=>c.kind==='ghost').length,2);
    }
    if(row===F.combos[6])assert.equal(F.value(m,m.coin('ten',480)),15);
  }
  const m=run(4),s=m.s,b=build(m,[0,0,1,1,2,2]);
  s.bed=[];const gold=place(m,'gold',455),lead=place(m,'lead',520);
  F.landed(m,{kind:'thunder',x:480,z:210});assert.equal(gold.kind,'five');
  GoldFate.drop(m,'tower',650);
  for(let i=0;i<8;i++){s.nextShot=0;m.fire();}
  assert.equal(lead.kind,'five');assert.ok(s.air.some(c=>c.kind==='thunder'&&c.x===650));
  s.power=5;b.chain=4;b.lastDrop=s.t;F.value(m,gold);
  assert.equal(s.power,65);
  b.upgrades=['unknown'];assert.ok(!validState(s));
});
test('R4 route forecast agrees with both future choices across the guardian cycle',()=>{
  for(const floor of [1,2,3,4,7,11,15,19,23,24]) for(const i of [0,1]){
    const m=fork(floor),s=m.s,r=s.run;
    const before=fileData(s),roads=J.forecast(r,i);
    assert.equal(before,fileData(s));m.advance(i);done(m);
    assert.deepEqual(r.choices,roads);
  }
});
test('R4 one visit per fork, no double-spend, all shop choices and vault resume',()=>{
  for(let site=0;site<5;site++){
    const floor=site+1;
    const first=run(4);first.s.run.floor=floor;build(first,[0,1,2]);done(first);
    const options=E.options(first.s,site);
    assert.ok(options.length);
    for(let i=0;i<options.length;i++){
      const m=new Machine({state:readFile(fileData(first.s))}),s=m.s;
      const before=s.bank,roads=JSON.stringify(s.run.choices);
      assert.ok(E.visit(m,site,i));
      assert.equal(s.bank,before-options[i][1]);
      assert.ok(!E.visit(m,site,0));assert.ok(!E.visit(m,E.stops(s.run)[1],0));
      if(site===4){
        assert.ok(!m.fire()&&m.bump(1)&&!m.advance(0));
        ticks(m,150);roundtrip(m,450);assert.equal(s.status,'route');
        assert.equal(typeof s.run.prize,'number');
      }
      assert.equal(roads,JSON.stringify(s.run.choices));
      roundtrip(m);assert.ok(m.advance(0));roundtrip(m,40);
      assert.equal(s.run.visit,undefined);
    }
  }
});
test('R4 guardian actions and final three-stage mechanism survive restore',()=>{
  for(let floor=4;floor<=24;floor+=4){
    const m=fork(floor-1),s=m.s,r=s.run;
    m.advance(0);const g=r.guard;
    assert.ok(g);assert.equal(G.pins(s)[0].kind,'guardian');
    if(floor===4){m.aim(240);assert.ok(!m.fire());}
    if(floor===8){
      s.stats.shots+=7;s.bank-=7;m.fire();assert.equal(g.stolen,1);
    }
    if(floor===12||floor===16)assert.ok(s.bed.some(c=>c.item==='tower')||floor===16&&G.pins(s).length>=4);
    const coins=s.air.length;
    G.hit(m,{paid:true,kind:'thunder'},G.pins(s)[0]);
    if(floor===4)assert.ok(m.fire());
    if(floor===8||floor===12)assert.equal(s.air.length,coins+1);
    if(floor===16)assert.equal(r.done,1);
    if(floor===20)assert.ok(s.power&&s.bed.filter(c=>c.item==='tower').length>=3);
    if(floor===24){
      const layout=r.layout;
      J.progress(s,'tower');assert.equal(r.done,0);
      J.progress(s,'forge');m.tick();assert.equal(g.phase,2);assert.notEqual(r.layout,layout);
      J.progress(s,'spin');m.tick();assert.equal(g.phase,3);assert.equal(r.layout,layout);
      assert.ok(s.bed.some(c=>c.item==='tower'));
      J.progress(s,'tower');assert.equal(r.done,3);
    }
    roundtrip(m,30);
  }
});
test('R1 preview selects exactly the sacrificed pieces, even after a drop',()=>{
  for(const id of [12,13]){
    const m=run(),s=m.s;
    s.fate.hand=[id];s.fate.deck=[];
    const gone=GoldFate.preview(s,id);
    assert.ok(gone.length>=12);
    assert.ok(!gone.some(c=>c.item));
    const before=s.bed.length;
    assert.ok(m.useCard(id));
    assert.equal(before-s.bed.length,gone.length);
    assert.ok(gone.every(c=>!s.bed.includes(c)));
    roundtrip(m);
  }
});
test('R3 four new charms trigger through real actions and upgrades only affect their school',()=>{
  const m=run(4),s=m.s,r=s.run,b=s.build;
  r.charms=['moon','star','coin'];
  J.capture(s);
  s.phase=.39;m.aim(215);assert.ok(m.bump(1));assert.equal(s.gate,240);
  for(let n=0;n<10;n++){s.nextShot=s.t;m.fire();}
  assert.ok(s.air.some(c=>c.kind==='festival'));
  const c=s.air[0];
  assert.ok(m.hit('forge',1,c,{x:270}));assert.ok(s.air.some(c=>c.kind==='crown'));
  roundtrip(m);
  // The second fixture changes the floor's starting loadout on both sides.
  r.charms=['bell'];r.retry.state.run.charms=r.charms.slice();
  s.fate.pool=[16];s.fate.hand=[];const prev=s.fate.drawn;
  const key=Object.assign(m.coin('gold',240),{item:'key',fall:22,exit:1,z:314});
  s.drops.push(key);m.collect();assert.equal(s.fate.drawn,prev+1);
  build(m,[0,1,2]);
  for(const id of b.cards) assert.ok(F.upgrade(m,id));
  b.timers.wheel0=0;const old=b.pressure;
  assert.ok(m.hit('forge',1,m.coin('gold',270),{x:270}));
  assert.equal(b.pressure-old,3);
  assert.equal(b.timers.wheel0,(b.cards.includes('clutch')?300:600)-30);
  b.collected=5;const count=s.air.length;
  F.value(m,m.coin('magnet',480));assert.equal(s.air.length,count+1);
  roundtrip(m);
});
test('R4 cat deadline closes paid input, resolves the last push and survives file transfer',()=>{
  const m=fork(19),s=m.s;m.advance(0);
  s.t=s.run.guard.start+2699;
  assert.equal(G.timeLeft(s),1);roundtrip(m,1);
  assert.equal(G.timeLeft(s),0);assert.ok(!m.fire());ticks(m,650);
  assert.equal(s.status,'over');
});
test('R4 shop refuses overdrafts and cannot be replayed after portable import',()=>{
  const m=fork(1),s=m.s;
  s.stats.spent=s.bank-8;s.bank=8;
  const before=fileData(s);assert.ok(!E.visit(m,0,0));assert.equal(fileData(s),before);
  assert.ok(E.visit(m,2,0));
  const n=new Machine({state:readFile(fileData(s))});
  assert.ok(!E.visit(n,2,0));assert.equal(n.s.build.bonus,1);
  n.s.stats.spent++;assert.ok(!validState(n.s));
});
test('R4 free storm triggers once and recovered coins restore play',()=>{
  const m=run(4),s=m.s;
  build(m,[0,0,0,0,0,0]);assert.ok(s.build.cards.includes('storm'));
  s.stats.shots+=s.bank;s.bank=0;
  m.aim(230);
  let thunder=0;
  for(let i=0;i<1800&&s.status==='play';i++){
    if(s.phase>=.34&&s.phase<.35){
      const before=s.air.length;
      m.bump(1);thunder+=s.air.length-before;
    }
    m.tick();
  }
  assert.equal(thunder,1);
  assert.ok(s.bank>0);
  assert.ok(m.fire());
});

test('endless supply follows milestones, preserves the next coin and does not dispense items on shot count',()=>{
  const m=run(),s=m.s,b=s.build;
  assert.equal(F.load(s,900),0);
  assert.equal(F.load(s,901),1);
  b.cycles=4;
  assert.equal(F.load(s),1);
  s.fate.nextItem=1;
  m.fire();
  assert.equal(s.fate.nextItem,1);
  roundtrip(m);
  s.nextShot=0;m.fire();
  assert.ok(F.slag(s));
  const xp=b.xp;
  s.nextShot=0;m.fire();
  assert.equal(s.air.at(-1).kind,'lead');
  assert.ok(s.air.at(-1).overheated);
  assert.equal(b.xp,xp);
  assert.equal(s.fate.nextItem,1);
  build(m,[1,1,1]);
  assert.equal(F.load(s),2);
  assert.ok(F.slag(s));
  s.fever=10;
  assert.ok(!F.slag(s));
  s.fever=0;
  b.next='ten';
  assert.ok(!F.slag(s));
  s.nextShot=0;m.fire();
  assert.equal(s.air.at(-1).kind,'ten');
  for(const level of [1,2,3,4]){
    const stage=run(level);
    build(stage,[1,1,1]);
    stage.s.build.cycles=8;
    assert.equal(F.load(stage.s,1001),0);
    stage.s.fate.nextItem=1;
    stage.fire();
    assert.equal(stage.s.fate.nextItem,1);
  }
});

test('endless chain faces, spin supplies and automatic smelting have separate limits',()=>{
  for(const level of [0,4]){
    const m=run(level),s=m.s,b=s.build;
    b.chain=15;b.lastDrop=s.t;
    assert.equal(F.value(m,m.coin('link',480)),level?5:2);
    assert.equal(F.value(m,m.coin('crown',480)),level?12:4);
    const turn=s.fate.turn;
    for(b.cycles=1;b.cycles<=10;b.cycles++) GoldFate.hit(m,'spin');
    assert.equal(s.fate.turn-turn,level?10:5);
    assert.equal(F.value(m,{...m.coin('eater',480),meals:3}),level?10:4);
    build(m,[1,1,2,2]);
    s.bed=[];
    const lead=place(m,'lead');
    s.stats.shots=5;m.fire();
    assert.equal(lead.kind,level?'five':'lead');
    if(!level){
      s.stats.shots=119;s.nextShot=0;m.fire();
      assert.equal(lead.kind,'five');
    }
  }
});

test('shared pressure, mixed art selection, cooldown and portable files',()=>{
  const m=run(),s=m.s,b=build(m,[0,0,1,1,2,2]);
  assert.deepEqual(F.arts(b),[0,1,2,3,4,5]);
  assert.equal(F.selectCore(s,6),false);
  assert.ok(F.selectCore(s,1));
  b.pressure=F.LIMIT;
  roundtrip(m);
  s.bed=[];
  const lead=place(m,'lead',320);
  assert.ok(m.blast());
  assert.ok(lead.vx>0&&s.gate===180&&!b.wave);
  assert.ok(F.selectCore(s,2));
  F.gain(m,F.LIMIT);
  assert.equal(b.pressure,0);
  assert.ok(!m.blast());
  s.t=b.timers.vent;
  F.gain(m,F.LIMIT);
  assert.ok(m.blast());
  assert.equal(lead.kind,'five');
  assert.equal(s.earned,0);
  roundtrip(m,30);
  b.core=9;
  assert.equal(validState(s),false);
});
test('a matching fate combo charges its art and pure schools evolve',()=>{
  for(const i of [0,1,2]){
    const m=run(),s=m.s,b=build(m,[i,i,i]);
    assert.equal(F.artName(b),F.schools[i].full);
    s.fate.hand=[[16,8],[2,7],[3,11]][i];
    for(const id of [...s.fate.hand]) assert.ok(m.useCard(id));
    assert.ok(b.pressure>=80);
    b.pressure=F.LIMIT;
    assert.ok(m.blast());
    if(i===0) assert.equal(b.wave.power,2);
    if(i===1) assert.equal(s.gate,360);
    if(i===2) assert.ok(s.double&&s.bed.some(c=>c.kind==='ten'));
    roundtrip(m,10);
  }
});
test('new and legacy starting balances stay distinct on import',()=>{
  const m=run(),s=m.s;
  assert.equal(s.bank,48);
  m.fire();
  roundtrip(m);
  delete s.initial;
  assert.ok(!validState(s));
  s.bank+=52;s.stats.curve[0][1]=s.stats.peak=100;
  roundtrip(m,60);
});
test('mixed arts require both pairs and act on the existing tower, hand or air',()=>{
  for(const [i,schools] of [[3,[0,2]],[4,[0,1]],[5,[1,2]]]){
    const m=run(),s=m.s,b=build(m,[...schools,schools[0]]);
    assert.ok(!F.selectCore(s,i));
    build(m,[schools[1]]);
    if(i===5){s.fate.pool=[1,2,3,4,5];s.fate.hand=[1,2,3,4];}
    assert.ok(F.selectCore(s,i));
    b.pressure=F.LIMIT;
    roundtrip(m);
    assert.ok(m.blast());
    assert.equal(s.earned,0);
    if(i===3) assert.deepEqual(s.air.map(c=>c.kind),['thunder','five','thunder']);
    if(i===4) assert.ok(s.fate.towers===1&&s.power===240);
    if(i===5) assert.ok(s.fate.purify===12&&s.fate.hand.length===5&&s.fate.held===1);
    roundtrip(m,15);
  }
});

test('only purchase and front pickup discover cards, album survives a fresh machine',()=>{
  const fate=require('../src/fate.js'),m=run(),s=m.s,f=s.fate;
  const store=new Map(),open=()=>new Save(()=>({
    getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
  }));
  const save=open();
  save.use(s);
  fate.deal(f,50);
  assert.deepEqual(f.hand,[]);
  assert.ok(fate.buy(s,16));
  assert.equal(s.bank,36);
  assert.ok(!fate.buy(s,16));
  assert.ok(validState(s));
  roundtrip(m);
  const bell=s.bed.find(c=>c.item==='bell');
  s.bed.splice(s.bed.indexOf(bell),1);
  s.drops.push(Object.assign(bell,{fall:22,exit:1}));
  m.collect();
  assert.equal(f.hand.length,2);
  assert.ok(m.useCard(16));
  assert.equal(f.hand.length,1);
  assert.ok(save.write(s));
  const after=open();
  assert.deepEqual(after.data.album,f.pool);
  assert.deepEqual(after.latest.fate.hand,f.hand);
  assert.equal(fate.price(f,16),6);
  after.finish(0);after.use(run().s);after.write();
  assert.deepEqual(open().data.album,f.pool);
  assert.deepEqual(open().latest.fate.pool,[]);
  assert.deepEqual(open().latest.fate.hand,[]);
  const legacy=JSON.parse(JSON.stringify(s));
  delete legacy.fate.pool;
  legacy.fate.deck=[3,6,7].filter(i=>!legacy.fate.hand.includes(i));
  const restored=new Machine({state:legacy});
  fate.deal(restored.s.fate,4);
  assert.deepEqual(restored.s.fate.hand,f.hand);
});

test('opening held fire has no automatic draws and short levels can discharge early',()=>{
  const m=run(),s=m.s;
  s.bed=s.bed.filter(c=>!c.item);
  for(let i=0;i<360;i++){m.fire();m.tick();}
  assert.ok(s.stats.shots>24);
  assert.deepEqual(s.fate.pool,[]);
  assert.deepEqual(s.fate.hand,[]);
  for(const level of [0,4]){
    const machine=run(level),b=build(machine,[0,0]);
    assert.equal(b.pressure,level?F.PRECHARGE:0);
  }
});

test('four-floor preview survives a file reload at every fork including the guardian',()=>{
  for(const path of [[0,1,1,0],[1,0,0,1]]){
    let m=fork(),cursor=m.s.run;
    const expected=path.map(index=>{
      const exits=cursor.choices;
      cursor=J.branch(cursor,index);
      return exits;
    });
    for(const [i,index] of path.entries()){
      m=new Machine({state:readFile(fileData(m.s))});
      assert.deepEqual(m.s.run.choices,expected[i]);
      assert.ok(m.advance(index));
      done(m);
    }
    assert.equal(m.s.run.history.length,4);
  }
});

test('first pilgrimage bell and precharge leave a playable opening on the six discussion seeds',()=>{
  for(const school of [0,1,2]) for(let i=0;i<6;i++){
    const m=run(4,57049+7919*i),s=m.s,b=s.build;
    let charged,paired;
    while(s.status==='play'&&s.t<1800){
      if(F.canChoose(b)) m.choose(b.offer.find(id=>F.cards[id][0]===school));
      m.drive();m.fire();m.tick();
      if(F.ready(b)) charged??=s.t;
      if(s.fate.hand.includes(16)&&s.fate.hand.includes(8)) paired??=s.t;
    }
    assert.ok(charged<s.t-60);
    assert.ok(paired<s.t);
  }
});

test('Road signs preview net stipends, field drops, capped upgrades and both card draws without changing the save',()=>{
  for(const full of [false,true]) for(const i of [0,1]) for(const gift of [0,1,2,3]){
    const m=run(4),s=m.s;
    if(full) build(m,[0,0,1,1,2,2]);
    done(m);
    const r=s.run,f=s.fate;
    r.gifts[0]=2;
    Object.assign(r.choices[i],{gift,room:1});
    f.pool=[16,8,3,11,4,10,20];
    f.hand=[16,3];
    const n=J.preview(r,i),before=fileData(s);
    const loot=J.rewards(s,n),next=J.previewCards(f,n);
    assert.equal(before,fileData(s));
    const {bank}=s,xp=s.build.xp;
    assert.equal(loot.stipend,(i?8:12)+(gift===0?12:8));
    assert.equal(loot.xp,full?0:(gift===2?60:0)+50*i);
    assert.equal(loot.five,(gift===3?3:0)+(full?i:0));
    assert.equal(loot.ten,full&&gift===2);
    assert.equal(next.cards.length,1+i);
    const air=s.air.length,bed=s.bed.length;
    m.advance(i);
    assert.equal(s.bank-bank,loot.stipend);
    assert.equal(J.score(s),0);
    assert.equal(s.build.xp-xp,loot.xp);
    assert.equal(s.air.slice(air).filter(c=>c.kind==='five').length,loot.five);
    assert.equal(s.air.slice(air).filter(c=>c.kind==='ten').length,Number(loot.ten));
    assert.equal(s.bed.slice(bed).some(c=>c.item==='bell'),loot.bell);
    assert.equal(s.bed.slice(bed).some(c=>c.item==='mallet'),loot.mallet);
    assert.deepEqual(f.hand,[16,3,...next.cards]);
  }
  const m=fork(),s=m.s;
  s.run.choices[1].gift=2;
  while(GoldFate.canDrop(s)) GoldFate.drop(m,'bell',350);
  const n=J.preview(s.run,1);
  assert.equal(J.rewards(s,n).mallet,false);
  Object.assign(s.fate,{pool:[],hand:[],deck:[]});
  assert.deepEqual(J.previewCards(s.fate,n),{cards:[],held:0});
  for(const i of [0,1,2,3,4]) GoldFate.acquire(s.fate,i);
  assert.deepEqual(J.previewCards(s.fate,n),{cards:[],held:1});
  const count=s.bed.length;
  m.advance(1);
  assert.equal(s.fate.held,1);
  assert.equal(s.bed.length,count);
});

test('Wrist flicks use screen axes, a 120ms window and the first motion, not the rebound',()=>{
  const Motion=require('../src/motion.js');
  for(const hz of [20,30,50,60,100,120]) for(const direction of [-1,1]) for(const rotation of [0,90,-90,180]){
    const detector=Motion.create(),hits=[];
    for(let t=0;t<1900;t+=1000/hz){
      const u=(t+500)%600;
      const x=direction*(u<200?5.6*Math.sin(u*Math.PI/100):0);
      const acceleration=rotation===0?{x,y:0}:rotation===180?{x:-x,y:0}:{x:0,y:rotation===90?-x:x};
      const side=detector.sample({timeStamp:t,acceleration},rotation);
      if(side) hits.push(side);
    }
    assert.deepEqual(hits,[-direction,-direction,-direction],String([hz,direction,rotation]));
  }
});
test('Motion ignores posture drift, vertical motion, glass taps, orientation changes and stale reads',()=>{
  const detector=require('../src/motion.js').create();
  const sensor=(t,x,y=0,z=0,angle=0)=>detector.sample({timeStamp:t,accelerationIncludingGravity:{x,y,z}},angle);
  for(let i=0;i<60;i++) assert.equal(sensor(i*16,9.8*Math.sin(i/18),9.8*Math.cos(i/18)),0);
  for(let i=0;i<15;i++) assert.equal(sensor(1200+i*20,8*i%16,i%2?15:0),0);
  for(let i=0;i<15;i++) assert.equal(sensor(1700+i*20,8*i%16,0,i%2?18:0),0);
  assert.equal(sensor(2400,8),0);
  assert.equal(sensor(2420,0,0,0,90),0);
  detector.clear();
  assert.equal(sensor(2425,-10),0);
  assert.equal(sensor(2550,0),0);
  assert.equal(sensor(2570,-8),1);
  assert.equal(sensor(2620,9),0);
  assert.equal(sensor(2840,-9),0);
  assert.equal(sensor(3000,0),0);
  assert.equal(sensor(3020,8),-1);
});

test('All 27 legal starter and finisher pairs work without upgrades at the last lit second',()=>{
  const fate=require('../src/fate.js');
  let count=0;
  for(const [school,row] of fate.chains.entries()) for(const from of row[0]) for(const to of row[1]) {
    const events=[],m=new Machine({seed:3309,emit:(k,p)=>{if(k==='link') events.push(p);}});
    const s=m.s;
    s.gate=600;
    place(m,'lead',225);
    place(m,'magnet',440);
    for(const id of [to,from]) assert.ok(fate.acquire(s.fate,id));
    const before=JSON.stringify(s);
    assert.deepEqual(fate.pairing(s),{group:row,from,to,seconds:0});
    assert.equal(JSON.stringify(s),before);
    assert.ok(m.useCard(from));
    assert.deepEqual(fate.pairing(s),{group:row,from,to,seconds:6});
    s.t=359;
    assert.equal(fate.pairing(s).seconds,1);
    assert.ok(m.useCard(to));
    assert.deepEqual(events,[school]);
    assert.ok(!s.message.includes('＋0'));
    assert.ok(!s.fate.until);
    count++;
  }
  assert.equal(count,27);
});

test('A blocked partner is skipped, a new starter replaces the window, and a discarded card cannot link',()=>{
  const fate=require('../src/fate.js'),m=run(),s=m.s;
  for(const id of [2,14,7,17,11]) assert.ok(fate.acquire(s.fate,id));
  assert.equal(fate.pairing(s).to,7);
  assert.ok(m.useCard(2));
  assert.equal(fate.pairing(s).to,7);
  assert.ok(m.useCard(7,true));
  assert.equal(fate.pairing(s).to,undefined);
  s.gate=10;
  assert.equal(fate.pairing(s).to,14);
  s.t=63;
  assert.ok(m.useCard(17));
  assert.equal(fate.pairing(s).to,11);
  assert.equal(fate.link(s,14),-1);
  assert.equal(s.fate.until,423);
  s.t=423;
  assert.equal(fate.pairing(s),undefined);
  assert.equal(fate.link(s,11),-1);
});

test('Only an actionable same-side release lights the button and the pusher',()=>{
  const {strikeSide}=require('../src/machine.js');
  const m=run(),s=m.s;
  for(const [phase,lit] of [[.3399,false],[.34,true],[.45999,true],[.46,false]]) {
    s.phase=phase;
    for(const [x,side] of [[180,1],[480,0],[630,-1]]) {
      m.aim(x);
      assert.equal(strikeSide(s),lit?side:0);
    }
  }
  s.phase=.4;
  assert.ok(m.bump(-1));
  assert.equal(strikeSide(s),0);
  s.t=9; assert.equal(strikeSide(s),0);
  s.t=10;assert.equal(strikeSide(s),-1);
  s.locked=1;assert.equal(strikeSide(s),0);
  s.locked=0;s.status='route';assert.equal(strikeSide(s),0);
  s.status='vault';assert.equal(strikeSide(s),-1);
});

test('The host separates a timing hint, a successful release and the current six-light count',()=>{
  require('../src/daruma.js');
  const host=GoldDaruma.create(),m=run(),s=m.s;
  host.coachStrike(s,1);
  assert.equal(host.read(s).topic,'center');
  s.t=200;
  m.aim(172);
  host.coachStrike(s,1);
  assert.equal(host.read(s).topic,'rhythm');
  host.event(s,'target',{kind:'strike'});
  host.event(s,'bump',1);
  assert.equal(host.read(s).topic,'hit');
  host.ask(s,'reels');
  assert.match(host.read(s).line,/0\/6/);
  s.build.lights=5;
  assert.match(host.read(s).line,/5\/6.*1 灯/);
  F.onRoll(m,'miss');
  assert.equal(s.build.festival,360);
  assert.match(host.read(s).line,/前夜祭/);
});

test('Only the banked coin quotas double, after rounding, even on a distant floor',()=>{
  const {levels,stageGoal}=require('../src/board.js');
  assert.deepEqual(levels.map(l=>l.target),[0,64,130,200,0]);
  for(let n=1;n<=3;n++) {
    const m=run(n),s=m.s;
    assert.equal(stageGoal(s),levels[n].target);
    m.credit(stageGoal(s)-1,0,null);
    assert.equal(s.status,'play');
    assert.equal(validState({...s,status:'clearing'}),false);
    m.credit(1,0,null);assert.equal(s.status,'clearing');
    roundtrip(m,1);
    const old=run(n);
    delete old.s.stageRevision;
    old.credit(levels[n].target/2,0,null);
    assert.equal(old.s.status,'clearing');
    roundtrip(old,1);
  }
  assert.equal(J.firstGoal,92);
  for(const floor of [1,2,4,6,7,11,16,20,21,44,127,809]){
    for(let room=0;room<J.rooms.length;room++)for(const elite of [true,false]) {
      const old={floor,room,elite,revision:1},now={...old,revision:2};
      const prior=Math.round((46+Math.min(15,floor-1)*6+Math.max(0,floor-16)*1.4)*
        (room>=6?1.38:elite?1.36:1));
      assert.equal(J.target(old),prior);
      assert.equal(J.target(now),2*prior);
      assert.equal(J.need(now),J.need(old));
      assert.equal(J.challenge(now),J.challenge(old));
    }
  }
  const m=run(4),s=m.s;
  assert.equal(J.target(s.run),92);
  s.run.revision=1;
  // Revision 1 runs predate the floor checkpoint, so a legacy save has none.
  delete s.run.retry;
  s.run.done=1;
  m.credit(46,0,null);
  roundtrip(m,500);
  assert.equal(s.status,'route');
  assert.equal(J.target(s.run),46);
  assert.equal(J.target(J.preview(s.run,0)),104);
  s.run.revision=5;assert.equal(validState(s),false);
  s.run.revision=1;
  assert.ok(m.advance(0));
  assert.equal(J.target(s.run),104);assert.equal(J.score(s),0);
  assert.equal(s.run.revision,2);
});

test('Accelerated win matches every normal tick through thunder, rain, tower and a queued jackpot',()=>{
  for(const level of [3,4]){
    const m=run(level),s=m.s,b=build(m,[0,0,0]);
    const goal=level===4?J.firstGoal:200;
    if(s.run) s.run.done=1;
    b.pressure=F.LIMIT;
    assert.ok(m.blast());
    m.startRoll('grand');
    assert.ok(m.fire());
    m.credit(goal-2,0,null);
    const drop=(kind,fall,exit)=>s.drops.push({...m.coin(kind,275),z:314,exit,fall});
    drop('five',14,1);drop('gold',2,-2);drop('lead',12,1);
    drop('gold',22,1);drop('ten',22,1);
    s.double=40;
    m.tick();
    assert.equal(s.status,'clearing');
    assert.equal(s.earned,goal+20);
    assert.ok(!m.fire()&&!m.bump(1)&&!m.blast());
    const persisted=fileData(s),slow=new Machine({state:readFile(persisted)});
    for(let i=0;i<3000&&slow.s.status==='clearing';i++) slow.tick();
    for(const resume of [false,true]){
      const counts=[];
      let fast=new Machine({state:readFile(persisted),emit:key=>counts.push(key)});
      for(let j=0;j<250&&fast.s.status==='clearing';j++) {
        fast.settleWin();
        if(resume&&j===10) fast=new Machine({state:readFile(fileData(fast.s)),emit:key=>counts.push(key)});
      }
      const out=fast.s;
      assert.equal(out.status,level===3?'clear':'route');
      assert.equal(out.bank,out.initial+out.earned-out.stats.shots);
      assert.equal(out.earned,out.stats.extra+out.stats.ordinary);
      assert.ok(out.stats.lost>=1&&out.earned>=goal+530);
      assert.equal(out.stats.jackpots,1);
      assert.equal(out.pot,0);
      assert.ok(!out.rain&&!out.roll&&!out.drops.length&&!out.air.length&&!out.build.wave);
      assert.equal(counts.filter(k=>k===(out.run?'floor':'finish')).length,1);
      if(out.run) J.settle(fast);
      fast.settleWin();fast.tick();
      assert.deepEqual(JSON.parse(JSON.stringify(out)),JSON.parse(JSON.stringify(slow.s)));
      if(out.run) {
        const balance=out.bank,gift=J.rewards(out,J.preview(out.run,0));
        assert.ok(fast.advance(0));assert.equal(fast.advance(0),false);
        assert.equal(out.bank,balance+gift.stipend);
        assert.equal(J.score(out),0);
      }
    }
  }
});

test('Last drop after an empty-wallet stroke still exposes the win before retiring the slot',()=>{
  const m=run(1),s=m.s;
  m.credit(63,63,null);
  s.stats.shots=s.bank;s.bank=0;
  s.t=140;s.settling={peakAt:44};
  s.drops.push({...m.coin('gold',125),z:314,exit:1,fall:22});
  m.tick();
  assert.equal(s.status,'clearing');
  assert.equal(s.bank,1);
  assert.ok(validState(s));
  m.settleWin();
  assert.equal(s.status,'clear');
  const free=run();
  free.credit(5000,0,null);
  const before=JSON.stringify(free.s);
  free.settleWin();
  assert.equal(JSON.stringify(free.s),before);
});

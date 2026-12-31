'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Machine, INITIAL, ROLL, FEVER, FULL, LOCK, SHOT_INTERVAL } = require('../src/machine.js');
const { boards, levels, W, END, DESKTOP_RISE, advanceAir, position, swinging, luckX } = require('../src/board.js');
const F = require('../src/forge.js');
const { Save, KEY, validState, fileData, readFile } = require('../src/storage.js');

const simulate=(m,n)=>{ for(let i=0;i<n;i++) m.tick(); };
const snapshot=s=>JSON.parse(JSON.stringify(s));
function empty({bank=1,charge=0,...options}={}) {
  const m=new Machine({seed:675,...options});
  Object.assign(m.s,{bed:[],bank,charge});
  m.s.stats.shots=INITIAL-bank;
  return m;
}
function balance(s) {
  assert.equal(s.bank, INITIAL-s.stats.shots+s.earned);
  assert.equal(s.earned,s.stats.ordinary+s.stats.extra);
  assert.ok(s.bank>=0);
  const all=[...s.bed,...s.upper,...s.transfer,...s.air,...s.drops];
  assert.equal(new Set(all.map(c=>c.id)).size,all.length);
  for (const c of all) assert.ok(Number.isFinite(c.x)&&Number.isFinite(c.z??c.y));
}
function drop(m,kind='gold',exit=1) {
  const c=m.coin(kind,430);
  Object.assign(c,{exit,fall:0,z:END});
  m.s.drops.push(c);
  return c;
}
function checkpoint(m,frames=300) {
  const before=snapshot(m.s);
  assert.ok(validState(before));
  const other=new Machine({state:snapshot(before)});
  assert.deepEqual(other.s,before);
  simulate(other,frames);
  simulate(m,frames);
  assert.deepEqual(snapshot(m.s),snapshot(other.s));
  balance(m.s);
}

test('idle bed does not mint income and firing follows the same coin across planes',()=>{
  const m=new Machine({seed:99});
  const s=m.s;
  simulate(m,620);
  assert.equal(s.bank,INITIAL);
  assert.equal(s.earned,0);
  assert.equal(m.fire(),true);
  assert.equal(m.fire(),false);
  const paid=s.air[0];
  simulate(m,SHOT_INTERVAL-1);
  assert.equal(s.bank,INITIAL-1);
  assert.equal(m.fire(),false);
  for(let i=0;i<330 && !s.upper.includes(paid);i++) m.tick();
  assert.ok(s.upper.includes(paid));
  assert.ok(!s.bed.includes(paid));
  checkpoint(m,5);
  // A lone coin can stay on the shelf. Crowd it over the moving lip.
  for(let i=0;i<900 && !s.transfer.includes(paid);i++) {
    if(i%9===0) m.receive(Object.assign(m.coin('gold',paid.x),{vy:450}));
    m.tick();
  }
  assert.ok(s.transfer.includes(paid));
  assert.deepEqual(readFile(fileData(s)).transfer,snapshot(s.transfer));
  checkpoint(m,10);
  assert.equal(s.bed.find(c=>c.id===paid.id),paid);
  assert.ok(['gold','thunder','magnet'].includes(paid.kind));
  if(paid.kind!=='gold') assert.equal(s.build.stamped,1);
  assert.equal(s.air.includes(paid),false);
  balance(s);
});

test('distinct boards, clear targets, no carry-over of spent coins or transient boosts',()=>{
  assert.equal(new Set(boards.map(b=>JSON.stringify(b))).size,4);
  for(let level=1;level<=3;level++) {
    const m=new Machine({level,seed:472001+level});
    const s=m.s;
    assert.equal(s.earned,0);
    assert.equal(s.bank,INITIAL);
    assert.equal(s.power+s.gate+s.fever+s.double,0);
    while((s.status==='play'||s.status==='clearing')&&s.t<60*180) {
      m.aim(W/2+330*Math.sin(s.t/180));
      m.fire();
      m.tick();
    }
    balance(s);
    assert.equal(s.status,'clear','stage '+level);
    assert.ok(s.earned>=levels[level].target);
    const before=snapshot(s);
    assert.equal(m.fire(),false);
    assert.equal(m.bump(1),false);
    simulate(m,60);
    assert.deepEqual(snapshot(s),before);
  }
});

test('shots separate left and right and do not get stuck on the jaws of the machine',()=>{
  for(const rise of [DESKTOP_RISE,1.2,2.94]) {
    for(let level=0;level<4;level++) {
      const m=new Machine({level,seed:12348});
      const results=[[],[]];
      let side=0;
      m.s.rise=rise;
      m.receive=c=>{
        assert.ok(c.age<300,'trapped coin in '+level+' at '+c.x+' rise '+rise);
        results[side].push(c.x);
      };
      for(side=0;side<2;side++) {
        for(let j=0;j<120;j++) {
          m.s.bank=100;
          m.s.t+=SHOT_INTERVAL;
          const pos=66+(j%30)*5;
          m.aim(side?W-pos:pos,j%11-5);
          m.fire();
          while(m.s.air.length) advanceAir(m);
        }
      }
      const average=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
      assert.ok(average(results[1])-average(results[0])>W*.26);
    }
    const m=empty();
    m.s.rise=rise;
    m.receive=c=>assert.ok(c.age<300,'heavy stalled');
    for(let i=0;i<200;i++) {
      m.release('heavy',W/2,true);
      while(m.s.air.length) advanceAir(m);
    }
  }
});

test('identical side trajectory is either a loss or a physical stop, never a credit',()=>{
  for(const sign of [-1,1]) {
    for(const gate of [0,120]) {
      const m=empty({bank:INITIAL});
      const c=m.coin('five',sign<0?13:W-13);
      Object.assign(c,{z:181,vx:sign*157});
      m.s.bed.push(c);
      m.s.gate=gate;
      m.s.motion=35;
      simulate(m,65);
      assert.equal(m.s.earned,0);
      assert.equal(m.s.bank,INITIAL);
      assert.equal(m.s.stats.lost,gate?0:1);
      assert.equal(m.s.bed.includes(c),!!gate);
      if(gate) assert.ok(c.x>=c.r && c.x<=W-c.r);
    }
  }
});

test('bumps displace both planes, share one lock and never create money on a bare board',()=>{
  const shifts=[];
  for(const dir of [-1,0,1]) {
    const m=empty({bank:INITIAL});
    const s=m.s;
    const c=m.coin('gold',451); c.z=252;
    s.bed.push(c);
    m.fire();
    if(dir) m.bump(dir);
    simulate(m,5);
    shifts.push([c.x,s.air[0].x]);
  }
  for(let i=0;i<2;i++) assert.ok(shifts[0][i]<shifts[1][i] && shifts[1][i]<shifts[2][i]);
  const m=empty({bank:80});
  assert.equal(m.bump(1),true);
  assert.equal(m.bump(-1),false);
  simulate(m,11);m.bump(-1);simulate(m,11);m.bump(1);
  assert.equal(m.s.locked,LOCK);
  assert.equal(m.s.earned,0);
  assert.equal(m.fire(),true);
  m.startRoll('gate');
  simulate(m,ROLL+1);
  assert.ok(m.s.gate>0);
  assert.equal(m.bump(-1),false);
  simulate(m,LOCK-ROLL);
  assert.equal(m.bump(-1),true);
  balance(m.s);
});

test('last spin resolves before rescue, reward snapshot survives reload before and after the reveal',()=>{
  const m=empty({bank:0,charge:FULL});
  m.startRoll('grand');
  simulate(m,ROLL-2);
  assert.equal(m.s.bank,0);
  assert.equal(m.s.charge,FULL);
  checkpoint(m,3);
  assert.equal(m.s.stats.jackpots,1);
  assert.equal(m.s.fever,FEVER-1);
  checkpoint(m,42);
  assert.ok(m.s.pot>0&&m.s.pot<500);
  assert.ok(m.s.rain);
  assert.equal(m.s.earned+m.s.pot,500);
  checkpoint(m,230);
  assert.equal(m.s.stats.jackpots,1);
  assert.equal(m.s.pot,0);
  assert.equal(m.s.charge,FULL);
  assert.equal(m.s.stats.saves,0);
  assert.equal(m.s.status,'play');
});

test('zero with coins in flight is not an end, and the next stroke can preserve the reserve',()=>{
  const m=empty({charge:FULL});
  m.fire();
  simulate(m,10);
  assert.equal(m.s.bank,0);
  assert.equal(m.s.air.length,1);
  assert.equal(m.s.stats.saves,0);
  drop(m,'five');
  simulate(m,22);
  assert.equal(m.s.earned,0);
  checkpoint(m,1);
  assert.equal(m.s.bank,5);
  simulate(m,240);
  assert.equal(m.s.charge,FULL);
  assert.equal(m.s.status,'play');
});

test('no reserve, empty heavy, successful heavy and exactly one terminal event',()=>{
  for(const scenario of ['none','empty','rescue']) {
    let endings=0;
    const m=empty({bank:0,charge:scenario==='none'?0:FULL,emit:k=>{if(k==='finish') endings++;}});
    const s=m.s;
    if(scenario==='none') {
      simulate(m,240);
      assert.equal(s.stats.saves,0);
    } else {
      for(let n=0;n<270&&!s.rescue;n++) m.tick();
      assert.equal(s.rescue,true);
      assert.equal(s.air[0].kind,'heavy');
      assert.equal(s.charge,0);
      assert.equal(s.earned,0);
      if(scenario==='rescue') {
        const c=m.coin('gold',480);
        c.z=END-4;
        s.bed.push(c);
      }
      checkpoint(m,510);
      assert.equal(s.stats.saves,1);
      assert.equal(s.charge,0);
    }
    simulate(m,200);
    if(scenario==='rescue') {
      assert.equal(s.status,'play');
      assert.equal(s.bank,1);
      assert.equal(endings,0);
    } else {
      assert.equal(s.bank,0);
      assert.equal(s.status,'over');
      assert.equal(endings,1);
    }
    balance(s);
  }
});

test('one reserve maximum, target cooldown, no spin by repetition, fever and double capped at two',()=>{
  const m=empty({bank:INITIAL});
  for(let i=0;i<42;i++) {m.hit('charge',0);m.hit('spin',1);}
  assert.equal(m.s.charge,1);
  for(let i=0;i<5;i++) {m.s.t+=300;m.hit('charge',0);}
  assert.equal(m.s.charge,FULL);
  assert.equal(m.s.queue,0);
  assert.equal(m.s.stats.spins,0);
  m.s.fever=FEVER;
  m.s.double=440;
  drop(m);drop(m,'five');drop(m,'heavy');drop(m,'festival',2);
  simulate(m,24);
  assert.equal(m.s.earned,12);
  assert.equal(m.s.stats.lost,1);
  assert.equal(m.fire(),true);
  assert.equal(m.s.bank,INITIAL+11);
  assert.equal(m.bump(1),true);
  balance(m.s);
});

test('full fever duration leaves player control and the original simulation running',()=>{
  const m=new Machine({seed:781});
  const s=m.s;
  m.award('grand');
  for(let i=0;i<FEVER;i++) {
    m.aim((i*2)%W,(i%60)-30);
    if(i%27===0)m.fire();
    if(i%277===0)m.bump(1);
    assert.ok(s.fever>0);
    m.tick();
  }
  assert.equal(s.fever,0);
  assert.equal(s.status,'play');
  assert.ok(s.stats.shots>45&&s.stats.bumps>=5);
  assert.ok(s.bank>500);
  assert.equal(s.stats.jackpots,1);
  balance(s);
});

test('rolls are independent of trajectory, and starting a roll does not change trajectory randomness',()=>{
  const a=new Machine({seed:52559}), b=new Machine({seed:52559});
  for(let i=0;i<240;i++) {
    a.random();a.random();
    const prior=a.s.seed;
    a.startRoll('miss');b.startRoll('miss');
    assert.deepEqual(a.s.roll,b.s.roll);
    assert.equal(a.s.seed,prior);
    a.s.roll=b.s.roll=null;
    a.s.queue=b.s.queue=1;
    a.startRoll();b.startRoll();
    assert.deepEqual(a.s.roll,b.s.roll);
    assert.equal(a.s.seed,prior);
    a.s.roll=b.s.roll=null;
  }
});

test('storage round-trip includes in-flight, landing, exiting, RNG and queued rewards',()=>{
  const m=new Machine({seed:859});
  m.aim(234,-24);m.fire();m.bump(1);m.startRoll('rain');
  simulate(m,13);
  drop(m,'double');
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const a=new Save(()=>storage);
  a.use(m.s);
  a.data.best=401;
  a.data.settings.sound=false;
  assert.ok(a.write());
  const b=new Save(()=>storage);
  assert.deepEqual(b.data,snapshot(a.data));
  const next=new Machine({state:b.latest});
  simulate(next,680);simulate(m,680);
  assert.deepEqual(snapshot(m.s),snapshot(next.s));
  storage.setItem(KEY,'{');
  assert.equal(new Save(()=>storage).latest,null);
  const blocked=new Save(()=>{throw Error('private browsing');});
  assert.equal(blocked.ok,false);
  assert.equal(blocked.write(),false);
  assert.equal(validState({...m.s,bank:1e6}),false);
});

test('save conflict never overwrites an active tab, and a mode result only clears itself',()=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const a=new Save(()=>storage), stale=new Save(()=>storage);
  for(let level=0;level<4;level++) {
    a.use(new Machine({level,seed:21+level}).s);
    assert.ok(a.write());
  }
  const raw=map.get(KEY);
  assert.equal(stale.write(),false);
  assert.equal(stale.reason,'conflict');
  assert.equal(map.get(KEY),raw);
  const live=a.latest;
  a.use(new Machine({level:3,seed:154}).s);
  assert.equal(a.data.previous[3],live);
  a.finish(3);
  assert.equal(a.data.slots[3],null);
  assert.equal(a.data.previous[3],live);
  assert.equal(a.latest.level,2);
  assert.ok(a.write());
  const reload=new Save(()=>storage);
  assert.deepEqual(reload.data,snapshot(a.data));
  reload.use(reload.data.previous[3]);
  assert.equal(reload.data.previous[3],null);
  assert.deepEqual(reload.latest,snapshot(live));
  map.set(KEY,'{');
  assert.equal(new Save(()=>storage).write(),false);
  assert.equal(map.get(KEY),'{');
});

function aimed(m,x,n=64) {
  m.aim(x,0);
  assert.ok(m.fire());
  const c=m.s.air.at(-1);
  simulate(m,n);
  return c;
}
function deck(m,plan=[1,1,0,0,0,1]) {
  const b=m.s.build;
  for(const n of plan) {
    b.xp=F.ranks[b.cards.length];
    assert.ok(m.choose(b.offer.find(id=>F.cards[id][0]===n)));
  }
}
test('portable files preserve the entire machine and reject malformed or unrelated inputs',()=>{
  for(let level=0;level<=3;level++) {
    const m=new Machine({level,seed:345+level}),s=m.s;
    deck(m);
    m.aim(240);m.fire();m.startRoll('grand');simulate(m,15);
    const raw=fileData(s);
    const restored=readFile(raw);
    assert.deepEqual(restored,snapshot(s));
    const n=new Machine({state:restored});
    simulate(m,184);simulate(n,184);
    assert.deepEqual(snapshot(n.s),snapshot(s));
    assert.ok(readFile(fileData(s)));
    for(const edit of [
      f=>f.version=3,f=>f.game='other',f=>f.run.stats.shots=-1,f=>f.run.bed[0].mass=0,
      f=>f.run.bed[0].r=4,f=>f.run.air[0].vy=9999999,f=>f.run.stats.peak='bad',
      f=>f.run.build.cards.push('invented'),f=>f.run.build.timers=null,
    ]) {
      const f=JSON.parse(raw);
      edit(f);
      assert.throws(()=>readFile(JSON.stringify(f)));
    }
  }
  for(const bad of ['','{}','[]','a'.repeat(1048577)]) assert.throws(()=>readFile(bad));
});
test('a damaged slot protects the original while still allowing export of healthy runs',()=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const s=new Save(()=>storage);
  s.use(new Machine({level:0,seed:34}).s);
  s.use(new Machine({level:2,seed:79}).s);
  s.latest.bank=-1;
  const raw=JSON.stringify(s.data);
  map.set(KEY,raw);
  const partial=new Save(()=>storage);
  assert.equal(partial.reason,'unreadable');
  assert.equal(partial.ok,false);
  assert.equal(readFile(fileData(partial.latest)).level,0);
  assert.equal(partial.write(),false);
  assert.equal(map.get(KEY),raw);
});

test('intermediate v2 save remains unchanged before the player acts on a new offer',()=>{
  const m=new Machine({seed:2256});
  aimed(m,240);
  delete m.s.build.redrawn;
  const raw=JSON.stringify(m.s);
  const loaded=new Machine({state:JSON.parse(raw)});
  assert.equal(JSON.stringify(loaded.s),raw);
  assert.ok(F.canRedraw(loaded.s));
  assert.ok(F.redraw(loaded));
  assert.equal(F.canRedraw(loaded.s),false);
  checkpoint(loaded);
});

test('one seal trades for three fresh offers exactly once and persists without a reel',()=>{
  const m=new Machine({seed:711}),s=m.s,b=s.build;
  const old=b.offer.slice(),rng=s.drawSeed;
  assert.equal(F.redraw(m),false);
  aimed(m,240);
  assert.equal(F.redraw(m),true);
  assert.equal(b.marks,0);
  assert.equal(b.offer.filter(k=>old.includes(k)).length,0);
  assert.equal(s.drawSeed,rng);
  aimed(m,720);
  assert.equal(F.redraw(m),false);
  checkpoint(m,120);
  assert.equal(m.choose(b.offer[1]),true);
  assert.equal(b.redrawn,false);
});
test('aim is free with no cards, full drive requires explicit activation, reforge never starves an offer',()=>{
  const m=new Machine({seed:932}),s=m.s,b=s.build;
  for(let n=0;n<90;n++) {m.drive();m.tick();}
  assert.equal(s.aim,240);
  assert.equal(s.stats.shots,0);
  m.drive(true);
  assert.equal(s.stats.shots,1);
  for(let seed=1;seed<149;seed++) {
    const q=new Machine({seed}),v=q.s.build;
    for(let rank=0;rank<6;rank++) {
      v.xp=F.ranks[rank];
      v.marks=1;
      assert.ok(F.redraw(q));
      assert.equal(v.offer.length,3);
      assert.ok(q.choose(v.offer[(rank+seed)%3]));
      assert.ok(F.valid(v));
    }
  }
});

test('two launch lanes, retracting divider, order-dependent rewards and one finite window',()=>{
  for(const rise of [DESKTOP_RISE,1.2,2.63,2.94]) for(const level of [0,2,3]) {
    const m=new Machine({level,seed:983}),s=m.s,b=s.build;
    s.rise=rise;
    const spring=boards[level].pegs.find(p=>p.spring);
    assert.ok(position(spring,s));
    aimed(m,240);
    assert.equal(b.marks,1);
    aimed(m,720);
    assert.equal(b.marks,3);
    assert.equal(position(spring,s),null);
    checkpoint(m,10);
    assert.equal(m.hit('spin',0,{born:b.openedAt-1}),false);
    aimed(m,480);
    assert.equal(s.stats.spins,1);
    assert.equal(b.cycles,1);
    assert.equal(b.marks,0);
    assert.ok(position(spring,s));
    assert.ok(s.gate>0);
    assert.equal(m.hit('moon',0,{origin:240}),false);
    aimed(m,480);
    assert.equal(s.queue,0);
    assert.equal(s.stats.spins,1);
    balance(s);
  }
  const m=new Machine({seed:983}),b=m.s.build;
  aimed(m,720);aimed(m,240);
  const c=aimed(m,480);
  assert.equal(c.kind,'thunder');
  assert.equal(m.s.stats.spins,1);
  const late=new Machine({seed:983});
  aimed(late,240);aimed(late,720);
  simulate(late,F.timeLeft(late.s));
  assert.equal(late.s.build.marks,0);
  aimed(late,480);
  assert.equal(late.s.stats.spins,0);
});
test('repeat openers move the real pin, reward a hit and restore mid-swing or while docking',()=>{
  for(const rise of [DESKTOP_RISE,1.2,2.63,2.94]) for(const level of [0,2,3]) {
    const m=new Machine({level,seed:983}),s=m.s,b=s.build;
    s.rise=rise;
    deck(m,[0]);
    const pin=boards[level].pegs.find(p=>p.kind==='spin');
    aimed(m,240);aimed(m,720);
    assert.ok(!swinging(b));
    assert.equal(b.open-b.openedAt,480);
    aimed(m,480);
    assert.equal(b.lastSeal,1);
    simulate(m,b.cooldown-s.t+5);
    aimed(m,240);aimed(m,720);
    assert.ok(swinging(b));
    assert.equal(b.open-b.openedAt,240);
    const predicted=luckX(s,23),pressure=b.pressure;
    assert.equal(position(pin,s).x,luckX(s));
    assert.ok(Math.abs(position(pin,s).vx)>0);
    const copy=new Machine({state:snapshot(s)});
    simulate(copy,23);
    assert.equal(position(pin,copy.s).x,predicted);
    m.aim(predicted,0);
    assert.ok(m.fire());
    simulate(m,8);
    checkpoint(m,6);
    for(let i=0;i<42 && !b.glide;i++) m.tick();
    assert.ok(b.glide);
    assert.ok(b.pressure-pressure>=21);
    assert.equal(s.stats.spins,2);
    assert.equal(position(pin,s).x,480+b.glide.offset);
    checkpoint(m,22);
    assert.equal(position(pin,s).x,480);
    simulate(m,b.cooldown-s.t+5);
    aimed(m,720);aimed(m,240);
    assert.ok(!swinging(b));
    assert.equal(b.open-b.openedAt,480);
    assert.equal(position(pin,s).x,480);
    balance(s);
  }
});
test('only the first paid shot counts on a moving gate, even after reload',()=>{
  const m=new Machine({seed:621}),s=m.s,b=s.build;
  b.lastSeal=1;
  aimed(m,240);aimed(m,720);
  assert.ok(swinging(b));
  m.aim(65,-3);
  assert.ok(m.fire());
  const first=s.air.at(-1).id;
  assert.equal(b.solo,first);
  checkpoint(m,SHOT_INTERVAL);
  m.aim(luckX(s,23),0);
  assert.ok(m.fire());
  assert.equal(b.solo,first);
  assert.equal(m.hit('spin',0,s.air.at(-1)),false);
  for(let i=0;i<260&&b.solo;i++) m.tick();
  assert.ok(!b.solo&&!b.open&&!b.marks);
  assert.equal(b.cooldown-s.t,120);
  assert.equal(s.stats.spins,0);
  checkpoint(m,140);
  balance(s);
});
test('fixed aim never queues spins, overheat and moving stamp respond to player input',()=>{
  for(const rise of [DESKTOP_RISE,2.63]) for(const [x,angle] of [[90,20],[240,0],[435,3],[480,0],[720,0],[900,-30]]) {
    const m=new Machine({seed:865}),s=m.s;
    s.rise=rise;
    m.aim(x,angle);
    for(let j=0;j<25;j++) {
      assert.ok(m.fire());
      simulate(m,SHOT_INTERVAL);
    }
    assert.equal(s.stats.spins,0);
    assert.ok(F.overheated(s));
    m.aim(x+100>910?x-100:x+100);
    assert.ok(!F.overheated(s));
    const wheel=boards[0].pegs.find(p=>p.kind==='forge');
    m.bump(1);
    simulate(m,16);
    assert.equal(position(wheel,s).x,313);
    assert.ok(position(wheel,s).slap);
    checkpoint(m,40);
  }
});
test('unpicked, picked and exhausted offers survive restore, with no effect on reel RNG',()=>{
  const m=new Machine({seed:678}),s=m.s,b=s.build,r=s.drawSeed;
  assert.equal(b.offer.length,3);
  assert.equal(m.choose('absent'),false);
  checkpoint(m,65);
  const card=b.offer[0];
  assert.equal(m.choose(card),true);
  assert.equal(m.choose(b.offer[0]),false);
  assert.equal(m.choose(card),false);
  checkpoint(m,80);
  deck(m,[0,1,0,1,1]);
  assert.ok(F.canBlast(b));
  assert.equal(b.offer.length,0);
  assert.equal(new Set(b.cards).size,6);
  assert.equal(s.drawSeed,r);
  assert.equal(F.valid({...b,cards:['unknown']}),false);
  assert.equal(F.valid({...b,offer:[card]}),false);
  assert.equal(F.valid({...b,wheel:['gold','bad']}),false);
  checkpoint(m);
});
test('special coins change the physical pile or return, and side exits never award them',()=>{
  for(const kind of ['thunder','magnet','seal']) {
    const m=empty({bank:INITIAL}),s=m.s;
    const existing=m.coin('gold',540);
    existing.z=100;s.bed.push(existing);
    const item=m.release(kind,450);
    s.air.pop();
    m.land(item);
    if(kind==='thunder') assert.ok(existing.vz>0);
    if(kind==='magnet') assert.ok(existing.vx<0);
    if(kind==='seal') assert.ok(s.gate>0);
    assert.equal(s.earned,0);
    checkpoint(m,30);
  }
  const m=empty({bank:INITIAL}),s=m.s;
  for(const k of Object.keys(F.coins)) drop(m,k,-2);
  simulate(m,24);
  assert.equal(s.earned,0);
  assert.equal(s.double,0);
  drop(m,'gold');simulate(m,24);
  drop(m,'link');simulate(m,24);
  assert.equal(s.earned,3);
  drop(m,'ten');drop(m,'lead');simulate(m,24);
  assert.equal(s.earned,13);
  drop(m,'double');simulate(m,24);
  drop(m,'ten');simulate(m,24);
  assert.equal(s.earned,34);
  balance(s);
  for(const level of [0,4]) {
    const mint=empty({bank:INITIAL,level});
    deck(mint,[2,2,2]);
    for(let n=0;n<(level?12:60);n++) {
      assert.notEqual(mint.s.build.next,'ten');
      drop(mint,'magnet');
      simulate(mint,24);
    }
    assert.equal(mint.s.build.next,'ten');
    mint.fire();
    assert.equal(mint.s.air.at(-1).kind,'ten');
  }
});
test('special rules interact with real pins, split is single-use and never pays from midair',()=>{
  const m=empty({bank:INITIAL});
  const touch=(coin,id)=>{m.contact(coin,id);coin.touched.push(id);};
  for(const k of ['twin','lead']) {
    m.s.build.next=k;
    m.fire();
    const c=m.s.air.at(-1);
    touch(c,1);touch(c,2);
    assert.equal(c.kind,k);
    const n=m.s.air.length;
    touch(c,3);touch(c,4);
    if(k==='lead') assert.equal(c.kind,'gold');
    else {
      assert.equal(m.s.air.length,n+1);
      assert.equal(m.s.air.at(-1).paid,false);
    }
    assert.equal(m.s.earned,0);
    m.s.t+=20;
  }
  checkpoint(m,320);
});
test('one explosion progresses across a save and the last shot waits for its full wave',()=>{
  const m=new Machine({seed:9841}),s=m.s,b=s.build;
  assert.equal(m.blast(),false);
  deck(m,[0,0,0]);
  b.pressure=F.LIMIT;
  assert.ok(m.blast());
  assert.equal(m.blast(),false);
  checkpoint(m,27);
  assert.equal(b.wave.age,27);
  checkpoint(m,2);
  assert.equal(b.blasts,1);
  assert.equal([...s.bed,...s.drops].filter(c=>c.kind==='ten').length,1);
  checkpoint(m,165);
  assert.equal(b.wave,null);
  assert.ok(s.earned>10);
  const last=empty({bank:0});
  deck(last,[0,0]);
  last.s.build.pressure=F.LIMIT;
  last.s.phase=.49;
  assert.ok(last.blast());
  simulate(last,101);
  assert.equal(last.s.status,'play');
  simulate(last,245);
  assert.equal(last.s.status,'over');
});
test('unforced automatic drive uses real coins, powers real reels and can be stopped',()=>{
  for(const rise of [DESKTOP_RISE,2.63]) {
    const m=new Machine({seed:183}),s=m.s,b=s.build;
    s.rise=rise;
    m.drive();
    assert.equal(s.stats.shots,0);
    deck(m);
    for(let n=0;n<60*60;n++) {m.drive(true);m.tick();}
    assert.ok(s.stats.shots>80 && s.stats.bumps>0);
    assert.ok(b.cycles>=6 && s.stats.spins===b.cycles);
    assert.ok(b.blasts>=1);
    assert.ok(b.stamped>0);
    const hits=s.stats.shots;
    checkpoint(m,200);
    assert.equal(s.stats.shots,hits);
    balance(s);
  }
});

const A=require('../src/fate.js'), J=require('../src/journey.js');
const {interval}=require('../src/machine.js');
const {boardFor}=require('../src/board.js');
function give(m,...ids) {
  const f=m.s.fate;
  f.hand=ids;f.deck=[];f.held=0;
}

test('hand cap, reserve, first draw, risk and deterministic turnover do not spin the reels',()=>{
  const m=new Machine({seed:745}),s=m.s,f=s.fate;
  const seed=s.drawSeed;
  assert.equal(A.cards.length,22);
  assert.deepEqual(f.hand,[]);
  f.pool=A.cards.map((_,i)=>i);
  const seen=new Set(f.hand);
  A.deal(f,100);
  assert.equal(f.hand.length,5);
  assert.equal(f.held,2);
  for(let i=0;i<30;i++) {
    assert.ok(m.useCard(f.hand[0],true));
    if(f.hand.length<5) A.deal(f,1);
    assert.equal(f.hand.length,new Set(f.hand).size);
    assert.equal(f.hand.length,5);
    f.hand.forEach(id=>seen.add(id));
    assert.ok(validState(s));
  }
  assert.equal(seen.size,22);
  assert.equal(s.drawSeed,seed);
  assert.equal(s.build.cards.length,0);
  assert.equal(m.useCard(22),false);
  assert.equal(s.earned,0);
  checkpoint(m,5);
});
test('all 22 arcana play, serialize immediately, and resolve from a snapshot',()=>{
  for(let id=0;id<A.cards.length;id++) {
    const m=new Machine({seed:4399}),s=m.s,f=s.fate;
    give(m,id,id===8?5:8);
    s.power=120; f.lost=9;
    if(!s.bed.some(c=>c.kind==='lead')) s.bed[2].kind='lead';
    const bank=s.bank;
    assert.ok(m.useCard(id),'card '+id);
    assert.equal(f.used,1);
    assert.equal(s.bank,bank);
    assert.deepEqual(readFile(fileData(s)),snapshot(s));
    checkpoint(m,64);
  }
  const m=empty();
  give(m,13,1,12,6,20);
  const old=snapshot(m.s);
  for(const id of m.s.fate.hand) assert.equal(m.useCard(id),false);
  assert.deepEqual(m.s,old);
});
test('sacrifice removes only metal, rain coexists with a jackpot and settles before game over',()=>{
  const m=new Machine({seed:4399}),s=m.s;
  give(m,12);
  const pile=s.bed.filter(c=>!c.item),items=s.bed.filter(c=>c.item);
  m.award('rain');
  assert.ok(m.useCard(12));
  assert.equal(s.fate.rain[0].left,Math.floor(pile.length/2)+12);
  assert.equal(s.bed.length,Math.ceil(pile.length/2)+items.length);
  assert.ok(items.every(c=>s.bed.includes(c)));
  assert.equal(s.rain.count,5);
  assert.equal(s.earned,0);
  s.bank=0;s.stats.shots=INITIAL;
  simulate(m,92);
  assert.equal(s.status,'play');
  assert.equal(s.rain,null);
  assert.ok(s.fate.rain.length);
  checkpoint(m,430);
  assert.equal(s.fate.rain.length,0);
});
test('tower becomes twelve collidable coins once, only front treasure triggers an effect',()=>{
  const m=empty({bank:INITIAL}),s=m.s;
  give(m,16,8);
  m.aim(335);
  m.useCard(16);
  assert.equal(s.bed[0].item,'tower');
  m.useCard(8);
  assert.equal(s.fate.towers,1);
  assert.equal(s.bed.length,12);
  assert.equal(s.bed.filter(c=>c.kind==='five').length,1);
  assert.equal(s.earned,0);
  checkpoint(m,30);
  for(const item of ['bell','key','mallet','hourglass']) for(const exit of [-2,1]) {
    const board=empty({bank:INITIAL}),t=board.s;
    give(board,18);
    const c=drop(board,'gold',exit);c.item=item;
    simulate(board,22);
    assert.equal(t.fate.items,0);
    checkpoint(board,1);
    assert.equal(t.fate.items,Number(exit===1));
    assert.equal(t.earned,0);
    if(exit===1) {
      if(item==='key') assert.ok(t.gate);
      if(item==='bell') assert.equal(t.fate.hand.length,2);
      if(item==='mallet') assert.ok(t.power);
      if(item==='hourglass') assert.ok(t.double);
    } else {
      assert.equal(t.power+t.double+t.gate,0);assert.equal(t.fate.hand.length,1);
    }
  }
});
test('manual feed accelerates in stages, heat punishes stationary play until three upgrades',()=>{
  const m=new Machine({seed:44}),s=m.s;
  assert.equal(interval(s),11);
  for(let i=0;i<6;i++){m.fire();simulate(m,11);}
  const before=s.build.xp;
  assert.ok(m.fire());
  assert.equal(s.air.at(-1).kind,'lead');
  assert.ok(s.air.at(-1).overheated);
  assert.equal(s.build.xp,before);
  m.aim(245);
  assert.ok(!F.overheated(s));
  deck(m,[1,1,1]);
  assert.equal(interval(s),8);
  give(m,7,15);
  m.useCard(7);
  assert.equal(interval(s),6);
  m.useCard(15);
  simulate(m,11);
  for(let j=0;j<8;j++) {
    assert.ok(m.fire());const c=s.air.at(-1);
    assert.equal(c.kind,'lead');
    assert.ok(c.cursed);
    assert.ok(!m.hit('forge',1,c,{x:720}));
    simulate(m,6);
  }
  assert.ok(!s.fate.debt&&!F.overheated(s));
  checkpoint(m,100);
});
test('cam coordinates and retraction are shared by live and restored boards',()=>{
  const m=new Machine({level:4,seed:33}),s=m.s;
  const peg=boardFor(s).pegs.find(p=>p.cam);
  const x=position(peg,s).x;
  simulate(m,40);
  assert.notEqual(position(peg,s).x,x);
  const first=position(peg,s).x;
  m.hit('moon',2,{origin:240});
  assert.notEqual(first,position(peg,s).x);
  give(m,2);m.useCard(2);
  assert.equal(position(peg,s),null);
  checkpoint(m,480);
  assert.ok(position(peg,s));
});
test('pilgrimage allows continued play beyond 46 shots and requires the objective, with last payment counted',()=>{
  const m=new Machine({level:4,seed:702}),s=m.s;
  s.stats.shots=46;s.bank-=46;
  assert.ok(m.fire());
  assert.equal(readFile(fileData(s)).stats.shots,47);
  assert.equal(s.run.done,0);
  m.credit(100,0,null);
  assert.equal(s.status,'play');
  const n=new Machine({level:4,seed:818}),t=n.s;
  aimed(n,240);aimed(n,720);aimed(n,480);
  assert.equal(t.run.done,1);
  assert.equal(t.stats.spins,1);
  t.bed=[];t.air=[];t.roll=null;
  t.stats.shots=INITIAL;t.bank=0;
  t.stats.extra=t.stats.ordinary=t.earned=0;
  n.credit(J.target(t.run)-1,0,null);
  t.stats.shots+=t.bank;t.bank=0;
  drop(n);
  assert.ok(!n.fire());
  simulate(n,22);
  assert.equal(t.status,'play');
  simulate(n,1);
  assert.equal(t.status,'clearing');
  simulate(n,500);
  assert.equal(t.status,'route');
  assert.equal(t.run.choices.length,2);
  assert.ok(!n.fire()&&!n.useCard(8)&&!n.bump(1));
  const frozen=snapshot(t);
  simulate(n,20);assert.deepEqual(t,frozen);
  const other=new Machine({state:readFile(fileData(t))});
  assert.deepEqual(other.s,frozen);
  assert.ok(n.advance(1)&&other.advance(1));
  assert.ok(!n.advance(1));
  assert.deepEqual(other.s,t);
  assert.equal(t.run.floor,2);
  assert.equal(J.score(t),0);
  assert.equal(t.stats.spins,1);
  checkpoint(n,85);
});
test('endless route choices persist, change the board, cycle bosses, and survive 50 transitions',()=>{
  const m=new Machine({level:J.LEVEL,seed:80}),s=m.s;
  m.choose(s.build.offer[1]);
  const bosses=new Set(),layouts=new Set();
  for(let i=1;i<=50;i++) {
    const r=s.run;
    assert.equal(r.floor,i);
    assert.equal(J.boss(r),i%4===0);
    assert.ok(s.build.cards.length===1);
    layouts.add(r.layout);
    if(J.boss(r)) bosses.add(r.room);
    const before=boardFor(s);
    r.done=J.need(r);r.skill=J.challenge(r);
    m.credit(J.target(r),0,null);
    // A late chain can refill the upper shelf and require another stroke.
    for(let t=0;s.status!=='route'&&t<1200;t++) m.tick();
    assert.equal(s.status,'route');
    assert.equal(s.run.choices.length,2);
    assert.notEqual(r.choices[0].layout,r.choices[1].layout);
    assert.notEqual(r.choices[0].gift,r.choices[1].gift);
    if((i+1)%4) assert.notEqual(r.choices[0].room,r.choices[1].room);
    assert.deepEqual(readFile(fileData(s)),snapshot(s));
    assert.ok(m.advance(i%2));
    assert.notEqual(boardFor(s),before);
    balance(s);
  }
  assert.equal(layouts.size,6);
  assert.equal(bosses.size,6);
});
test('old v2 file acquires hand without changing the old board, new malformed snapshots rejected',()=>{
  const m=new Machine({seed:871}),s=m.s;
  const legacy=JSON.parse(fileData(s));
  delete legacy.run.fate;
  for(const c of legacy.run.bed) if(c.item){delete c.item;c.mass=1;c.r=20;}
  const t=readFile(JSON.stringify(legacy));
  assert.deepEqual(t.bed,legacy.run.bed);
  assert.equal(t.fate.hand.length,0);
  const start=new Machine({level:4,seed:25});
  for(const bad of [x=>x.fate.hand.push(1,1,1),x=>x.fate.hand[0]=500,x=>x.fate.held=3,
      x=>x.fate.rain=[{left:99999,kind:'heavy',next:0}],x=>delete x.fate,x=>delete x.run,
      x=>x.run.layout=999,x=>x.run.floor=-1,x=>x.status='route',x=>x.bed[0].item='other']) {
    const file=JSON.parse(fileData(start.s));bad(file.run);
    assert.throws(()=>readFile(JSON.stringify(file)));
  }
});

test('guardian loot has six real effects, three sockets and a deterministic replacement',()=>{
  const m=new Machine({level:4,seed:572}),s=m.s,r=s.run;
  r.charms=['fox','mirror','drum'];
  give(m,8,18,2);
  m.useCard(2);
  assert.equal(s.gate,180);
  m.useCard(8);
  assert.equal(s.air.filter(c=>c.kind==='festival').length,3);
  for(let n=0;n<12;n++) {assert.ok(m.fire()); simulate(m,n<11?11:0);}
  assert.ok(s.air.some(c=>!c.paid&&c.kind==='thunder'));
  assert.ok(s.air.find(c=>c.id===s.lastPaid).paid);
  r.charms=['hammer','wing','claw'];s.fate.pool=[7,14,2];
  const count=s.fate.hand.length;
  J.invoke(m,'spin');
  assert.equal(s.fate.hand.length,count+1);
  const bell=drop(m);bell.item='bell';bell.fall=22;
  m.collect();
  assert.equal(s.air.filter(c=>c.kind==='five').length,2);
  A.drop(m,'tower',480);
  const towers=s.fate.towers;
  assert.ok(m.bump(1));
  assert.ok(s.fate.towers>towers);
  r.floor=16;r.room=6;r.done=J.need(r);r.skill=J.challenge(r);
  m.credit(J.target(r),0,null);
  simulate(m,900);
  assert.equal(s.status,'route');
  const charms=r.choices.map(c=>c.charm);
  assert.equal(new Set(charms).size,2);
  assert.ok(charms.every(id=>Object.hasOwn(J.charms,id)&&!r.charms.includes(id)));
  const copy=new Machine({state:readFile(fileData(s))});
  assert.ok(copy.advance(0));
  assert.deepEqual(copy.s.run.charms,['wing','claw',charms[0]]);
  checkpoint(copy);
});

test('the two seal orders cannot substitute for each other on the pilgrimage',()=>{
  for(const room of [2,3]) {
    const m=new Machine({level:4,seed:43}),s=m.s;
    s.run.room=room;
    const first=room===2?240:720;
    aimed(m,W-first);aimed(m,first);aimed(m,480);
    assert.equal(s.stats.spins,1);
    assert.equal(s.run.done,0);
    simulate(m,550);
    aimed(m,first);aimed(m,W-first);aimed(m,480);
    assert.equal(s.stats.spins,2);
    assert.equal(s.run.done,1);
  }
});

test('six-second chains scale by installed school, expire and survive file transfer',()=>{
  for(const rank of [0,1,3]) {
    const m=new Machine({seed:3309}),s=m.s;
    s.build.xp=1500;
    for(let i=0;i<rank;i++) assert.ok(m.choose(s.build.offer.find(id=>F.cards[id][0]===0)));
    give(m,16,8);
    assert.ok(m.useCard(16));
    assert.deepEqual(readFile(fileData(s)),snapshot(s));
    assert.equal(A.link(s,8),0);
    assert.ok(m.useCard(8));
    assert.equal(s.air.filter(c=>c.kind==='thunder').length,1+rank);
    assert.equal(A.link(s,8),-1);
  }
  const m=new Machine({seed:3309}),s=m.s;
  give(m,2,4);
  m.useCard(2);
  simulate(m,360);
  assert.equal(A.link(s,4),-1);
  give(m,2,4);
  m.useCard(2);m.useCard(4);
  assert.equal(s.fate.purify,12);
  give(m,3,11);
  m.useCard(3);
  const before=s.bed.filter(c=>c.kind==='five').length;
  m.useCard(11);
  assert.equal(s.bed.filter(c=>c.kind==='five').length,before+1);
});

test('precision strike requires the indicated side and advancing stroke',()=>{
  function vz(phase,side) {
    const m=new Machine({seed:3309}),s=m.s;
    const c=s.bed.find(c=>!c.item&&c.x>80&&c.x<400);
    m.aim(c.x);s.phase=phase;
    assert.ok(m.bump(side));
    return c.vz;
  }
  assert.equal(Math.round(vz(.4,1)-vz(.6,1)),345);
  assert.equal(vz(.4,-1),vz(.6,-1));
});

test('legacy route keeps its quota and the previewed partner is actually dealt',()=>{
  const m=new Machine({seed:3309,level:4}),s=m.s,r=s.run;
  delete r.revision;
  assert.equal(J.target(r),40);
  give(m,16);
  r.done=1;m.credit(40,0,null);
  simulate(m,900);
  assert.equal(s.status,'route');
  assert.deepEqual(readFile(fileData(s)),snapshot(s));
  s.fate.pool=A.cards.map((_,i)=>i);
  const n=J.preview(r,0),card=J.rewardCard(s.fate,n);
  assert.ok(m.advance(0));
  assert.equal(s.fate.hand[1],card);
  assert.equal(J.target(r),104);
  assert.ok(validState(s));
});

test('elite gate accepts a link and a timed strike, but not raw earnings or a discard',()=>{
  const m=new Machine({level:4,seed:3309}),s=m.s,r=s.run;
  r.floor=5;r.elite=true;J.capture(s);r.done=J.need(r);
  m.credit(J.target(r),0,null);
  assert.equal(s.status,'play');
  give(m,2,4,7);
  m.useCard(2);m.useCard(4,true);
  assert.equal(J.remaining(r),2);
  m.useCard(7);
  assert.equal(J.remaining(r),1);
  assert.deepEqual(readFile(fileData(s)),snapshot(s));
  s.phase=.4;m.aim(240);assert.ok(m.bump(1));
  assert.equal(s.status,'clearing');
});

test('old runs resume without a free upper pile and transfers validate',()=>{
  const m=new Machine({seed:653});
  const old=snapshot(m.s);
  delete old.upper;
  delete old.transfer;
  const resume=new Machine({state:readFile(fileData(old))});
  assert.deepEqual(resume.s.upper,[]);
  assert.deepEqual(resume.s.bed,old.bed);
  m.s.transfer.push({...m.s.upper.pop(),flight:10});
  assert.equal(validState(m.s),false);
});

test('a final shelf arrival waits for retraction and a subsequent push',()=>{
  const m=empty({bank:0}),s=m.s;
  s.phase=.4;
  m.receive(Object.assign(m.coin('gold',480),{vy:200}));
  simulate(m,65);
  assert.equal(s.status,'play');
  assert.ok(s.awaitScrape);
  checkpoint(m,180);
  assert.equal(s.status,'over');
});

test('both wheels share the endless pump cooldown, pilgrimage keeps both draws',()=>{
  for(const level of [0,4]){
    const m=new Machine({level,seed:12}),s=m.s;
    s.build.cards=['pump'];
    s.fate.pool=[2,3,4];
    const stamp=x=>F.hit(m,'forge',0,m.coin('gold',x),{x});
    stamp(200);
    stamp(700);
    assert.equal(s.fate.hand.length,level?2:1);
    s.t+=720;
    stamp(200);
    assert.equal(s.fate.hand.length,level?3:2);
  }
});

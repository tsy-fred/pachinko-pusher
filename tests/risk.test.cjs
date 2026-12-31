'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Machine, INITIAL } = require('../src/machine.js');
const { boards, levels, W, END, stageGoal } = require('../src/board.js');
const F = require('../src/forge.js');
const J = require('../src/journey.js');
const O = require('../src/overtime.js');
const E = require('../src/expedition.js');
const { Save, KEY, validState, fileData, readFile } = require('../src/storage.js');

function empty({bank=100,level=0,seed=4242}={}) {
  const m=new Machine({level,seed});
  Object.assign(m.s,{bed:[],upper:[],transfer:[],air:[],drops:[],bank,earned:0});
  m.s.stats.shots=INITIAL-bank;
  return m;
}
function settle(m) {
  for(let i=0;i<20000&&m.s.status==='clearing';i++) m.settleWin();
}
function storage() {
  const map=new Map();
  return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
function reachedStage(level=1) {
  const m=empty({level});
  const goal=stageGoal(m.s);
  m.credit(goal,goal,null);
  assert.equal(m.s.status,'clearing');
  return m;
}
function reachedJourney(level=J.LEVEL) {
  const m=new Machine({level,seed:881});
  const s=m.s;
  s.run.done=J.need(s.run);
  m.credit(J.target(s.run),J.target(s.run),null);
  assert.equal(s.status,'clearing');
  return m;
}

test('overtime offer is explicit, keeps base rewards and blocks entry without a coin',()=>{
  const m=reachedStage(1),s=m.s,goal=stageGoal(s);
  const offer=O.offer(s);
  assert.deepEqual(offer,{seconds:12,bonus:60,base:goal,target:goal+60,remaining:60,kind:'stage'});
  assert.equal(O.bonus(s),60);
  const bank=s.bank;
  s.bank=0;
  assert.equal(O.enter(m),false);
  assert.equal(s.status,'clearing');
  assert.equal(s.overtime,undefined);
  s.bank=bank;
  assert.equal(O.enter(m),true);
  assert.equal(s.status,'play');
  assert.equal(s.overtime.active,true);
  assert.equal(s.overtime.until,s.t+12*60);
  assert.equal(s.overtime.used,true);
  assert.equal(O.offer(s),null);
  assert.equal(validState(s),true);
});

test('overtime timeout loses only the bonus and cannot be replayed for extra payout',()=>{
  const m=reachedStage(2),s=m.s,goal=stageGoal(s);
  assert.equal(O.enter(m),true);
  const before=s.earned,bank=s.bank,o=s.overtime;
  s.t=o.until-1;
  m.tick();
  assert.equal(s.overtime.active,false);
  assert.equal(s.overtime.result,'timeout');
  assert.equal(s.overtime.awarded,undefined);
  assert.equal(s.status,'clearing');
  assert.equal(s.earned,before);
  assert.equal(s.bank,bank);
  settle(m);
  assert.equal(s.status,'clear');
  assert.equal(s.earned,goal);
  const earned=s.earned,floor=s.t;
  assert.equal(O.offer(s),null);
  assert.equal(O.enter(m),false);
  assert.equal(m.fire(),false);
  for(let i=0;i<120;i++) m.tick();
  assert.equal(s.earned,earned);
  assert.ok(s.t>=floor);
  assert.equal(O.valid(s),true);
});

test('overtime success at the final tick pays once, preserves base and survives reload',()=>{
  const m=reachedStage(1),s=m.s,goal=stageGoal(s);
  assert.equal(O.enter(m),true);
  const o=s.overtime,remaining=o.target-O.current(s);
  m.credit(remaining,0,null);
  s.t=o.until-1;
  m.tick();
  assert.equal(s.overtime.active,false);
  assert.equal(s.overtime.result,'success');
  assert.equal(s.overtime.awarded,60);
  assert.equal(s.status,'clearing');
  assert.equal(s.earned,goal+remaining+60);
  assert.equal(validState(s),true);
  const store=storage(),save=new Save(()=>store);
  save.use(s);
  assert.equal(save.write(),true);
  const reload=new Save(()=>store);
  assert.deepEqual(reload.latest.overtime,s.overtime);
  assert.equal(validState(reload.latest),true);
  assert.equal(new Machine({state:reload.latest}).s.overtime.awarded,60);
  settle(m);
  assert.equal(s.status,'clear');
  const total=s.earned;
  assert.equal(total,goal+120);
  const earned=s.earned;
  assert.equal(O.offer(s),null);
  assert.equal(O.enter(m),false);
  for(let i=0;i<120;i++) m.tick();
  assert.equal(s.earned,earned);
});

test('journey overtime uses floor target, keeps route progression and records the result',()=>{
  const m=reachedJourney(),s=m.s,base=J.target(s.run),bonus=Math.max(60,Math.round(base*.25/10)*10);
  const offer=O.offer(s);
  assert.equal(offer.bonus,bonus);
  assert.equal(offer.base,base);
  assert.equal(offer.target,base+bonus);
  assert.equal(offer.kind,'journey');
  assert.equal(O.enter(m),true);
  const o=s.overtime,remaining=o.target-J.score(s);
  m.credit(remaining,0,null);
  assert.equal(J.score(s),base+bonus);
  assert.equal(s.status,'play');
  m.tick();
  assert.equal(s.overtime.result,'success');
  assert.equal(J.score(s),base+2*bonus);
  assert.equal(s.status,'clearing');
  assert.equal(validState(s),true);
  settle(m);
  assert.equal(s.status,'route');
  assert.equal(s.run.choices.length,2);
  assert.equal(O.offer(s),null);
  assert.equal(O.enter(m),false);
  assert.equal(s.overtime.bonus,bonus);
});

test('overtime state is rejected when malformed and old saves remain valid',()=>{
  const m=reachedStage(1),s=m.s;
  assert.equal(O.enter(m),true);
  assert.equal(validState(s),true);
  for(const bad of [
    {...s,overtime:{...s.overtime,target:s.overtime.target+1}},
    {...s,overtime:{...s.overtime,used:false}},
    {...s,overtime:{...s.overtime,active:false}},
    {...s,overtime:{...s.overtime,until:0}},
    {...s,overtime:{...s.overtime,seconds:0}},
    {...s,overtime:{...s.overtime,bonus:-1}}
  ]) assert.equal(validState(bad),false);
  const legacy=JSON.parse(JSON.stringify(s));
  delete legacy.overtime;
  assert.equal(validState(legacy),true);
  assert.equal(O.active(legacy),false);
  assert.equal(O.enter(new Machine({state:legacy})),false);
});

test('precision streak needs three distinct hits, caps extension and expires without blocking ordinary input',()=>{
  const m=empty({level:0});
  const s=m.s;
  s.aim=200;s.heat=[];s.lastBump=-100;s.phase=.40;
  assert.equal(m.bump(1),true);
  assert.equal(F.rengeki(s).count,1);
  s.t+=20;s.heat=[];s.lastBump=-100;s.phase=.10;
  assert.equal(m.bump(1),true);
  assert.equal(F.rengeki(s).count,1);
  assert.equal(F.rengekiMultiplier(s),1);
  s.t+=20;s.heat=[];s.lastBump=-100;s.phase=.40;
  assert.equal(m.bump(1),true);
  assert.equal(F.rengeki(s).count,2);
  s.t+=20;s.heat=[];s.lastBump=-100;s.phase=.40;
  assert.equal(m.bump(1),true);
  const ren=F.rengeki(s);
  assert.equal(ren.count,3);
  assert.equal(ren.burst,360);
  assert.equal(F.rengekiMultiplier(s),1.5);
  for(let i=0;i<30;i++) {
    s.t+=10;s.heat=[];s.lastBump=-100;s.phase=.40;
    assert.equal(m.bump(1),true);
  }
  const cap=F.rengeki(s);
  assert.ok(cap.burst<=600&&cap.burst>0);
  const capUntil=s.build.rengeki.burstUntil;
  assert.ok(capUntil<=s.t+600);
  s.t+=10;s.heat=[];s.lastBump=-100;s.phase=.10;
  assert.equal(m.bump(1),true);
  assert.equal(F.rengeki(s).count,cap.count);
  const until=s.build.rengeki.until;
  s.t=until+1;
  m.tick();
  assert.equal(F.rengeki(s).count,0);
  assert.equal(F.rengekiMultiplier(s),s.build.rengeki.burstUntil>s.t?1.5:1);
  s.t=s.build.rengeki.burstUntil+700;
  m.tick();
  assert.equal(F.rengeki(s).burst,0);
  assert.equal(F.rengekiMultiplier(s),1);
  assert.equal(validState(s),true);
});

test('precision burst raises collected value without changing base coin value and validates save data',()=>{
  const plain=empty({level:0});
  plain.s.drops.push(Object.assign(plain.coin('gold',220),{z:END,exit:1,fall:22}));
  plain.collect();
  assert.equal(plain.s.earned,1);
  const boosted=empty({level:0});
  for(let i=0;i<3;i++) F.precision(boosted,'strike');
  assert.equal(F.rengekiMultiplier(boosted.s),1.5);
  boosted.s.drops.push(Object.assign(boosted.coin('gold',220),{z:END,exit:1,fall:22}));
  boosted.collect();
  // x1.5 is exact across coins: the half-coin remainder is carried, so a
  // single gold coin pays 1 here and leaves 1 half-coin for the next pickup.
  assert.equal(boosted.s.earned,1);
  assert.equal(boosted.s.build.rengeki.carry,1);
  boosted.s.drops.push(Object.assign(boosted.coin('five',220),{z:END,exit:1,fall:22}));
  boosted.collect();
  assert.equal(boosted.s.earned,1+8);
  assert.equal(boosted.s.build.rengeki.carry,0);
  assert.equal(validState(boosted.s),true);
  for(const bad of [
    {...boosted.s,build:{...boosted.s.build,rengeki:{count:-1,until:0,burstUntil:0,best:0}}},
    {...boosted.s,build:{...boosted.s.build,rengeki:{count:2,until:10,burstUntil:0,best:1}}},
    {...boosted.s,build:{...boosted.s.build,rengeki:{count:0,until:'10',burstUntil:0,best:0}}},
    {...boosted.s,build:{...boosted.s.build,rengeki:{count:0,until:0,burstUntil:0,best:0,carry:2}}},
    {...boosted.s,build:{...boosted.s.build,rengeki:{count:0,until:0,burstUntil:0,best:0,burstStart:-1}}}
  ]) assert.equal(validState(bad),false);
  const legacy=JSON.parse(JSON.stringify(boosted.s));
  delete legacy.build.rengeki;
  assert.equal(validState(legacy),true);
  assert.equal(F.rengekiMultiplier(legacy),1);
});

test('journey precision still advances challenge and cards cannot bypass the overtime guard',()=>{
  const m=reachedJourney(),s=m.s;
  assert.equal(O.enter(m),true);
  const done=s.run.done,skill=s.run.skill||0,score=J.score(s);
  m.credit(1,0,null);
  assert.equal(s.run.done,done);
  assert.equal(s.run.skill||0,skill);
  assert.equal(J.score(s),score+1);
  assert.equal(s.status,'play');
  // A card action during overtime cannot roll a second settlement.
  s.fate.hand=[0];
  m.useCard(0);
  assert.equal(s.status,'play');
  assert.equal(validState(s),true);
});


test('precision burst pays exact x1.5 over ten coins and resets the carried half coin when it ends',()=>{
  const m=empty({level:0}),s=m.s;
  for(let i=0;i<3;i++) F.precision(m,'strike');
  const ren=s.build.rengeki,start=ren.burstStart,until=ren.burstUntil;
  assert.ok(start>=0&&until===start+360);
  for(let i=0;i<10;i++) {
    s.drops.push(Object.assign(m.coin('gold',220),{z:END,exit:1,fall:22}));
    m.collect();
  }
  assert.equal(s.earned,15);
  assert.equal(ren.carry,0);
  assert.equal(validState(s),true);
  // The cap is ten seconds from the burst start, even with rapid hits.
  for(let t=start;t<start+600;t+=60) { s.t=t; F.precision(m,'strike'); }
  assert.equal(ren.burstUntil,start+600);
  const beforeLast=ren.count;
  s.t=start+599;F.precision(m,'strike');
  assert.equal(ren.count,beforeLast+1);
  assert.equal(ren.burstUntil,start+600);
  assert.equal(F.rengekiMultiplier(s),1.5);
  s.t=start+600;
  m.tick();
  assert.equal(F.rengeki(s).burst,0);
  assert.equal(F.rengeki(s).count,0);
  assert.equal(s.build.rengeki.carry,0);
  assert.equal(F.rengekiMultiplier(s),1);
  // A fresh burst needs three new precise hits; the old count cannot roll it.
  s.t=start+601;F.precision(m,'strike');
  assert.equal(F.rengeki(s).count,1);
  assert.equal(F.rengekiMultiplier(s),1);
  assert.equal(validState(s),true);
});

test('guardian timed room allows paid shots during overtime and still closes at overtime expiry',()=>{
  const m=new Machine({level:J.LEVEL,seed:881});
  const s=m.s;
  s.run.floor=20;s.run.room=10;s.run.elite=false;s.run.layout=0;
  s.run.startShot=s.stats.shots;s.run.startEarned=s.earned;
  const G=require('../src/guardian.js');
  G.enter(m);
  J.capture(s);
  s.run.done=J.need(s.run);
  s.t=s.run.guard.start+2699;
  assert.equal(G.timeLeft(s),1);
  s.nextShot=s.t;
  assert.equal(m.fire(),true);
  s.t=s.run.guard.start+2700;
  assert.equal(G.timeLeft(s),0);
  s.nextShot=s.t;
  assert.equal(m.fire(),false);
  m.credit(J.target(s.run),0,null);
  assert.equal(s.status,'clearing');
  assert.equal(O.enter(m),true);
  assert.equal(G.timeLeft(s),O.SECONDS*60);
  s.nextShot=s.t;
  assert.equal(m.fire(),true);
  assert.ok(G.timeLeft(s)>0);
  assert.equal(validState(s),true);
  const base=s.earned,bank=s.bank;
  s.t=s.overtime.until-1;
  m.tick();
  assert.equal(s.overtime.result,'timeout');
  assert.equal(s.overtime.gap,s.overtime.target-s.overtime.endScore);
  assert.equal(s.earned,base);
  assert.equal(s.bank,bank);
  assert.equal(G.timeLeft(s),0);
  assert.equal(s.status,'clearing');
  assert.equal(O.enter(m),false);
  assert.equal(validState(s),true);
});


test('journey retry checkpoint restores the current floor entry, not the first floor, and keeps earlier rewards',()=>{
  const m=new Machine({level:J.LEVEL,seed:777}),s=m.s;
  const r=s.run;
  r.done=J.need(r);m.credit(J.target(r),J.target(r),null);
  for(let i=0;i<20000&&s.status!=='route';i++)m.tick();
  assert.equal(s.status,'route');
  assert.equal(m.advance(0),true);
  assert.equal(r.floor,2);
  assert.equal(r.retry.floor,2);
  const bank=s.bank,earned=s.earned,done=r.done,shots=s.stats.shots;
  assert.equal(validState(s),true);
  m.credit(5,5,null);
  r.done=r.done+1;
  m.finish('over');
  assert.equal(s.status,'over');
  const snap=JSON.parse(JSON.stringify(r.retry.state));
  snap.run.retry=JSON.parse(JSON.stringify(r.retry));
  const restored=new Machine({level:J.LEVEL,state:snap}),n=restored.s;
  assert.equal(n.status,'play');
  assert.equal(n.run.floor,2);
  assert.equal(n.bank,bank);
  assert.equal(n.earned,earned);
  assert.equal(n.run.done,done);
  assert.equal(n.stats.shots,shots);
  assert.equal(n.run.retry.floor,2);
  assert.equal(validState(n),true);
  // A tampered snapshot cannot jump to another floor.
  const bad=JSON.parse(JSON.stringify(snap));
  bad.run.retry.state.run.floor=3;
  assert.equal(validState(bad),false);
  // Old saves without the checkpoint remain valid.
  const legacy=JSON.parse(JSON.stringify(n));
  delete legacy.run.retry;
  assert.equal(validState(legacy),true);
});

function thirdFloorOver(mode) {
  const m=new Machine({level:J.LEVEL,seed:881}),s=m.s;
  const win=()=>{ s.run.done=J.need(s.run); m.credit(J.target(s.run),0,null); };
  win();settle(m);assert.equal(m.advance(0),true);
  win();settle(m);assert.equal(m.advance(0),true);
  assert.equal(s.run.floor,3);
  win();
  assert.equal(s.status,'clearing');
  assert.equal(O.enter(m),true);
  const o=s.overtime;
  if(mode==='success') m.credit(o.target-O.current(s),0,null);
  s.t=o.until-1;m.tick();
  assert.equal(o.result,mode);
  settle(m);
  assert.equal(s.status,'route');
  return m;
}

function enteredVault(mode) {
  const m=thirdFloorOver(mode),s=m.s,o=s.overtime,bonus=o.bonus;
  const bonusBefore=o.awarded;
  assert.equal(E.visit(m,4,0),true);
  assert.equal(s.status,'vault');
  assert.equal(s.run.visit,4);
  assert.equal(o.result,mode);
  assert.equal(o.awarded,bonusBefore);
  assert.ok(J.score(s)>=o.endScore,(J.score(s),o.endScore));
  return {m,s,o,bonus};
}

test('journey overtime success finished in the vault saves, resumes and never pays twice',()=>{
  const {m,s,o,bonus}=enteredVault('success');
  const earned=s.earned;
  assert.equal(o.awarded,bonus);
  assert.equal(o.endScore,o.target);
  assert.ok(earned>=o.startEarned+o.bonus,(earned,o.startEarned,o.bonus));
  assert.equal(validState(s),true);
  const text=fileData(s);
  const copied=readFile(text);
  assert.deepEqual(copied,s);
  assert.equal(copied.status,'vault');
  assert.equal(copied.overtime.awarded,bonus);
  // The local save used to reject the vault with a finished overtime and
  // block every later write, so the floor vanished on the next reload.
  const st=storage();
  const save=new Save(()=>st);
  save.use(s);
  assert.equal(save.write(),true);
  const reopened=new Save(()=>st);
  assert.equal(reopened.ok,true);
  assert.equal(reopened.reason,'');
  assert.equal(reopened.latest.status,'vault');
  assert.equal(reopened.latest.overtime.result,'success');
  const resumed=new Machine({state:reopened.latest}),r=resumed.s;
  const record=JSON.stringify(r.overtime);
  for(let i=0;i<30;i++) resumed.tick();
  assert.equal(r.status,'vault');
  assert.equal(JSON.stringify(r.overtime),record);
  assert.ok(r.earned-earned<bonus,(r.earned,earned,bonus));
  // Saving again after resuming keeps both the floor and the exact record.
  const again=new Save(()=>st);
  again.use(r);
  assert.equal(again.write(),true);
  const last=new Save(()=>st);
  assert.equal(last.latest.status,'vault');
  assert.equal(last.latest.overtime.awarded,bonus);
  assert.equal(last.latest.earned,r.earned);
  // Another slot still saves while the vault record sits in storage.
  const other=new Machine({level:0,seed:909});
  const slot=new Save(()=>st);
  slot.use(other.s);
  assert.equal(slot.write(),true);
  const all=JSON.parse(st.getItem(KEY));
  assert.equal(validState(all.slots[J.LEVEL]),true);
  assert.equal(all.slots[J.LEVEL].status,'vault');
  assert.equal(new Save(()=>st).latest.level,0);
  // Finishing the vault returns to the route without another payout, and the
  // next floor clears the finished overtime.
  s.t=s.run.until;
  E.vault(m);
  assert.equal(s.status,'route');
  assert.equal(o.result,'success');
  assert.equal(o.awarded,bonus);
  assert.equal(validState(s),true);
  assert.equal(m.advance(0),true);
  assert.equal(s.run.floor,4);
  assert.equal(s.overtime,undefined);
  assert.equal(validState(s),true);
});

test('journey overtime timeout finished in the vault persists without a bonus and resumes',()=>{
  const {m,s,o}=enteredVault('timeout');
  assert.equal(o.awarded,undefined);
  assert.equal(o.gap,o.target-o.endScore);
  assert.ok(o.gap>0);
  assert.ok(s.earned>=o.startEarned,(s.earned,o.startEarned));
  assert.equal(validState(s),true);
  assert.equal(readFile(fileData(s)).overtime.gap,o.gap);
  const map=new Map();
  const st={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const save=new Save(()=>st);
  save.use(s);
  assert.equal(save.write(),true);
  const reopened=new Save(()=>st);
  assert.equal(reopened.ok,true);
  assert.equal(reopened.reason,'');
  assert.equal(reopened.latest.status,'vault');
  assert.equal(reopened.latest.overtime.result,'timeout');
  assert.equal(reopened.latest.overtime.awarded,undefined);
  const resumed=new Machine({state:reopened.latest}),r=resumed.s;
  const earned=r.earned,record=JSON.stringify(r.overtime);
  for(let i=0;i<30;i++) resumed.tick();
  assert.equal(r.status,'vault');
  assert.equal(JSON.stringify(r.overtime),record);
  assert.ok(r.earned-earned<o.bonus);
  const again=new Save(()=>st);
  again.use(r);
  assert.equal(again.write(),true);
  const last=new Save(()=>st);
  assert.equal(last.latest.status,'vault');
  assert.equal(last.latest.overtime.awarded,undefined);
  assert.equal(last.latest.overtime.gap,o.gap);
  s.t=s.run.until;
  E.vault(m);
  assert.equal(s.status,'route');
  assert.equal(s.overtime.result,'timeout');
  assert.equal(s.overtime.awarded,undefined);
  assert.equal(validState(s),true);
  assert.equal(m.advance(0),true);
  assert.equal(s.overtime,undefined);
});

test('three vault reloads match every tick of uninterrupted play after both overtime outcomes',()=>{
  for(const success of [true,false]){
    const control=new Machine({level:J.LEVEL,seed:881}),s=control.s;
    for(let floor=1;floor<=3;floor++){
      s.run.done=J.need(s.run);
      control.credit(J.target(s.run),0,null);
      if(floor===3){
        assert.ok(O.enter(control));
        if(success) control.credit(s.overtime.target-O.current(s),0,null);
        for(let i=0;i<720&&s.overtime.active;i++) control.tick();
        assert.equal(s.overtime.result,success?'success':'timeout');
      }
      settle(control);
      if(floor<3) assert.ok(control.advance(0));
    }
    assert.ok(E.visit(control,4,0));
    let resumed=new Machine({state:readFile(fileData(s))});
    for(let tick=0;tick<600;tick++){
      if([1,207,402].includes(tick)) resumed=new Machine({state:readFile(fileData(resumed.s))});
      control.tick();
      resumed.tick();
      assert.equal(resumed.s.bank,s.bank);
      assert.equal(resumed.s.earned,s.earned);
      assert.deepEqual(resumed.s.overtime,s.overtime);
    }
    assert.equal(resumed.s.status,'route');
    assert.equal(resumed.s.run.prize,s.run.prize);
    assert.ok(resumed.advance(0));
    assert.equal(resumed.s.run.floor,4);
    assert.equal(resumed.s.overtime,undefined);
    assert.ok(validState(resumed.s));
  }
});

test('retry checkpoint binds the snapshot to the live floor, room and entry stats',()=>{
  const m=new Machine({level:J.LEVEL,seed:777}),s=m.s,r=s.run;
  r.done=J.need(r);m.credit(J.target(r),J.target(r),null);
  for(let i=0;i<20000&&s.status!=='route';i++)m.tick();
  assert.equal(s.status,'route');
  assert.equal(m.advance(0),true);
  assert.equal(r.floor,2);
  assert.equal(validState(s),true);
  assert.deepEqual(readFile(fileData(s)),s);
  const clone=()=>JSON.parse(JSON.stringify(s));
  // Reporting a different floor in the wrapper and the snapshot together
  // must not beat the live floor.
  const jump=clone();jump.run.retry.floor=3;jump.run.retry.state.run.floor=3;
  assert.equal(validState(jump),false);
  // The wrapper floor alone.
  const near=clone();near.run.retry.floor=3;
  assert.equal(validState(near),false);
  // The snapshot floor alone.
  const far=clone();far.run.retry.state.run.floor=3;
  assert.equal(validState(far),false);
  // A different room at the same floor.
  const room=clone();room.run.retry.state.run.room=(r.room+1)%6;
  assert.equal(validState(room),false);
  // Entry stats and progress cannot be inflated after the fact.
  const shots=clone();shots.run.retry.state.stats.shots+=1;
  assert.equal(validState(shots),false);
  const earned=clone();earned.run.retry.state.earned+=1;
  assert.equal(validState(earned),false);
  const done=clone();done.run.retry.state.run.done=1;
  assert.equal(validState(done),false);
  // The snapshot must pass the same strict file check as an imported slot.
  const curve=clone();curve.run.retry.state.stats.curve=[];
  assert.equal(validState(curve),false);
  const revision=clone();revision.run.retry.state.run.revision=1;
  assert.equal(validState(revision),false);
  const seed=clone();seed.run.retry.state.run.seed+=1;
  assert.equal(validState(seed),false);
  const gifts=clone();gifts.run.retry.state.run.gifts[0]++;
  const charms=clone();charms.run.retry.state.run.charms.push(Object.keys(J.charms)[0]);
  const history=clone();history.run.retry.state.run.history=[];
  const missing=clone();delete missing.run.retry.state.build;
  const noRun=clone();delete noRun.run.retry.state.run;
  for(const bad of [jump,near,far,room,shots,earned,done,curve,revision,seed,gifts,charms,history,missing,noRun]){
    assert.equal(validState(bad),false);
    assert.throws(()=>readFile(JSON.stringify({game:'ougon-kikan',version:2,run:bad})),/Invalid game file/);
  }
});

test('vault with a finished overtime still rejects tampered records',()=>{
  const {s}=enteredVault('success');
  for(const bad of [
    {...s,overtime:{...s.overtime,awarded:s.overtime.bonus+10}},
    {...s,overtime:{...s.overtime,endScore:s.overtime.endScore-1}},
    {...s,overtime:{...s.overtime,result:'timeout'}},
    {...s,status:'play'}
  ]) assert.equal(validState(bad),false);
});

test('overtime import rejects forged cheap targets and tampered bonus terms',()=>{
  const m=empty({level:1});
  const s=m.s;
  m.credit(2,2,null);
  assert.equal(s.status,'play');
  const forged={used:true,active:true,until:s.t+120,seconds:12,bonus:2,base:2,target:4,
    startEarned:2,startBank:s.bank,startScore:2};
  assert.equal(O.valid({...s,overtime:forged}),false);
  assert.equal(validState({...s,overtime:forged}),false);
  assert.throws(()=>fileData({...s,overtime:forged}));
  assert.throws(()=>readFile(JSON.stringify({game:'ougon-kikan',version:2,run:{...s,overtime:forged}})));
  const endless=empty({level:0});
  assert.equal(O.valid({...endless.s,overtime:{...forged,base:1,target:2,startScore:0,startEarned:0}}),false);
  const good=reachedStage(1);
  assert.equal(O.enter(good),true);
  const gs=good.s,o=gs.overtime;
  for(const bad of [
    {...o,bonus:o.bonus+10,target:o.target+10},
    {...o,base:o.base-1},
    {...o,startScore:o.startScore-1,target:o.startScore-1+o.bonus},
    {...o,seconds:1},
    {...o,startBank:0},
    {...o,startEarned:o.startEarned-1,startScore:o.startScore-1,target:o.target-1},
    {...o,result:'success',awarded:o.bonus,endT:gs.t},
    {...o,floor:2}
  ]) assert.equal(validState({...gs,overtime:bad}),false);
  assert.equal(validState(gs),true);
});


test('journey overtime bonus has an absolute cap on distant floors',()=>{
  const m=new Machine({level:J.LEVEL,seed:881});
  m.s.run.floor=809;m.s.run.room=0;
  const target=J.target(m.s.run);
  assert.ok(target>1000);
  assert.equal(O.MAX_BONUS,240);
  assert.equal(O.bonus(m.s),240);
});

test('rengeki import rejects forged future windows before time advances and keeps legal boundaries',()=>{
  const forged=empty({level:0,seed:881});
  const s=forged.s;
  s.build.rengeki={count:0,best:0,until:999999,burstUntil:999999};
  assert.equal(F.valid(s.build,s.t),false);
  assert.equal(validState(s),false);
  assert.throws(()=>fileData(s));
  assert.throws(()=>readFile(JSON.stringify({game:'ougon-kikan',version:2,run:s})));
  // A burst set too early or with a mismatched window is not a legal save.
  const m=empty({level:0,seed:881}), live=m.s;
  for(let i=0;i<3;i++) F.precision(m,'strike');
  const r=live.build.rengeki;
  assert.equal(validState(live),true);
  for(const bad of [
    {...r,until:live.t+F.RENGEKI.cap+1},
    {...r,burstUntil:live.t+F.RENGEKI.cap+1},
    {...r,burstStart:undefined},
    {...r,burstStart:live.t+1},
    {...r,burstStart:r.burstStart-1},
    {...r,burstUntil:r.burstStart+F.RENGEKI.burst-1,until:r.burstStart+F.RENGEKI.burst-1},
    {...r,until:r.burstUntil-1},
    {...r,count:2,best:3},
    {...r,count:0},
    {...r,count:3,burstUntil:0,until:live.t+F.RENGEKI.window},
    {...r,carry:2}
  ]) {
    assert.equal(F.valid({...live.build,rengeki:bad},live.t),false);
    assert.equal(validState({...live,build:{...live.build,rengeki:bad}}),false);
  }
  // Legal boundary states: a two-hit combo at the full window, a burst at its
  // absolute extension cap, and the reset left after expiry.
  const combo=empty({level:0}),cs=combo.s;
  cs.t=100;
  cs.build.rengeki={count:2,until:580,burstUntil:0,best:2};
  assert.equal(validState(cs),true);
  assert.equal(F.valid({...cs.build,rengeki:{...cs.build.rengeki,until:581}},cs.t),false);
  assert.equal(F.valid({...cs.build,rengeki:{...cs.build.rengeki,burstStart:100,burstUntil:460,until:580,count:3,best:3}},cs.t),true);
  assert.equal(validState({...cs,build:{...cs.build,rengeki:{...cs.build.rengeki,burstStart:100,burstUntil:700,until:700,count:3,best:3,carry:0}}}),true);
  cs.build.rengeki={count:0,until:0,burstUntil:0,best:3,burstStart:0,carry:0};
  assert.equal(validState(cs),true);
  // Old saves created before rengeki existed remain readable.
  const legacy=JSON.parse(JSON.stringify(live));
  delete legacy.build.rengeki;
  assert.equal(validState(legacy),true);
  assert.equal(F.rengekiMultiplier(legacy),1);
});

test('overtime import rejects forged timeout timing and status but accepts legal timeout and success boundaries',()=>{
  const forged=reachedStage(1), fs=forged.s;
  assert.equal(O.enter(forged),true);
  assert.equal(fs.t,0);
  fs.status='clearing';
  fs.overtime={...fs.overtime,active:false,result:'timeout',endT:99999,endScore:fs.earned,gap:60};
  assert.equal(O.valid(fs),false);
  assert.equal(validState(fs),false);
  assert.throws(()=>fileData(fs));
  assert.throws(()=>readFile(JSON.stringify({game:'ougon-kikan',version:2,run:fs})));

  // A real timeout fires on the exact deadline tick and stays valid.
  const tm=reachedStage(1),ts=tm.s;
  assert.equal(O.enter(tm),true);
  ts.t=ts.overtime.until-1;
  tm.tick();
  assert.equal(ts.overtime.result,'timeout');
  assert.equal(ts.overtime.endT,ts.overtime.until);
  assert.equal(ts.overtime.gap,ts.overtime.target-ts.overtime.endScore);
  assert.equal(O.valid(ts),true);
  assert.equal(validState(ts),true);
  for(const bad of [
    {...ts.overtime,endT:ts.overtime.until+1},
    {...ts.overtime,endT:ts.overtime.until-1},
    {...ts.overtime,endT:undefined},
    {...ts.overtime,endScore:ts.overtime.target},
    {...ts.overtime,gap:ts.overtime.gap+1},
    {...ts.overtime,gap:undefined},
    {...ts.overtime,awarded:ts.overtime.bonus},
    {...ts.overtime,active:true,result:undefined,gap:undefined,endT:undefined,endScore:undefined}
  ]) {
    assert.equal(O.valid({...ts,overtime:bad}),false);
    assert.equal(validState({...ts,overtime:bad}),false);
  }
  assert.equal(O.valid({...ts,status:'play'}),false);
  assert.equal(O.valid({...ts,t:ts.t+100}),true);
  assert.equal(O.valid({...ts,status:'route'}),true);

  // Success at the final allowed tick is the upper legal boundary.
  const sm=reachedStage(1),ss=sm.s;
  assert.equal(O.enter(sm),true);
  sm.credit(ss.overtime.target-O.current(ss),0,null);
  ss.t=ss.overtime.until-1;
  sm.tick();
  assert.equal(ss.overtime.result,'success');
  assert.equal(ss.overtime.endT,ss.overtime.until);
  assert.equal(O.valid(ss),true);
  assert.equal(validState(ss),true);
  for(const bad of [
    {...ss.overtime,endT:ss.overtime.until+1},
    {...ss.overtime,endT:ss.overtime.until-ss.overtime.seconds*60},
    {...ss.overtime,endT:ss.overtime.until-ss.overtime.seconds*60-1},
    {...ss.overtime,endScore:ss.overtime.target-1},
    {...ss.overtime,awarded:ss.overtime.bonus-1},
    {...ss.overtime,gap:1}
  ]) {
    assert.equal(O.valid({...ss,overtime:bad}),false);
    assert.equal(validState({...ss,overtime:bad}),false);
  }

  // Old saves without overtime still load unchanged.
  const legacy=JSON.parse(JSON.stringify(ts));
  delete legacy.overtime;
  assert.equal(validState(legacy),true);
  assert.equal(O.active(legacy),false);
});

test('finish choice can only resume a bounded clock on an undecided win',()=>{
  const s=reachedJourney().s;
  for(const choiceMs of [0,1,7999,10000]) {
    assert.equal(readFile(fileData({...s,choiceMs})).choiceMs,choiceMs);
  }
  for(const choiceMs of [-1,10001,3.5,'10000',null]) {
    assert.equal(validState({...s,choiceMs}),false);
  }
  assert.equal(validState({...s,status:'play',choiceMs:1000}),false);
});

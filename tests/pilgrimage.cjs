// From a fresh wallet to all six guardians, taking the first road each
// time. Optionally export the actual fork before Orochi for tests/orochi.py.
// node tests/pilgrimage.cjs [output-directory]
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Machine}=require('../src/machine.js');
const {DESKTOP_RISE,luckX}=require('../src/board.js');
const J=require('../src/journey.js'),G=require('../src/guardian.js'),F=require('../src/forge.js');
const A=require('../src/fate.js'),S=require('../src/storage.js');
const out=process.argv[2];
if(out) fs.mkdirSync(out,{recursive:true});

function player(m){
  const s=m.s,b=s.build,r=s.run,room=r.room;
  let cardTime=s.t;
  return ()=>{
    if(F.canChoose(b)) m.choose(b.offer[0]);
    if(F.ready(b)) m.blast();
    const step=room===11?[7,6,8][r.done]:room;
    const tower=s.bed.find(c=>c.item==='tower');
    if(step===8&&tower) m.aim(tower.x);
    if(s.t>=cardTime){
      const ids=step===8&&tower?[8,19,16,18,3,17,7,15]:[16,8,19,18,3,17,7,15,6,11,1,9,10,4,5,2,14,13,20,12];
      const next=ids.find(id=>s.fate.hand.includes(id)&&!A.blocked(s,id)&&!(room===11&&r.done<2&&[8,19].includes(id)));
      if(next!==undefined&&m.useCard(next)) cardTime=s.t+95;
    }
    if(s.status!=='play') return;
    const need=r.done<J.need(r);
    const canSpin=need&&[0,2,3,6].includes(step)&&s.t>=b.cooldown;
    const first=step===3||step!==2&&b.lastSeal===1?720:240;
    let x=s.stats.shots%4<2?270:690;
    if(canSpin) x=b.open?luckX(s,s.rise>1.5?26:23):b.marks===1?720:b.marks===2?240:first;
    if(step===9&&need) x=G.pins(s)[0].x;
    if(step===8&&tower&&b.next==='thunder') x=tower.x;
    m.aim(x,0);
    if(s.phase>=.34&&s.phase<.35&&x!==480) m.bump(x<480?1:-1);
    const wait=step===6&&s.t<b.cooldown||step===7&&(b.timers.wheel0||0)>s.t&&(b.timers.wheel1||0)>s.t;
    if(!wait&&(!canSpin||!s.air.some(c=>c.paid&&c.age<30&&Math.abs(c.origin-x)<55))) m.fire();
    if(s.status==='play') m.tick();
  };
}
function campaign(rise,screen){
  const m=new Machine({level:J.LEVEL,seed:3309}),s=m.s;
  s.rise=rise;
  for(let floor=1;floor<=24;floor++){
    const r=s.run,entry=s.t,act=player(m);
    assert.equal(r.floor,floor);
    assert.equal(J.score(s),0);
    while(s.status==='play'&&s.t<entry+60*160) act();
    assert.equal(s.status,'clearing',screen+' floor '+floor);
    const normal=new Machine({state:S.readFile(S.fileData(s))});
    for(let i=0;i<5000&&normal.s.status==='clearing';i++) normal.tick();
    for(let i=0;i<420&&s.status==='clearing';i++) m.settleWin();
    assert.equal(s.status,'route');
    assert.deepEqual(JSON.parse(JSON.stringify(s)),JSON.parse(JSON.stringify(normal.s)));
    assert.equal(s.bank,s.initial+s.earned-s.stats.shots-(s.stats.spent||0));
    if(floor===15||J.boss(r)){
      console.log(screen,floor,J.rooms[r.room][0],J.score(s)+'/'+J.target(r),'bank',s.bank);
    }
    if(floor===15&&out) fs.writeFileSync(path.join(out,screen+'-15.json'),S.fileData(s));
    const gift=J.rewards(s,J.preview(r,0)),bank=s.bank;
    assert.ok(m.advance(0));
    assert.equal(m.advance(0),false);
    assert.equal(s.bank,bank+gift.stipend);
  }
}
campaign(DESKTOP_RISE,'desktop');
campaign(2.34,'portrait');

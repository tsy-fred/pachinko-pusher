// Exercise actual collisions from the practice menu. Never inject score, hits or loot.
// node tests/guardians.cjs [seed] [rise] [runs]
const {Machine}=require('../src/machine.js');
const {DESKTOP_RISE,luckX}=require('../src/board.js');
const J=require('../src/journey.js'),G=require('../src/guardian.js'),F=require('../src/forge.js');
const seed=Number(process.argv[2]||3309),rise=Number(process.argv[3]||DESKTOP_RISE);
const runs=Number(process.argv[4]||1);
for(let i=0;i<runs;i++) for(let room=6;room<=11;room++){
  const m=new Machine({seed:seed+i,level:4}),s=m.s,b=s.build,r=s.run;
  s.rise=rise;
  J.practice(m,room);
  let cardAt=0;
  while(['play','clearing'].includes(s.status)&&s.t<60*100){
    if(F.canChoose(b)) m.choose(b.offer[0]);
    if(F.ready(b)) m.blast();
    const step=room===11?[7,6,8][r.done]:room;
    const tower=s.bed.find(c=>c.item==='tower');
    if(step===8&&tower) m.aim(tower.x);
    if(s.t>=cardAt&&s.status==='play'){
      const cards=step===8&&tower?[8,19,16,18,3,17,7,15]:[16,8,19,18,3,17,7,15];
      // Hold the tower finisher for the final mechanism.
      const id=cards.find(n=>s.fate.hand.includes(n)&&!(room===11&&r.done<2&&[8,19].includes(n)));
      if(id!==undefined&&m.useCard(id)) cardAt=s.t+70;
    }
    const free=s.stats.shots%4<2?270:690;
    let x=free;
    if(step===6&&s.t>=b.cooldown)
      x=b.open?luckX(s,rise>1.5?26:23):b.marks===1?720:b.marks===2?240:b.lastSeal===1?720:240;
    if(step===9&&r.done<J.need(r)) x=G.pins(s)[0]?.x||480;
    if(step===8&&tower&&b.next==='thunder') x=tower.x;
    m.aim(x,0);
    if(s.phase>=.34&&s.phase<.35&&x!==480) m.bump(x<480?1:-1);
    const cooling=step===6&&s.t<b.cooldown||step===7&&(b.timers.wheel0||0)>s.t&&(b.timers.wheel1||0)>s.t;
    if(!cooling&&(step!==6||!s.air.some(c=>c.paid&&c.age<30&&Math.abs(c.origin-x)<55))) m.fire();
    m.tick();
  }
  console.log(seed+i,rise.toFixed(2),J.rooms[room][0],s.status,'score',J.score(s)+'/'+J.target(r),
    'objective',r.done+'/'+J.need(r),'shots',s.stats.shots,'ticks',s.t);
}

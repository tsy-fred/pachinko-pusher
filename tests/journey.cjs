// A deliberately simple benchmark, without simulated rewards or privileged aim.
'use strict';
const {Machine}=require('../src/machine.js');
const {DESKTOP_RISE,luckX}=require('../src/board.js');
const F=require('../src/forge.js'), J=require('../src/journey.js'), A=require('../src/fate.js');
function trial(seed,mode,rise,limit=8) {
  const m=new Machine({level:4,seed}),s=m.s,b=s.build,r=s.run;
  s.rise=rise;
  const start=()=>({seen:s.stats.shots,at:s.t,next:s.t});
  let floor=start(),rows=[];
  while(s.t<60*600 && rows.length<limit) {
    if(s.status==='route'||s.status==='over') {
      rows.push([s.status,r.room,r.done,J.score(s),s.stats.shots-floor.seen,Math.round((s.t-floor.at)/60)]);
      if(!m.advance(mode.startsWith('elite')?1:0)) break;
      floor=start();
    }
    if(mode==='hold') m.fire();
    else {
      const canPlay=mode!=='aim';
      if(canPlay&&F.canChoose(b)) m.choose(b.offer[1]);
      if(canPlay&&s.t>=floor.next) {
        const id=s.fate.hand.find(id=>[8,18,16,3,7,19,17,1,6,11,4,5,13,14,15,9,10,20,0].includes(id)&&!A.blocked(s,id));
        if(id!==undefined) {
          if(id===8||id===19) m.aim(s.bed.find(c=>c.item==='tower')?.x??480);
          if(m.useCard(id)) floor.next=s.t+135;
        }
      }
      if(mode==='eliteTimed'&&J.remaining(r)) {
        if(s.phase>=.34&&s.phase<.36&&s.aim!==480) m.bump(s.aim<480?1:-1);
      } else if(canPlay&&(s.t-floor.at)%210===110) m.bump(s.stats.bumps%2?1:-1);
      const first=r.room===3||r.room!==2&&b.lastSeal===1?720:240;
      const pursue=!b.cooldown||s.t>=b.cooldown;
      const free=s.stats.shots%10<5?270:690;
      const target=!pursue?free:b.open?luckX(s,rise>1.5?26:23):b.marks===1?720:b.marks===2?240:first;
      m.aim(target,0);
      if(!pursue||!s.air.some(c=>c.paid&&c.age<30&&Math.abs(c.origin-target)<60)) m.fire();
    }
    m.tick();
  }
  return rows;
}
module.exports=trial;
if(require.main===module) {
  const count=Number(process.argv[2])||4;
  for(const rise of [DESKTOP_RISE,2.34]) for(const mode of ['hold','aim','hand','elite','eliteTimed']) {
    const results=Array.from({length:count},(_,i)=>trial(3309+i,mode,rise,Number(process.argv[3])||8));
    const clears=results.map(rows=>rows.filter(r=>r[0]==='route').length);
    console.log(rise.toFixed(2),mode,clears.join(','),'first',results.map(rows=>rows[0]?.[3]).join(','),'example',JSON.stringify(results[0]));
  }
}

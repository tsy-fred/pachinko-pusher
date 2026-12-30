// Compare real paid trajectories under reproducible input policies.
// node tests/builds.cjs [seeds] [seconds] [rise] [comma-separated strategies]
const {Machine}=require('../src/machine.js');
const {DESKTOP_RISE,luckX,swinging}=require('../src/board.js');
const F=require('../src/forge.js');
const runs=Number(process.argv[2]||2),limit=Number(process.argv[3]||600);
const rise=Number(process.argv[4]||DESKTOP_RISE);
const paths=(process.argv[5]||'fixed,casual,route,auto,alchemy').split(',');
const plans={auto:[1,1,1,0,0,0],alchemy:[2,2,2,1,1,1],fire:[0,0,0,1,1,1]};
for(let i=0;i<runs;i++) for(const path of paths) {
  const seed=57049+7919*i;
  const income={},counts={},curve=[],sources={};
  const held=['hold','parts','aim','active'].includes(path);
  let firstFever=null;
  const emit=(event,p)=>{
    if(event!=='pay') return;
    const k=p.coin?.kind||'jackpot';
    const source=!p.coin?'award':p.coin.born<0?'stock':!p.coin.paid?'supply':k==='gold'?'ordinary':'special';
    sources[source]=(sources[source]||0)+p.amount;
    income[k]=(income[k]||0)+p.amount;
    counts[k]=(counts[k]||0)+1;
  };
  const m=new Machine({seed,emit}),s=m.s,b=s.build,plan=path==='parts'||path==='active'?plans.auto:plans[path];
  s.rise=rise;
  const acquired=[];
  let moving=0,hits=0,wasMoving=false,prevSpins=0;
  while(s.status==='play'&&s.t<60*limit) {
    if(plan&&F.canChoose(b)) {
      const id=b.offer.find(id=>F.cards[id][0]===plan[b.cards.length]);
      if(!id||!m.choose(id)) throw Error('Cannot pick');
      acquired.push([id,Math.round(s.t/60)]);
    }
    if(plan&&path!=='parts'&&F.ready(b)) m.blast();
    if(held){
      if(path==='aim'||path==='active') m.drive();
      if(path==='active'){
        if(s.phase>=.36&&s.phase<.38&&s.t-s.lastBump>100)m.bump(s.aim<480?1:-1,400);
        if(s.t%90===0&&s.fate.hand.length)m.useCard(s.fate.hand[0]);
      }
      m.fire();
    } else if(plan&&b.cards.length>=3) m.drive(true);
    else if(s.t%27===0) {
      if(path==='fixed') m.aim(480,0);
      else if(path==='casual') m.aim(480+380*Math.sin(s.t/286+i)+60*Math.sin(s.t/97),21*Math.sin(s.t/729));
      else if(b.cooldown>s.t) m.aim(480+340*Math.sin(s.t/36),0);
      else {
        const switchSides=path==='alternate'&&b.lastSeal===1;
        const target=b.marks===1?720:b.marks===2?240:switchSides?720:240;
        const center=path==='lead'?luckX(s,rise>1.5?26:23):480;
        m.aim(b.open?center:target,0);
      }
      m.fire();
    }
    m.tick();
    if(s.fever&&firstFever===null) firstFever=s.t/60;
    if(held&&s.t%600===0) curve.push([s.t/60,s.bank,{...sources}]);
    const nowMoving=swinging(b);
    if(nowMoving&&!wasMoving) moving++;
    if(wasMoving&&s.stats.spins>prevSpins) hits++;
    wasMoving=nowMoving;
    prevSpins=s.stats.spins;
  }
  const {shots,spins,ordinary,extra,lost,saves,jackpots,peak}=s.stats;
  const {stamped,refined,collected,blasts,biggest}=b;
  console.log(JSON.stringify({path,seed,rise:+rise.toFixed(2),seconds:Math.round(s.t/60),
    end:s.status,bank:s.bank,shots,spins,moving,hits,ordinary,extra,lost,saves,jackpots,peak,stamped,refined,
    collected,blasts,biggest,returnRate:+(s.earned/shots).toFixed(3),acquired,income,counts,sources,firstFever,curve}));
}

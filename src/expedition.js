// One voluntary stop between floors. Actions never consume the route RNG.
(function(root){
  'use strict';
  const A=typeof module!=='undefined'?require('./fate.js'):root.GoldFate;
  const F=typeof module!=='undefined'?require('./forge.js'):root.GoldForge;
  const sites=['商店','神社','修理屋','奇遇','宝物庫'];
  const stops=r=>[(r.floor-1)%5,(r.floor+1)%5];
  const gift=r=>Object.keys(root.GoldJourney.charms).find(id=>!r.charms.includes(id)&&!r.choices.some(c=>c.charm===id));
  function options(s,site) {
    const r=s.run,b=s.build;
    if(s.status!=='route'||!r||r.visit!==undefined||!stops(r).includes(site)) return [];
    const addPoint=()=>{b.bonus=(b.bonus||0)+1;};
    const partner=id=>A.chains.some(([a,b])=>a.includes(id)&&b.some(i=>s.fate.hand.includes(i))||
      b.includes(id)&&a.some(i=>s.fate.hand.includes(i)));
    if(site===0) return [
      ['改造進度 ＋120',16,()=>{b.xp+=120;}],
      ...A.cards.map((_,id)=>id).filter(id=>!s.fate.hand.includes(id)&&s.fate.hand.length<A.CAP)
        .sort((a,b)=>Number(partner(b))-Number(partner(a))).slice(0,3)
        .map(id=>[(partner(id)?'◆ ':'')+A.cards[id][0],A.price(s.fate,id),()=>A.acquire(s.fate,id)]),
      ['砂時計と小槌',12,m=>{A.drop(m,'hourglass',290,true);A.drop(m,'mallet',670,true);}]
    ];
    if(site===1){
      const id=gift(r);
      return [['御守「'+root.GoldJourney.charms[id][0]+'」',20,()=>{
        if(r.charms.length===3) r.charms.shift();
        r.charms.push(id);
      }]];
    }
    if(site===2) return [
      ...(F.points(b)+(b.upgrades?.length||0)<6?[['強化点 ＋1',0,addPoint]]:[]),
      ['補修・左右の鋳造輪を伍に',0,()=>{b.wheel=['five','five'];}],
      ...b.cards.filter(id=>!b.upgrades?.includes(id)).map(id=>['強化・'+F.cards[id][1],F.points(b)?0:8,m=>{
        if(!F.points(b)) addPoint();
        F.upgrade(m,id);
      }]),
      ...b.cards.filter(id=>F.replacement(b,id)).map(id=>['交換・'+F.cards[id][1]+' → '+F.cards[F.replacement(b,id)][1],6,()=>F.swap(b,id)])
    ];
    if(site===3) return [
      ['鈴',0,m=>A.drop(m,'bell',480,true)],
      ['賭け・拾を五枚か鉛八投',8,m=>{
        if(r.seed%2) for(let i=0;i<5;i++) m.release('ten',180+i*150);
        else s.fate.debt=8;
      }]
    ];
    return [['十秒間・無料の金雨と打撃',0,()=>{
      s.status='vault';r.until=s.t+600;r.entry=s.earned;
      s.locked=0;s.heat=[];
    }]];
  }
  function visit(m,site,index) {
    const s=m.s,r=s.run;
    const choice=options(s,site)[index];
    if(!choice||!Number.isInteger(index)||s.bank<choice[1]) return false;
    const [,cost,apply]=choice;
    s.bank-=cost;
    s.stats.spent=(s.stats.spent||0)+cost;
    r.visit=site;r.purchase=index;
    apply(m);
    m.emit('visit',site);
    return true;
  }
  function vault(m) {
    const s=m.s,r=s.run;
    if(s.status!=='vault') return;
    const left=r.until-s.t;
    if(left>=120&&left%15===0) m.release(left%75?'gold':'five',100+m.random()*760);
    if(left<=0){
      s.status='route';
      r.prize=s.earned-r.entry;
      delete r.until;delete r.entry;
      m.emit('floor',r.floor);
    }
  }
  function valid(s){
    const r=s.run;
    if(!r) return s.status!=='vault'&&(!s.level||s.stats.spent===undefined);
    if(r.visit!==undefined&&(!stops(r).includes(r.visit)||!['vault','route'].includes(s.status))) return false;
    if(r.purchase!==undefined&&(!Number.isSafeInteger(r.purchase)||r.purchase<0||r.purchase>13||r.visit===undefined)) return false;
    if(r.prize!==undefined&&(!Number.isSafeInteger(r.prize)||r.prize<0||r.visit!==4)) return false;
    if(s.status==='vault') return r.visit===4&&Number.isSafeInteger(r.until)&&r.until>s.t&&r.until<=s.t+600&&
      Number.isSafeInteger(r.entry)&&r.entry>=0&&r.entry<=s.earned;
    return r.until===undefined&&r.entry===undefined;
  }
  const api={sites,stops,gift,options,visit,vault,valid};
  root.GoldExpedition=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

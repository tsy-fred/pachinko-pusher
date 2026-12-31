// The artwork and contact solver sample the same moving guardian pins.
(function(root){
  'use strict';
  const A=typeof module!=='undefined'?require('./fate.js'):root.GoldFate;
  const names=['鬼','鼠','雷','蛇','猫','機'];
  const phase=s=>{
    const r=s.run;
    if(r.room===11) return Math.min(3,1+r.done);
    const J=root.GoldJourney;
    return Math.min(3,1+Math.floor(3*Math.max(r.done/J.need(r),J.score(s)/J.target(r))));
  };
  const timeLeft=s=>{
    const r=s.run;
    if(r?.room!==10||!r.guard) return Infinity;
    // Overtime owns its own deadline after the base win is locked. It must
    // not inherit the expired guardian timer, or the last paid shots stop.
    if(s.overtime?.active) return Math.max(0,s.overtime.until-s.t);
    return Math.max(0,r.guard.start+2700-s.t);
  };
  function enter(m){
    const s=m.s,r=s.run;
    r.guard={start:s.t,phase:1,safe:0,stolen:0,bolts:0,last:0};
    if(r.room===10) for(const x of [235,480,725]) A.drop(m,'tower',x,true);
  }
  function valid(s){
    const r=s.run,g=r?.guard;
    if(g===undefined) return !r||r.room<9;
    return !!g&&r.room>=6&&[1,2,3].includes(g.phase)&&
      ['start','safe','stolen','bolts','last'].every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)&&
      g.start<=s.t&&g.last<=s.t&&g.safe<=s.t+300&&g.stolen<=6&&g.bolts<3;
  }
  function lane(s){
    const r=s.run,g=r?.guard;
    if(!g||r.room!==6||s.status!=='play'||s.t<g.safe) return 0;
    const elapsed=s.t-g.start,period=270-40*g.phase;
    if(elapsed%period>50+20*g.phase) return 0;
    return Math.floor(elapsed/period)%2?1:-1;
  }
  function blocked(s){
    const side=lane(s);
    return side<0?s.aim<=360:side>0&&s.aim>=600;
  }
  function pins(s){
    const r=s.run,g=r?.guard;
    if(!g||s.status!=='play') return [];
    const t=s.t-g.start,stage=g.phase;
    if(r.room===9){
      return Array.from({length:3+stage},(_,i)=>{
        const a=t/68-i*.23;
        return {x:480+295*Math.sin(a),y:101+i*24,r:i?14:26,vx:260*Math.cos(a),kind:i?undefined:'guardian'};
      });
    }
    const x=480+Math.sin(t/(85-stage*12))*260;
    return [{x,y:84,r:23,kind:'guardian'}];
  }
  function shot(m){
    const s=m.s,r=s.run,g=r?.guard;
    if(!g) return;
    const n=s.stats.shots-r.startShot;
    if(r.room===7&&n%(10-2*g.phase)===0&&g.stolen<6){
      const edge=s.bed.find(c=>!c.item&&c.kind==='gold'&&(c.x<180||c.x>780));
      if(edge){s.bed.splice(s.bed.indexOf(edge),1);g.stolen++;m.emit('theft',edge);}
    }
    if(r.room===8&&n%6===0) s.build.next='thunder';
    if(r.room===10&&n%12===0&&s.bed.filter(c=>c.item==='tower').length<4) A.drop(m,'tower',s.aim,true);
  }
  function hit(m,c,p){
    const s=m.s,r=s.run,g=r?.guard;
    if(!g||!c?.paid||s.status!=='play'||g.last&&s.t-g.last<24) return false;
    g.last=s.t;
    if(r.room===6) g.safe=s.t+300;
    if(r.room===7){
      for(let i=0;i<g.stolen;i++) m.release('gold',p.x);
      g.stolen=0;
    }
    if(r.room===8){
      g.bolts+=c.kind==='thunder'?3:1;
      if(g.bolts>=3){
        g.bolts=0;
        m.release('thunder',s.bed.find(b=>b.item==='tower')?.x??s.aim);
      }
    }
    if(r.room===9) root.GoldJourney.progress(s,'guardian');
    if(r.room===10) s.power=Math.max(s.power,180);
    if(r.room===11) s.gate=Math.max(s.gate,180);
    m.emit('target',{kind:'guardian',peg:p});
    return true;
  }
  function tick(m){
    const s=m.s,r=s.run,g=r?.guard;
    if(!g||s.status!=='play') return;
    const next=phase(s);
    if(next!==g.phase){
      g.phase=next;
      if(r.room===11){
        if(next===2) r.layout=(r.layout+1)%6;
        if(next===3) r.layout=(r.layout+5)%6;
        s.hits={};
        if(next===3){
          A.drop(m,'tower',480,true);
          s.build.next='thunder';
        }
      }
      if(r.room===8) m.release('thunder',s.aim);
      if(r.room===10) A.drop(m,'tower',480,true);
      m.emit('phase',next);
    }
    // A finite supply prevents an unattended machine farming endless income.
    const age=s.t-g.start;
    if(r.room===10&&age>0&&age<2700&&age%900===0) A.drop(m,'tower',s.aim,true);
    if(r.room===10&&age===2700&&!s.overtime?.active) m.emit('deadline');
  }
  function hint(s){
    const r=s.run,g=r.guard;
    const side=lane(s);
    return ['第壱相','第弐相','最終相'][g.phase-1]+'　'+[
      side?(side<0?'左':'右')+'封鎖・鬼を狙え':'左右開放・福を狙え',
      '鼠に当てて奪還 '+g.stolen+' 枚',
      '雷に当てて放電 '+g.bolts+'/3',
      '蛇の頭を狙え',
      '残り '+Math.ceil(timeLeft(s)/60)+' 秒　猫で強押・塔を崩せ',
      ['鋳造輪を狙え','月・日を灯して福へ','金貨塔を崩せ'][g.phase-1]
    ][r.room-6];
  }
  const api={timeLeft,enter,valid,lane,blocked,pins,shot,hit,tick,hint,names};
  root.GoldGuardian=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);

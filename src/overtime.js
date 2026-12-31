// Optional overtime after a target is reached. The base reward is already
// earned; only a short extension is risked for an explicit, capped bonus.
(function(root){
  'use strict';
  const board=typeof module!=='undefined'?require('./board.js'):root.GoldBoard;
  const journey=typeof module!=='undefined'?require('./journey.js'):root.GoldJourney;
  const SECONDS=12, STEP=60, MIN_BONUS=60, MAX_BONUS=240;
  const base=s=>s.run?journey.target(s.run):s.level?board.stageGoal(s):0;
  const bonus=s=>s.run?Math.min(MAX_BONUS,Math.max(MIN_BONUS,Math.round(journey.target(s.run)*.25/10)*10)):MIN_BONUS;
  const current=s=>s.run?journey.score(s):s.earned;
  function eligible(s) {
    return !!s && s.status==='clearing' && !s.overtime?.used && (!!s.run || !!s.level) &&
      (s.run?journey.won(s):s.earned>=board.stageGoal(s));
  }
  function offer(s) {
    if(!eligible(s)) return null;
    const b=base(s), value=bonus(s), now=current(s), target=now+value;
    return {seconds:SECONDS,bonus:value,base:b,target,remaining:value,kind:s.run?'journey':'stage'};
  }
  function active(s) { return !!s.overtime?.active; }
  function enter(m) {
    const s=m.s,o=offer(s);
    if(!o || s.bank<1) return false;
    const now=current(s);
    s.overtime={used:true,active:true,until:s.t+o.seconds*STEP,seconds:o.seconds,bonus:o.bonus,
      base:o.base,target:o.target,startEarned:s.earned,startBank:s.bank,startScore:now,
      ...(s.run?{floor:s.run.floor}:{})};
    s.status='play';
    m.notice('延長戦　あと '+(o.target-now)+' 枚で ＋'+o.bonus+' 枚　'+o.seconds+' 秒',180);
    m.emit('overtime',{...o,remaining:o.target-now});
    return true;
  }
  function finish(m,result) {
    const s=m.s,o=s.overtime;
    if(!o?.active) return false;
    const endScore=current(s);
    o.active=false;o.result=result;o.endT=s.t;o.endScore=endScore;
    if(result==='success') {
      o.awarded=o.bonus;
      m.notice('延長戦 成功　＋'+o.bonus+' 枚',150);
      m.emit('overtimeEnd',{result,bonus:o.bonus});
      m.credit(o.bonus,0,null);
      if(s.status==='play'&&(s.run?journey.won(s):!!s.level&&s.earned>=board.stageGoal(s))) s.status='clearing';
    } else {
      // Freeze the shortfall now; later settlement coins must not rewrite it.
      o.gap=Math.max(0,o.target-endScore);
      m.notice('延長戦 時間切れ　あと '+o.gap+' 枚届かず　加算なし',150);
      m.emit('overtimeEnd',{result,gap:o.gap});
      if(s.status==='play') s.status='clearing';
    }
    return true;
  }
  function tick(m) {
    const s=m.s,o=s.overtime;
    if(!o?.active) return;
    if(current(s)>=o.target) finish(m,'success');
    else if(s.t>=o.until) finish(m,'timeout');
  }
  function valid(s) {
    const o=s?.overtime;
    if(o===undefined) return true;
    if(!o||typeof o!=='object'||o.used!==true||typeof o.active!=='boolean') return false;
    if(!s||(!s.run&&!(s.level>0&&s.level!==journey.LEVEL))) return false;
    if(s.level===journey.LEVEL&&!s.run) return false;
    if(s.run&&s.level!==journey.LEVEL) return false;
    const ints=['until','seconds','bonus','base','target','startEarned','startBank','startScore'];
    if(!ints.every(k=>Number.isSafeInteger(o[k])&&o[k]>=0)) return false;
    if(o.seconds!==SECONDS||o.until<o.seconds*STEP||o.bonus<=0||o.target!==o.startScore+o.bonus) return false;
    // Recompute the offer from the live floor/level and reject tampered terms.
    if(o.base!==base(s)||o.bonus!==bonus(s)) return false;
    if(o.startScore<o.base) return false;
    if(o.startBank<1) return false;
    if(o.startEarned>s.earned) return false;
    if(s.run) {
      if(o.floor!==s.run.floor) return false;
      if(s.run.startEarned>o.startEarned) return false;
      if(o.startScore!==o.startEarned-s.run.startEarned) return false;
      if(!journey.won(s)) return false;
    } else {
      if(o.floor!==undefined) return false;
      if(!(s.level>0&&s.level!==journey.LEVEL)) return false;
      if(o.startScore!==o.startEarned) return false;
      if(o.startEarned<o.base||s.earned<o.base) return false;
    }
    if(current(s)<o.startScore) return false;
    if(o.floor!==undefined&&(!Number.isSafeInteger(o.floor)||o.floor<1)) return false;
    if(o.result!==undefined&&!['success','timeout'].includes(o.result)) return false;
    if(o.endT!==undefined&&(!Number.isSafeInteger(o.endT)||o.endT<0)) return false;
    if(o.endScore!==undefined&&(!Number.isSafeInteger(o.endScore)||o.endScore<o.startScore)) return false;
    if(o.gap!==undefined&&(!Number.isSafeInteger(o.gap)||o.gap<0||o.gap>o.bonus)) return false;
    const startT=o.until-o.seconds*STEP;
    if(o.active) {
      if(o.result!==undefined||o.awarded!==undefined||o.endT!==undefined||o.endScore!==undefined||o.gap!==undefined||s.status!=='play') return false;
      if(o.until<=0||s.t>=o.until||o.until>s.t+o.seconds*STEP) return false;
    } else {
      // The vault stop persists with the finished overtime still attached:
      // the record rides along until the next floor clears it.
      if(o.result===undefined||!['clearing','route','clear','over','vault'].includes(s.status)) return false;
      if(!Number.isSafeInteger(o.endT)||!Number.isSafeInteger(o.endScore)) return false;
      if(o.endT<=startT||o.endT>s.t) return false;
      if(o.endScore>current(s)) return false;
      if(o.result==='success') {
        if(o.awarded!==o.bonus||o.gap!==undefined||current(s)<o.target) return false;
        if(o.endScore<o.target||current(s)<o.endScore+o.bonus) return false;
        if(o.endT>o.until) return false;
      } else {
        if(o.awarded!==undefined) return false;
        if(o.endScore>=o.target||o.gap!==o.target-o.endScore) return false;
        if(o.endT!==o.until) return false;
      }
    }
    return true;
  }
  const api={SECONDS,MIN_BONUS,MAX_BONUS,base,bonus,current,eligible,offer,active,enter,finish,tick,valid};
  root.GoldOvertime=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

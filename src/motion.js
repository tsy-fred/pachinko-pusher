// Screen-relative wrist flicks. A sample window, not a per-event derivative:
// the same gesture may arrive as three readings or a dozen.
(function(root) {
  'use strict';
  const WINDOW=120, THRESHOLD=7, COOLDOWN=420;
  const valid=a=>Number.isFinite(a?.x)&&Number.isFinite(a?.y);
  function create() {
    const samples=[];
    let axis,side=0,started=0,until=-Infinity;
    function clear() {
      samples.length=0;
      side=0;
    }
    function sample(e,rotation=0) {
      const t=e.timeStamp;
      const raw=!valid(e.acceleration),a=raw?e.accelerationIncludingGravity:e.acceleration;
      const angle=(rotation+360)%360;
      const source=angle+(raw?1:0);
      if(!valid(a)||!Number.isFinite(t)||t<until) { clear();return 0; }
      if(source!==axis||samples.at(-1)?.t>=t) clear();
      axis=source;
      const x=angle===90?-a.y:angle===270?a.y:angle===180?-a.x:a.x;
      const y=angle===90||angle===270?a.x:a.y;
      const z=Number.isFinite(a.z)?a.z:0;
      while(samples.length&&t-samples[0].t>WINDOW) samples.shift();
      if(!samples.length||t-started>WINDOW) side=0;
      // Preserve the direction of the first lateral motion when its braking
      // stroke completes the required swing. Reject vertical and face-on taps.
      for(const p of samples) {
        const dx=x-p.x,amount=Math.abs(dx);
        if(amount<2.5||amount<1.2*Math.abs(y-p.y)||amount<.85*Math.abs(z-p.z)) continue;
        if(!side) { side=dx>0?-1:1;started=t; }
        if(amount>=THRESHOLD) {
          const result=side;
          clear();
          until=t+COOLDOWN;
          return result;
        }
      }
      samples.push({t,x,y,z});
      return 0;
    }
    return {sample,clear};
  }
  root.GoldMotion={create};
  if(typeof module!=='undefined') module.exports=root.GoldMotion;
})(globalThis);

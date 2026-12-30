// Optional diagnostics. Neither wall time nor the overlay enters the simulation.
(function(root){
  'use strict';
  function create(){
    const out=document.createElement('output');
    out.id='diagnostics';
    out.hidden=true;
    document.body.append(out);
    let frames,ticks,total,last,writes,peak;
    function reset(now) {
      frames=ticks=total=writes=peak=0;
      last=now;
    }
    return {
      toggle(){out.hidden=!out.hidden;reset(performance.now());root.GoldLanguage.write(out,'計測中…');},
      start(){return out.hidden?null:performance.now();},
      tick(at){if(at!==null){total+=performance.now()-at;ticks++;}},
      save(ms){if(!out.hidden){peak=Math.max(peak,ms);writes++;}},
      frame(now,s){
        if(out.hidden) return;
        frames++;
        if(now-last<1000) return;
        root.GoldLanguage.write(out,Math.round(frames*1000/(now-last))+' FPS　盤 '+s.bed.length+'　空 '+s.air.length+
          '　演算 '+(total/Math.max(1,ticks)).toFixed(2)+' ms　保存 '+writes+' 回 / 最大 '+peak.toFixed(1)+' ms');
        reset(now);
      }
    };
  }
  root.GoldMonitor={create};
})(globalThis);

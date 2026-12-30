// Both recordings are from Sound, edited to whole bars at the same tempo.
// The audio clock runs the loops. The simulation only selects a fader.
(function(root) {
  'use strict';
  const bar=240/160;
  const bars={tsukiyo:24,matsuri:24};
  const scene=s=>s.fever||s.build?.wave||s.build?.festival||s.run?.room>=6?'matsuri':'tsukiyo';
  async function decode(ctx,id) {
    const bytes=atob(root.GoldRecordings[id]);
    const raw=new Uint8Array(bytes.length);
    for(let i=0;i<bytes.length;i++) raw[i]=bytes.charCodeAt(i);
    return ctx.decodeAudioData(raw.buffer);
  }
  function start(ctx,destination,buffers) {
    const startAt=ctx.currentTime+.04;
    const tracks={};
    for(const id of Object.keys(bars)) {
      const source=ctx.createBufferSource(),fade=ctx.createGain();
      source.buffer=buffers[id];
      const length=bar*bars[id];
      // Some MP3 decoders retain the encoder's lead-in and trailing pad.
      source.loopStart=source.buffer.duration-length>.02?1105/48000:0;
      source.loopEnd=Math.min(source.buffer.duration,source.loopStart+length);
      source.loop=true;
      fade.gain.value=0;
      source.connect(fade).connect(destination);
      source.start(startAt,source.loopStart);
      tracks[id]={source,fade};
    }
    return {tracks,startAt,mode:null};
  }
  function select(ctx,score,mode) {
    if(!score||score.mode===mode) return;
    const now=ctx.currentTime;
    const beat=bar/4;
    const at=score.mode?score.startAt+Math.ceil((now+.035-score.startAt)/beat)*beat:now;
    for(const [id,{fade}] of Object.entries(score.tracks)) {
      const g=fade.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(id===mode?(id==='matsuri'?.89:.62):0,at,.045);
    }
    score.mode=mode;
  }
  root.GoldScore={bar,bars,scene,decode,start,select};
})(globalThis);

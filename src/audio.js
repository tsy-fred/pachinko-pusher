// Eight isolated mechanical gestures, recorded by Sound. Limit the busiest
// voices by sample group so a full tray doesn't drown out the next shot.
(function(root) {
  'use strict';
  const score=root.GoldScore;
  const fx={
    ping:[0,.095,.115],fire:[1,.088,.35],click:[4,.05,.4],ui:[4,.08,.24],
    feed:[2,.095,.105],latch:[4,.08,.56],land:[2,.12,.16],loss:[2,.15,.13],empty:[2,.15,.1],pay:[3,.085,.39],
    bump:[4,.11,.53],push:[4,.25,.15],target:[5,.32,.29],open:[5,.3,.33],
    mint:[0,.2,.25],pulse:[4,.22,.27],charged:[5,.36,.38],ignite:[1,.15,.48],
    blast:[6,.65,.72],topple:[7,.44,.61],pickup:[5,.24,.39],award:[7,.45,.46],
    cascade:[7,.5,.42],detonate:[6,.4,.54],chargedSlap:[4,.18,.61],
    discard:[1,.12,.24],arcana:[1,.12,.47],card:[1,.12,.48],auto:[4,.09,.28],
    finish:[4,.1,.52],floor:[5,.2,.56],rescue:[6,.45,.34],festival:[7,.35,.49],
    rengeki:[4,.055,.47],rengekiEnd:[2,.14,.16],overtime:[5,.24,.44],overtimeEnd:[4,.12,.48],
  };
  const length=[.32,.36,.28,.5,.58,.84,1.45,1.27];
  class Sound {
    constructor(options) {
      this.options=options;
      this.ctx=null;
      this.last={};
      this.buses={};
      this.mode=null;
      this.alive=false;
    }
    unlock() {
      if(this.options.muted||(!this.options.sound&&!this.options.music)) return;
      const Audio=root.AudioContext||root.webkitAudioContext;
      if(!Audio) return;
      if(!this.ctx) {
        const ctx=this.ctx=new Audio();
        this.out=ctx.createGain();
        this.out.gain.value=.81;
        const comp=ctx.createDynamicsCompressor();
        comp.threshold.value=-10;
        comp.knee.value=9;
        comp.ratio.value=5;
        this.out.connect(comp).connect(ctx.destination);
        for(const name of ['sound','music']) {
          const bus=ctx.createGain();
          bus.gain.value=0;
          bus.connect(this.out);
          this.buses[name]=bus;
        }
        this.ready=Promise.all(['kikai','tsukiyo','matsuri'].map(async name=>{
          const buffer=await score.decode(ctx,name);
          if(name==='kikai') this.effects=buffer;
          return [name,buffer];
        })).then(entries=>{
          this.score=score.start(ctx,this.buses.music,Object.fromEntries(entries));
          score.select(ctx,this.score,this.mode||'tsukiyo');
        }).catch(()=>{this.error=true;});
      }
      if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
    }
    toggleMute() {
      this.options.muted=!this.options.muted;
      if(this.options.muted) this.stopVoice();
      if(!this.options.muted) this.unlock();
      if(this.ctx) this.out.gain.setTargetAtTime(this.options.muted?0:.81,this.ctx.currentTime,.006);
    }
    stopVoice() {
      this.cue=null;
      if(this.voice) {
        const now=this.ctx.currentTime;
        this.voiceGain.gain.setTargetAtTime(0,now,.012);
        this.voice.stop(now+.06);
        this.voice=null;
      }
    }
    async speak(from,to) {
      this.stopVoice();
      if(!this.ctx||this.options.muted||!this.options.sound) return;
      const cue=this.cue={};
      const buffer=await (this.lines??=score.decode(this.ctx,'daruma').catch(()=>null));
      if(!buffer||cue!==this.cue||this.options.muted||!this.options.sound) return;
      const source=this.voice=this.ctx.createBufferSource();
      source.buffer=buffer;
      this.voiceGain=this.ctx.createGain();
      this.voiceGain.gain.value=1.7;
      source.connect(this.voiceGain).connect(this.out);
      source.onended=()=>{ if(this.voice===source) this.voice=null; };
      source.start(0,from,to-from);
    }
    mix(playing,lesson=false) {
      if(!this.ctx) return;
      for(const name of ['sound','music']) {
        const bus=this.buses[name];
        // Keep the bed steady between lines, even while waiting for input.
        const volume=lesson ? (name==='music' ? .48 : .65) : 1;
        const target=this.options[name]&&(name==='sound'||playing)?volume:0;
        if(bus.level===target) continue;
        bus.gain.setTargetAtTime(target,this.ctx.currentTime,target ? .04 : .016);
        bus.level=target;
      }
    }
    silence() {
      this.stopVoice();
      this.alive=false;
      this.mix(false);
      if(this.ctx?.state==='running') this.ctx.suspend().catch(()=>{});
    }
    sfx(k,p,chain=1) {
      const ctx=this.ctx;
      if(this.options.muted||!ctx||!this.effects||!this.options.sound||ctx.state!=='running'||!fx[k]) return;
      if(k==='award'&&p==='miss') return;
      const [id,gap,level]=fx[k],at=ctx.currentTime;
      if(at-(this.last[id]??-1)<gap) return;
      this.last[id]=at;
      const src=ctx.createBufferSource(),volume=ctx.createGain();
      src.buffer=this.effects;
      if(['ping','land','loss','pay','fire'].includes(k))
        src.playbackRate.value=(.96+Math.random()*.08)*(k==='pay'?1+Math.min(12,chain-1)*.018:1);
      const x=p?.coin?.x??p?.x??p?.peg?.x;
      volume.gain.value=level;
      src.connect(volume);
      if(x!==undefined&&ctx.createStereoPanner) {
        const pan=ctx.createStereoPanner();
        pan.pan.value=Math.min(.65,Math.max(-.65,(x-480)/730));
        volume.connect(pan).connect(this.buses.sound);
      } else volume.connect(this.buses.sound);
      const pad=this.effects.duration>16.02?1105/48000:0;
      src.start(at,2*id+pad,length[id]);
    }
    update(s,playing,lesson=false) {
      if(!this.ctx) return;
      this.mix(playing,lesson);
      this.alive=playing&&this.options.music;
      if(!this.alive) return;
      this.mode=score.scene(s);
      score.select(this.ctx,this.score,this.mode);
    }
  }
  root.GoldAudio=Sound;
})(globalThis);

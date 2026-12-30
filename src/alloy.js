// Special metals live on the same bed as ordinary pieces. All delayed
// impulses, fuses and bonds are stored on the participating coins.
(function(root){
  'use strict';
  const catalog={
    bomb:['爆',2,'#ff694d','着地から一秒後に爆発。近くの塔も崩す。'],
    frost:['氷',2,'#8cf3ff','近くの金貨を二秒間凍結し、まとめて押す。'],
    prism:['虹',1,'#ff9edd','台上で最初に触れた特殊貨に変化。'],
    eater:['吸',1,'#d197ff','近くの普通金貨を三枚まで吸収。一枚につき価値＋三。'],
    tether:['鎖',2,'#b4b9ff','近くの金貨三枚を四秒間鎖でつなぐ。'],
    brood:['裂',1,'#99e975','手前で回収すると金貨を三枚放つ。'],
    crown:['冠',1,'#fff176','連続回収数と同じ価値。最大十二枚。'],
    ghost:['幽',2,'#8be6cb','無印の釘をすり抜け、押し台で実体化。']
  };
  const types=Object.keys(catalog);
  const ordinary=c=>!c.item&&c.kind==='gold';
  const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function activate(m,c) {
    const s=m.s;
    if(c.kind==='bomb') c.fuse=s.t+60;
    if(c.kind==='frost'||c.kind==='tether'){
      const ice=c.kind==='frost';
      const picks=s.bed.filter(b=>b!==c&&!b.item&&b.kind!=='heavy'&&near(b,c)<(ice?106:145))
        .sort((a,b)=>near(a,c)-near(b,c)).slice(0,ice?8:3);
      for(const b of picks) b.bond={id:c.id,dx:b.x-c.x,dz:b.z-c.z,until:s.t+(ice?120:240),ice};
    }
  }
  function detonate(m,c) {
    const s=m.s;
    delete c.fuse;
    for(const b of s.bed){
      const distance=near(b,c);
      if(!distance||distance>205) continue;
      const power=(1-distance/205)*510/(distance*b.mass);
      b.vx+=(b.x-c.x)*power;
      b.vz+=(b.z-c.z)*power+60;
      if(b.fuse) b.fuse=Math.min(b.fuse,s.t+8);
    }
    m.topple(c.x,155);
    m.emit('detonate',c);
    s.motion=40;
  }
  function tick(m) {
    const s=m.s;
    for(const c of s.bed.slice()){
      if(c.kick&&s.t>=c.kick){
        c.vz+=215;c.vx+=c.id%2?110:-110;
        delete c.kick;s.motion=32;
      }
      if(c.fuse&&s.t>=c.fuse) detonate(m,c);
      if(c.bond){
        const link=c.bond,a=s.bed.find(b=>b.id===link.id);
        if(!a||link.until<=s.t){delete c.bond;continue;}
        for(const [axis,offset] of [['x','dx'],['z','dz']]){
          const v='v'+axis;
          const delta=a[axis]+link[offset]-c[axis];
          const impulse=Math.max(-65,Math.min(65,delta*(link.ice?5:1.3)+(a[v]-c[v])*(link.ice?.42:.15)));
          c[v]+=impulse;a[v]-=impulse;
        }
        s.motion=12;
      }
      if(c.kind==='prism'){
        const source=s.bed.find(b=>!b.item&&!['gold','lead','heavy','prism'].includes(b.kind)&&near(c,b)<=c.r+b.r+1);
        if(source){
          c.kind=source.kind;c.minted=s.t;
          activate(m,c);
          root.GoldForge.landed(m,c);
          if(c.kind==='thunder') m.topple(c.x,185);
          m.emit('mintBed',c);
        }
      }else if(c.kind==='eater'&&(c.meals||0)<3&&s.t%18===0){
        const i=s.bed.findIndex(b=>ordinary(b)&&near(c,b)<72);
        if(i>=0){
          s.bed.splice(i,1);c.meals=(c.meals||0)+1;
          c.r=20+c.meals*2;s.motion=30;
          m.emit('mintBed',c);
        }
      }
    }
  }
  function valid(c,t) {
    const deadline=(v,n)=>Number.isSafeInteger(v)&&v>=0&&v<=t+n;
    const b=c.bond;
    return (c.fuse===undefined||c.kind==='bomb'&&deadline(c.fuse,60))&&
      (c.kick===undefined||deadline(c.kick,24))&&
      (c.meals===undefined||c.kind==='eater'&&[1,2,3].includes(c.meals))&&
      (b===undefined||b&&Number.isSafeInteger(b.id)&&b.id>0&&b.id!==c.id&&
        typeof b.ice==='boolean'&&deadline(b.until,240)&&[b.dx,b.dz].every(v=>Number.isFinite(v)&&Math.abs(v)<=145));
  }
  const api={catalog,types,activate,detonate,tick,valid};
  root.GoldAlloy=api;
  if(typeof module!=='undefined') module.exports=api;
})(globalThis);

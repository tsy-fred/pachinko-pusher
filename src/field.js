(function (root) {
  'use strict';
  const { W, H, targets, clamp }=root.GoldBoard;
  const { FULL, muzzle }=root.GoldMachine;
  const { gold, brass, jade, red, steel, TAU, serif, vert, hor, path, box, disc, label, glow, screw, star, stamp, pin, token, reels }=root.GoldDraw;
  const wave = n => Math.sin(n)*.5+.5;

  // Shallow gilt engraving behind the glass. It is part of the static
  // backing, never an obstacle or an indicator. Preserve the sky at the top.
  function inlay(c,v,s) {
    const py=v.rise;
    c.save();
    c.translate(480,156*py);
    c.scale(1,Math.min(1.08,py*.57));
    const tint=vert(c,-232,470,['#e3c78b00','#dfb56b42','#d8a55a60','#dbb57f21']);
    for(const radius of [204,210,226,229]){
      disc(c,0,0,radius,null,tint,radius===210?2.6:1.4);
    }
    for(let i=0;i<96;i++){
      c.rotate(TAU/96);
      const long=i%4===0;
      path(c,[0,-225,0,long?-211:-219],null,tint,long?2.3:1.3);
      if(i%2) continue;
      const r=long?93:133;
      path(c,[-4,-201,0,-r,4,-201],i%6===0?'#efa54d14':'#d7ac6509');
    }
    for(const x of [-1,1]){
      c.save();c.scale(x,1);
      for(let j=0;j<3;j++){
        const r=255+j*16;
        c.beginPath();c.arc(0,0,r,.25+j*.06,.82-j*.12);
        fillArc(c,tint,2);
      }
      c.restore();
    }
    c.restore();
    // Recessed cloud scrolls and a fine ruled fillet on the two uprights.
    for(const sign of [-1,1]) {
      c.save();
      if(sign<0){ c.translate(W,0);c.scale(-1,1); }
      const shade=hor(c,0,65,['#0e0c09bb','#0a0e0f55','#11202400']);
      box(c,0,16,65,v.shelf-15,0,shade);
      for(const dx of [10,15]) path(c,[dx,27,dx,v.shelf-26],null,'#b88c4855',1.5);
      for(const i of [0,1]){
        c.save();c.translate(0,(i?265:113)*py);
        c.scale(1,Math.min(1,py*.72));
        const scroll=new Path2D('M14 -43H53C99 -43 93 1 67 -1C39 -2 54 -34 69 -22C75 -17 70 -11 65 -13M83 -21H130Q141 -21 149 -12H113M14 -34H48M14 7H77Q97 7 107 -5H167M14 15H55M88 15H116M158 -14H189');
        c.strokeStyle='#b28c5557';c.lineWidth=2.1;c.stroke(scroll);
        c.restore();
      }
      c.restore();
    }
    if(!root.GoldBoard.hasReels(s.level)) return;
    // Keep both side targets distinct even with all of the lamps off.
    for(const p of root.GoldBoard.boardFor(s).pegs) {
      if(!['sun','moon'].includes(p.kind)) continue;
      c.save();c.translate(p.x,p.y*py);
      const hue=targets[p.kind].color;
      for(let i=0;i<16;i++) {
        c.rotate(TAU/16);
        path(c,[0,-30,0,i%2?-33:-39],null,hue+'94',1.7);
      }
      disc(c,0,0,29.5,null,hue+'8c',1.4);
      c.restore();
    }
  }
  function fillArc(c,color,width) {
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  function fixed(c, view, s) {
    const py = view.rise;
    const { pegs, rails } = root.GoldBoard.boardFor(s);
    // Overhead rail. The player sees the same coordinates as the muzzle.
    box(c,29,0,W-58,17,8,vert(c,0,17,brass),'#35180a',2);
    box(c,44,4,W-88,8,5,'#1b100a');
    for (let i=0; i<=48; i++) {
      const x=50+i*860/48;
      path(c,[x,8,x,i%4 ? 12 : 16],null,'#e8b563',i%4 ? 1.3 : 2.4);
    }
    for (const x of [32,W-32]) screw(c,x,10,6);
    c.lineCap='round';
    for(const rail of rails) {
      const {x,y,X,Y}=rail;
      const pts=[x,y*py,X,Y*py];
      path(c,pts,null,'#1a0e08',18);
      path(c,pts,null,hor(c,Math.min(x,X),Math.abs(X-x),gold),14);
      path(c,[x-1,y*py-2,X-1,Y*py-2],null,'#ffe9a0',3);
      screw(c,x,y*py,5);
      screw(c,X,Y*py,5);
    }
    for(const p of pegs) {
      if(!p.kind&&!p.spring&&!p.cam) stamp(c,pin,p.x,p.y*py);
      if(p.cam) {
        box(c,p.x-26,p.y*py-3,52,6,3,'#0f1218bb','#9cb5b36b',1);
      }
      if(p.kind==='forge') {
        const y=p.y*py;
        box(c,p.x-57,y-6,114,12,5,vert(c,y-6,12,brass),'#181512',2);
        box(c,p.x-48,y-3,96,6,3,'#171717');
        for(const sign of [-1,1]) screw(c,p.x+sign*53,y,3.8);
      }
    }
  }
  function tracer(c,s,v,peg,t) {
    const b=s.build;
    const from=peg.kind==='moon'?1:2;
    const lit=b.marks&from;
    const tint=targets[peg.kind].color;
    const sign=from===1?-1:1;
    const x=peg.x,y=peg.y*v.rise,X=root.GoldBoard.luckX(s)+sign*23,Y=236*v.rise;
    const point=u=>[x+(X-x)*u,y+(Y-y)*Math.sin(u*Math.PI/2)];
    const pts=[];
    for(let j=0;j<=30;j++) pts.push(...point(j/30));
    path(c,pts,null,'#090c0daa',8);
    path(c,pts,null,lit?tint+'a6':'#94836c87',2.1);
    for(let n=0;n<3;n++) {
      const [px,py]=point(.31+n*.22);
      disc(c,px,py,lit?4:2.4,lit?tint:'#baa687', '#241b13',1);
      if(lit) glow(c,px,py,13,tint,.45);
    }
    if(lit) {
      const [px,py]=point((t*.55)%1);
      glow(c,px,py,17,tint,.8);
      disc(c,px,py,2.6,'#fff6de');
    }
  }
  function stampedWheel(c,s,p,t,lit,py) {
    const y=p.y*py, x=p.x;
    const side=x<480?0:1;
    const b=s.build, end=b.timers['wheel'+side]||0;
    const [,,color]=root.GoldForge.coins[b.wheel[side]];
    c.save();
    c.translate(x,y);
    if(p.slap) glow(c,0,0,50,'#ffe5bb',.74);
    if(end<=s.t) glow(c,0,0,34,color,.52);
    c.save();
    c.rotate(p.turn+(side?-1:1)*lit);
    if(!root.GoldSculptures.wheel(c)) stamp(c,root.GoldDraw.brassGear,0,0,51,51);
    c.restore();
    disc(c,0,0,18,'#171714',end>s.t?'#80745e':color,2.5);
    if(end>s.t) {
      const duration=root.GoldForge.has(b,'clutch')?300:600;
      c.beginPath();
      c.arc(0,0,18,-Math.PI*.5,TAU*(.75-(end-s.t)/duration));
      c.lineWidth=3.2;c.strokeStyle=color;c.stroke();
    }
    c.save();
    if(end>s.t) c.globalAlpha*=.48;
    token(c,{kind:b.wheel[side],id:0},0,0,16,1);
    c.restore();
    if(lit) glow(c,0,0,47,color,.7*lit);
    c.restore();
  }
  function observatory(c,s,v,t,topic) {
    const {rise}=v;
    const b=s.build;
    const open=!!b.open;
    if(root.GoldBoard.hasReels(s.level)) {
      for(const p of root.GoldBoard.boardFor(s).pegs) if(['moon','sun'].includes(p.kind)) tracer(c,s,v,p,t);
      for(const side of [-1,1]) {
        const x=side<0?50:600, active=(side<0?1:2)&b.marks;
        const color=side<0?targets.moon.color:targets.sun.color;
        box(c,x,5,310,7,3,b.cooldown>s.t?'#766754':active?color:color+'87');
        const X=side<0?360:600;
        path(c,[X-6,14,X,22,X+6,14],color);
        if(active) glow(c,side<0?240:720,11,42,color,.45);
      }
      if(open) box(c,365,6,230,6,2,'#ffe896');
      if(root.GoldBoard.swinging(b)||b.glide) {
        const y=236*rise;
        box(c,412,y-5,136,10,5,vert(c,y-5,10,brass),'#170f09',2);
        box(c,416,y-2,128,4,2,'#28170f');
        for(let j=0;j<=8;j++) {
          const x=420+15*j;
          path(c,[x,y+5,x,y+(j%4?9:14)],null,'#ebc68c',1.6);
        }
      }
      const z=clamp(.94*rise,.8,.95);
      reels(c,s,480,154*rise,z,t);
      const y=154*rise-45*z;
      c.save();c.translate(480,y);c.scale(z,z);
      box(c,-85,-13,170,25,12,vert(c,-12,24,brass),'#2b1507',2.2);
      box(c,-81,-10,162,19,10,'#1a110b',topic==='reels'?'#fff8ac':'#693710',topic==='reels'?3:1);
      for(let i=0;i<6;i++) {
        const x=(i-2.5)*26,lit=b.festival||i<b.lights;
        disc(c,x,0,7.6,vert(c,-8,16,lit?['#fffbc8','#ffbf24','#ff7215']:['#604a35','#1b120e','#2f2118']),'#af8144',1.6);
        disc(c,x-2.1,-2,2.25,lit?'#fffbe1':'#88603c');
        if(lit) glow(c,x,0,19,'#ffb84d',.52);
      }
      c.restore();
    } else {
      const y=154*rise;
      box(c,384,y-30,192,60,15,vert(c,y-30,60,brass),'#170f09',3);
      box(c,390,y-24,180,48,12,'#171b1c','#553724',2);
      label(c,'千 本 扇',480,y-4,25,'#efd7a4');
      box(c,410,y+13,140,5,2,'#574b3b');
      box(c,410,y+13,140*Math.min(1,s.earned/root.GoldBoard.stageGoal(s)),5,2,'#ffb66c');
    }
  }
  function bumper(c, x, y, p, lit, t, large, wait) {
    const {glyph, color} = targets[p.kind];
    c.save();
    c.translate(x,y);
    const pulse = 1 + .13 * lit;
    c.scale(pulse,pulse);
    const a = wait ? .1 : .6+.35*wave(4*t+x);
    glow(c,0,0,51,color,wait?.1:.18+.51*a);
    disc(c,0,4,25,'#1c0f0bc4');
    disc(c,0,0,24,vert(c,-23,46,gold),'#411a0b',2);
    disc(c,0,0,20,vert(c,-20,40,['#1c1714','#0f1315',color+'80']),'#402005',2);
    disc(c,0,0,18,null,wait?'#857462':color,2);
    if (lit) {
      disc(c,0,0,26+(1-lit)*20,null,color+Math.floor(lit*255).toString(16).padStart(2,'0'),3);
      glow(c,0,0,34,color,lit*.8);
    }
    for(let i=0;i<4;i++) {
      const r=i*TAU/4+t*.63;
      disc(c,Math.cos(r)*21.6,Math.sin(r)*21.6,1.8,'#fff3b9');
    }
    label(c,glyph,0,1,large?28:25,wait?'#baaa92':color,serif,'#220a04');
    c.restore();
  }
  function gun(c, s, view, t, topic) {
    const { rise } = view;
    const a=s.angle * Math.PI / 180;
    const m=muzzle(s);
    const y=12*rise;
    const tilt = Math.atan2(m.x-s.aim, m.y*rise-y);
    const length=Math.hypot(m.x-s.aim,m.y*rise-y);
    const kick = Math.max(0,s.nextShot-s.t-3)*.67;
    // Dotted sight predicts only the free arc, ending before the first bounce.
    if (s.bank) {
      for(let j=1;j<=5;j++) {
        const dt = j*.034;
        const x=m.x+340*Math.sin(a)*dt;
        const Y=(m.y+260*Math.cos(a)*dt+366*dt**2)*rise;
        if (x<15 || x>W-15) break;
        if (root.GoldBoard.boardFor(s).pegs.some(pin=>{
          const p=root.GoldBoard.position(pin,s);
          return p && (p.x-x)**2+(p.y*rise-Y)**2<(p.r+11)**2;
        })) break;
        disc(c,x,Y,2.7-j*.17,'#fffbc4');
      }
    }
    c.save();
    c.translate(s.aim,y);
    const hot=root.GoldForge.overheated(s);
    const model=root.GoldSculptures.turret(c,tilt,length,kick,hot);
    c.rotate(-tilt);
    c.translate(0,-kick);
    const l=length;
    if(!model) {
      box(c,-17,-1,34,l+1,6,hor(c,-17,34,brass),'#2a0d02',3);
      box(c,-15,3,30,l-7,3,hor(c,-15,30,red),'#511905',2);
      box(c,-22,l-4,44,9,4,hor(c,-22,44,brass),'#351607',2);
      disc(c,0,0,18,vert(c,-18,36,steel),'#260d03',3);
      star(c,0,0,11,'#ffe395');
    }
    if(hot) {
      glow(c,0,l*.6,84,'#ff330d',.38+.17*wave(t*9));
      for(const side of [-1,1]) {
        for(let j=0;j<5;j++) {
          const f=(t*1.6+j*.2+(side+1)*.07)%1;
          const x=side*(19+f*(20+j*5)),y=l+5-f*42;
          path(c,[x,y,x+side*6,y-8,x+side*3,y+2],j%2?'#ff6024':'#ffe582');
        }
      }
      glow(c,0,l,45,'#ff4a08',.8);
    } else glow(c,0,l+4,24,'#ffcf38',.27+.22*wave(t*5));
    c.restore();
    const heating=s.build.repeat>=2&&s.t-s.build.lastShot<150&&Math.abs(s.build.origin-s.aim)<84;
    if(s.build.cards.length<3&&(heating||topic==='heat')&&!s.fate.purify&&s.fate.rapid<=s.t&&!root.GoldForge.isHot(s)) {
      const X=s.aim+(s.aim>480?52:-52);
      box(c,X-31,18,62,17,4,'#301508',topic==='heat'?'#fff7b0':'#bb8d42',1.8);
      for(let j=0;j<6;j++) {
        const tint=!heating||j>=s.build.repeat?'#514437':j<4?'#ffdc89':'#ff7557';
        box(c,X-26+j*9,21,7,11,1,tint,'#392717',1);
      }
    }
    if(hot) {
      const x=s.aim+(s.aim>480?-175:175);
      box(c,x-91,16,182,39,9,'#650e08','#ffac55',3);
      label(c,'過熱・鉛のみ',x,36,25,'#fff4ba');
    }
    const slag=root.GoldForge.slag(s)&&!s.fate.purify;
    const next=slag||s.fate.debt||hot||s.run?.room===7&&(s.stats.shots-s.run.startShot+1)%4===0?'lead':
      s.fate.purify&&s.build.next==='lead'?'gold':s.build.next;
    if(next!=='gold') {
      const x=s.aim+(s.aim>480?-54:54),y=Math.max(35,18*rise);
      const kind=next;
      const hue=root.GoldForge.coins[kind][2];
      glow(c,x,y,33,hue,.38);
      token(c,{kind,id:0,overheated:slag||hot||s.fate.debt||s.run?.room===7},x,y,19.5,1);
      if(slag) path(c,[x-13,y+22,x,y+30,x+13,y+22],null,'#ff692f',5);
    }
  }
  function reserve(c,x,y,s,t,topic) {
    const full=s.charge===FULL;
    c.save();
    c.translate(x,y);
    box(c,-72,-18,144,36,10,vert(c,-18,36,brass),'#271105',2);
    box(c,-67,-13,134,26,9,'#1b1410','#955c1d',2);
    for(let j=0;j<FULL;j++) {
      const X = -25+j*24;
      const lit = j<s.charge;
      disc(c,X,0,8,lit?'#85ffbc':'#21382c','#9f7838',1.7);
      if(lit) glow(c,X,0,14,'#51ffb4',.6);
    }
    disc(c,-51,0,20,vert(c,-20,40,full?gold:steel),'#2d1408',2);
    disc(c,-51,0,16,full?'#972512':'#0c2e2d');
    label(c,'命',-51,1,25,full?'#fff4ae':'#a6ffdf',serif,'#15231f');
    if(topic==='reserve') box(c,-75,-22,151,44,14,null,'#fff6ab',3);
    if(full) glow(c,-51,0,35,'#ffeb34',.22+.4*wave(t*5));
    c.restore();
  }
  function guardian(c,view,s,reduced) {
    const g=root.GoldGuardian,side=g.lane(s);
    if(side){
      const x=side<0?35:600;
      box(c,x,1,325,24,9,'#93291dee','#ff9754',2);
      for(let i=0;i<9;i++) path(c,[x+9+i*34,21,x+24+i*34,5],null,'#ffb363',6);
    }
    const pins=g.pins(s);
    if(!pins.length||root.GoldSculptures.draw(c,view,s,pins,reduced)) return;
    // Keep the target readable if the sprite sheet is not available yet.
    for(const p of pins.reverse()){
      const y=p.y*view.rise;
      const tint=['#ff9054','#8eeddf','#ffdc66','#9ef89b','#ffd2a2','#ffe08b'][s.run.room-6];
      glow(c,p.x,y,p.r*1.8,tint,.48);
      disc(c,p.x,y,p.r+2,vert(c,y-p.r,p.r*2,brass),'#251505',3);
      disc(c,p.x,y,p.r-3,'#301920',tint,2);
      if(p.kind) label(c,g.names[s.run.room-6],p.x,y,29,tint);
      else star(c,p.x,y,7,tint);
    }
  }
  function draw(c,view,s,t,topic) {
    const { rise,mobile }=view;
    const { pegs }=root.GoldBoard.boardFor(s);
    if (s.fever) {
      glow(c,480,164*rise,260,'#ff5824',.26+.14*wave(t*6));
    }
    observatory(c,s,view,t,topic);
    for(let i=0;i<pegs.length;i++) {
      const p=root.GoldBoard.position(pegs[i],s);
      if(!p) continue;
      if(p.cam) {
        stamp(c,pin,p.x,p.y*rise);
        disc(c,p.x,p.y*rise,7,vert(c,p.y*rise-7,14,['#e6fff9','#7fcfd1','#205369']),'#c2f5f2',1);
        disc(c,p.x-2,p.y*rise-2,2,'#fff');
      }
      if (p.spring) {
        stamp(c,pin,p.x,p.y*rise);
        const a=Math.max(0,1-(s.t-(s.hits[i]??-100))/19);
        const y=p.y*rise;
        disc(c,p.x,y,7.5,vert(c,y-7,14,red),'#fbd878',1.7);
        star(c,p.x,y,5,'#ffedbc');
        if(a) glow(c,p.x,y,31,'#ffe068',a);
        for(const side of [-1,1]) {
          const x=p.x+side*(19+9*a);
          path(c,[x,y-5,x+side*7,y,x,y+5],null,'#f4bb57',2.2+2*a);
        }
      }
      if(p.kind) {
        const lit = Math.max(0,1-(s.t - (s.hits[i] ?? -100))/17);
        const b=s.build;
        if(p.kind==='forge') { stampedWheel(c,s,p,t,lit,rise); continue; }
        const bit=p.kind==='moon'?1:p.kind==='sun'?2:0;
        const waiting=(b.timers[p.kind]||0)>s.t || (bit&&b.cooldown>s.t) || (p.kind==='spin'&&!b.open);
        const on=(bit&b.marks)||(p.kind==='spin'&&b.open);
        const y=p.y*rise;
        if(on) glow(c,p.x,y,55,targets[p.kind].color,.62);
        bumper(c,p.x,y,p,lit,t,mobile,waiting);
        if(on) {
          c.beginPath();
          const ratio=bit?1:(b.open-s.t)/(b.open-b.openedAt);
          c.arc(p.x,y,30,-Math.PI/2,TAU*(ratio-.25));
          c.strokeStyle=bit?targets[p.kind].color:'#ffe4a4';c.lineWidth=4;c.stroke();
          if(bit) {
            disc(c,p.x+21,y-18,10,'#14221c','#dcffcf',1.5);
            path(c,[p.x+16,y-18,p.x+20,y-14,p.x+26,y-22],null,'#e2ffbc',2.7);
          }
        }
        if(p.kind==='spin'&&!b.open) {
          box(c,p.x+11,y+8,19,16,4,'#453a2e','#e7ca94',2);
          box(c,p.x+15,y+1,11,11,5,null,'#ecd3a3',2.8);
          disc(c,p.x+20.5,y+15,2.3,'#e7ca94');
        }
      }
    }
    gun(c,s,view,t,topic);
  }
  function air(c,view,s) {
    for(const b of s.air) {
      const x=b.x,y=b.y*view.rise,r=b.r;
      const chance=b.id===s.build.solo;
      const recent = b.id===s.lastPaid||chance;
      const heavy = b.kind==='heavy';
      if (recent || heavy) {
        const hue = chance?'#ffdd6a':heavy?'#ff7053':'#7cfff1';
        glow(c,x,y,r*2.22,hue,.51);
        disc(c,x,y,r+3,null,hue,2.5);
        if(chance) disc(c,x,y,r+7,null,'#fff3bb',2.8);
      }
      if(b.paid && (b.kind==='lead'&&!b.overheated||b.kind==='twin'&&!b.split)) {
        const n=root.GoldForge.has(s.build,'sieve')?2:3;
        for(let i=0;i<n;i++) disc(c,x+(i-(n-1)/2)*11,y+r+7,4,i<b.touched.length?'#ffdc8a':'#493d32','#e3d5af',1);
      }
      if (b.kind==='festival') glow(c,x,y,38,'#ff831a',.83);
      token(c,b,x,y,r,.96, b.kind==='gold'?b.spin:0);
    }
  }
  root.GoldField = {inlay,guardian,fixed,draw,reserve,air};
})(globalThis);

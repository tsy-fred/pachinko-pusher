(function(root) {
  'use strict';
  const {W,H,END,clamp} = root.GoldBoard;
  const {FEVER} = root.GoldMachine;
  const {TAU, brass, red, vert, path, box, disc, label, glow, star, screw, stamp, brassGear} = root.GoldDraw;
  const {trayFloor,rack,tx} = root.GoldTray;
  const field = root.GoldField;
  const wave = n => .5+.5*Math.sin(n);
  const $ = id=>document.getElementById(id);

  function geometry(mobile,w,h,compact) {
    const y=$('cabinet').classList.contains('standby')?310:444;
    const frame = mobile ? {x:36, y, width:928, pixels:h-y-(y===310?420:664)} :
      {x:(w-1076)/2, y:248, width:1076, pixels:611};
    const u=frame.width/W;
    const height=frame.pixels/u;
    const depth=mobile ? clamp(height*.00088,.82,1.14) : .57;
    // Keep the pin simulation invariant when reserving space for the shelf.
    const pinHeight=height-(mobile ? 78 : 54)-END*depth;
    const d=depth*.9, base=height-(mobile ? 78 : 54)-END*d;
    const shelf=base-root.GoldBoard.SHELF*d-24;
    return { ...frame, u, height, d, base, shelf, physicalRise:pinHeight/H, rise:shelf/H, mobile, compact, w, h };
  }
  function enter(c,v) {
    c.save();
    c.translate(v.x,v.y);
    c.scale(v.u,v.u);
    c.beginPath();
    c.rect(0,0,W,v.height);
    c.clip();
  }
  function ornament(c) {
    c.save();c.translate(500,233);
    for(const side of [-1,1]) {
      c.save();c.scale(side,1);
      box(c,30,-10,151,20,6,vert(c,-10,20,brass),'#391808',2);
      for(let i=0;i<4;i++) {
        const y=-31+i*16,dx=i===0||i===3?0:24;
        path(c,[38,y*.4,86,y,144+dx,y,129+dx,y+10,83,y+10,44,y*.4+9],vert(c,y,14,brass),'#270f08',2.5);
      }
      for(const x of [106,161]){
        disc(c,x,0,x===106?20:13,vert(c,-18,35,brass),'#29130b',2);
        disc(c,x,0,x===106?14:8,vert(c,-9,20,red),'#552210',2);
        disc(c,x-2.8,-3.8,3.5,'#ffebb3');
      }
      c.restore();
    }
    disc(c,0,0,59,vert(c,-60,120,brass),'#261005',4);
    disc(c,0,0,51,vert(c,-49,99,['#462012','#923417','#50150c']),'#edc37e',2);
    for(let i=0;i<20;i++){
      c.rotate(TAU/20);
      path(c,[0,-14,-5,-36,-3,-43,0,-47,3,-43,5,-36],vert(c,-47,32,['#fce5a7','#b37332','#ffe095']),'#682b0b',1.3);
    }
    root.GoldDraw.token(c,{kind:'gold',id:0},0,0,21,1);
    c.restore();
  }
  function portrait(c,img,v) {
    // Reuse the same crown and vertical brass rails without scaling the mascot
    // non-uniformly or baking a second set of rules into the phone layout.
    const {h,x,y,width,pixels,w}=v;
    c.fillStyle='#441308';
    c.fillRect(0,0,w,h);
    c.drawImage(img,0,0,1536,248,0,0,w,162);
    c.drawImage(img,38,888,1460,65,0,157,w,y-155);
    // Keep Fuji in proportion. Only the quiet stretch of sky expands, not
    // the mountain, the sun, or the breaking waves near the copper rim.
    const top=Math.round(width*198/1076);
    const bottom=Math.round(width*210/1076);
    const limit=Math.round(v.base*v.u);
    c.drawImage(img,230,248,1076,198,x,y,width,top);
    c.drawImage(img,230,446,1076,190,x,y+top,width,limit-top-bottom);
    c.drawImage(img,230,636,1076,210,x,y+limit-bottom,width,bottom);
    c.drawImage(img,193,247,37,610,0,y,x,pixels);
    c.drawImage(img,1306,247,37,610,w-x,y,x,pixels);
    c.drawImage(img,0,862,1536,162,0,h-420,w,420);
    for (const Y of [161,307,y-3,h-419]) box(c,0,Y-6,w,12,1,vert(c,Y-6,12,brass),'#361300',2);
    if(y===310) ornament(c);
    for(const X of [22,w-22]) {
      for (let Y=y+32;Y<h-424;Y+=108) screw(c,X,Y,7);
    }
  }

  // Short phones have room beside the glass. Extend the walnut supports,
  // leaving the painted title, mascot, pegs and both shelves at 1:1.
  function widePhone(c,img,v) {
    const shift=(v.w-1536)/2;
    c.drawImage(img,shift,0,1536,1024);
    for(const mirror of [false,true]){
      c.save();
      if(mirror){ c.translate(v.w,0); c.scale(-1,1); }
      // Tile the quiet walnut strip with mirrored joins. Stretching the
      // painted lever sockets vertically made them look like stray pillars.
      for(let i=0;i<10;i++){
        c.save();c.translate(0,(i+i%2)*104);c.scale(1,i%2?-1:1);
        c.drawImage(img,470,889,445,52,0,0,v.x-34,104);
        c.restore();
      }
      box(c,18,0,v.x-51,864,0,root.GoldDraw.hor(c,18,v.x-51,['#1608009f','#100a0315','#44260f2b','#180b05ac']));
      box(c,38,22,v.x-86,820,20,null,'#c3753c77',2);
      c.drawImage(img,0,3,31,856,0,0,31,865);
      c.drawImage(img,191,245,39,616,v.x-39,0,39,865);
      for(const y of [8,854]) box(c,12,y-6,v.x-32,12,2,vert(c,y-6,12,brass),'#361300',2);
      for(const y of [22,224,419,636,840]){
        screw(c,17,y,8);
        screw(c,v.x-20,y,8);
      }
      c.restore();
    }
  }

  class Renderer {
    constructor(image,festival) {
      this.image=image;
      this.festival=festival;
      this.back=$('back').getContext('2d');
      this.c=$('scene').getContext('2d');
      this.effects=[];this.falls=[];
      this.show=new root.GoldSpectacle();
      this.level=-1;
      this.reduced=false;
      this.resize();
    }
    resize() {
      const {clientWidth: w,clientHeight: h}=$('viewport');
      if(!w||!h) return;
      const mobile = w/h<1.13;
      const idle=$('cabinet').classList.contains('standby');
      const compact=!idle&&h<=560&&w/h>=1.48;
      const cw=mobile?1000:compact?clamp(2*Math.floor(w*550/h),1792,2376):1536;
      const ch=mobile?clamp(Math.floor(h*cw/w),idle?1470:1770,2330):idle?1024:compact?1100:1240;
      const fit=Math.min(w/cw,h/ch)*(mobile?.997:compact?.988:.963);
      const el=$('cabinet');
      el.classList.toggle('portrait',mobile);
      el.classList.toggle('compact',compact);
      el.style.width=cw+'px';
      el.style.height=ch+'px';
      el.style.transform='translate('+((w-cw*fit)/2)+'px,'+((h-ch*fit)/2)+'px) scale('+fit+')';
      const v=this.view=geometry(mobile,cw,ch,compact);
      el.style.setProperty('--wing',v.x+'px');
      el.style.setProperty('--hit',(44/fit)+'px');
      el.style.setProperty('--target',(52/fit)+'px');
      el.style.setProperty('--gap6',(6/fit)+'px');
      el.style.setProperty('--gap4',(4/fit)+'px');
      el.style.setProperty('--screen-px',(1/fit)+'px');
      this.show.resize(v,w,h,fit);
      $('playfield').style.inset=v.y+'px '+v.x+'px '+((mobile||compact?ch:1024)-v.y-v.pixels)+'px';
      const ratio=clamp(fit*(window.devicePixelRatio||1),.65,1.7);
      for(const c of [this.c,this.back]) {
        c.canvas.width=Math.round(cw*ratio);
        c.canvas.height=Math.round(ch*ratio);
        c.setTransform(c.canvas.width/cw,0,0,c.canvas.height/ch,0,0);
        c.lineJoin=c.lineCap='round';
      }
      this.level=-1;
    }
    background(s) {
      const c=this.back,v=this.view;
      this.hot=!!s.fever && this.festival.naturalWidth>0;
      const img=this.hot?this.festival:this.image;
      if(v.mobile) portrait(c,img,v);
      else if(v.compact) widePhone(c,img,v);
      else c.drawImage(img,0,0,v.w,1024);
      enter(c,v);
      field.inlay(c,v,s);
      if(!this.hot) field.fixed(c,v,s);
      trayFloor(c,v);
      c.restore();
      this.level=s.level;
      this.layout=s.run?.layout;
      this.idlePile=null;
    }
    burst(x,y,count,color,power=1) {
      if (this.reduced) return;
      for(let i=0;i<count&&this.effects.length<186;i++) {
        const a=Math.random()*TAU, speed=(30+Math.random()*165)*power;
        this.effects.push({ x,y,age:0,d: .25+Math.random()*.44, vx:speed*Math.cos(a),vy:speed*Math.sin(a)-66, color });
      }
    }
    event(s,k,p) {
      const v=this.view;
      this.barker.event(s,k,p);
      if(k==='detonate'||k==='chargedSlap'||k==='cascade'){
        this.burst(tx(p.x,p.z),v.base+p.z*v.d,38,k==='detonate'?'#ff6745':'#ffdf71',1.5);
      }
      if(k==='topple'&&!this.reduced) this.falls.push({board:s,coin:{...p},at:s.t});
      if(!this.reduced) this.show.event(s,k,p);
      if(k==='mint'&&p.y!==undefined) this.burst(p.x,p.y,10,root.GoldForge.coins[p.kind][2]);
      if(k==='ping') this.burst(p.x,p.y*v.rise,4,'#ffef9a',.6);
      if(k==='target') {
        const hit=p.peg||root.GoldBoard.boardFor(s).pegs[p.i];
        this.burst(hit.x,hit.y*v.rise,11,'#ffcb63');
      }
      if(k==='pay' && p.coin) {
        const x=tx(p.coin.x,END), y=v.height-34;
        this.burst(x,y,9,'#ffe866');
        const nearby=this.effects.find(e=>e.amount && e.age<.31 && Math.abs(x-e.x)<74);
        if(nearby) {
          nearby.amount+=p.amount;
          nearby.age=0;
        } else this.effects.push({x,y,age:0,d:.85,amount:p.amount,vx:0,vy:-89,color:'#ffed87'});
      }
      if(k==='award' && p!=='miss') this.burst(W/2,154*v.rise,47,'#ffdc6e',1.65);
      if(k==='loss') this.burst(tx(p.x,p.z),v.base+p.z*v.d,6,'#ff5141',.45);
      if(k==='fire') this.burst(p.x,p.y*v.rise,6,'#fff0c7',.44);
      if(k==='land') this.burst(tx(p.x,p.z),v.base+p.z*v.d,4,'#f8e9a0',.48);
      if(k==='topple'||k==='pickup'||k==='mintBed') this.burst(tx(p.x,p.z),v.base+p.z*v.d,19,'#ffdf84',1.2);
    }
    fx(c,v,s,t,dt) {
      if(s.fever && !this.reduced) {
        const count = s.fever > FEVER-142 ? 70:24;
        for(let i=0;i<count;i++) {
          const a=t*2+i;
          const x=(i*277.9+14*Math.sin(a))%W;
          const y=(i*89.1+t*(91+(i%5)*17))%(v.base+16);
          c.save();
          c.translate(x,y);
          c.rotate(a);
          c.fillStyle=['#ffb223','#ff562c','#88faef','#fff2a5'][i%4];
          c.fillRect(-3,-4,5,9*Math.sin(a*2));
          c.restore();
        }
      }
      for(let i=this.effects.length-1;i>=0;i--) {
        const p=this.effects[i];
        const f=(p.age+=dt)/p.d;
        if(f>=1) { this.effects.splice(i,1); continue; }
        const x=p.x+p.vx*p.age,y=p.y+p.vy*p.age;
        c.globalAlpha=1-f**2;
        if(p.amount) label(c,'+'+p.amount,clamp(x,39,W-39),y,v.mobile?41:27,p.color,'system-ui, sans-serif','#4c1807');
        else star(c,x,y+176*p.age*p.age,(1-f)*6+1,p.color);
        c.globalAlpha=1;
      }
    }
    draw(s,t,dt,idle=false) {
      const c=this.c, v=this.view;
      if(this.level!==s.level || this.layout!==s.run?.layout || this.hot!==(s.fever>0 && this.festival.naturalWidth>0)) this.background(s);
      const motion=this.reduced ? 1:t;
      c.clearRect(0,0,v.w,v.h);
      const voice=!idle&&this.barker.read(s);
      const talk=$('talk');
      if(talk.hidden!==!voice) talk.hidden=!voice;
      if(voice) root.GoldLanguage.write(talk,voice.line);
      const topic=voice?.topic||'';
      if(talk.dataset.topic!==topic) talk.dataset.topic=topic;
      crown(c,v,s,motion,idle,this.reduced,voice?.mood,topic);
      enter(c,v);
      // Festival fans slide out behind the pins, never in front of a collision.
      if(this.hot) field.fixed(c,v,s);
      field.draw(c,v,s,motion,topic);
      if(s.run?.guard) field.guardian(c,v,s,this.reduced);
      if(idle && !this.idlePile) {
        this.idlePile=root.GoldTray.paintPile(v,s);
      }
      const quiet=idle||!$('shade').hidden||!$('daruma-help').hidden||!$('finish').hidden;
      rack(c,v,s,motion,idle ? this.idlePile : null,!quiet&&!this.reduced);
      if([12,13].includes(this.preview)&&!root.GoldFate.blocked(s,this.preview)){
        for(const b of root.GoldFate.preview(s,this.preview)){
          disc(c,tx(b.x,b.z),v.base+v.d*b.z-2,15,'#a8212880','#ffb3a0',2);
        }
      }
      this.falls=this.falls.filter(f=>f.board===s&&s.t-f.at<72);
      for(const f of this.falls) root.GoldTray.collapse(c,v,f.coin,s.t-f.at);
      this.fx(c,v,s,motion,dt);
      field.air(c,v,s);
      const b=s.build;
      const playing=s.status==='play'||s.status==='vault';
      if(!idle&&playing&&b.chain>=3&&s.t-b.lastDrop<60){
        const big=b.combo>=40;
        const y=v.shelf-32;
        const flip=this.reduced?0:clamp(1-(s.t-b.lastDrop)/9,0,1);
        box(c,316,y-23,328,46,6,vert(c,y-23,46,brass),'#301705',2);
        box(c,321,y-19,318,38,3,'#201913');
        c.save();
        c.translate(480,y);
        c.scale(1,1-.8*Math.sin(flip*Math.PI));
        c.translate(-480,-y);
        label(c,(big?'大連鎖 ':'')+b.chain+' 連　＋'+(b.combo||0),480,y,28,big?'#ffe379':'#fff2ce');
        c.restore();
        path(c,[321,y,639,y],null,'#0007',2);
        for(let i=0;i<Math.min(15,b.chain);i++) for(const x of [9,951])
          disc(c,x,v.base-i*18,5,'#ffcb57','#fff6c8',1);
      }
      if(playing) this.show.surface(c,v,s,this.reduced);
      c.restore();
      const n=(s.t-s.lastBump)/21;
      const shock=this.show.draw(s,v,quiet,this.reduced);
      const slap=n<1&&!this.reduced&&!quiet ? Math.sin(17*n+.9)*12*s.side*(1-n)**2 : 0;
      if(slap||shock||this.shaking) {
        const dx=slap+(shock?.x||0), dy=Math.abs(slap*.22)+(shock?.y||0);
        this.shaking=!!(dx||dy);
        for(const cv of [this.c.canvas,this.back.canvas]) {
          cv.style.translate=this.shaking?dx+'px '+dy+'px':'';
        }
      }
    }
  }

  function gauge(c,x,y,angle,lit,ratio) {
    c.save();
    c.translate(x,y);
    disc(c,0,0,39,vert(c,-40,80,lit?['#fdad59','#fff89e','#ffb22f']:['#aa8455','#f1dfba','#d6b583']),'#5f3514',2);
    c.beginPath();
    c.arc(0,0,33,2.41,7.0);
    c.strokeStyle='#9a632b';
    c.lineWidth=1.3;
    c.stroke();
    if (lit) {
      c.beginPath();
      c.arc(0,0,30,2.41,2.41+ratio*4.58);
      c.strokeStyle='#dc2d0c';
      c.lineWidth=5;
      c.stroke();
    }
    for(let i=0;i<=20;i++) {
      const r=2.41+4.58*i/20;
      const len=i%5 ? 30:26;
      path(c,[len*Math.cos(r),len*Math.sin(r),34*Math.cos(r),34*Math.sin(r)],null,i>16?'#ba2c0a':'#301910',i%5?1.6:3);
    }
    c.rotate(angle);
    path(c,[-17,-2,8,-3,32,0,8,3,-17,2],'#202125','#301510',1);
    path(c,[12,0,30,0],null,'#bf2416',2.3);
    disc(c,0,0,8,'#23150b','#ecaf53',1.2);
    disc(c,-1,-1,4,'#69502f');
    disc(c,-2,-3,1.7,'#ffdf84');
    c.restore();
  }
  function fans(c,v,amount,t) {
    c.save();
    c.translate(v.x,v.y);
    c.scale(v.u,v.u);
    for(const sign of [-1,1]) {
      c.save();
      c.translate(sign<0?0:W,v.base*.65);
      c.scale(-sign,1);
      const span=amount*1.84;
      const r=96;
      for(let i=0;i<11;i++) {
        const a=-1.05+i*span/11;
        const b=a+span/11;
        path(c,[0,0,r*Math.cos(a),r*Math.sin(a),r*Math.cos(b),r*Math.sin(b)],i%2?'#7f1309':'#e24813','#ffbf51',1.1);
        path(c,[r*.84*Math.cos(a),r*.84*Math.sin(a),r*.84*Math.cos(b),r*.84*Math.sin(b)],null,'#ffcc4d',6);
        if(i%2) glow(c,r*Math.cos(a),r*Math.sin(a),15,'#ffd85a',wave(t*9+i));
      }
      c.restore();
    }
    c.restore();
  }

  function expression(c,mood,t,reduced) {
    const blink=!reduced&&t%4.7>4.55;
    if(!mood&&!blink) return;
    c.save();
    for(const side of [-1,1]) {
      c.save();
      c.translate(side<0?690:855,106);
      const shut=blink||mood==='laugh'||(mood==='wink'&&side>0);
      if(shut) {
        disc(c,0,0,38,vert(c,-38,75,brass),'#432017',2);
        path(c,[-29,7,-16,-6,0,-10,16,-6,29,7],null,'#2c1408',7);
        path(c,[-26,12,0,17,26,12],null,'#ffc862',2);
      } else if(mood==='star') {
        disc(c,0,0,27,'#7a270c','#fada72',3);
        star(c,0,0,25+5*wave(t*12),'#fff8a0');
      } else {
        const x=mood==='watch'?13*Math.sin(t*5):-side*5;
        const y=mood==='shock'?-5:7;
        disc(c,x,y,mood==='shock'?18:21,'#1a1212','#ae702d',2);
        disc(c,x-5,y-7,6,'#fff7ca');
        disc(c,x+6,y+6,2.8,'#d99a31');
      }
      c.restore();
    }
    if(mood==='shock'||mood==='laugh'||mood==='star') {
      const spread=mood==='shock'?49:68;
      const depth=(mood==='shock'?37:27)+5*Math.sin(t*19);
      c.translate(771,185);
      c.beginPath();
      c.ellipse(0,3,spread,depth,0,0,TAU);
      c.fillStyle=vert(c,-24,60,['#200904','#22080a','#941a18']);
      c.fill();
      c.strokeStyle='#581d0d';c.lineWidth=5;c.stroke();
      c.strokeStyle='#bb693d';c.lineWidth=2;c.stroke();
      c.clip();
      disc(c,0,depth+18,36,vert(c,depth-17,38,['#ff8560','#ab1e20']));
      for(let i=-3;i<=3;i++) {
        const edge=-depth+(mood==='shock'?12:22)-i*i*1.5;
        box(c,i*22-11,edge-35,22,35,5,vert(c,edge-25,25,['#7b532d','#eac384','#fff0bb']),'#64391b',2);
      }
    }
    c.restore();
    if(mood==='shock') {
      const y=88+wave(t*6)*28;
      path(c,[929,y-28,940,y,938,y+8,929,y+13,920,y+8,918,y],vert(c,y-27,41,['#e1fbff','#54bbea']),'#2a3045',2.5);
      disc(c,926,y+2,3.8,'#fff');
    }
  }

  function crown(c,v,s,t,idle,reduced,mood,topic) {
    const f=s.fever/FEVER;
    const fast=f>0;
    const locked=!!s.roll && s.roll.age>86;
    c.save();
    if (v.mobile) c.scale(1000/1536,1000/1536);
    else if(v.compact) c.translate((v.w-1536)/2,0);
    const pressure=(s.face-8)/106;
    const spin=idle?.8+wave(t*1.6)*2.7:1.1+pressure*2.6;
    for (const side of [-1,1]) {
      const x=side<0?690:855;
      const charge=s.build.pressure/root.GoldForge.LIMIT;
      const angle = !idle&&side<0 ? 2.41+4.58*charge+(charge>.85&&!reduced?.05*Math.sin(t*42):0) : fast ? 2.41+4.58*f : locked?3+side*.17:2.41+spin+.19*Math.sin(3*t+side);
      gauge(c,x,106,angle,fast||side<0&&!idle,side<0&&!idle?charge:f);
      if(fast) glow(c,x,106,92,'#ff7b0b',.21+.13*wave(t*7));
      const valve=side<0?537:999;
      const timing = fast?wave(t*4):Math.sin(s.phase*Math.PI);
      if(!reduced && (fast || timing>.94)) {
        for(let i=0;i<9;i++) {
          const p=(t*1.5+i/9)%1;
          const x=valve+side*(10+p*36+Math.sin(i+t*4)*8);
          const y=124-p*103;
          glow(c,x,y,15+p*34,'#fffce2',(1-p)*.47*(fast?1:(timing-.94)/.06));
        }
      }
    }
    const ready=!idle&&root.GoldForge.ready(s.build);
    if(topic==='pressure'||topic==='stroke') {
      const x=Renderer.eyeX(topic);
      disc(c,x,106,45,null,'#fff6a6',4);
      star(c,x-35,77,10,'#fffbc6');
    } else expression(c,mood||(!idle&&fast?'star':''),t,reduced);
    if(ready) for(const x of [690,855]) {
      glow(c,x,106,65,'#ffd942',.48);
      for(let i=0;i<12;i++) {
        const a=TAU*i/12;
        disc(c,x+46*Math.cos(a),106+46*Math.sin(a),4,reduced||i<=t*14%12?'#fff9ac':'#985426');
      }
    }
    for(const x of fast?[541,995]:[237,541,995,1298]) {
      const light=wave(t*(fast?11:3.6)+x*.015);
      glow(c,x,fast?62:31,72,fast?'#ff5b0a':'#ffbf38',.24+light*.57);
      glow(c,x,fast?62:31,24,'#ffffc3',light);
    }
    if (idle) {
      const a=wave(t*2.42);
      glow(c,767,130,48,'#ff9c3d',.36*a);
      star(c,758,117,5+10*a**5,'#fff2af');
    }
    c.restore();
    if (fast) {
      const a=clamp(Math.min(FEVER-s.fever,s.fever)/34,0,1);
      fans(c,v,1-(1-a)**3,t);
      box(c,5,5,v.w-10,v.h-10,24,null,'#ffa82a',9);
    }
    const effect=s.fever||s.double||s.gate||s.power;
    if(!idle && effect) {
      const name=s.fever||s.double?'×2':s.gate?'閉門':'強押';
      const value=name+' '+Math.ceil(effect/60)+'秒';
      const x=v.mobile?833:v.compact?v.w-v.x/2:1428,y=v.mobile?502:v.compact?166:267,w=v.mobile?175:169;
      box(c,x-w/2,y-21,w,42,10,vert(c,y-21,42,s.fever||s.double?red:['#0b3635','#051314']),'#eeac44',3);
      if(s.fever||s.double) {
        glow(c,x,y,85,'#ff9a18',.58);
        box(c,x-w/2+4,y-17,w-8,34,4,'#301607','#ffe98a',2);
      }
      label(c,value,x,y,v.mobile?23:25,'#fff29f','system-ui,sans-serif');
    }
    if(v.compact) {
      if(!s.level) {
        c.save();
        c.translate(v.x/2,84);
        c.scale(.82,.9);
        field.reserve(c,0,0,s,t,topic);
        c.restore();
      }
      return;
    }
    if (v.mobile) {
      if (idle) {
        c.save();
        c.translate(500,233);
        for(const side of [-1,1]) {
          glow(c,side*106,0,26,'#ffaf36',wave(t*2.34+side)*.64);
          glow(c,side*161,0,20,'#ffac2d',wave(t*2.34-side)*.54);
        }
        star(c,-31,-29,5+8*wave(t*2.9)**5,'#fff1be');
        c.restore();
      } else if (!s.level) {
        c.save();
        c.translate(405,232);
        c.scale(.81,.95);
        field.reserve(c,0,0,s,t,topic);
        c.restore();
      }
      return;
    }
    for(const side of [-1,1]) {
      const x=side<0?66:1471;
      c.save();
      c.translate(x,379);
      const extra=fast?(1-f)*6*TAU:0;
      c.rotate(side*(t*.21+extra+pressure*.19));
      stamp(c,brassGear,0,0,118,118);
      c.restore();
      const lamp=side<0?96:1443;
      glow(c,lamp,606,90,fast?'#ff6212':'#ffaa1e',.29+pressure*.4);
      for(const [X,Y] of [[side<0?117:1420,267],[side<0?157:1380,693]]) {
        if(!idle && effect && side>0 && Y===267) continue;
        const a=.25+wave(t*(fast?8:2.7)+side+Y)*.67;
        glow(c,X,Y,52,'#ff2413',a);
        glow(c,X,Y,19,'#ffb377',a);
      }
    }
    if(!idle&&!s.level) field.reserve(c,108,267,s,t,topic);
  }

  Renderer.eyeX=topic=>topic==='pressure'?690:855;
  root.GoldRenderer = Renderer;
})(globalThis);

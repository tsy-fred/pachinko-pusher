(function (root) {
  'use strict';
  const { W, END, SHELF, PORT, clamp } = root.GoldBoard;
  const { TAU, gold, brass, steel, red, vert, hor, box, screw, path, disc, glow, star, token, label } = root.GoldDraw;
  const widthAt = z => 0.84 + 0.10 * z / END;
  const tx = (x, z) => W / 2 + (x - W / 2) * widthAt(z);
  const wave = n => .5 + .5 * Math.sin(n);
  const hex = ['#ffe499','#c07929','#6a390f','#311509'];
  const wood = ['#b1845b','#5a3826','#30211c','#633f2b','#2b1c17'];
  const shadow = document.createElement('canvas');
  shadow.width = 96;
  shadow.height = 64;
  const sc = shadow.getContext('2d');
  sc.scale(1.5,1);
  glow(sc,32,32,32,'#140802',.93);
  glow(sc,32,32,25,'#140701',.93);

  function trayFloor(c, view) {
    const { base, d, height } = view;
    const front = base + END * d;
    box(c,0,base-13,W,height-base+13,0,vert(c,base,front-base,['#0c0806','#452515','#351007','#09080b']));
    for (const side of [-1,1]) {
      c.save();
      if (side === 1) { c.translate(W,0); c.scale(-1,1); }
      path(c,[0,base-20,78,base-9,30,front,0,front+5],vert(c,base-12,front-base+12,wood),'#210f07',3);
      path(c,[0,base-20,79,base-12,73,base+4,0,base-7],vert(c,base-17,24,brass),'#351502',2);
      for (let i=0;i<6;i++) {
        const z = i * 57 + 4;
        screw(c,tx(0,z) - 19,base + z*d,4.5);
      }
      c.restore();
    }
    path(c,[tx(0,0),base-5,tx(W,0),base-5,tx(W,END),front,tx(0,END),front],
      vert(c,base,front-base,['#211b1a','#483a2f','#51352b','#37231c','#2b201c']),'#9f6028',3);
    // Long scoring in the copper floor establishes the direction of travel.
    for (let x = 0; x<=W; x+=60) {
      path(c,[tx(x,0),base,tx(x,END),front],null,'#f9db8533',1.5);
      path(c,[tx(x,0)+2,base,tx(x,END)+2,front],null,'#290901aa',2);
    }
    box(c,78,base-14,W-156,22,5,vert(c,base-14,22,brass),'#2c160d',2);
    for (let n=0;n<21;n++) {
      const x = 105+37.5*n;
      box(c,x-12,base-10,24,9,3,'#251104','#ffcc726d');
    }
    // Front trough. The dark intake stays visible below the foremost row.
    box(c,0,front+1,W,height-front,0,vert(c,front,height-front,brass),'#4d210b',3);
    box(c,23,front+5,W-46,height-front-13,9,vert(c,front+4,height-front-11,['#481608','#100807','#030303','#38180a']),'#281305',4);
    for (let x=55;x<W-30;x+=25) {
      box(c,x,front+8,5,height-front-19,2,'#d6813640');
    }
    for (const x of [11,949]) screw(c,x,(height+front)/2,6.5);
  }

  function rail(c, view, a, b, material) {
    const { base,d }=view;
    const x1=tx(0,a), x2=tx(0,b);
    const y1=base+a*d, y2=base+b*d;
    path(c,[x1-20,y1,x1+4,y1,x2+4,y2,x2-20,y2],hor(c,x2-18,x1-x2+22,material),'#240e04',2.5);
    path(c,[x1-5,y1+1,x2-5,y2-1],null,'#ffe995',3.3);
    path(c,[x1-13,y1+1,x2-13,y2-1],null,'#7b3e13',3);
    screw(c,(x1+x2)/2-8,(y1+y2)/2,4.8);
  }

  function ports(c, view, state, t) {
    const { base,d }=view;
    for (let side=0;side<2;side++) {
      c.save();
      if (side) { c.translate(W,0); c.scale(-1,1); }
      const [a,b] = PORT;
      const y1 = base+d*a, y2=base+d*b;
      const x1=tx(0,a), x2=tx(0,b);
      path(c,[x1-50,y1,x1+4,y1,x2+4,y2,x2-28,y2,4,y2-12,7,y1+10],
        hor(c,7,50,['#350906','#080408','#0a0408','#411108']),'#290801',4);
      const slide=(state.slide||0)/12;
      const warning=state.gate>0&&state.gate<=180;
      const color=state.gate?(warning?'#ffb02b':'#68ffde'):'#ff4829';
      rail(c,view,-6,a,gold);
      rail(c,view,b,END,gold);
      c.save();
      c.translate(-42*(1-slide),0);
      path(c,[x1-35,y1,x1+3,y1,x2+3,y2,x2-35,y2],hor(c,x2-33,46,brass),'#2a1006',3);
      for(let i=0;i<9;i++){
        const f=(i+.5)/9,x=x1+(x2-x1)*f,y=y1+(y2-y1)*f;
        const lit=state.gate?state.gate*9>i*(state.gateMax||state.gate):i%3===0;
        path(c,[x-32,y-3,x-18,y+3,x-4,y-3],null,'#5e2b0c',3);
        box(c,x-12,y-4,9,8,2,lit?color:'#1b1007','#351409');
        if(lit) glow(c,x-8,y,16,color,warning?wave(t*14):.52);
      }
      c.restore();
      for(const [x,y,dir] of [[x1,y1,1],[x2,y2,-1]]) {
        c.save();
        c.translate(x-24,y);
        c.rotate(slide*Math.PI*dir);
        root.GoldDraw.stamp(c,root.GoldDraw.brassGear,0,0,38,38);
        c.restore();
        box(c,x-24,y-6+dir*slide*6,27,12,3,vert(c,y-6,12,gold),'#391706',2);
        screw(c,x-20,y,5);
      }
      if(!state.gate) for(let i=1;i<=3;i++){
        const y=y1+(y2-y1)*i/4;
        glow(c,24,y,25,color,.5);
        path(c,[33,y-7,21,y,33,y+7],null,color,4);
      }
      c.restore();
    }
  }

  function ram(c, view, s) {
    const { base, d } = view;
    const active = s.power || s.fever;
    const y=base+s.face*d;
    const x=tx(0,s.face)+3;
    const w=W-2*x;
    const top=view.shelf;
    box(c,76,top-8,W-152,12,3,vert(c,top-8,12,gold),'#371806',2);
    path(c,[78,top,x,y-20,W-x,y-20,W-78,top],vert(c,top,y-top,['#100f0d','#15443e','#34695a','#132e27']),'#eac173',3);
    for(let i=0;i<23;i++) {
      const u=94+i*35;
      path(c,[u,top,tx(480+(u-480)/.84,s.face),y-20],null,'#f5d57a40',2);
    }
    for(const side of [-1,1]){
      const u=480+side*437, a=s.phase*TAU;
      const px=u+13*Math.sin(a),py=top+12-13*Math.cos(a);
      c.save();
      c.translate(u,top+12);
      c.rotate(a);
      root.GoldDraw.stamp(c,root.GoldDraw.brassGear,0,0,53,53);
      c.restore();
      for(const [width,color] of [[13,'#371809'],[8,'#d89540'],[3,'#ffeea9']])
        path(c,[px,py,u,y-9],null,color,width);
      screw(c,px,py,6);
      screw(c,u,y-9,7);
    }
    for(const b of s.upper) {
      const f=clamp((s.t-(b.arrival??-10))/9,0,1);
      const u=b.x*(1-f)+tx(b.x,b.z-SHELF)*f,v=top+d*b.z*f-5*Math.sin(Math.PI*f);
      c.drawImage(shadow,u-23,v-10,46,26);
      token(c,b,u,v,b.r*.84,Math.max(.55,d),b.spin*.17);
    }
    const rim = active ? gold : steel;
    box(c,x,y-18,w,30,5,'#100803a8');
    box(c,x,y-20,w,28,5,vert(c,y-20,28,rim),'#2b1207',2.5);
    box(c,x+19,y-14,w-38,15,2,vert(c,y-14,15,active?red:['#19312c','#283c34','#0b1c1b']),'#70401b',1.6);
    const strike=root.GoldMachine.strikeSide(s);
    for(let i=-5;i<=5;i++) {
      const px=W/2+i*68;
      if(i*strike<0) {
        glow(c,px,y-9,27,'#60ffef',1);
        path(c,[px-15,y-13,px,y-3,px+15,y-13],null,'#d0fffa',6);
        continue;
      }
      path(c,[px-12,y-10,px,y-4,px+12,y-10],null,active?'#fff594':'#edba61',3.2);
      if (active) glow(c,px,y-7,18,'#ffcc31',.65);
    }
    for(const X of [x+10,x+w-10,270,690]) screw(c,X,y-7,4.5);
  }

  // Six close-packed cylinders. Cache a stack of eight milled edges;
  // on impact each bundle acquires its own angular and vertical velocity.
  const bundles=Array.from({length:4},(_,n)=>{
    const tile=document.createElement('canvas');
    tile.width=104;tile.height=106;
    const metal=tile.getContext('2d');
    metal.scale(2,2);metal.translate(26,42);
    for(let j=0;j<8;j++) {
      const x=1.22*Math.sin(j*4+n*3),y=-4*j;
      const alloy=hor(metal,-22+x,44,['#48230f','#a86122','#ffcf67','#ffe9a3','#c07e26','#753d14','#582b0d','#aa641b','#ffda7d','#77340c']);
      metal.beginPath();metal.ellipse(x,y,22,8,0,0,TAU);
      metal.fillStyle=alloy;metal.fill();metal.strokeStyle='#411d0b';metal.lineWidth=1.3;metal.stroke();
      metal.beginPath();metal.ellipse(x,y-1.1,21.6,8,0,.19,2.94);
      metal.strokeStyle='#ffe396aa';metal.lineWidth=.83;metal.stroke();
      for(let i=-20;i<=20;i+=2) {
        metal.fillStyle='#3213036e';metal.fillRect(x+i,y+8*Math.sqrt(1-i*i/484)-3.4,.68,2.2);
      }
    }
    token(metal,{id:n,kind:'gold'},0,-29,22,.37,n*.43);
    return tile;
  });
  const columns=Array.from({length:6},(_,i)=>{
    const a=i*TAU/6+.19;
    return [44*Math.cos(a),17*Math.sin(a)];
  }).sort((a,b)=>a[1]-b[1]);
  function citadel(c,b,t,age) {
    const lean=clamp((b.z-END+60)/46,0,1);
    c.drawImage(shadow,-94,-36,188,82);
    c.translate(0,-100*(1-age*age)+7*Math.sin(age*Math.PI));
    c.rotate(.09*Math.sin(t*7)*lean+clamp(b.vx/1500,-.11,.11));
    for(const [dx,dy] of columns) {
      for(let j=0;j<6;j++) c.drawImage(bundles[(j+Math.round(dy+17))%4],dx-26+Math.sin(dx+j*5),dy-42-j*32,52,53);
      if(dy>0) star(c,dx-10,dy-189,3+4*wave(t*4+dx),'#fffde2');
    }
  }
  function collapse(c,v,b,frames) {
    const x=tx(b.x,b.z),y=v.base+v.d*b.z;
    const side=b.x>480?-1:1;
    for(const [dx,dy] of columns) for(let j=0;j<6;j++) {
      const u=Math.max(0,(frames-3-dy*.14-j*.65)/60);
      const a=side*Math.min(1.42,4*u*u+.32*u);
      const free=Math.max(0,u-.4),h=16+32*j,k=dx*3+j*13;
      const px=x+dx+h*Math.sin(a)+free*(dx*4+180*Math.sin(k));
      const py=y+dy-h*Math.cos(a)+free*(1160*free-220+110*Math.cos(k));
      c.save();
      c.globalAlpha=clamp((1.02-u)*4,0,1);
      c.translate(px,py);c.rotate(a+free*Math.sin(k)*6);
      if(free<.09) c.drawImage(bundles[(j+Math.round(dy+17))%4],-26,-26,52,53);
      else for(let i=0;i<3;i++) {
        token(c,b,(i-1)*(free-.09)*155,14*i-15,19,.21+.67*Math.abs(Math.sin(k+i+free*10)),u*8+i);
      }
      c.restore();
    }
  }
  function treasure(c,b,x,y,s,t,scale=1) {
    const color=root.GoldFate.items[b.item][2];
    const age=b.landed===undefined?1:clamp((s.t-b.landed)/20,0,1);
    c.save();
    c.translate(x,y-48*(1-age)**2);
    c.scale(scale,scale);
    if(b.item==='tower') {
      citadel(c,b,t||0,age);
    } else {
      glow(c,0,-8,42,color,.67);
      c.drawImage(shadow,-46,-18,104,54);
      root.GoldTreasures.statuette(c,b);
    }
    c.restore();
  }
  function drawPile(c, view, s, t) {
    const {d,base}=view;
    const sorted = s.bed.slice().sort((a,b)=>a.z-b.z);
    const ratio = clamp(d * .97,.56,.8);
    for (const b of sorted) {
      const f = b.landed === undefined ? 1 : clamp((s.t-b.landed)/10,0,1);
      const approach=b.arrival!==undefined||b.born<0?1:f;
      const x = b.x*(1-approach)+tx(b.x,b.z)*approach;
      const jump=b.scatter===undefined?0:Math.max(0,Math.sin(Math.PI*clamp((s.t-b.scatter)/29,0,1)))*(22+b.id%5*7);
      const y = base+d*b.z*approach-2-6*Math.sin(f*Math.PI)-jump;
      const r = b.r * (1-(1-widthAt(b.z))*f);
      const squash = 1 - (1-ratio) * f;
      if(b.item) continue;
      // Depth order also applies to the crescent of shade on the coin behind.
      c.drawImage(shadow,x-r*1.56,base+d*b.z-r*.97,3.22*r,2.36*r);
      if ((b.id===s.lastPaid && s.t - b.born < 200) || b.kind==='heavy') {
        disc(c,x,y,r+3,null,'#83fff4',2);
        glow(c,x,y,42,'#66ffe4',.6);
      }
      if(b.kind!=='gold'&&b.kind!=='lead') {
        const color=root.GoldForge.coins[b.kind][2];
        glow(c,x,y,34,color,.38);
      }
      if(b.bond){
        const a=s.bed.find(n=>n.id===b.bond.id);
        if(a) path(c,[x,y,tx(a.x,a.z),base+d*a.z],null,b.bond.ice?'#affbff':'#beabff',3);
      }
      if(b.fuse) disc(c,x,y,r+3,null,'#ff694a',2+3*wave(t*22));
      const lean=clamp((b.z-END+18)/18,0,1);
      token(c,b,x,y+lean*3,r,(b.kind==='gold'?squash:Math.max(.85,squash))*(1-.27*lean),
        (b.kind==='gold'?b.spin*.17:0)+lean*.18*Math.sin(t*10+b.id));
      const blink = (t*1.3 + b.id*.8697) % 10;
      if (t!==null && blink < .28 && (b.kind!=='gold'|| b.id%3===0)) {
        star(c,x-r*.55,y-r*squash*.85,Math.sin(blink*11)*10,'#fffddd');
      }
    }
    for(const b of sorted) if(b.item)
      treasure(c,b,tx(b.x,b.z),base+d*b.z-3,s,t,widthAt(b.z)+(b.item==='tower'?.08:.15));
  }

  function paintPile(view,s) {
    const canvas=document.createElement('canvas');
    canvas.width=W*2;
    canvas.height=Math.ceil(view.height*2);
    const c=canvas.getContext('2d');
    c.scale(2,2);

    drawPile(c,view,s,null);
    return canvas;
  }
  function rack(c, view, s, t, idle, fly) {
    const { d,base,height } = view;
    const front=base+END*d;
    ports(c,view,s,t);
    ram(c,view,s);
    if(idle) {
      c.drawImage(idle,0,0,W,idle.height/2);
      for(const b of s.bed) {
        const blink=(t*1.3+b.id*.8697)%10;
        if(blink<.28 && b.id%3===0) star(c,tx(b.x,b.z)-8,base+d*b.z-10,Math.sin(blink*11)*10,'#fffddd');
      }
    } else drawPile(c,view,s,t);
    for(const coin of s.transfer) {
      const f=coin.flight/10;
      const y=base+s.face*d-24+(24+d*(coin.r+6))*f*f;
      token(c,coin,tx(coin.x,s.face),y,coin.r*.88,.15+.65*Math.abs(Math.cos(Math.PI*f)),f*3);
    }
    const b=s.build,rank=i=>root.GoldForge.count(b,i);
    // Only mark an actual magnetic field, locked to the point of discharge.
    if(b.focusUntil>s.t) {
      const x=tx(b.focusX,END);
      glow(c,x,front,80,'#46ffff',.7);
      for(const dir of [-1,1]) path(c,[x+dir*115,front-25,x+dir*45,front-25,x+dir*57,front-38],null,'#8ff',4);
    }
    if(rank(0)) for(const dir of [-1,1]) for(let j=0;j<8;j++){
      box(c,480+dir*302+j*9,base+4,7,b.wave?32:16,3,b.wave||b.pressure>j*40?'#fff296':'#8d3a18','#ffad45',1);
    }
    if(rank(2)){
      for(const x of [105,855]) box(c,x-18,front,36,15,3,'#942f17','#ffcb61',3);
      for(const coin of s.bed) if(coin.stamped>s.t-36){
        const y=base+d*coin.z-45*Math.abs(s.t-coin.stamped-12)/18;
        box(c,tx(coin.x,coin.z)-22,y-15,44,16,4,'#a92e14','#ffe190',3);
      }
    }

    for (let j=-2;j<=2;j++) {
      const x=480+j*172, y=(front+height)/2+2;
      const flash = .4+.5*wave(t*3+j);
      glow(c,x,y,28,'#ff9923',flash*.6);
      path(c,[x-13,y-4,x,y+3,x+13,y-4],null,'#ffcc66',4);
    }
    if (idle) {
      for(const x of [132,828]) {
        const y=(front+height)/2+2;
        glow(c,x,y,28,'#ff8712',.85);
        disc(c,x,y,6,'#ffed94');
      }
    }
    for (const b of s.drops) {
      if(fly && !b.item && b.kind==='gold') continue;
      const n=b.fall/23, side = b.exit!==1;
      const x=tx(b.x,b.z) + (side?Math.sign(b.exit)*24*n:0);
      const y=base+d*b.z-5+(side?19:height-front-4)*n*n;
      c.save();
      c.globalAlpha = 1-n**3;
      if(b.item) treasure(c,b,x,y,s,t,1-n*.55);
      else token(c,b,x,y,b.r*(1-n*.47),.33+.6*Math.abs(Math.cos(n*Math.PI*1.8)),b.spin+n*5);
      c.restore();
    }
  }
  root.GoldTray = { treasure, collapse, rack, trayFloor, tx, paintPile };
})(globalThis);

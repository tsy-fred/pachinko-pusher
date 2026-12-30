// Small painted parts. Expensive metalwork and minting are drawn once at 2–3×.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const serif = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
  const gold = ['#fff1c3','#dbb370','#96704a','#60472e','#cfa766','#6c4d31'];
  const brass = ['#aa8859','#f5e3c1','#99734b','#4a3728','#aa8352','#392d23'];
  const steel = ['#d7eae3','#abbdb7','#615f55','#342f29','#817d70','#dadbc1'];
  const red = ['#e3ae7a','#bc4831','#792622','#411717','#8c3226'];
  const jade = ['#cce7c2','#6fb7a9','#217879','#184649','#0d242c'];

  function gradient(ctx, x, y, X, Y, colors) {
    const g = ctx.createLinearGradient(x, y, X, Y);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  }
  const vert = (ctx, y, h, colors) => gradient(ctx, 0, y, 0, y + h, colors);
  const hor = (ctx, x, w, colors) => gradient(ctx, x, 0, x + w, 0, colors);
  function fill(ctx, color, border, width) {
    if (color) { ctx.fillStyle = color; ctx.fill(); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = width || 1; ctx.stroke(); }
  }
  function box(ctx, x, y, w, h, r, color, border, width) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    fill(ctx, color, border, width);
  }
  function disc(ctx, x, y, r, color, border, width) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    fill(ctx, color, border, width);
  }
  function path(ctx, points, color, line, width) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (color) ctx.closePath();
    fill(ctx, color, line, width);
  }
  function label(ctx, str, x, y, size, color = '#fff2b9', family = serif, outline, weight = 900) {
    str=root.GoldLanguage.text(str);
    ctx.font = weight + ' ' + size + 'px ' + family;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineWidth = size * 0.11;
      ctx.strokeStyle = outline;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function glow(ctx, x, y, r, color, a = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = a * prev;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.globalAlpha = prev;
  }
  function screw(ctx, x, y, r = 4) {
    disc(ctx, x, y + 1, r + 1.2, '#311704');
    disc(ctx, x, y, r, vert(ctx, y - r, r * 2, brass));
    path(ctx, [x - r * 0.6, y + r * 0.48, x + r * 0.6, y - r * 0.48], null, '#4e2a10', r * 0.36);
  }
  function star(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    path(ctx,[0,-1,.17,-.18,.8,0,.16,.15,0,1,-.16,.15,-.75,0,-.17,-.17],color);
    ctx.restore();
  }
  function sprite(w, h, draw, resolution = 2) {
    const canvas = document.createElement('canvas');
    canvas.width = w * resolution;
    canvas.height = h * resolution;
    const c = canvas.getContext('2d');
    c.scale(resolution, resolution);
    c.translate(w / 2, h / 2);
    c.lineJoin = c.lineCap = 'round';
    draw(c);
    return canvas;
  }
  function stamp(ctx, img, x, y, w = img.width / 2, h = img.height / 2) {
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  }
  // Cut the same eight-lobed flower as on the card backs. The graver's
  // marks and wear are deterministic, independent of the machine's seed.
  const gilt=['#75360e','#fad584','#fff1b2','#d29138','#97501d','#71340f','#f5b94e','#fff1a3','#975321'];
  const bronze=[
    ['#f6cb79','#d19a46','#b36d2d','#e3a84c'],
    ['#da9c4c','#b97c31','#99501f','#df9c45'],
    ['#ffdc8d','#e1a64c','#b8752d','#e5ae5e']
  ];
  function cash(c,variant) {
    const relief=gradient(c,-5,-15,8,15,['#fce292','#e4ab55','#f5c671','#bf7932','#f6cf73']);
    disc(c,0,0,19.9,gradient(c,-11,-17,7,19,gilt),'#481f0c',1.2);
    disc(c,0,0,18.5,null,'#ffc96b',.72);
    disc(c,0,0,17.35,gradient(c,-8,-15,5,16,bronze[variant]),'#7f3c13',1.15);
    disc(c,0,.35,16.8,null,'#ffde86',.58);
    for(let i=0;i<8;i++) {
      for(let j=-3;j<=3;j++){
        c.save();
        c.rotate(j*TAU/64);
        const d=14.9-Math.abs(j)*.72;
        path(c,[0,-16.4,0,-d],null,'#863d11ad',.62);
        path(c,[.42,-16.4,.42,-d],null,'#ffdf87be',.38);
        c.restore();
      }
      c.beginPath();
      c.moveTo(-2.5,-6.3);
      c.bezierCurveTo(-6.6,-10.6,-3.9,-13.4,0,-14.9);
      c.bezierCurveTo(3.9,-13.4,6.6,-10.6,2.5,-6.3);
      fill(c,relief,'#78320bc7',.9);
      path(c,[-3.7,-9.7,-3.1,-12,0,-14.2,2.8,-12.4],null,'#fff2a6ae',.7);
      path(c,[-1,-7,0,-12.6,1,-7],'#8b470d9c');
      c.rotate(TAU/8);
    }
    // Sloping walls on all four sides keep the square legible on the bed.
    c.rotate((variant-1)*.13);
    box(c,-7,-6.8,14,14,1,relief,'#854114',1);
    box(c,-6.2,-6.3,12.4,12.4,.6,'#5a270b','#fff3b2',.8);
    path(c,[-5.7,-5.8,5.8,-5.8,4.4,-3.7,-4,-3.7,-4,4.4,-5.7,5.8],'#9b4f13');
    path(c,[-5.6,5.9,5.9,5.9,5.9,-5.3,4.3,-3.6,4.3,4.2,-4,4.2],'#c98130');
    box(c,-4.9,-4.7,9.7,9.5,.4,vert(c,-5,10,['#251208','#52250c']),'#793912',.55);
    let seed=47+variant;
    const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647);
    for(let i=0;i<140;i++){
      const a=rnd()*TAU,r=9+10*rnd(),x=r*Math.cos(a),y=r*Math.sin(a);
      path(c,[x,y,x+.16+rnd()**5*1.45,y-rnd()*.44],null,i%3?'#6631094f':'#fff5be9c',.16+rnd()*.38);
    }
    c.beginPath(); c.arc(0,0,19.25,3.55,5.12);
    fill(c,null,'#fff2b5',1.12);
  }

  // Chipped outer contour and a recessed, split zero. There is still brass
  // under the verdigris, so refining a lead blank restores a familiar die.
  function corroded(c,scorched) {
    const plate=new Path2D('M-2-20L4-19L6-16L9-18L15-14L16-10L11-8L16-6L19-6L20 2L18 7L15 7L13 13L6 18L2 17L-1 20L-8 18L-13 14L-12 11L-16 10L-19 5L-17 0L-19-6L-16-11L-11-16L-6-16Z');
    c.lineWidth=1.8;c.strokeStyle='#161313';c.stroke(plate);
    c.save();c.clip(plate);
    c.fillStyle=gradient(c,-9,-14,11,18,['#8e6939','#c0b583','#36605f','#273436','#828579','#766349']);
    c.fill(plate);
    disc(c,0,0,17.2,gradient(c,-6,-16,4,18,['#48645e','#2d3b3f','#19262a','#415456']),'#252323',1.25);
    disc(c,0,0,15.7,null,'#8cab9075',.9);
    for(let i=0;i<30;i++) {
      const a=i*2.4,r=13+i%7,x=Math.cos(a)*r,y=Math.sin(a)*r;
      disc(c,x,y+.62,i%2+.74,'#deac5e8a');
      disc(c,x,y,i%2+.8,i%4?'#182626ad':'#308578');
    }
    const zero=new Path2D('M-7-4C-7-14 7-14 7-4V4C7 14 -7 14 -7 4Z');
    c.strokeStyle='#11181a';c.lineWidth=7;c.stroke(zero);
    c.strokeStyle=vert(c,-11,22,['#a8b0ac','#f1ead0','#b9c6bf','#819894']);c.lineWidth=4.2;c.stroke(zero);
    const scar=[13,-14,2,-3,4,0,-5,4,-4,6,-15,14];
    path(c,scar,null,'#1a1614',4);
    path(c,scar,null,scorched?'#ff4929':'#80492a',scorched?2.8:1.2);
    path(c,[-12,-15,-9,-9,-14,-6],null,'#291e12',1.5);
    if(scorched) path(c,[-12,10,0,16,12,10],null,'#ff7044',3.4);
    c.restore();
  }

  // Explicit denominations. A red five-sided seal and a ribbed oval koban
  // have different silhouettes even when the enamel is greyed out.
  function denomination(c,ten) {
    const blank=new Path2D(ten?
      'M0-21C14-21 19-15 19 0S14 21 0 21S-19 15 -19 0S-14-21 0-21Z':
      'M-3-19Q0-21 3-19L18-8Q21-6 20-2L14 15Q13 18 9 18H-9Q-13 18-14 15L-20-2Q-21-6-18-8Z');
    c.fillStyle=gradient(c,-8,-18,10,18,gilt);c.fill(blank);
    c.strokeStyle='#501804';c.lineWidth=1.5;c.stroke(blank);
    c.save();c.scale(.88,.9);
    c.fillStyle=ten?gradient(c,-9,-12,7,12,['#ffe499','#df9122','#ffe77a','#f2ac3c']):
      vert(c,-17,32,['#ff8440','#ac2217','#6b130f','#c04a12']);
    c.fill(blank);c.strokeStyle='#8a360c';c.lineWidth=1.3;c.stroke(blank);
    c.clip(blank);
    for(let j=-8;j<=8;j++) {
      path(c,[-19,j*2.2,19,j*2.2],null,ten?'#98521790':'#fb853451',.85);
      path(c,[-19,j*2.2+.7,19,j*2.2+.7],null,'#fff4bc60',.46);
    }
    c.restore();
    if(ten) {
      box(c,-16,-12.7,32,25.4,8,vert(c,-12,24,['#a5371a','#6a120e','#4d090b']),'#ffe796',1.05);
      for(const y of [-16.3,16.3]){
        star(c,0,y,3.45,'#8c4216');
        for(const x of [-6,6]) disc(c,x,y,1.1,'#a65a17');
      }
    }
    const figure=new Path2D(ten?
      'M-12-4L-7-8V8M-11 8H-4M1-3C1-10 11-10 11-3V3C11 10 1 10 1 3Z':
      'M7-10H-5L-7 0C5-6 12 2 6 8Q0 13-7 8');
    c.strokeStyle='#3c0d04';c.lineWidth=ten?5.6:7;c.stroke(figure);
    c.strokeStyle=vert(c,-8,18,['#fffbd6','#ffedab','#ffcb56']);c.lineWidth=ten?4.2:5;c.stroke(figure);
    star(c,-12,-12,2.9,'#fffce2');
  }

  function horseshoe(c) {
    c.rotate(.23);
    const shape=new Path2D('M-12-15V2A12 12 0 0 0 12 2V-15');
    c.lineCap='butt';
    for(const [width,paint] of [[15,'#230f07'],[12,'#ffe197'],[9,hor(c,-16,32,['#d1371a','#fb7449','#982012','#8e1b18','#f75a36','#bd381c'])]]){
      c.lineWidth=width;c.strokeStyle=paint;c.stroke(shape);
    }
    for(const x of [-12,12]){
      box(c,x-6,-18,12,10,1.7,hor(c,x-6,12,steel),'#231a10',1.3);
      box(c,x-6,-9,12,3,1,gold[0],'#7a3609',.7);
    }
    path(c,[-.5,-16,-4,-6,-.6,-6,-2,1,4,-10,1,-10,3,-16],'#fff3a5','#5a2708',.75);
    c.beginPath();c.arc(0,2,15.5,.6,2.38);
    fill(c,null,'#fee7b8',1.4);
  }

  function cartridge(c) {
    path(c,[5,-11,6,-17,14,-19,16,-14],null,'#e1ae61',2.7);
    glow(c,15,-16,11,'#ff4611',.92);
    star(c,15,-16,7,'#ffc42b');star(c,15,-16,4,'#ffffbf');
    box(c,-3,-16,12,10,2,hor(c,-3,12,gilt),'#341707',1.5);
    disc(c,-2,3,17.7,gradient(c,-10,-11,8,17,['#687582','#1d1e32','#181427','#711929']),'#ffa13b',1.45);
    c.beginPath();c.arc(-2,3,15.6,3.52,4.58);fill(c,null,'#fffad8bc',1.7);
    c.translate(-2,3);
    path(c,[0,-12,3,-5,9,-8,6,-2,13,0,5,3,6,10,1,6,-3,12,-4,5,-11,7,-7,0,-12,-3,-4,-4,-5,-10],
      vert(c,-10,18,['#ffdc77','#ff6938','#ef2811']),'#580e0c',1.5);
    star(c,0,0,7,'#fff6ae');
  }

  function crystal(c) {
    const outline=[-20,-6,-11,-16,11,-16,20,-6,0,19];
    path(c,outline,'#956fd4','#4c190a',4);
    for(const [coords,tint] of [
      [[-20,-6,-11,-16,-8,-6],'#f091c8'],[[-8,-6,-11,-16,0,-16],'#ffebc0'],
      [[-8,-6,0,-16,8,-6],'#fffad2'],[[8,-6,0,-16,11,-16],'#72ffd7'],
      [[8,-6,11,-16,20,-6],'#68adfa'],[[-20,-6,-8,-6,0,19],'#d94882'],
      [[-8,-6,8,-6,0,19],vert(c,-6,23,['#ff9593','#955cfe','#5519ae'])],
      [[8,-6,20,-6,0,19],'#345ddc']]) path(c,coords,tint,'#fff5dca3',.85);
    path(c,[...outline,-20,-6],null,'#ffdf8f',1.8);
    star(c,-9,-7,6,'#fffef2');
  }

  const lacquer={
    double:['#46f6a5','#058069','#03534b','#042027'],
    thunder:['#949eff','#584aca','#2b217f','#141339'],
    seal:['#77dab6','#2d9c7a','#11503c','#092520'],
    twin:['#ffa8ac','#cb4471','#892551','#3e1126'],
    link:['#d7a1ff','#9254ce','#512496','#2e1247'],
    festival:['#ffb43e','#e24915','#9a0d14','#5b000c'],
    frost:['#91f9ff','#2dacdc','#084a85','#09284f'],
    eater:['#df9aff','#8f42c3','#4d196c','#290e37'],
    tether:['#bbcfff','#856bdb','#463b9d','#162554'],
    brood:['#d4fc52','#70b239','#296228','#112c13'],
    crown:['#ff9a48','#db5112','#91200f','#4a0e11'],
    ghost:['#9bfff0','#318c88','#135e67','#123148'],
    heavy:['#8ce5a2','#39787c','#193640','#101a20']
  };
  function mint(kind, variant) {
    return sprite(52, 52, c => {
      if(kind==='gold') return cash(c,variant);
      if(kind==='lead') return corroded(c,variant);
      if(kind==='five'||kind==='ten') return denomination(c,kind==='ten');
      if(kind==='magnet') return horseshoe(c);
      if(kind==='bomb') return cartridge(c);
      if(kind==='prism') return crystal(c);
      const colors=lacquer[kind];
      const silver=kind==='heavy'||kind==='frost';
      const outer=silver?steel:gilt;
      const rim=gradient(c,-10,-16,8,18,outer);
      disc(c,0,0,20,rim,'#351305',1.4);
      disc(c,0,0,18.8,null,silver?'#e7e7e7':'#fff2a9',.8);
      for(let i=0;i<40;i++) {
        path(c,[0,-18.75,0,-17.1],null,i%5?'#59270d94':'#fff9cf',i%5?.6:1.5);
        c.rotate(TAU/40);
      }
      const enamel=c.createRadialGradient(-4,7,0,0,1,18);
      colors.forEach((v,i)=>enamel.addColorStop(i/(colors.length-1),v));
      disc(c,0,0,16.65,enamel,'#502407',1.4);
      disc(c,0,.2,16.3,null,silver?'#c9e2f6':'#ffdf7b',.85);
      c.beginPath();
      c.moveTo(-14,1);c.bezierCurveTo(-15,-14,3,-20,13,-8);
      c.bezierCurveTo(8,-11,-8,-3,-14,1);
      fill(c,vert(c,-15,14,['#fffeeacd','#d8eeff61','#fbfbff10']));
      c.beginPath();c.arc(0,0,14.6,.75,2.18);
      fill(c,null,colors[0],.95);
      c.beginPath();c.arc(0,0,19.2,3.82,5);
      fill(c,null,'#fffad4',1.35);
      const relief={
        thunder:'M1 -13L-10 2H-2L-5 13L11 -3H3L7 -13Z',
        seal:'M-12 -9Q0 -5 12 -9M-11 -2H11M-6 -7V11M6 -7V11',
        twin:'M-5 -8L0 0L-5 8L-11 0ZM5 -8L11 0L5 8L0 0Z',
        link:'M-11 -8L-3 0L-11 8M1 -8L9 0L1 8',
        double:'M-12 -4L-5 4M-5 -4L-12 4M0 -5C3 -14 15 -8 9 -1L0 8H11',
        heavy:'M-4 -10H4V0H11L0 11L-11 0H-4Z',
        festival:'M-8 -8C2 -15 13 -6 3 -1L-2 0C13 -1 9 16 -8 8',
        frost:'M0 -12V12M-10 -6L10 6M-10 6L10 -6',
        eater:'M11 -5A11 11 0 1 0 10 6L0 0Z',
        tether:'M-7 -1A6 6 0 1 0 1 7ZM7 1A6 6 0 1 0 -1 -7ZM-5 5L5 -5',
        brood:'M-3 -10L-9 0L-3 10M3 -10L9 0L3 10',
        crown:'M-11 -6L-5 0L0 -9L5 0L11 -6L8 8H-8Z',
        ghost:'M-9 10V0A9 9 0 1 1 9 0V10L4 6L0 10L-5 6Z'
      };
      const die=new Path2D(relief[kind]);
      const filled=['thunder','heavy','crown'].includes(kind);
      const raised=gradient(c,-3,-12,1,11,['#fffae0','#ffe49b','#fff5bb','#ffc550','#fff4a2']);
      c.translate(0,1.25);
      c.strokeStyle='#130e19db';c.lineWidth=6;c.stroke(die);
      c.translate(0,-1.25);
      c.strokeStyle='#47230c';c.lineWidth=5.35;c.stroke(die);
      c.strokeStyle=raised;c.lineWidth=3.5;c.stroke(die);
      if(filled){c.fillStyle=raised;c.fill(die);}
      c.translate(0,-.82);
      c.strokeStyle='#ffffdfb3';c.lineWidth=.86;c.stroke(die);
      star(c,-12,-13,2.55,'#fffde2');
    },3);
  }
  const tokens={},small={};
  const shaped=new Set(['lead','ten','five','magnet','bomb','prism']);
  function remint() {
    for(const kind of Object.keys(root.GoldForge.coins)) {
      tokens[kind]=Array.from({length:kind==='gold'?3:kind==='lead'?2:1},(_,i)=>mint(kind,i));
      // A prefiltered die prevents thin cuts sparkling like noise when a
      // 13 px coin moves by a fraction of a pixel on a phone.
      small[kind]=tokens[kind].map(face=>sprite(52,52,c=>{
        c.imageSmoothingQuality='high';
        stamp(c,face,0,0,52,52);
      },1));
    }
  }
  remint();
  // The edge is a short cylinder, not a flattened second face. Quantize
  // the glint on the reeds separately from the turn of the top die.
  const edges=Array.from({length:5},(_,i)=>sprite(46,12,c=>{
    const band=hor(c,-22+i*2,40,['#794219','#b87530','#fff1a4','#bf7931','#82401b','#4d220d','#d68b32','#603616']);
    box(c,-19.8,-1.5,39.6,4.2,1.9,band,'#421902',1.1);
    for(let x=-18;x<=18;x+=1.42) path(c,[x,-.95,x,1.8],null,'#4416098c',.64);
    path(c,[-16,-1.2,16,-1.2],null,'#ffdf8b94',.8);
  }));
  const skirt=sprite(46,48,c=>{
    disc(c,0,0,19.8,hor(c,-20,40,['#55200b','#b66922','#ffce66','#8b4311','#55230b','#d48932','#6b340d']),'#361604',1.2);
    for(let x=-18;x<=18;x+=1.6){
      const y=Math.sqrt(382-x*x);
      path(c,[x,y-5,x,y],null,'#421f0a9c',.75);
    }
  });
  function token(c, coin, x, y, radius, squash, turn = 0) {
    const { id, kind }=coin;
    const r=radius/20,faces=(radius<29?small:tokens)[kind];
    const die=faces[kind==='lead'?+!!coin.overheated:id%faces.length];
    if(squash<.96&&!shaped.has(kind)) {
      const thickness=3.8*Math.sqrt(1-squash*squash);
      stamp(c,skirt,x,y+r*thickness,46*r,48*r*squash);
      if(squash<.46) stamp(c,edges[Math.round(2+2*Math.sin(turn*2))],x,y+1.3*r,46*r,12*r);
    }
    c.save();
    c.translate(x,y);
    c.scale(r,r*squash);
    if(squash<.96&&shaped.has(kind)) {
      c.save();
      c.translate(0,2.6/squash);
      if(turn) c.rotate(turn);
      stamp(c,die,0,0,52,52);
      c.restore();
    }
    if(turn) c.rotate(turn);
    stamp(c,die,0,0,52,52);
    c.restore();
  }
  const pin = sprite(36, 40, c => {
    disc(c, 1, 5, 11, '#020c0dcc');
    disc(c, 0, 2.5, 10, vert(c,-7,20,brass),'#1d100b',1.5);
    disc(c, 0, 0, 8.6, gradient(c,-3,-7,5,7,['#fffdea','#fff6bf','#cda463','#8c5726','#f6c758']), '#582507', 1.25);
    disc(c, -2, -2, 5.6, gradient(c, -4,-7,3,4, ['#fff','#fffde6','#edcc8a','#b6874a']));
    disc(c, -3, -4, 2.3, '#fff');
  });
  function gear(size, teeth) {
    return sprite(size, size, c => {
      const r = size / 2;
      const m = vert(c, -r, size, brass);
      c.beginPath();
      for (let j = 0; j < teeth * 4; j++) {
        const a = j * TAU / (teeth * 4);
        const rr = r * (j % 4 < 2 ? 0.96 : 0.82);
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      fill(c,m,'#381704',2.5);
      disc(c, 0, 0, r * .73, '#2a160e','#ffe992',2);
      disc(c, 0, 0, r * .64, vert(c,-r,size,['#180d08','#583312','#22140d']));
      for (let j=0;j<6;j++) {
        c.rotate(TAU / 6);
        box(c,-r*.065,-r*.745,r*.13,r*.74,3,hor(c,-r*.07,r*.14,brass),'#773c0c',1.4);
      }
      disc(c,0,0,r*.34,vert(c,-r*.35,r*.7,gold),'#371b0f',3);
      disc(c,0,0,r*.22,'#693812','#391100',3);
      screw(c,0,0,r*.15);
    });
  }
  const brassGear = gear(156, 16);

  function reelFace(n) {
    return sprite(66, 76, c => {
      if (n === 0) {
        // A flared, sign-painted red seven.
        const seven = [-23,-23,-14,-20,9,-20,19,-25,25,-19,10,4,5,23,-12,23,-6,4,9,-11,-12,-10,-17,-2,-24,-2];
        path(c,seven,'#913409','#682209',5);
        path(c,seven,vert(c,-22,44,['#ff8030','#e52513','#a40e04']),'#ffbf45',2.5);
        path(c,[-18,-15,12,-15],null,'#fff2ad',2.5);
      } else if (n === 1) {
        disc(c,0,-1,23,'#df4115','#852111',2);
        for (let k=0;k<5;k++) {
          c.rotate(TAU / 5);
          c.beginPath();
          c.moveTo(0,0);
          c.bezierCurveTo(-15,-9,-7,-20,-3,-18);
          c.lineTo(0,-15); c.lineTo(3,-18);
          c.bezierCurveTo(8,-20,15,-9,0,0);
          fill(c,'#fff2c2');
        }
        disc(c,0,0,4,'#fea22c');
      } else if (n === 2) {
        c.translate(0,6);
        for (let k=-2;k<=2;k++) {
          c.save();
          c.rotate(k*.48);
          path(c,[0,10,-9,-22,0,-28,9,-22],vert(c,-29,38,jade),'#135452',1.7);
          path(c,[0,12,0,-13],null,'#f9da64',2.5);
          c.restore();
        }
        disc(c,0,12,4,'#b44707');
      } else if (n === 3) {
        token(c,{kind:'gold',id:1},0,-1,23,1,0);
      } else {
        label(c,'倍',0,0,44,'#096966',serif,'#ffde83');
      }
    });
  }
  const symbols = Array.from({length:5},(_, i)=>reelFace(i));
  function reels(c, s, x, y, scale, t) {
    c.save();
    c.translate(x,y);
    c.scale(scale,scale);
    const active = !!s.roll || s.fever;
    const win = s.reels.every(n => n === s.reels[0]) && (s.reelWait || s.fever) && !s.roll;
    if (active || win) glow(c,0,0,138,'#f75e02',.46);
    box(c,-115,-38,230,89,18,'#160804bf');
    box(c,-111,-46,222,92,13,vert(c,-46,92,brass),'#271507',4);
    box(c,-105,-41,210,82,10,vert(c,-41,82,red),'#ffce5b',2);
    box(c,-98,-36,196,72,7,'#331406','#681e0a',2);
    for (let i=0;i<3;i++) {
      const px = (i - 1) * 64;
      c.save();
      c.translate(px,0);
      box(c,-30,-33,60,66,4,vert(c,-33,66,['#986240','#ffe3a0','#fffada','#ffe8aa','#85512c']),'#ffb83d',1);
      c.clip();
      if (s.roll) {
        const stop = 76 + i * 23;
        const left = Math.max(0, stop - s.roll.age);
        const travel = left < 18 ? left * left / 120 : (left - 18) * .3 + 2.7;
        const face = Math.ceil(travel);
        const bounce = Math.max(0,s.roll.age - stop);
        const offset = (face - travel) * 68 + Math.sin(bounce*.73) * Math.max(0,5-bounce*.42);
        for (let j=-1;j<=1;j++) stamp(c,symbols[(s.roll.symbols[i]+face+j+5)%5],0,offset+j*68);
      } else stamp(c,symbols[s.reels[i]],0,0);
      box(c,-29,-32,58,62,1,vert(c,-32,62,['#2913008c','#fffddd1e','#ffffff00','#5d31042b','#2c110b63']));
      c.restore();
    }
    for (const side of [-1,1]) {
      c.save();
      c.scale(side,1);
      for (let i=0;i<3;i++) {
        const x0 = 32 + i*27;
        for (const y0 of [-41,41]) {
          const lit = win || ((Math.floor(t*(active ? 14 : 3))+i)%3 === 0);
          disc(c,x0,y0,3.8,lit?'#fffcad':'#8f300c','#542000',1);
          if (lit) glow(c,x0,y0,9,'#ff9b12',.7);
        }
      }
      c.translate(s.roll ? Math.sin(s.roll.age*.35)*3 : 0,0);
      path(c,[130,-20,91,0,130,20,126,0],vert(c,-20,40,gold),'#3f1804',3);
      path(c,[125,-14,96,0,122,0],'#ffe690');
      c.restore();
    }
    c.restore();
  }

  root.GoldDraw = { remint, TAU, gold, brass, red, jade, steel, serif, gradient, vert, hor, fill, box, disc, path, label,
    glow, screw, star, sprite, stamp, token, pin, brassGear, reels };
})(globalThis);

// Original miniature models for the guardian track. Run node tools/guardians.cjs.
// Wires and lofts are in model space. The contact geometry lives in guardian.js.
'use strict';
const path=require('node:path');
const {lacquer,model,render,save,TAU}=require('./relief.cjs');
const brass=lacquer(0xe6a347,.93,0,1),light=lacquer(0xffdc84,.92,0,1),bronze=lacquer(0x905326,.77,0,1);
const steel=lacquer(0x6b8591,.96,0,1),iron=lacquer(0x243446,.61,0,1),silver=lacquer(0xafcbd3,.95,0,.8);
const jade=lacquer(0x038168,.62),green=lacquer(0x30c380,.71),pine=lacquer(0x0b483d,.5);
const amber=lacquer(0xff9c08,.78,.43),ivory=lacquer(0xffe6af,.35),china=lacquer(0xf7e5cc,.5);
const red=lacquer(0xd93116,.59),ruby=lacquer(0xcf071c,.88,.08),wine=lacquer(0x700f20,.39);
const tongue=lacquer(0xfe2a40,.44,.12),cave=lacquer(0x26071b,.09),black=lacquer(0x100c15,.18);
const sky=lacquer(0x05dbee,.97,.39),blue=lacquer(0x2152af,.55),spark=lacquer(0xffffd1,.5,.75);
const both=fn=>{for(const s of [-1,1])fn(s);};
function stud(m,x,y,z,r,tone=brass,gem=bronze) {
  m.oval(tone,x,y,z,r,r,r*.55);
  m.oval(gem,x,y,z+r*.38,r*.7,r*.7,r*.5);
}
function line(m,s,mat,...knots){m.wire(mat,knots.map(([x,...p])=>[s*x,...p]));}
function eyes(m,x,y,z,w,tilt,glass,slit=true) {
  both(s=>{
    const a=tilt*s;
    m.oval(black,s*x,y,z,w+2.3,w*.94,3.6,a);
    m.oval(brass,s*x,y,z+1.3,w+.45,w*.78,3.7,a);
    m.oval(glass,s*x,y,z+2.6,w-.52,w*.67,3.5,a);
    m.oval(black,s*(x-.42),y,z+5.65,slit?w*.21:w*.4,w*.61,1.1,slit?-.05*s:a);
    m.oval(spark,s*x-1.8,y-2.1,z+6.12,1.25,1.4,.9);
  });
}
function fang(m,s,x,y,z,r,h,shift=1){
  line(m,s,ivory,[x,y,z,r],[x+.45,y+h*.35,z+2,r*.85],[x-.3*shift,y+h*.69,z+3,r*.55],[x-2.45*shift,y+h,z+1,.08]);
}
function snake(open=false) {
  const m=model(),{oval,loft,ring}=m;
  const bite=open?5:0;
  // Dorsal armour, flared cheek plates and the swept brass crest.
  loft(pine,[[-35,0,1,0],[-32,15,0,9],[-21,27,0,15],[-7,29,0,17],[10,21,0,14],[24,10,0,8],[25,0,0,0]]);
  both(s=>{
    for(let j=0;j<4;j++){
      const y=j*9;
      line(m,s,brass,[14,y-9,1,4],[25,y-11,1,9],[34,y-16,0,7],[42-j*1.4,y-25,-3,.15]);
      line(m,s,j%2?jade:pine,[12,y-10,3,4],[25,y-12,4,8],[33,y-16,4,5.7],[40-j*1.4,y-22,0,.1]);
      line(m,s,green,[23,y-9,11,.1],[30,y-13,10,2],[38-j*1.4,y-20,5,.1]);
    }
    line(m,s,brass,[19,-18,2,6],[28,-26,4,6],[32,-36,0,3.4],[31,-45,-6,.1]);
    line(m,s,light,[19,-19,7,3.5],[27,-27,8,3],[31,-36,3,1.8],[31,-45,-6,.08]);
    ring(bronze,s*24,9,10,8,8,2.15);
    stud(m,s*24,9,12,6.7,brass,green);
  });
  // Recessed mouth, enamel rim and fluted lower jaw.
  oval(pine,0,17+bite*.5,7,22,18+bite*.5,9);
  oval(green,0,27+bite,14,15,8,7);
  oval(ivory,0,26+bite,17,16,6.3,5);
  oval(wine,0,15+bite*.5,17,20.8,14+bite*.5,6);
  oval(cave,0,14+bite*.5,20,18.4,12.6+bite*.5,5);
  oval(red,0,21+bite,24.3,10,4.7,2);
  both(s=>{
    line(m,s,brass,[20,11,15,2],[17,21+bite,18,2.5],[10,29+bite,17,2],[.1,31+bite,17,.62]);
    fang(m,s,13.1,22+bite,22,2.5,-6.5);
    fang(m,s,17,17+bite*.35,22,1.6,-5);
    fang(m,s,7.1,8,29,1.65,5);
    fang(m,s,14.4,6,25.5,4.45,18+bite*.5);
    oval(ivory,s*10.4,9,26,1.9,2.6,2.5);
  });
  // Wedge-shaped viper skull and temple shields.
  loft(jade,[[-35,.1,6,0],[-32,14,8,6],[-23,23,9,9],[-16,27,11,10],[-4,25,11,12],[6,19,12,13],[8,12,12,10],[8.4,0,13,0]]);
  eyes(m,16,-6,19,8.1,-.48,amber);
  both(s=>{
    line(m,s,pine,[3,-7,21,1],[11,-11,20,4],[22,-18,14,6],[30,-24,7,.15]);
    line(m,s,brass,[4,-6,24,.15],[13,-12.7,23,3.4],[24,-17.9,18,3.7],[34,-26,12,.1]);
    line(m,s,green,[5,-10,21,2],[14,-17,19,5],[21,-24,13,4.6],[20,-32,6,.1]);
    line(m,s,ivory,[10,5.8,26,1.1],[20,2,20,2.45],[26,-3,15,1.8],[32,-8,11,.1]);
    for(let j=0;j<3;j++)oval(brass,s*(22.5+j*3),3.5-j*2.6,18-j*1.6,1.12,1.35,1.25);
  });
  oval(ivory,0,6.5,25.3,16,4.1,6.5);
  loft(green,[[-16,3,20,3],[-7,8,22,6],[.5,15.7,23,8],[4.2,15,24,9],[7.9,9,25.1,6.7],[8,0,26,1]]);
  both(s=>{
    oval(pine,6.2*s,2.3,30.7,3.36,2.68,2.1,-.6*s);
    oval(black,6.5*s,2.7,32,2.44,1.58,1.3,-.65*s);
    line(m,s,brass,[0,-7.3,26,1],[8,-18,23,1.65],[11.1,-28,15,1.46],[7,-34,9,.4]);
    for(let j=0;j<3;j++)oval(j%2?green:jade,s*(4.9+j*4.8),-29+j*2.68,15.1+j*.29,3,4.1,2.6,.4*s);
  });
  oval(pine,0,-20,18.2,9.4,12,3);
  oval(brass,0,-20,20,6.4,9.2,3.4);
  oval(ruby,0,-20,22.2,4.3,6.8,3.65);
  oval(spark,-1.3,-22.6,25.6,1.35,1.5,.5);
  return m;
}

function oni(){
  const m=model(),{oval,ring,loft}=m;
  // Iron curls behind a lacquered Noh face. Each horn has a gilt root.
  for(let i=0;i<11;i++) {
    const a=(i-5)*.426;
    oval(iron,33*Math.sin(a),-25*Math.cos(a)-3,0,8.8,10.6,6.5,a);
    oval(black,30*Math.sin(a),-23*Math.cos(a)-4,6,5,6.8,3.8,a);
  }
  loft(red,[[-32,0,0,0],[-29,17,1,10],[-21,30,3,16],[-10,32,3,17],[4,31,5,14],
    [19,23,5,15],[31,19,5,16],[37,11,5,11],[39,0,5,0]]);
  both(s=>{
    line(m,s,ivory,[19,-17,8,8],[23,-24,9,7.8],[26,-35,6,4.1],[24,-46,2,.1]);
    line(m,s,brass,[19,-17,10,9],[22,-23,9,8.7],[24,-28,7,6.7]);
    line(m,s,wine,[24,-8,2,8],[35,-4,1,7],[44,-14,2,.12]);
    ring(brass,s*31,13,9,6.2,8,2.25);
    stud(m,s*31,4.5,11,3.6,light,ruby);
    oval(red,s*23,6,14,9,9,8,-.66*s);
    line(m,s,wine,[8,9,18,1],[18,6,22,2.4],[28,0,19,.1]);
  });
  eyes(m,14,-3,19.3,8.8,-.41,amber,false);
  both(s=>{
    line(m,s,black,[0,-7,24,.3],[8,-8,26,4.3],[19,-14,19,5.5],[31,-16,9,.1]);
    line(m,s,red,[1,-3,27,.2],[9,-10,27,5],[18,-15,22,6.1],[30,-20,14,.25]);
    line(m,s,brass,[3,-12,23,1],[13,-19,18,1.8],[24,-21,16,.2]);
  });
  for(let i=0;i<3;i++)oval(black,(i-1)*9,-27+Math.abs(i-1)*1.5,12,6.5,8,5);
  stud(m,0,-24,18,5.6,brass,ruby);
  oval(wine,0,21,18,20,11,5);
  oval(cave,0,21,21,17.8,9.2,4);
  for(let i=-2;i<=2;i++) {
    oval(ivory,i*5.2,14+Math.abs(i)*.83,24.4,2.7,3,2.4);
    oval(ivory,i*4.8,27-Math.abs(i)*.64,23.8,2.42,2.8,2);
  }
  oval(red,0,3.4,24,10.3,7.4,7.5);
  both(s=>{
    oval(red,s*7.8,6.2,26,5.5,4.3,5.1);
    oval(wine,s*6.8,8.6,29.8,3.3,1.8,1.54,.29*s);
    fang(m,s,15.3,24,24,4.7,-17,-1.6);
    line(m,s,red,[22,5,18,1.1],[20,19,20,3.2],[8,32,20,2.3],[0,34,19,.25]);
  });
  ring(light,0,11,31.5,5.5,5.9,1.32);
  for(const i of [-1,0,1])line(m,i||1,iron,[i?7:0,33,16,4],[i?8:0,39,17,3.6],[i?6:0,i?44:47,20,.14]);
  return m;
}

function rat(){
  const m=model(),{oval,ring,loft}=m;
  both(s=>{
    oval(iron,s*26,-18,0,19.4,21,9,s*.43);
    oval(steel,s*26,-18,5,18.6,19.9,7,s*.43);
    ring(brass,s*26,-18,9,15.1,16.1,1.85,s*.43);
    oval(wine,s*26,-18.4,9,13.6,14.1,5,s*.42);
    oval(black,s*26,-18.5,11,10.7,11.5,4.7,s*.42);
    for(let j=0;j<7;j++){
      const t=j*TAU/7;
      oval(light,s*(26+16*Math.cos(t)),-18+16.4*Math.sin(t),10.2,1.56,1.56,1.8);
    }
  });
  loft(steel,[[-32,0,1,0],[-28,13,4,7],[-18,24,3,15],[-6,29,4,18],
    [6,27,6,16],[14,18,15,11],[25,13,16,9],[31,4,15,3],[32,0,15,0]]);
  oval(iron,0,22,15,14,12,7.4);
  both(s=>{
    line(m,s,iron,[3,-28,10,1],[9,-14,18,3],[16,-2,16,4],[25,6,10,.3]);
    oval(silver,s*19,9,12,13.2,12,9.6,s*.4);
    stud(m,s*24,11,19.3,4.8,bronze,light);
    oval(brass,s*3.7,27.3,21,4.4,10.4,4,-.05*s);
    oval(ivory,s*3.7,26.7,23,3.3,9.7,3.2,-.05*s);
  });
  eyes(m,15.5,-4,18,8,-.36,sky,false);
  both(s=>{
    line(m,s,brass,[5,-5,23,.12],[13,-11,21,2.65],[25,-13,14,3],[30,-17,9,.18]);
    oval(silver,10*s,17,21,10.3,9.5,8);
    for(let j=0;j<3;j++){
      line(m,s,j===1?light:silver,[12,14+j*3,27,1.15],[26,11+j*5,25,1.15],[45,5+j*11,20,.32]);
      oval(iron,s*(11+j*2.4),13+j*3.1,28,1.2,1.2,1.25);
    }
  });
  loft(silver,[[-24,0,12,1],[-21,6.5,13,4],[-8,6.8,18,7],[5,6.8,22,7],[13,10,22,6],[16,0,20,5]]);
  for(let i=0;i<4;i++)oval(iron,0,-19+i*4.2,19+i*2.16,3.6,.76,.95);
  stud(m,0,-22,16,5.4,brass,ruby);
  oval(black,0,13,29,9,6.2,6.7);
  oval(ruby,0,12,31,7.6,4.9,5.6);
  return m;
}

function thunder(){
  const m=model(),{oval,ring,wire}=m;
  // Three thunder drums suspended from a cast halo.
  ring(brass,0,1,-5,33,33,3.3);
  for(const a of [-1.18,0,1.18]){
    const x=33*Math.sin(a),y=1-33*Math.cos(a);
    oval(wine,x,y,-3,13.6,13.6,5);
    oval(red,x,y,1,12.8,12.8,5);
    ring(brass,x,y,5,11.8,11.8,1.45);
    oval(ivory,x,y,5,10.4,10.4,2.2);
    for(let j=0;j<3;j++){
      const pt=(u,r,w)=>[x+r*Math.sin(u+TAU*j/3),y-r*Math.cos(u+TAU*j/3),7.45,w];
      wire(iron,[pt(-.67,3,.2),pt(0,4.1,2.86),pt(.58,6.4,1.8),pt(1.56,7.45,.1)]);
    }
  }
  oval(blue,0,6,4,30,30,17);
  oval(blue,0,17,7,23,23,16);
  for(let j=-3;j<=3;j++){
    const x=8*j,y=-20+j*j*1.9;
    oval(steel,x,y,9,8.5,8,5);
    oval(china,x,y-1,12,7.8,7.8,4.6);
    ring(silver,x,y-1,16,5.2,5.2,.88);
  }
  eyes(m,14,2,18.2,8.3,-.32,amber,false);
  oval(red,0,21,20.2,15.7,10.3,5);
  oval(black,0,21.1,22,13.7,9.4,5);
  oval(tongue,0,24,25,7.5,4.3,3);
  both(s=>{
    line(m,s,light,[21,-9,12,1],[36,10,10,5.4],[28,13,11,5],[40,30,9,.1]);
    line(m,s,ivory,[4,0,24,1],[10,-6,25,3],[22,-9,18,4.1],[29,-14,12,.12]);
    line(m,s,steel,[0,11,23,2],[13,13,24,4.9],[24,19,19,4.1],[32,14,17,.1]);
    line(m,s,china,[0,11,26,.12],[12,13,26,3.4],[24,18,21,3.1],[32,14,17,.12]);
    line(m,s,china,[19,28,12,.4],[15,34,16,5.7],[4,37,19,6],[0,45,19,.14]);
    stud(m,s*27,14,16,4,brass,sky);
    fang(m,s,10.4,26,26,3.2,-9.8);
  });
  oval(blue,0,7,24,8.3,7,6.4);
  both(s=>oval(iron,4.5*s,10.4,28,2.4,1.6,1.61,-s*.4));
  stud(m,0,-10.7,20.2,6,brass,sky);
  return m;
}

function cat(){
  const m=model(),{oval,ring,wire,loft}=m;
  // Porcelain cat with dipped ears, a raised forepaw and a collar bell.
  for(const s of [-1,1]) {
    const rows=[[-42,.01,1,0,28],[-40,3.2,1,2,28],[-29,9,1,5,26],[-16,14,1,9,22],[-6,8,1,8,21],[-3,0,1,0,18]];
    loft(s===1?iron:brass,rows.map(([y,r,z,d,x])=>[y,r,z,d,s*x]));
    loft(red,rows.map(([y,r,z,d,x])=>[y+5,r*.59,z+4,d,s*x]));
  }
  oval(china,0,17,0,26,21,17);
  oval(red,0,21,10,27.8,8.9,9.5);
  ring(wine,0,21,10,23,6.5,1.1);
  oval(china,0,-3,4,32,28.2,21);
  oval(iron,8,-21,10,12,9.3,8,.4);
  oval(brass,-11,-19,9,11.4,9.7,9,-.48);
  for(const i of [-1,0,1]) wire(i?brass:iron,[[i*6.1,-24,17,1.6],[i*5,-17,21,2.1],[i*4,-10,24,.16]]);
  both(s=>{
    line(m,s,black,[5,0,24,1.6],[12,-5,24,2.6],[17,-5.2,22,2.32],[22,-1,16,.52]);
    oval(red,s*21.5,5.4,18,4.1,3.3,2.5);
    for(let j=0;j<3;j++)line(m,s,iron,[17,3+j*3,22,.76],[32,2+j*5,10,.26]);
    oval(china,s*5.9,7.5,23,7.25,5.2,3.3);
    line(m,s,wine,[0,4,27,1],[2.7,8.4,26.8,1.1],[6.2,9.4,26.4,.95],[9,7.4,26,.4]);
  });
  oval(ruby,0,3,26,3.7,2.7,3.15);
  oval(brass,0,29,19,10,10,9.1);
  ring(light,0,26,19,9.45,2.3,1.48);
  oval(black,0,31,28,2.3,2.3,1.2);
  wire(black,[[0,31,28,1],[0,38,24,.6]]);
  oval(china,-28,14,14,10,19,9.5,.26);
  oval(ruby,-31,9,16,10.5,4.2,8.7,.2);
  oval(china,-31,-.8,20,11.5,12.7,11);
  for(let j=-1;j<=1;j++) {
    oval(china,-31+j*6.5,-7+Math.abs(j),22,4.9,6.6,8);
    oval(red,-31+j*5.7,-6.6+Math.abs(j),29,2.25,2.87,1.9);
  }
  oval(red,-31,2.5,30,5.62,4.66,2.1);
  return m;
}
function engine(){
  const m=model(),{oval,ring,wire}=m;
  // Driven crown wheel, counterweighted balance and a garnet lens.
  oval(iron,0,0,0,38,38,8);
  ring(bronze,0,0,4,33,33,5.1);
  for(let j=0;j<16;j++){
    const a=j*TAU/16;
    const pt=(r,h,w)=>[Math.sin(a)*r,-Math.cos(a)*r,h,w];
    wire(brass,[pt(31,3,7.5),pt(37,3,6.9),pt(39,3,4.65),pt(44.7,3,4.65),pt(46,3,3.4)],false);
    if(j%2) wire(brass,[pt(14,6,5),pt(21,7,3.75),pt(30,6,4.3)]);
    else stud(m,33*Math.sin(a),-33*Math.cos(a),10.3,2.6,light,bronze);
  }
  ring(light,0,0,8,29,29,1.15);
  ring(iron,0,0,11,20,20,3);
  oval(brass,0,0,11,20,20,5.8);
  oval(red,0,0,13,16.3,16.3,6);
  ring(light,0,0,17,13.6,13.6,1.25);
  oval(ruby,0,0,16,11.5,11.5,9.6);
  for(let j=0;j<8;j++){
    const a=j*TAU/8;
    oval(light,6.5*Math.sin(a),6.5*Math.cos(a),24,1.6,3.9,1.4,-a);
  }
  oval(amber,0,0,25,3.33,3.33,2.5);
  return m;
}
function link(tail){
  const m=model(),{oval,loft}=m;
  loft(brass,[[-43,.1,0,.1],[-36,22,0,9],[-16,36,0,20],[4,37,0,22],[22,29,0,15],[40,tail?7:16,0,7],[46,.1,0,.1]]);
  loft(pine,[[-40,.1,0,1],[-31,22,0,12],[-15,34,0,23],[2,35,0,23],[20,26,0,16],[38,tail?5:15,0,9],[43,.1,0,.1]]);
  for(let j=0;j<3;j++){
    const y=10-j*16,w=32-(j===2?6:0);
    both(s=>{
      line(m,s,brass,[.1,y+19,19,3],[w*.59,y+8,18,8],[w*.9,y,14,6],[w+3,y-9,10,.1]);
      line(m,s,j===1?green:jade,[.1,y+17,21,2],[w*.59,y+5,20,8],[w*.86,y-2,16,6],[w+1,y-8,12,.1]);
    });
  }
  loft(brass,[[-35,0,24,0],[-11,15,25,5],[6,14,24,5],[31,0,22,0]]);
  loft(jade,[[-30,0,27,0],[-10,11,29,5],[4,9,27,5],[25,0,26,0]]);
  if(!tail) stud(m,0,-5,33,6.5,light,bronze);
  else {
    loft(brass,[[0,14,17,9],[19,17,19,13],[31,10,13,10],[48,.2,9,1]]);
    loft(light,[[6,0,26,0],[17,8,25,10],[30,6,22,8],[47,0,10,.5]]);
  }
  return m;
}
// The launcher is telescopic. Mount and hinge stay on the track as the
// cylinder retracts. The bore is seen from slightly above the front lip.
function carriage(){
  const m=model(),{oval,wire,loft}=m;
  loft(bronze,[[-17,40,0,4],[-14,46,0,10],[8,46,0,10],[15,42,0,8],[17,40,0,4]]);
  loft(iron,[[-13,41,1,8],[-10,43,1,10],[11,43,1,10],[13,41,1,8]]);
  both(s=>{
    wire(light,[[44*s,-11,10,1.8],[44*s,10,10,1.8]],false);
    for(const y of [-12,12]) oval(steel,s*34,y,0,9,8,9);
    stud(m,s*34,0,10,8,brass,bronze);
    oval(silver,s*34,0,17,3.5,3.5,1.5);
  });
  return m;
}
function pivot(){
  const m=model(),{oval,ring,wire}=m;
  oval(iron,0,0,0,47,47,13);
  ring(brass,0,0,4,42,42,4.5);
  ring(steel,0,0,10,36,36,3);
  for(let i=0;i<12;i++){
    const a=TAU*i/12;
    oval(light,37*Math.sin(a),37*Math.cos(a),13,2.4,2.4,1.5);
  }
  oval(bronze,0,0,10,33,33,9);
  ring(light,0,0,16,29,29,2.5);
  oval(red,0,0,15,27,27,11);
  for(let i=0;i<8;i++){
    const a=TAU*i/8;
    const ray=(r,w,z)=>[r*Math.sin(a),r*Math.cos(a),z,w];
    wire(light,[ray(3,4,25),ray(10,4.7,25),ray(i%2?16:23,.2,23)],false);
  }
  stud(m,0,0,27,8,brass,ruby);
  return m;
}
function barrel(hot){
  const m=model(),{wire,loft}=m;
  loft(iron,[[-49,26,0,6],[-48,31,0,10],[48,31,0,10],[49,26,0,6]]);
  loft(hot?amber:red,[[-47,17,0,14],[-39,24,0,20],[31,24,0,20],[48,17,0,16]]);
  wire(hot?spark:light,[[0,-39,19,4],[0,41,19,4]],false);
  both(s=>{
    wire(brass,[[s*27,-45,5,5],[s*27,45,5,5]],false);
    wire(hot?light:bronze,[[s*16,-40,15,2.5],[s*16,45,15,2.5]],false);
    for(const y of [-25,-4,17]){
      wire(hot?red:iron,[[s*29,y,9,3],[s*29,y+10,9,3]],false);
    }
  });
  for(const y of [-19,26]) loft(brass,[[y-6,30,0,20],[y-4,34,0,25],[y+4,34,0,25],[y+6,30,0,20]]);
  return m;
}
function lip(hot){
  const m=model(),{loft,oval,ring}=m;
  loft(bronze,[[-26,34,0,18],[-23,37,0,21],[-11,37,0,21],[-6,42,0,23],[4,42,0,23],[11,31,0,15]]);
  loft(brass,[[-24,35,0,20],[-21,38,0,24],[-14,38,0,24],[-12,33,0,21]]);
  loft(hot?amber:brass,[[-8,41,0,24],[-6,44,0,25],[3,44,0,25],[9,40,0,23]]);
  oval(iron,0,8,20,38,11,7);
  ring(light,0,7.5,24,37,10,2.5);
  oval(hot?red:black,0,8,26,31,6.5,3);
  oval(hot?spark:amber,0,7,29,20,2.4,1.7);
  both(s=>stud(m,s*31,-16,17,4,light,bronze));
  return m;
}
function die(){
  const m=model(),{wire,ring,oval}=m;
  oval(iron,0,0,0,41,41,7);
  for(let i=0;i<14;i++){
    const a=i*TAU/14;
    const pt=(r,z,w)=>[r*Math.sin(a),-r*Math.cos(a),z,w];
    wire(brass,[pt(30,1,8),pt(39,1,8),pt(40,1,5),pt(47,1,5),pt(48,1,3.5)],false);
    if(i%2) stud(m,35*Math.sin(a),-35*Math.cos(a),10.1,3.7,light,bronze);
  }
  ring(bronze,0,0,5,35,35,6);
  ring(light,0,0,8,40,40,1.5);
  ring(light,0,0,9,30,30,1.5);
  return m;
}
const fittings=[carriage(),pivot(),barrel(false),lip(false),barrel(true),lip(true),die()];
const rows=[oni(),rat(),thunder(),snake(),cat(),engine(),snake(true),link(false),link(true)];
function atlas(columns,cell,models,view,aa){
  const w=columns*cell,h=models.length*cell,out=Buffer.alloc(w*h*4);
  models.forEach((mesh,i)=>{
    for(let j=0;j<columns;j++){
      const tile=render(mesh,view(j),cell,aa);
      for(let y=0;y<cell;y++) tile.copy(out,((i*cell+y)*w+j*cell)*4,y*cell*4,(y+1)*cell*4);
    }
  });
  return [w,h,out];
}
if(process.argv[2]){
  const view=process.argv[3],sample=view==='gun'?fittings:view==='snake'?[rows[3],rows[6]]:rows;
  save(process.argv[2],...atlas(3,view==='snake'?320:240,sample,j=>(j-1)*(view==='snake'?.65:.44),3));
}else {
  // Six rows of seven views, then the rotating flywheel and the two
  // articulated scale parts at three angles each.
  const size=112;
  const [w,h,faces]=atlas(7,size,[...rows.slice(0,5),rows[6]],j=>(j-3)*.14,3);
  const pieces=[render(rows[5],0,size),...rows.slice(7).flatMap(mesh=>[-.33,0,.33].map(a=>render(mesh,a,size))),
    ...fittings.map(mesh=>render(mesh,0,size))];
  const trim=Buffer.alloc(w*size*2*4);
  pieces.forEach((tile,j)=>{
    const offset=Math.floor(j/7)*w*size+j%7*size;
    for(let y=0;y<size;y++) tile.copy(trim,(offset+y*w)*4,y*size*4,(y+1)*size*4);
  });
  save(path.join(__dirname,'../assets/guardians.png'),w,h+2*size,Buffer.concat([faces,trim]));
}

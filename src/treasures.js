// Turned metal and lacquer miniatures. Heights/radii are in bed units.
// Project circular sections as ellipses, choosing which caps are exposed
// by the view angle. Cache only the completed views, never the gameplay.
(function(root){
  'use strict';
  const {TAU,gradient,hor,vert,fill,disc,path,box,star}=root.GoldDraw;
  const ink='#301409',gold=['#81380f','#de8c26','#fff2a7','#ffcb51','#be6818','#77330e','#ffc958','#9c5014'];
  const red=['#591009','#bc2512','#ff8051','#d53112','#a0110a','#640907','#da381b'];
  const blue=['#134241','#8effd0','#06a695','#034341','#038478'];
  const ivory='#fff3b9';
  function oval(c,x,y,r,h,paint,edge,weight=1.4) {
    c.beginPath();c.ellipse(x,y,r,h,0,0,TAU);fill(c,paint,edge,weight);
  }

  // Each pair [height,radius] defines a band of a turned solid. Back rims
  // recede behind the opaque body. A negative slope exposes the underside.
  function lathe(c,profile,material=gold,slope=.23) {
    const [top,r0]=profile[0], [foot,r1]=profile.at(-1);
    const half=(y,r,start)=>c.ellipse(0,y,r,Math.abs(slope)*r,0,start,start+Math.PI);
    const r=Math.max(...profile.map(p=>p[1]));
    c.beginPath();half(top,r0,Math.PI);
    for(const [y,r] of profile.slice(1)) c.lineTo(r,y);
    half(foot,r1,0);
    for(const [y,r] of profile.slice(0,-1).reverse()) c.lineTo(-r,y);
    c.closePath();fill(c,hor(c,-r,2*r,material),ink,1.6);
    const [y,radius]=slope>0?profile[0]:profile.at(-1);
    oval(c,0,y,radius,Math.abs(slope)*radius,vert(c,y-radius*.32,radius*.64,[material[0],material[2],material[1]]),ink,1);
    c.beginPath();half(foot-.8,r1-.7,0);fill(c,null,'#ffde7f9e',1);
  }

  function jewel(c,x,y,r,ruby=false) {
    disc(c,x,y,r+1.4,gradient(c,x,y-r,x+2,y+r,gold),ink,1.2);
    const g=c.createRadialGradient(x-r*.23,y+r*.4,0,x,y,r);
    const colors=ruby?['#ffb442','#f03311','#920906','#390612']:['#b0fff0','#10ceb9','#046763','#042323'];
    colors.forEach((v,i)=>g.addColorStop(i/3,v));
    disc(c,x,y,r,g,'#4c200c',.9);
    oval(c,x-r*.32,y-r*.52,r*.37,r*.18,'#fffbd8');
    disc(c,x+r*.45,y+r*.4,.8,ivory);
  }
  function mount(c,a) {
    lathe(c,[[-5,33],[-3,36],[2,36],[5,33]],gold,.35);
    oval(c,0,-5,31,10.2,vert(c,-15,21,['#251412','#614027','#1d1715']),'#572708',1.3);
    oval(c,0,-4,27,8.3,'#231611','#c0853b',1.1);
    for(let i=-4;i<=4;i++){
      const t=i*.3+a%(.3);
      path(c,[35*Math.sin(t),11*Math.cos(t)-.8,35*Math.sin(t),11*Math.cos(t)+3],null,'#6e2d0d9c',1.3);
    }
  }

  function bell(c,a) {
    const yaw=Math.sin(a);
    c.translate(0,-11);
    c.rotate(-.18+.15*yaw);
    const loop=new Path2D('M-3 -45C-21 -64 -4 -71 4 -66C15 -59 10 -53 3 -45');
    for(const [width,col] of [[10,ink],[8,'#8b0f08'],[5,'#fe4f20']]){
      c.lineWidth=width;c.strokeStyle=col;c.stroke(loop);
    }
    c.lineCap='butt';c.setLineDash([1.55,3.4]);c.lineWidth=7.1;c.strokeStyle='#ffcf69';c.stroke(loop);c.setLineDash([]);c.lineCap='round';
    lathe(c,[[-51,8],[-49,10],[-42,9]],gold);
    const shell=new Path2D('M-30 -6C-16 -19 -30 -46 0 -45C29 -46 16 -18 30 -6Z');
    c.fillStyle=hor(c,-26,52,red);c.strokeStyle=ink;c.lineWidth=2.3;c.fill(shell);c.stroke(shell);
    c.save();c.clip(shell);
    const shine=vert(c,-44,39,['#ffbe7252','#ff712200','#49070b80']);
    c.fillStyle=shine;c.fill(shell);
    for(let i=-3;i<=3;i++) {
      const t=.52*(i+.45*yaw);
      const x=Math.sin(t)*22;
      path(c,[x*.84,-32,x,-16,x*1.25,-10],null,'#620d0759',1.6);
    }
    c.restore();
    lathe(c,[[-36,18],[-34,20],[-31,21]],gold,-.19);
    c.beginPath();c.ellipse(0,-13,25,5,0,Math.PI,TAU);fill(c,null,'#ffa848',1.7);
    for(let j=-2;j<=2;j++){
      const t=j*.7+yaw*.3;
      c.save();c.translate(22*Math.sin(t),-24+3*(1-Math.cos(t)));c.scale(Math.max(.1,Math.cos(t)),1);
      if(!j) {
        disc(c,0,0,6.5,'#89130a','#ffd873',1.2);
        star(c,0,0,6,'#fff199');
      } else path(c,[-3,0,0,-4,3,0,0,4],'#ffce63');
      c.restore();
    }
    lathe(c,[[-12,26],[-8,31],[-4,32],[0,31]],gold,-.27);
    oval(c,0,0,29,7.5,vert(c,-7.5,15,['#130905','#401409','#a05b21']),'#ffda68',1.6);
    path(c,[2,-5,2,6],null,ink,6);
    disc(c,2,6,7,gradient(c,-4,1,6,12,gold),ink,1.7);
    disc(c,.4,3.3,1.9,ivory);
    star(c,-19,-6,4.3,ivory);
  }

  function key(c,a) {
    c.translate(0,-36);c.rotate(-.44+.13*Math.cos(a));
    const yaw=.45*Math.sin(a),depth=4.2+yaw*4;
    c.scale(Math.cos(yaw),1);
    // The bitting and the bow have thickness even on their far side.
    const teeth=new Path2D('M-4 13H-13V18H-19V11H-24V25H-19V22H-13V28H-4Z');
    c.fillStyle='#894013';c.lineWidth=3;c.strokeStyle=ink;c.stroke(teeth);c.fill(teeth);
    c.save();c.translate(0,-2);
    c.fillStyle=vert(c,10,19,gold);c.fill(teeth);c.lineWidth=1.4;c.stroke(teeth);c.restore();
    lathe(c,[[-7,5.5],[31,5.5],[34,3]],gold);
    lathe(c,[[5,7],[8,7]],gold);
    for(const y of [1,28]) path(c,[-5,y,5,y],null,'#7a3915',1.4);
    oval(c,depth/2,-22,14,13.7,'#080f13ab');
    for(const x of [depth,0]){
      c.save();c.translate(x,-23+x*.45);
      for(const [r,weight,color] of [[17,13,ink],[17,10,x?'#8a4517':gradient(c,-14,-16,10,18,gold)],[17,5,x?'#ae6419':'#f7bf54']]){
        c.beginPath();c.arc(0,0,r,0,TAU);fill(c,null,color,weight);
      }
      if(!x) {
        c.beginPath();c.arc(0,0,20,3,5);fill(c,null,ivory,1.7);
        for(let j=0;j<12;j++) {
          c.rotate(TAU/12);
          if(j%3===2) jewel(c,0,-17,3.2);
          else disc(c,0,-17,1.5,'#fff1ab','#93531b',.9);
        }
      }
      c.restore();
    }
    lathe(c,[[-9,10],[-3,11],[1,7]],gold);
    jewel(c,0,-5,6.4);
    star(c,-14,-38,4.8,ivory);
  }

  function mallet(c,a) {
    const yaw=.33+.13*Math.sin(a);
    c.translate(0,-44);
    c.rotate(.4+.08*Math.cos(a));
    // Silk cord hangs below the wood grip, in the direction of gravity.
    c.save();c.translate(0,39);c.rotate(-.4);
    const cord=new Path2D('M0 0Q24 14 20 -8Q18 -14 16 -9Q15 -4 20 -2');
    c.lineWidth=4.6;c.strokeStyle=ink;c.stroke(cord);c.lineWidth=2.9;c.strokeStyle='#ed4020';c.stroke(cord);
    c.translate(20,-3);
    for(let j=-3;j<=3;j++) {
      const tail=[j*.5,0,j+4,7,2.5*j+9,17-Math.abs(j)];
      path(c,tail,null,'#5c100a',3.9);
      path(c,tail,null,j%2?'#fa4520':'#ff9a45',2.2);
    }
    jewel(c,0,0,4,true);c.restore();
    lathe(c,[[0,6.5],[21,5.6],[37,6]],['#492108','#9f511d','#eda752','#813214','#501b08'],.18);
    for(let y=19;y<33;y+=3) path(c,[-5.7,y,5.5,y+2],null,'#4c170a',1);
    lathe(c,[[31,7],[35,8],[39,6]],gold);
    lathe(c,[[12,10],[16,9],[19,7]],gold);
    c.save();c.rotate(Math.PI/2);
    lathe(c,[[-25,18],[-17,20],[0,21],[17,20],[25,18]],red,yaw);
    for(const k of [-14,12]) lathe(c,[[k,20.8],[k+1.7,20.8]],gold,yaw);
    lathe(c,[[20,20],[26,21],[30,18]],gold,yaw);
    lathe(c,[[-32,18],[-29,22],[-21,22],[-20,19]],gold,yaw);
    oval(c,0,-32,15.5,15*yaw,hor(c,-16,32,gold),'#7e3809',1.8);
    oval(c,0,-32,9,9*yaw,'#b65218','#ffeb90');
    for(const y of [-24,25]){
      c.beginPath();c.ellipse(0,y,21.5,21*yaw,0,0,Math.PI);fill(c,null,'#743711cf',1.6);
    }
    c.restore();
    c.save();c.translate(-3,0);c.scale(Math.cos(yaw),1);
    disc(c,0,0,12.4,'#8e1b0a','#ffd96c',1.7);
    for(let j=0;j<8;j++) {
      c.rotate(TAU/8);
      oval(c,0,-6.7,1.95,4.3,'#ffde72');
    }
    jewel(c,0,0,3.8,true);c.restore();
    star(c,20,-11,4.7,ivory);
  }

  function hourglass(c,a) {
    const offset=Math.sin(a)*.24;
    c.translate(0,-37);
    lathe(c,[[25,24],[29,27],[35,25]],gold);
    const strut=(x,y,back)=>{
      c.save();c.translate(x,y);
      lathe(c,[[-28,3],[26,3]],back?blue:gold);
      for(const k of [-28,19]) lathe(c,[[k,4.7],[k+8,4.5]],gold);
      c.restore();
    };
    for(const side of [-1,1]) strut(17*side+offset*8,-4,true);
    const glass=new Path2D('M-18-27Q-19-12 -5-3Q-1 0 -5 3Q-19 12 -18 27Q0 33 18 27Q19 12 5 3Q1 0 5-3Q19-12 18-27Z');
    c.fillStyle=hor(c,-18,36,['#b2fffcbe','#5cebe5ba','#163241a8','#184555cb','#83e5f3ad']);
    c.strokeStyle='#8bede6';c.lineWidth=2.5;c.stroke(glass);c.fill(glass);
    c.save();c.clip(glass);
    c.fillStyle=vert(c,-17,19,['#fffb93','#ffc142','#ca6c0f','#fed769']);
    c.fillRect(-18,-16,36,16);
    oval(c,0,-16,16,2,'#fff397');
    path(c,[0,-2,0,15],null,'#fff29b',1.8);
    path(c,[-19,23,0,12,19,23,19,31,-19,31],vert(c,12,17,['#fff3a9','#ffbf22','#db6d10']),'#ffe991',.8);
    for(let j=0;j<20;j++) disc(c,Math.sin(j*5)*(j*.77),14+j*.55,.8,j%2?'#bb6714':ivory);
    c.restore();
    for(const sign of [-1,1]){
      const side=new Path2D('M-14 -24Q-14 -14 -8 -9 M-7 9Q-12 12 -14 20');
      c.save();c.scale(sign,1);
      c.strokeStyle=sign>0?'#ffffe6e5':'#edffff87';c.lineWidth=sign>0?3:1.4;c.stroke(side);
      strut(22*Math.cos(offset+sign*.3),3);
      c.restore();
    }
    lathe(c,[[-37,23],[-34,27],[-28,27],[-26,25]],gold);
    oval(c,0,-37,18,3.4,'#0e655f','#ffd976');
    jewel(c,0,-34,4.4);
    star(c,12,-14,4.5,ivory);
  }

  const models={bell,key,mallet,hourglass};
  const orientations=new Map();
  function statuette(c,b) {
    const count=32,step=(Math.round(b.spin*count/TAU)%count+count)%count;
    const key=b.item+step;
    let tile=orientations.get(key);
    if(!tile) {
      const a=TAU*step/count;
      tile=document.createElement('canvas');
      tile.width=216;tile.height=232;
      const pen=tile.getContext('2d');
      pen.scale(2,2);pen.translate(54,94);pen.lineCap=pen.lineJoin='round';
      mount(pen,a);
      models[b.item](pen,a);
      if(orientations.size>=64) orientations.delete(orientations.keys().next().value);
      orientations.set(key,tile);
    }
    c.drawImage(tile,-54,-94,108,116);
  }
  root.GoldTreasures={statuette};
})(globalThis);

// The masks are rendered from the meshes in tools/guardians.cjs. Only the
// photographed angles and joints live here. GoldGuardian owns every contact.
(function(root){
  'use strict';
  const {disc,glow,path,star,vert,brass,TAU}=root.GoldDraw;
  const hues=['#ff7038','#77f9ff','#9dd4ff','#5bffbc','#ffc991','#ffb74b'];
  const art=new Image();
  art.src='assets/guardians.png';
  const ready=()=>art.complete&&art.naturalWidth>0;
  function tile(c,row,column,width,height=width){
    const unit=art.naturalWidth/7;
    c.drawImage(art,unit*column,unit*row,unit,unit,-width/2,-height/2,width,height);
  }

  function tongue(c,pose,size,extension){
    if(!extension) return;
    c.save();
    c.scale(size,size);
    c.translate((pose-3)*.037,.255);
    const dx=(pose-3)*.015,tip=.12+extension*.17;
    c.beginPath();
    c.moveTo(-.045,0);
    c.bezierCurveTo(-.029,.095,dx-.012,tip-.05,dx-.084,tip+.064);
    c.quadraticCurveTo(dx-.021,tip+.037,dx,tip-.001);
    c.quadraticCurveTo(dx+.021,tip+.037,dx+.084,tip+.064);
    c.bezierCurveTo(dx+.012,tip-.05,.029,.095,.045,0);
    c.strokeStyle='#5e0909';c.lineWidth=.022;c.stroke();
    c.fillStyle=vert(c,0,tip,['#ff735b','#d80b2a','#ff1935','#ff7172']);c.fill();
    path(c,[-.015,0,dx-.002,tip*.74,.005,0],'#ffc299');
    c.restore();
  }
  function face(c,id,pose,size,bite,t){
    glow(c,0,0,size*.75,hues[id],.29);
    // Dark contact shadow under the brass setting, separate from the moving coin.
    disc(c,0,size*.065,size*.39,'#130d08a6');
    if(id===5){
      c.save();
      c.rotate(t*.018);
      tile(c,6,0,size);
      c.restore();
    }else{
      tile(c,id===3&&bite?5:id,pose,size);
      if(id===3) tongue(c,pose,size,bite);
    }
  }

  // Sample a flexible spine through the actual pins, even when the mobile
  // layout stretches the distance between rows. Taper toward the tail and
  // overlap the bands like lamellar armour. Only the original pins collide.
  function spine(c,pins,rise,age){
    const n=pins.length-1;
    const tangent=i=>i===0?pins[1].x-pins[0].x:i===n?pins[n].x-pins[n-1].x:(pins[i+1].x-pins[i-1].x)*.5;
    const dy=(pins[1].y-pins[0].y)*rise;
    c.save();
    c.lineCap='round';
    // Only the flex between the brass hinge pins sways. A point at the
    // centre of each heavy scale is always exactly on its physics pin.
    const ribs=[];
    c.beginPath();
    c.moveTo(pins[0].x,pins[0].y*rise);
    for(let i=1;i<=n;i++){
      const a=pins[i-1],b=pins[i],dx=b.x-a.x;
      const v=tangent(i-1),w=tangent(i);
      const reach=Math.hypot(dx,dy);
      const sway=age===null?0:Math.sin(age*.063-i*1.53)*.088;
      for(let k=1;k<=3;k++){
        const u=k/3,part=(i-1+u)/n;
        const bend=sway*(4*u*(1-u))**2;
        const x=a.x+dx*u*u*(3-2*u)+u*(1-u)*(v*(1-u)-w*u)+dy*bend;
        const y=a.y*rise+dy*u-dx*bend;
        const slope=6*dx*u*(1-u)+v*(1-u)*(1-3*u)+w*u*(3*u-2);
        const diff=sway*32*u*(1-u)*(1-2*u);
        c.lineTo(x,y);
        ribs.push({x,y,angle:Math.atan2(-slope-dy*diff,dy-dx*diff),
          pose:Math.round(Math.max(-1,Math.min(1,slope/48))),part,reach,joint:k===3});
      }
    }
    for(const [w,hue] of [[29,'#140c07c9'],[24,'#b38438'],[20,'#123e35']]){
      c.strokeStyle=hue;c.lineWidth=w;c.stroke();
    }
    for(let i=ribs.length-1;i>=0;i--){
      const {x,y,angle,pose,part,reach,joint}=ribs[i];
      if(!joint&&reach<25) continue;
      const tail=part===1,wide=54-15*part-(joint?0:6);
      c.save();
      c.translate(x,y);
      c.rotate(angle);
      if(!joint) c.globalAlpha*=Math.min(.87,(reach-25)/22);
      tile(c,6,(tail?5:2)+pose,wide,tail?54:wide*.92);
      if(joint&&!tail){
        // Beaded collars mark the solid links among the flexible scales.
        c.scale(wide/50,wide/50);
        for(const side of [-1,1]){
          disc(c,side*17,-5,4.2,'#b17830','#462919',1);
          disc(c,side*17-.7,-6,2.4,'#ffed98');
        }
      }
      c.restore();
    }
    c.restore();
  }
  function draw(c,view,s,pins,reduced){
    if(!ready()) return false;
    const id=s.run.room-6,g=s.run.guard,p=pins[0],snake=id===3;
    const age=s.t-g.start;
    const hit=g.last?Math.max(0,1-(s.t-g.last)/24):0;
    const direction=snake?p.vx/260:Math.cos(age/(85-g.phase*12));
    const yaw=reduced?0:direction*.72+Math.max(-.28,Math.min(.28,(s.aim-p.x)/790));
    const pose=3+Math.round(yaw*3);
    const flick=reduced?0:Math.max(0,Math.sin((age%108-12)*.13))*(age%108<38);
    if(snake) spine(c,pins,view.rise,reduced?null:age);
    c.save();
    c.translate(p.x,p.y*view.rise);
    if(hit){
      glow(c,0,0,76,'#ffda6a',hit);
      if(!reduced){
        for(let i=0;i<8;i++){
          c.rotate(TAU/8);
          star(c,0,45+(1-hit)*24,hit*10,'#fff8af');
        }
      }
    }
    if(!reduced&&id!==5) c.rotate(.075*direction);
    const size=(snake?94:80)*(1+(reduced?0:.09*hit));
    face(c,id,pose,size,Math.max(flick,hit),reduced?0:age);
    c.restore();
    return true;
  }

  function portrait(room){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=224;
    canvas.className='mask';
    canvas.setAttribute('aria-hidden','true');
    const paint=()=>{
      const c=canvas.getContext('2d'),id=room-6;
      c.translate(112,112);
      disc(c,0,3,104,'#1c0c08',vert(c,-103,212,brass),5);
      disc(c,0,3,96,'#201d18','#be8745',2);
      glow(c,0,0,104,hues[id],.47);
      for(let i=0;i<40;i++){
        c.rotate(TAU/40);
        path(c,[-2,-92,0,i%2?-63:-38,2,-92],'#fff2ad55');
      }
      face(c,id,id===3?2:3,id===3?193:182,id===3?.56:0,0);
    };
    if(ready()) paint();
    else art.addEventListener('load',paint,{once:true});
    return canvas;
  }
  function turret(c,tilt,length,kick,hot){
    if(!ready()) return false;
    tile(c,7,0,79);
    c.save();
    c.rotate(-tilt);
    const end=length-kick;
    c.translate(0,end*.5);
    tile(c,7,hot?4:2,54,end);
    c.translate(0,end*.5);
    tile(c,7,hot?5:3,56);
    c.restore();
    c.save();
    c.rotate(-tilt);
    tile(c,7,1,44);
    c.restore();
    return true;
  }
  function wheel(c){
    if(!ready()) return false;
    tile(c,7,6,57);
    return true;
  }
  root.GoldSculptures={draw,portrait,turret,wheel};
})(globalThis);

// The fly-by camera looks down -Z. Both faces, the turned edge and its
// highlights are projected from an extruded rim. No game sprites are stretched.
(function(root) {
  'use strict';
  const { TAU,serif,vert,path,label,glow,disc,star,box }=root.GoldDraw;
  const { clamp,W,END }=root.GoldBoard;
  const { tx }=root.GoldTray;
  const id=n=>Math.sin(n*127.1+13)*438.279;
  const rand=n=>id(n)-Math.floor(id(n));
  const unit=x=>clamp(x,0,1);
  const ease=x=>1-(1-unit(x))**3;
  const ring=Array.from({length:32},(_,i)=>[Math.cos(i*TAU/32),Math.sin(i*TAU/32)]);
  const metal=['#502610','#ac6225','#e4ac4b','#ffdf85','#ffe6a1','#fff9da'];
  function coin3(c,obj) {
    const { x,y,z,r,yaw,tilt,spin,sigil }=obj;
    const f=1100;
    const a=Math.cos(yaw), b=Math.sin(yaw), j=Math.cos(tilt), k=Math.sin(tilt);
    const u=Math.cos(spin), v=Math.sin(spin);
    // Orthonormal frame: local face, rim tangent and normal in camera space.
    const U=[u*a,v*a,-b], V=[u*b*k-v*j,v*b*k+u*j,a*k], N=[u*b*j+v*k,v*b*j-u*k,a*j];
    const sign=(N[2]*(f-z)-N[0]*x-N[1]*y)<0?-1:1;
    const project=(i,h,d)=>{
      const scale=f/(f-z-r*(i*U[2]+h*V[2]+d*N[2]));
      return [(x+r*(i*U[0]+h*V[0]+d*N[0]))*scale,(y+r*(i*U[1]+h*V[1]+d*N[1]))*scale];
    };
    const near=.051*sign,far=-near;
    const front=ring.map(([i,h])=>project(i,h,near));
    const back=ring.map(([i,h])=>project(i,h,far));
    const [cx,cy]=project(0,0,near);
    const size=r*f/(f-z);
    if(size<2||Math.abs(cx)>1850+size*2||Math.abs(cy)>2000+size*2) return;
    c.save();
    c.lineJoin='round';
    if(size>37) {
      c.shadowColor='#200d06af';
      c.shadowOffsetY=3;
      c.shadowBlur=8;
    }
    path(c,back.flat(),'#643110','#482a16',1.6);
    c.shadowBlur=c.shadowOffsetY=0;
    // Lit, reeded cylinder. Only draw facets facing the camera.
    for(let i=0;i<ring.length;i++) {
      const [ix,iy]=ring[i];
      const nx=ix*U[0]+iy*V[0],ny=ix*U[1]+iy*V[1],nz=ix*U[2]+iy*V[2];
      if(nz*(f-z)-nx*x-ny*y< -r*1.5) continue;
      const n=(i+1)%ring.length;
      const lambert=unit(-nx*.34-ny*.85+nz*.43);
      const highlight=unit((lambert-.78)*5);
      const col=metal[Math.min(5,Math.floor(lambert*3.9+highlight*1.3)+(i%2))];
      path(c,[...front[i],...front[n],...back[n],...back[i]],col,col,.8);
      if(size>25) path(c,[...front[i],...back[i]],null,'#633214a8',size*.019);
    }
    const trace=(radius,fill,edge,weight)=>{
      const p=radius===1?front:ring.map(([ix,iy])=>project(ix*radius,iy*radius,near));
      path(c,p.flat(),fill,edge,Math.max(.5,weight*size));
    };
    const glare=c.createLinearGradient(cx-size*.7,cy-size,cx+size*.7,cy+size);
    ['#71340c','#e9ad46','#fff3ab','#b0752d','#74411e','#fee18b'].forEach((q,i)=>glare.addColorStop(i/5,q));
    trace(1,glare,'#fce0a1',.028);
    if(Math.abs(N[2]-(x*N[0]+y*N[1])/(f-z))>.065) {
      trace(.88,glare,'#6e3d1c',.04);
      trace(.76,sigil?'#68211c':glare,'#f9db89',.036);
      if(sigil) {
        const p=project(sign,0,near),q=project(0,1,near);
        c.save();
        c.transform((p[0]-cx)/100,(p[1]-cy)/100,(q[0]-cx)/100,(q[1]-cy)/100,cx,cy);
        label(c,sigil,0,2,111,'#ffe29b',serif,'#45140b');
        c.restore();
      } else {
        const Q=.257;
        const square=[[-Q,-Q],[Q,-Q],[Q,Q],[-Q,Q]].map(([px,py])=>project(px,py,near));
        path(c,square.flat(),'#71401b','#ffe599',Math.max(.6,.043*size));
        path(c,[...square[0],...square[1],...square[2]],null,'#54280c',Math.max(.7,.07*size));
        if(size>21) for(let i=0;i<32;i+=4) {
          const [px,py]=ring[i];
          const P=project(.56*px,.56*py,near),Q=project(.4*px,.4*py,near);
          path(c,[...P,...Q],null,'#804217bc',size*.05);
        }
      }
    }
    if(size>24) {
      const p=front.reduce((a,b)=>a[1]+a[0]*.6<b[1]+b[0]*.6?a:b);
      glow(c,p[0],p[1],size*.56,'#ffeec0',.72);
      star(c,p[0],p[1],size*.22,'#fff9de');
    }
    c.restore();
  }

  // A spiral expands in space before the leading medallion crosses the lens.
  // Camera clipping, draw order and gravity depend on each coin's world depth.
  function orbit(c,age,v,power,warmup) {
    const items=[], span=Math.min(1.05,v.w/1330);
    const full=power>1, count=full?22:9;
    const start=warmup?.46:0;
    for(let i=0;i<count;i++) {
      const q=rand(61+i), a=TAU*i/count+.33;
      const t=age-start-(i%4)*.048;
      if(t>=0) {
        const omega=(i%2===0?1:-1)*(1.5+q*.8);
        const angle=a+t*omega;
        const spread=(95+q*170)*span;
        const dist=spread*(.4+1.65*t);
        const x=Math.cos(angle)*dist*(v.mobile?.88:1.54);
        const y=Math.sin(angle)*dist*.84-(250+155*q)*t+(360+q*155)*t*t;
        const z=-85+Math.sin(angle)*218+t*(510+q*365);
        if(z>979) continue;
        items.push({x,y,z,r:14+q*16,spin:a+t*3,yaw:a+t*(3.2+q*5.6),tilt:t*2+q*4});
      } else if(warmup&&t>-.5) {
        const pull=unit(-t*2);
        const a2=a+pull*2.3;
        items.push({x:Math.cos(a2)*620*pull,y:Math.sin(a2)*420*pull,z:345*pull,
          r:18,spin:a,yaw:pull*3,tilt:a});
      }
    }
    const t=age-start;
    if(full&&t>=0&&t<.99) {
      for(const sign of [-1,1]) {
        const age=t-(sign<0?.15:0);
        if(age<0) continue;
        const z=-210+age*1300;
        if(z>992)continue;
        items.push({x:sign*(95+184*Math.sin(age*Math.PI*.55))*span,y:17-137*Math.sin(age*3.5),
          z,r:55*span,spin:sign*.19,yaw:sign*(.39+age*7),tilt:-.44+Math.sin(age*4)*.32,
          sigil:warmup?'雷':'祭'});
      }
    }
    items.sort((a,b)=>a.z-b.z);
    for(const item of items) coin3(c,item);
  }

  function ribbon(c,n,t,color,width) {
    const points=[];
    for(let j=0;j<45;j++) {
      const p=j/44,a=t*5+Math.PI*n+p*4.55;
      const r=210+185*Math.cos(a*.65);
      points.push(Math.cos(a)*r*1.28,Math.sin(a)*r*.54+(p-.52)*229);
    }
    path(c,points,null,color+'46',width*4.3);
    path(c,points,null,color,width);
  }
  function seal(c,t,age,power,v,title) {
    const f=unit(age/.46);
    if(t<0) {
      // The metal aperture closes for 28 ticks before the impulse in forge.js.
      c.save();
      glow(c,0,0,754,'#080709',.84*f);
      ribbon(c,0,age*1.9,'#83dbf6',4);
      ribbon(c,1,age*1.9,'#ffe48f',4);
      const r=320-212*ease(f);
      c.rotate(f*2);
      for(let i=0;i<12;i++) {
        c.rotate(TAU/12);
        path(c,[r-42,0,r+61,-27,r+96,-4,r+64,11],i%2?'#633215':'#39221a','#f0bd68',3);
        path(c,[r+34,-9,r+68,0],null,'#fff2bd',2.4);
      }
      disc(c,0,0,r,'#1a1216d6','#c2975e',9);
      disc(c,0,0,r-10,null,'#ffcb6c',2);
      glow(c,0,0,192,'#ffd180',f*.82);
      c.rotate(-f*2);
      label(c,'雷',0,0,Math.min(116,100*f+60),'#fff1bd',serif,'#621e0b');
      c.restore();
      return;
    }
    if(t>1.08) return;
    c.save();
    const size=power===2?1:.71;
    const life=1-unit(t/.89);
    c.globalAlpha=life;
    for(let j=0;j<72;j++) {
      const a=TAU*j/72+rand(j)*.05;
      const r=(.8+.55*rand(j+10))*(110+636*ease(t*.95))*size;
      const r2=r*(.25+rand(j)*.6);
      const skew=.8+rand(j+100)*.5;
      const x=Math.cos(a),y=Math.sin(a)*skew;
      const spread=j%5===0?14:4;
      path(c,[x*r2,y*r2,x*r-y*spread,y*r+x*spread,x*(r+35),y*(r+35),x*r+y*spread,y*r-x*spread],
        j%3===0?'#fff9bfb0':j%3===1?'#fc832778':'#ffd06b7c');
    }
    const r=65+826*ease(t*1.57);
    disc(c,0,0,r,null,'#ffe995a1',17*life);
    disc(c,0,0,r+24,null,'#ffefc7cb',4*life);
    glow(c,0,0,560,'#ff9e41',life*.75);
    c.globalAlpha=unit((.9-t)*3.7)*ease(t*15);
    const zoom=(.5+.57*ease(t*7)-.07*ease((t-.1)*6))*size;
    c.translate(0,-10-Math.max(0,t-.34)**2*475);
    c.scale(zoom,zoom);
    c.rotate(-.097);
    // Inlaid type on a torn lacquer sweep. Keep the firing controls clear.
    const n=title.length,font=Math.min(v.mobile?157:183,1010/n);
    const half=font*n*.53;
    for(let j=0;j<34;j++) {
      const y=(rand(j)-.5)*font*1.15;
      path(c,[-half-rand(j+10)*155,y+20,-half*.41,y,
        half*.65,y-3,half+rand(j+30)*139,y+2,half*.15,y+16,-half*.81,y+39],
      j%3===0?'#692010ba':'#400e0dac');
    }
    c.save();
    c.transform(1,0,-.16,1,0,0);
    c.lineJoin='round';
    c.textBaseline='middle';
    c.textAlign='center';
    c.font='900 '+font+'px '+serif;
    c.strokeStyle='#24150f'; c.lineWidth=font*.18;c.strokeText(title,0,8);
    c.strokeStyle='#b26c29'; c.lineWidth=font*.123;c.strokeText(title,0,4);
    c.strokeStyle='#521607'; c.lineWidth=font*.09;c.strokeText(title,0,0);
    c.fillStyle=vert(c,-font/2,font,['#fffdd7','#ffda74','#fff7c7','#c67e2c','#ffe089']);
    c.fillText(title,0,0);
    star(c,half*.6,-font*.44,32,'#fffcdc');
    c.restore();
    c.restore();
  }

  class Spectacle {
    constructor() {
      this.canvas=document.getElementById('spectacle');
      this.c=this.canvas.getContext('2d');
      this.reset();
    }
    reset() {
      this.celebration=null;
      this.ripples=[];
      this.flybys=[];
      this.clear();
    }
    resize(v,width,height,fit,rail=0) {
      const ratio=clamp(window.devicePixelRatio||1,1,1.5);
      const cv=this.canvas;
      cv.width=Math.round(width*ratio);
      cv.height=Math.round(height*ratio);
      const w=width/fit,h=height/fit;
      this.offset={w,h,x:(w-v.w-rail)/2,y:(h-v.h)/2};
      this.dirty=false;
      this.c.setTransform(cv.width/w,0,0,cv.height/h,0,0);
      this.c.lineJoin=this.c.lineCap='round';
    }
    clear() {
      if(!this.dirty) return;
      const c=this.c;
      c.save();
      c.resetTransform();
      c.clearRect(0,0,c.canvas.width,c.canvas.height);
      c.restore();
      this.dirty=false;
    }
    event(s,k,p) {
      const t=s.t;
      if(k==='ignite'||k==='festival'||(k==='award'&&p==='grand')) {
        const power=k==='ignite'?p:k==='festival'?1:2;
        const title=k==='ignite'?(power>1?'天照砲':'大放電'):k==='festival'?'前夜祭':'黄金大祭';
        if(!this.celebration||power>=this.celebration.power) {
          this.celebration={t,power,title,warmup:k==='ignite'};
        }
      }
      // The simulation removes a drop on tick 23. Keep only its visual tail.
      const coin=k==='pay'?p.coin:k==='loss'?p:null;
      if(coin?.kind==='gold'&&!coin.item&&coin.fall===23) {
        if(this.flybys.length>=64) this.flybys.shift();
        this.flybys.push({coin,at:t});
      }
      if(k==='pulse'||k==='blast') {
        const w=s.build.wave;
        this.ripples.push(k==='pulse'?{...p,t}:{x:w.x,z:172,thunder:true,radius:p>1?528:270,t,large:true});
      }
    }
    surface(c,v,s,reduced) {
      const b=s.build;
      // A real 2.5-second receipt window, independent of the particle clock.
      const n=(b.burstUntil-s.t)/150;
      if(n>0 && b.burst>=6) {
        const str='＋'+b.burst;
        const col=b.burst>=20?'#ffd566':'#ffebbf';
        const x=480,y=v.height-(v.mobile?37:25);
        c.save();
        c.globalAlpha=reduced?1:unit(n*8);
        box(c,x-93,y-20,186,40,9,'#24170ff8','#ad8251',2.5);
        label(c,'回収',x-53,y+1,22,col);
        label(c,str,x+29,y+1,32,col,'system-ui, sans-serif','#622615');
        c.restore();
      }
      if(reduced) { this.ripples=[]; return; }
      for(let i=this.ripples.length-1;i>=0;i--) {
        const p=this.ripples[i], age=(s.t-p.t)/(p.large?43:29);
        if(age>=1) { this.ripples.splice(i,1); continue; }
        const color=p.thunder?'#ffcf6a':'#7bddff';
        c.save();
        c.beginPath();c.rect(0,v.base-20,W,END*v.d+35);c.clip();
        c.translate(tx(p.x,p.z),v.base+p.z*v.d);
        c.scale(1,v.d);
        c.globalAlpha=1-age*age;
        const f=p.thunder?age:1-age;
        for(let j=0;j<3;j++) {
          const r=p.radius*unit(f-.11*j);
          if(r<10)continue;
          disc(c,0,0,r,null,color+'aa',j?2:5);
          if(!j) for(let k=0;k<12;k++) {
            const angle=k*TAU/12+age;
            const u=Math.cos(angle),w=Math.sin(angle);
            path(c,[r*u,r*w,r*.71*u-9*w,r*.71*w+9*u,r*.61*u,r*.61*w,r*.4*u+7*w,r*.4*w-7*u],
              null,color,2.4);
          }
        }
        c.restore();
      }
    }
    flights(s,v) {
      const c=this.c,{x,y,w,h}=this.offset;
      if(this.flybys.length) this.flybys=this.flybys.filter(f=>s.t-f.at<17);
      if(!this.flybys.length&&!s.drops.length) return;
      const ox=x+v.w/2,oy=y+v.y+(v.base+END*v.d)*v.u;
      c.save();
      c.translate(ox,oy);
      c.scale(v.u,v.u);
      const paint=(b,age)=>{
        if(b.item||b.kind!=='gold') return;
        // Project lateral momentum, an outward kick and gravity from the
        // actual exit. Depth and rotation share the simulation clock.
        const n=age/40,side=b.exit!==1,dir=side?Math.sign(b.exit):0;
        const scale=1/(1-(.86+clamp(b.vz,0,240)/6000)*n);
        const dx=tx(b.x,b.z)-W/2;
        const px=(dx+(clamp(b.vx,-240,240)*.48+dir*195)*n)*scale;
        const py=((b.z-END)*v.d+1+n*((side?-48:-182)+263*n))*scale;
        const r=b.r*.94*scale;
        if(Math.abs(px*v.u)>w/2+r*v.u*1.4||oy+py*v.u>h+r*v.u*1.4) return;
        const pitch=Math.acos(clamp(v.d*.97,.56,.8)*.73);
        const tilt=pitch-n*(7+b.id%4);
        c.globalAlpha=unit((1-n)*7);
        root.GoldDraw.token(c,b,px,py,r,Math.max(.09,Math.abs(Math.cos(tilt))),b.spin*.17+n*5);
        this.dirty=true;
      };
      for(const b of s.drops) paint(b,b.fall);
      for(let i=this.flybys.length-1;i>=0;i--) {
        const f=this.flybys[i];
        paint(f.coin,23+s.t-f.at);
      }
      c.restore();
    }
    draw(s,v,hidden,reduced) {
      this.clear();
      if(hidden||reduced||!this.offset) {
        if(reduced) { this.celebration=null;this.flybys=[]; }
        return null;
      }
      const c=this.c;
      const e=this.celebration;
      const age=e?(s.t-e.t)/60:0;
      if(e && age>2.5) this.celebration=null;
      this.flights(s,v);
      if(!this.celebration) return null;
      const {w,h,x,y}=this.offset;
      this.dirty=true;
      c.save();
      // Cut holes in this layer for the controls, counters and the service row.
      c.beginPath();
      c.rect(0,0,w,h);
      if(v.mobile) {
        c.rect(x,y+155,v.w,283);
        c.rect(x,y+v.h-664,v.w,664);
      } else if(v.compact) {
        c.rect(x,y,v.x,860);
        c.rect(x+v.w-v.x,y,v.x,860);
        c.rect(x,y+860,v.w,v.h-860);
      } else {
        c.rect(x+3,y+306,210,555);
        c.rect(x+1323,y+306,210,555);
        c.rect(x+3,y+865,v.w-6,v.h-865);
      }
      c.clip('evenodd');
      let impulse=null;
      if(this.celebration) {
        const elapsed=age-(e.warmup?28/60:0);
        const cy=v.y+(v.mobile?110:66);
        c.translate(x+v.w/2,y+cy);
        c.scale(.72,.62);
        if(elapsed>=0&&elapsed<.54) {
          const k=(1-elapsed/.54)**2*(e.power===2?1:.45);
          impulse={x:Math.cos(elapsed*73)*15*k,y:Math.sin(elapsed*58)*10*k};
        }
        if(elapsed>=0&&elapsed<1.23) {
          c.save();
          c.globalAlpha=.77*(1-unit(elapsed/.98));
          ribbon(c,0,elapsed,'#ffc254',5);
          ribbon(c,1,elapsed,'#ffeda2',3);
          c.restore();
        }
        seal(c,elapsed,age,e.power,v,root.GoldLanguage.text(e.title));
        if(elapsed<1.94) orbit(c,age,v,e.power,e.warmup);
      }
      c.restore();
      // Thin the foreground ink across the gun, reels and targets.
      c.save();
      c.globalCompositeOperation='destination-out';
      c.fillStyle='rgba(0,0,0,.76)';
      c.fillRect(x+v.x,y+v.y,v.width,v.base*v.u);
      c.restore();
      return impulse;
    }
  }
  root.GoldSpectacle=Spectacle;
})(globalThis);

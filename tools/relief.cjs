// Small orthographic sculpture renderer for the pinball figures. Coordinates
// span [-50,50]. +Z is towards the player, +Y down. No runtime dependencies.
'use strict';
const fs=require('node:fs'), zlib=require('node:zlib');
const TAU=2*Math.PI,clamp=x=>Math.min(1,Math.max(0,x));
const materials=[];
function lacquer(hex,polish=.42,light=0,metal=0){
  materials.push([hex>>16,hex>>8&255,hex&255,polish,light,metal]);
  return materials.length-1;
}

// Rotate actual geometry for each view. Shared depth resolves intersections
// between the jaw, scales, inlaid eyes, tapered teeth and their gold settings.
function model(){
  const patches=[];
  function surface(mat,n,m,point){
    const v=[];
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++)v.push(point(j/n,i/m));
    patches.push({mat,n,m,v});
  }
  function oval(mat,x,y,z,w,h,d,roll=0) {
    const c=Math.cos(roll),s=Math.sin(roll);
    surface(mat,48,24,(u,v)=>{
      const a=u*TAU,p=(v-.5)*Math.PI,f=Math.cos(p);
      const X=w*f*Math.cos(a),Y=h*Math.sin(p);
      return [x+X*c-Y*s,y+X*s+Y*c,z+d*f*Math.sin(a)];
    });
  }
  // Elliptical cross-sections [y, half width, depth centre, depth radius, x].
  function loft(mat,rows){
    surface(mat,56,rows.length-1,(u,v)=>{
      const [y,w,z,d,x=0]=rows[Math.round(v*(rows.length-1))];
      return [x+w*Math.cos(u*TAU),y,z+d*Math.sin(u*TAU)];
    });
  }
  // Swept tapered wire with optional flattened sections. Rounded profiles
  // use Catmull-Rom, hard-edged horns and cut stone use straight sections.
  function wire(mat,knots,smooth=true) {
    const list=knots.map(([x,y,z,r,d=r])=>[x,y,z,r,d]),points=[];
    for(let i=0;i<list.length-1;i++){
      const a=list[i-1]||list[i],b=list[i],c=list[i+1],d=list[i+2]||c;
      for(let j=0;j<(smooth?6:1);j++){
        const f=j/6;
        points.push(b.map((q,k)=>q+.5*f*(c[k]-a[k]+f*(2*a[k]-5*q+4*c[k]-d[k]+f*(3*(q-c[k])+d[k]-a[k])))));
      }
    }
    points.push(list.at(-1));
    surface(mat,24,points.length-1,(u,v)=>{
      const k=Math.round(v*(points.length-1)),[x,y,z,r,d]=points[k];
      const a=points[k-1]||points[k],b=points[k+1]||points[k];
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      const width=Math.max(0,r)*Math.cos(TAU*u);
      return [x-width*Math.sin(angle),y+width*Math.cos(angle),z+Math.max(0,d)*Math.sin(TAU*u)];
    });
  }
  function ring(mat,x,y,z,w,h,r,roll=0){
    surface(mat,64,16,(u,v)=>{
      const X=(w+r*Math.cos(v*TAU))*Math.cos(u*TAU),Y=(h+r*Math.cos(v*TAU))*Math.sin(u*TAU);
      return [x+X*Math.cos(roll)-Y*Math.sin(roll),y+X*Math.sin(roll)+Y*Math.cos(roll),z+r*Math.sin(v*TAU)];
    });
  }
  return {patches,wire,oval,ring,loft,surface};
}

function render(mesh,yaw,size,aa=3) {
  const n=size*aa,scale=n/100,depth=new Float32Array(n*n).fill(-1000),paint=new Uint16Array(n*n);
  const cs=Math.cos(yaw),sn=Math.sin(yaw);
  function tri([x,y,z],[a,b,h],[e,f,j],mat){
    const left=Math.max(0,Math.ceil(Math.min(x,a,e))),right=Math.min(n-1,Math.floor(Math.max(x,a,e)));
    const top=Math.max(0,Math.ceil(Math.min(y,b,f))),bottom=Math.min(n-1,Math.floor(Math.max(y,b,f)));
    if(top>bottom||left>right)return;
    const ax=a-x,ay=b-y,ex=e-x,ey=f-y,det=ax*ey-ay*ex;
    if(Math.abs(det)<1e-6)return;
    const ux=ey/det,uy=-ex/det,vx=-ay/det,vy=ax/det;
    for(let Y=top;Y<=bottom;Y++)for(let X=left;X<=right;X++) {
      const u=(X-x)*ux+(Y-y)*uy,v=(X-x)*vx+(Y-y)*vy;
      if(u<-.00001||v<-.00001||u+v>1.00001) continue;
      const d=z+u*(h-z)+v*(j-z),i=Y*n+X;
      if(d>depth[i]){ depth[i]=d;paint[i]=mat; }
    }
  }
  for(const {mat,n:w,m,v} of mesh.patches) {
    const p=v.map(([x,y,z])=>[(x*cs+(z-7)*sn+50)*scale-.5,(y+50)*scale-.5,(-x*sn+(z-7)*cs)*scale]);
    for(let row=0;row<m;row++)for(let col=0;col<w;col++){
      const a=row*(w+1)+col,b=a+w+1;
      tri(p[a],p[b],p[b+1],mat);
      tri(p[a],p[a+1],p[b+1],mat);
    }
  }
  // Short-range horizon occlusion. Neighbour depth supplies crevice shadows
  // and a thin raised rim at the edge of each overlapping plate.
  const samples=[];
  for(const r of [.82,2.6,6.3]) for(let k=0;k<8;k++){
    const ang=TAU*k/8+r*.11;
    samples.push([Math.round(r*scale*Math.cos(ang))+n*Math.round(r*scale*Math.sin(ang)),r*scale]);
  }
  const slope=(a,b,c)=>Math.abs(a-b)>3?Math.max(-4,Math.min(4,c-b)):
    Math.abs(c-b)>3?b-a:(c-a)*.5;
  const out=Buffer.alloc(size*size*4);
  for(let Y=0;Y<size;Y++)for(let X=0;X<size;X++){
    let R=0,G=0,B=0,A=0;
    for(let sy=0;sy<aa;sy++)for(let sx=0;sx<aa;sx++){
      const i=(Y*aa+sy)*n+X*aa+sx,Z=depth[i];
      if(Z===-1000)continue;
      const [r,g,b,gloss,emission,metal]=materials[paint[i]];
      let nx=-slope(depth[i-1]??Z,Z,depth[i+1]??Z),ny=-slope(depth[i-n]??Z,Z,depth[i+n]??Z);
      const nz=1/Math.sqrt(1+nx*nx+ny*ny);
      nx*=nz;ny*=nz;
      let occlusion=0;
      for(const [off,rad] of samples) {
        const delta=(depth[i+off]-Z)/rad;
        if(delta>.34) occlusion+=Math.min(1,(delta-.34)*.82);
      }
      const ao=Math.max(.22,1-occlusion*.057);
      const key=clamp(-.45*nx-.66*ny+.598*nz),edge=clamp(.86*nx-.37*ny-.35*nz);
      const light=(.42+key*.76+.21*nz+edge*.36)*(1-metal*.12);
      // Reflection of the warm overhead strip and the cool rim of the glass.
      const rx=nx*2*nz,ry=ny*2*nz,rz=2*nz*nz-1;
      const warm=Math.exp(-((rx+.38)**2*5+(ry+.66)**2*85+(rz-.56)**2*7));
      const cool=Math.exp(-((rx-.86)**2*58+(ry+.18)**2*2+(rz-.2)**2*8));
      const high=clamp(-.36*nx-.44*ny+.822*nz)**38;
      const rim=(1-nz)**3;
      const spec=gloss*(.85*warm+.52*high+rim*.52+metal*(.14+.23*Math.sin(ry*7-1))**2*2);
      const white=gloss*cool*.97+.25*edge*edge;
      const grain=.993+.014*((i*73)%113)/113;
      const body=light*ao*grain+emission;
      const shine=ao**.7;
      R+=Math.min(255,r*body+(spec*252+white*159)*shine+5);
      G+=Math.min(255,g*body+(spec*(251-metal*25)+white*226)*shine+2);
      B+=Math.min(255,b*body+(spec*(227-metal*88)+white*252)*shine+2);
      A++;
    }
    const i=4*(Y*size+X);
    if(A) { out[i]=R/A;out[i+1]=G/A;out[i+2]=B/A;out[i+3]=Math.round(255*A/(aa*aa)); }
  }
  return out;
}

// Write a deterministic, transparent PNG with horizontal byte differencing.
function save(file,w,h,rgba) {
  function chunk(tag,bytes) {
    const buf=Buffer.alloc(12+bytes.length);
    buf.writeUInt32BE(bytes.length);buf.write(tag,4);bytes.copy(buf,8);
    let crc=-1;
    for(let i=4;i<buf.length-4;i++) {
      crc^=buf[i];
      for(let j=0;j<8;j++) crc=(crc>>>1)^(crc&1?0xedb88320:0);
    }
    buf.writeUInt32BE((~crc)>>>0,buf.length-4);
    return buf;
  }
  const head=Buffer.alloc(13);
  head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;
  const scan=Buffer.alloc((w*4+1)*h);
  for(let y=0;y<h;y++) {
    const p=y*(w*4+1);
    scan[p]=1;
    for(let x=0;x<w*4;x++){
      const i=y*w*4+x;
      scan[p+1+x]=rgba[i]-(x>=4?rgba[i-4]:0);
    }
  }
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]));
}
module.exports={lacquer,model,render,save,TAU};

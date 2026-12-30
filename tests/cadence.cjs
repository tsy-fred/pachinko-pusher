// Compare the first 150 paid shots, including gaps, without assuming one
// payment corresponds to the immediately preceding coin.
const {Machine}=require('../src/machine.js');
for(let i=0;i<5;i++){
  const bins=Array(150).fill(0);
  const m=new Machine({seed:57049+i*7919,emit:(k,p)=>{
    if(k==='pay'&&p.coin&&s.stats.shots) bins[s.stats.shots-1]++;
  }}),s=m.s;
  s.rise=.88;
  while(s.status==='play'&&s.stats.shots<150){
    m.fire();
    m.tick();
  }
  while(s.status==='play'&&s.t<s.nextShot) m.tick();
  const windows=bins.slice(0,s.stats.shots);
  console.log(s.stats.shots,windows.filter(n=>!n).length,windows.filter(n=>n>=3).length,Math.max(...windows),s.earned,s.upper?.length);
}

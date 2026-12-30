"""Offline Chromium frame trace. Repeat the same impulse on a seeded live bed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
args=[arg for arg in sys.argv[1:] if arg!='--phone']
url=Path(args[0] if args else 'index.html').resolve().as_uri()
phone='--phone' in sys.argv
viewport={'width':390,'height':844} if phone else {'width':1440,'height':900}
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    print(browser.version,viewport)
    rows=[]
    for run in range(4):
        p=browser.new_page(offline=True,viewport=viewport,is_mobile=phone,has_touch=phone,
                           device_scale_factor=2 if phone else 1)
        p.goto(url)
        p.wait_for_selector('#endless')
        p.evaluate("""()=>{
          Date.now=()=>3309;
          window.trace=[]; let cost=[0,0,0,0], peak=0, last;
          function wrap(obj,key,i,before){
            const f=obj[key]; obj[key]=function(...args){
              if(before)before(this);
              const start=performance.now(),res=f.apply(this,args);
              cost[i]+=performance.now()-start;
              return res;
            };
          }
          wrap(GoldBoard.Bed.prototype,'contacts',1);
          wrap(GoldMachine.Machine.prototype,'tick',0,m=>{
            const s=m.s;
            if(s.t===50){
              const tower=s.bed.find(c=>c.item==='tower');
              tower.z=GoldBoard.END-16;
              m.topple(tower.x,100);
              for(const c of s.bed) c.vz+=540/c.mass;
              s.motion=60;
            }
            peak=Math.max(peak,s.drops.length);
          });
          wrap(GoldTray,'collapse',3);
          const proto=GoldRenderer.prototype;
          wrap(proto,'draw',2);
          const draw=proto.draw;
          proto.draw=function(s,...args){
            draw.call(this,s,...args);
            const now=performance.now();
            if(last) trace.push([s.t,now-last,...cost]);
            last=now;cost=[0,0,0,0];
            if(s.t>=145) window.result=[peak,s.fate.towers,s.stats.recovered];
          }
        }""")
        p.click('#endless')
        p.wait_for_function('window.result')
        print(p.evaluate('result'),flush=True)
        rows.extend(p.evaluate('trace'))
        p.close()
    for start,end in [(15,50),(51,82),(82,123),(51,123),(123,145)]:
        group=[r for r in rows if start<=r[0]<end]
        dt=sorted(r[1] for r in group)
        print(start,end,len(dt),'fps %.1f p95 %.1f max %.1f >25ms %.1f%%'%(1000*len(dt)/sum(dt),dt[int(.95*len(dt))],max(dt),100*sum(x>25 for x in dt)/len(dt)), 'avg tick contact draw collapse',*[round(sum(r[i] for r in group)/len(dt),3) for i in range(2,6)])

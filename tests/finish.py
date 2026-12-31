"""Detect success on the winning frame, then compare the bank with normal-speed play."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def verify(browser,url,output=None):
    errors=[]

    def load(level,mode,phone=False):
        p=browser.new_page(offline=True,viewport=dict(width=390,height=844) if phone else dict(width=1280,height=800),
                           is_mobile=phone,has_touch=phone,device_scale_factor=2 if phone else 1)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(15000)
        p.goto(url)
        p.wait_for_selector('#endless')
        if phone:
            p.click('#language')
        p.evaluate("""([level,mode])=>{
          const m=new GoldMachine.Machine({level,seed:3309}),s=m.s,save=new GoldSave.Save();
          if(s.run) s.run.done=GoldJourney.need(s.run);
          s.phase=.37;
          m.aim(220);
          if(mode==='link'||mode==='strike'){
            s.run.elite=true;s.run.retry.state.run.elite=true;
            m.credit(GoldJourney.target(s.run)+23,0,null);
            for(const id of [2,7]) GoldFate.acquire(s.fate,id);
          } else {
            m.credit((s.run?GoldJourney.target(s.run):GoldBoard.stageGoal(s))-2,0,null);
            const drop=(kind,exit,fall)=>s.drops.push({...m.coin(kind,220),z:GoldBoard.END,exit,fall});
            drop('ten',1,22);drop('five',1,11);drop('lead',1,6);drop('gold',-2,3);
            s.double=40;s.build.xp=2000;
            for(let i=0;i<3;i++) m.choose(s.build.offer[0]);
            s.build.pressure=GoldForge.LIMIT;
            if(!m.blast()) throw Error('missing wave');
            m.startRoll('grand');
            if(mode==='resume') m.tick();
          }
          GoldSave.readFile(GoldSave.fileData(s));
          save.data.settings.reduced=mode==='resume';
          save.use(s);
          if(!save.write()) throw Error('fixture not saved');
        }""",[level,mode])
        p.reload()
        p.wait_for_selector('#continue')
        p.evaluate("""level=>{
          const node=id=>document.getElementById(id),flag=node('finish');
          const box=window.audit={shows:0,closes:0,ends:0,hiddenModal:true};
          const proto=GoldMachine.Machine.prototype,tick=proto.tick;
          proto.tick=function(){
            const prev=this.s.status;
            tick.call(this);
            if(prev==='play'&&this.s.status==='clearing'){
              box.at=this.s.t;
              queueMicrotask(()=>box.sameFrame=!flag.hidden && node('shade').hidden);
            }
            if(prev==='clearing'&&this.s.status!=='clearing'&&this.s===window.live){
              box.ends++;
              box.settled=performance.now()-box.since;
            }
          };
          new MutationObserver(()=>{
            if(!flag.hidden){
              box.shows++;box.since=performance.now();
              box.checkpoint=JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[level];
              box.lock=node('hardware').inert;
              box.hiddenModal=node('shade').hidden;
            }else{
              box.closes++;
              box.duration=performance.now()-box.since;
              box.total=node('finish-total').innerText;
              box.extra=node('finish-extra').innerText;
            }
          }).observe(flag,{attributes:true,attributeFilter:['hidden']});
          new MutationObserver(()=>{
            if(!node('shade').hidden&&!flag.hidden) box.hiddenModal=false;
          }).observe(node('shade'),{attributes:true,attributeFilter:['hidden']});
          const draw=GoldRenderer.prototype.draw;
          GoldRenderer.prototype.draw=function(s,...args){window.live=s;return draw.call(this,s,...args)};
        }""",level)
        p.click('#continue')
        return p

    for level,mode,phone in [(4,'wave',True),(3,'wave',False),(4,'resume',False),(4,'strike',True),(4,'link',False)]:
        p=load(level,mode,phone)
        flag=p.locator('#finish')
        if mode in ('strike','link'):
            p.wait_for_function('window.live?.run?.elite')
            assert p.evaluate("live.status==='play'&&GoldJourney.remaining(live.run)===1")
            expect(flag).to_be_hidden()
            if mode=='strike':
                p.keyboard.press('q')
            else:
                p.keyboard.press('Shift+1')
                assert p.evaluate("live.fate.setup===2 && live.status==='play'")
                p.keyboard.press('Shift+1')
        elif mode!='resume':
            p.keyboard.press('ArrowRight')
        expect(flag).to_be_visible()
        expect(flag).to_have_attribute('role','status')
        expect(p.locator('#shade')).to_be_hidden()
        expect(p.locator('.finish-art')).to_have_attribute('aria-label','FINISH!')
        p.keyboard.press('Space')
        p.keyboard.press('Escape')
        p.keyboard.press('m')
        if mode=='resume':
            assert p.locator('.finish-mark').evaluate("e=>getComputedStyle(e).animationName")=='none'
        if phone and mode=='wave' and output:
            output.mkdir(parents=True,exist_ok=True)
            p.wait_for_function('audit.ends===1')
            p.wait_for_timeout(160)
            p.screenshot(path=output/'达标结算.jpg',quality=94)
        expect(p.locator('#shade')).to_be_visible(timeout=15000)
        expect(flag).to_be_hidden()
        answer=p.evaluate("""level=>{
          const a=audit,s=live,save=JSON.parse(localStorage.getItem(GoldSave.KEY));
          const goal=s.run?GoldJourney.target(s.run):GoldBoard.stageGoal(s);
          const expected=new GoldMachine.Machine({state:GoldSave.readFile(GoldSave.fileData(a.checkpoint))});
          for(let i=0;i<5000&&expected.s.status==='clearing';i++) expected.tick();
          if(JSON.stringify(s)!==JSON.stringify(expected.s)) throw Error('accelerated settlement diverged');
          if(!a.hiddenModal||!a.lock||a.shows!==1||a.closes!==1||a.ends!==1)
            throw Error('transition '+[a.hiddenModal,a.lock,a.shows,a.closes,a.ends]);
          if(a.checkpoint.status!=='clearing') throw Error('missing clearing checkpoint');
          if(s.stats.shots!==0||s.bank!==s.initial+s.earned||s.earned!==s.stats.extra+s.stats.ordinary)
            throw Error('unexpected shot or balance');
          if(!a.total.includes(s.earned+' / '+goal)||!a.extra.includes(String(s.earned-goal)))
            throw Error('wrong totals '+a.total+' '+a.extra);
          if(s.run){
            if(s.status!=='route'||save.floors!==1||JSON.stringify(save.slots[level])!==JSON.stringify(s))
              throw Error('missing fork');
          }else if(s.status!=='clear'||!save.clears[level-1]||save.slots[level]) throw Error('missing clear stamp');
          return [a.sameFrame,a.duration,a.settled,s.earned,s.bank,s.stats.jackpots,s.run?.skill];
        }""",level)
        immediate,duration,settled,earned,bank,jackpots,skill=answer
        assert 9970<=settled<=duration<13500,answer
        if mode in ('wave','resume'):
            assert jackpots==1 and earned>=(200 if level==3 else 92)+500
            if mode=='wave':
                assert immediate,answer
        else:
            assert skill==1,answer
        if level==4 and mode=='wave':
            before=p.evaluate('JSON.stringify(live)')
            p.reload()
            p.click('#continue')
            expect(p.locator('#panel.fork')).to_be_visible()
            expect(p.locator('#finish')).to_be_hidden()
            assert p.evaluate('JSON.stringify(JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[4])')==before
            first=p.locator('.road').first
            expect(first).to_contain_text('104')
            stipend=p.evaluate("""()=>{
              const s=new GoldSave.Save().latest;
              return GoldJourney.rewards(s,GoldJourney.preview(s.run,0)).stipend;
            }""")
            first.click()
            assert p.evaluate("""()=>{
              const s=new GoldSave.Save().latest;
              return [s.bank,s.run.floor,GoldJourney.score(s),GoldJourney.target(s.run)];
            }""")==[bank+stipend,2,0,104]
        print('FINISH',level,mode,'settled',round(settled),'ms, banner',round(duration),'ms, earned',earned,'bank',bank,flush=True)
        assert not errors,errors
        p.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        verify(browser,Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri(),
               Path(sys.argv[2]) if len(sys.argv)>2 else None)
        browser.close()

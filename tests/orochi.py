"""Play the moving Orochi practice board through the actual offline controls.

python3 -B tests/orochi.py [index.html] [screenshot-directory] [--forks saved-forks-dir]
With --forks, import the floor 15 files from tests/pilgrimage.cjs and continue the real run.
No game clock overrides, direct machine actions, inventory or score injection.
"""
import argparse
from pathlib import Path
from time import monotonic
from playwright.sync_api import sync_playwright, expect

def play(browser,phone,url,out=None,forks=None):
    p = browser.new_page(offline=True,viewport=dict(width=390,height=844) if phone else dict(width=1440,height=900),
                         has_touch=phone,is_mobile=phone,device_scale_factor=2 if phone else 1)
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('#endless')
    raw=p.evaluate('localStorage.getItem(GoldSave.KEY)')
    if forks:
        p.click('#settings')
        p.get_by_role('button',name='記録の管理').click()
        with p.expect_file_chooser() as picker:
            p.get_by_role('button',name='記録を読み込む').click()
        picker.value.set_files(forks/('portrait-15.json' if phone else 'desktop-15.json'))
        p.get_by_role('button',name='この記録で再開').click()
        p.click('#language')
        target=p.locator('.road').first
        initial=p.evaluate('new GoldSave.Save().latest.bank')
        assert initial>1000
    else:
        p.click('#language')
        p.click('#experience')
        p.get_by_role('button',name='守关练习').click()
        expect(p.locator('.rival')).to_have_count(6)
        target=p.locator('.rival').nth(3)
    expect(target).to_contain_text('击中蛇头 × 3')
    expect(target).to_contain_text('回收 376 枚')

    def photo(name):
        if out:
            out.mkdir(parents=True,exist_ok=True)
            p.screenshot(path=out/(name+'.jpg'),quality=94)

    if forks and phone:
        photo('大蛇选路')
    elif not forks and not phone:
        photo('守关练习')
    p.evaluate("""()=>{
      const proto=GoldRenderer.prototype,draw=proto.draw;
      window.log={hits:[],phases:[],finished:0};
      new MutationObserver(()=>{
        if(!document.getElementById('finish').hidden) log.finished++;
      }).observe(document.getElementById('finish'),{attributes:true,attributeFilter:['hidden']});
      proto.draw=function(s,...args){
        window.live=s;
        if(s.run?.room===9&&s.status==='play'){
          const g=s.run.guard;
          if(!log.phases.includes(g.phase)) log.phases.push(g.phase);
          if(g.last&&log.hits.at(-1)!==g.last) log.hits.push(g.last);
        }
        return draw.call(this,s,...args);
      };
    }""")
    target.click()
    p.wait_for_function("window.live?.run?.room===9")
    expect(p.locator('#talk')).to_contain_text('蛇头')
    if not forks:
        for _ in range(6):
            p.keyboard.press('c')
            p.keyboard.press('1')
    total_before=p.evaluate('[live.run.startShot,live.run.startEarned,live.build.blasts]')
    assert p.evaluate("live.build.cards.length")==6
    field=p.locator('#playfield').bounding_box()
    rail=p.locator('#rail').bounding_box()
    fire=p.locator('#fire').bounding_box()
    if phone:
        cdp=p.context.new_cdp_session(p)
    held=False
    def shoot(x):
        nonlocal held
        if phone:
            points=[dict(x=rail['x']+rail['width']*(x-50)/860,y=rail['y']+rail['height']*.5,id=0),
                    dict(x=fire['x']+fire['width']*.5,y=fire['y']+fire['height']*.5,id=1)]
            cdp.send('Input.dispatchTouchEvent',dict(type='touchMove' if held else 'touchStart',touchPoints=points))
        else:
            p.mouse.move(field['x']+field['width']*x/960,field['y']+field['height']*.17)
            if not held:
                p.mouse.down()
        held=True

    start=monotonic()
    card_at=bump_at=report=0
    pictured=False
    while monotonic()-start<120:
        frame=p.evaluate("""()=>{
          const s=live,r=s.run,head=GoldGuardian.pins(s)[0];
          const id=[16,8,19,18,3,17,7,15].find(n=>s.fate.hand.includes(n)&&!GoldFate.blocked(s,n));
          return {t:s.t-r.guard.start,status:s.status,shots:s.stats.shots,bank:s.bank,score:GoldJourney.score(s),
            need:GoldJourney.need(r),done:r.done,phase:r.guard.phase,ready:GoldForge.ready(s.build),
            aim:head?head.x+(s.rise>1.5?.13:.048)*head.vx:0,side:GoldMachine.strikeSide(s),
            card:s.fate.hand.indexOf(id)};
        }""")
        if frame['status']!='play':
            break
        t=frame['t']
        x=frame['aim'] if frame['done']<frame['need'] else 270 if frame['shots']%4<2 else 690
        shoot(x)
        if frame['ready']:
            p.keyboard.press('b')
        if t>=card_at and frame['card']>=0:
            p.keyboard.press('Shift+'+str(frame['card']+1))
            card_at=t+70
        if t>=bump_at and frame['side'] and (x-480)*frame['side']<0:
            p.keyboard.press('q' if frame['side']>0 else 'e')
            bump_at=t+80
        if not pictured and frame['done']>=frame['need'] and frame['phase']==3 and t>=86 and abs(frame['aim']-480)>246:
            expect(p.locator('#objective')).to_contain_text('3/3 ✓')
            if not forks:
                photo('大蛇竖屏' if phone else '大蛇')
            pictured=True
        if t>=report:
            print('phone' if phone else 'desktop',t,frame['done'],frame['score'],frame['bank'],flush=True)
            report=t+450
        p.wait_for_timeout(35)
    if phone:
        cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    else:
        p.mouse.up()
    assert frame['status']!='play',frame
    if phone and out and p.locator('#finish').is_visible():
        p.wait_for_timeout(360)
        photo('巡礼达标' if forks else '大蛇达标')
    expect(p.locator('#shade')).to_be_visible()
    if forks:
        expect(p.locator('#panel.fork')).to_be_visible()
        expect(p.locator('#panel-title')).to_contain_text('17')
    else:
        expect(p.locator('#panel-title')).to_have_text('击败守关者')
    log=p.evaluate('log')
    assert log['phases']==[1,2,3] and len(log['hits'])>=3 and log['finished']==1,log
    assert all(b-a>=24 for a,b in zip(log['hits'],log['hits'][1:])),log
    assert p.evaluate('GoldJourney.won(live)')
    after=p.evaluate('({score:GoldJourney.score(live),bank:live.bank,shots:live.stats.shots,blasts:live.build.blasts})')
    assert after['shots']>total_before[0] and after['blasts']>total_before[2]
    if forks:
        assert p.evaluate('live.bank===live.initial+live.earned-live.stats.shots-(live.stats.spent||0)')
        before=p.evaluate('JSON.stringify(live)')
        p.reload()
        p.click('#continue')
        expect(p.locator('#panel.fork')).to_be_visible()
        expect(p.locator('#finish')).to_be_hidden()
        assert p.evaluate('JSON.stringify(new GoldSave.Save().latest)')==before
        stipend=p.evaluate("""()=>{
          const s=new GoldSave.Save().latest;
          return GoldJourney.rewards(s,GoldJourney.preview(s.run,0)).stipend;
        }""")
        p.locator('.road').first.click()
        assert p.evaluate("""()=>{
          const s=new GoldSave.Save().latest;
          return [s.run.floor,GoldJourney.score(s),s.bank];
        }""")==[17,0,after['bank']+stipend]
        print('Campaign',initial,'to',after['bank'],'then +',stipend,'with next quota at zero',flush=True)
    else:
        assert p.evaluate('localStorage.getItem(GoldSave.KEY)')==raw
    assert not errors,errors
    print('Orochi won',phone,round(monotonic()-start,2),log,after,flush=True)
    p.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('entry',type=Path,nargs='?',default=Path('index.html'))
    parser.add_argument('out',type=Path,nargs='?')
    parser.add_argument('--forks',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for phone in [False,True]:
            play(browser,phone,args.entry.resolve().as_uri(),args.out,args.forks)
        browser.close()

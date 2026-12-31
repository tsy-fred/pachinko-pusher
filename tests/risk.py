"""Offline desktop/phone checks for the finish choice, overtime, streak and retry UX."""
import re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'index.html').as_uri()
OUT = Path(sys.argv[2]) if len(sys.argv)>2 else None
KEY = 'ougon-kikan:2'
errors = set()

def opened(browser, phone=False):
    ctx=browser.new_context(viewport=dict(width=390,height=844) if phone else dict(width=1280,height=800),
        has_touch=phone,is_mobile=phone,offline=True)
    p=ctx.new_page()
    p.on('pageerror',lambda e: errors.add(str(e)))
    p.set_default_timeout(7000)
    p.goto(URL)
    hook(p)
    expect(p.locator('#endless')).to_be_visible()
    return p

def hook(p):
    p.evaluate("""()=>{
      if(window.__riskHook) return;
      window.__riskHook=true;
      const proto=GoldMachine.Machine.prototype,tick=proto.tick;
      proto.tick=function(){window.live=this;return tick.call(this);};
    }""")

def save_data(p):
    return p.evaluate("k=>JSON.parse(localStorage.getItem(k))",KEY)

def active_slot(p):
    d=save_data(p)
    return d['slots'][d['order'][0]] if d['order'] else None

def fixture(p,script,level=0):
    p.evaluate("""([key,script,level])=>{
      const data=new GoldSave.Save().data;
      const m=new GoldMachine.Machine({level,seed:12345678}),s=m.s;
      eval(script);
      if(!GoldSave.validState(s)) throw Error('invalid fixture');
      data.slots[s.level]=s;data.order=[s.level];
      localStorage.setItem(key,JSON.stringify(data));
    }""",[KEY,script,level])
    p.reload();hook(p);expect(p.locator('#continue')).to_be_visible()

def stage_finish(p,level=3):
    p.evaluate("""level=>{
      const m=new GoldMachine.Machine({level,seed:3309}),s=m.s;
      const goal=GoldBoard.stageGoal(s);
      m.credit(goal,goal,null);
      const save=new GoldSave.Save();save.use(s);
      if(!save.write()) throw Error('fixture save failed');
    }""",level)
    p.reload();hook(p);expect(p.locator('#continue')).to_be_visible()

def journey_finish(p):
    p.evaluate("""()=>{
      const m=new GoldMachine.Machine({level:GoldJourney.LEVEL,seed:3309}),s=m.s;
      s.run.done=GoldJourney.need(s.run);
      m.credit(GoldJourney.target(s.run),GoldJourney.target(s.run),null);
      if(s.status!=='clearing'||!GoldJourney.won(s)) throw Error('journey fixture');
      const save=new GoldSave.Save();save.use(s);
      if(!save.write()) throw Error('fixture save failed');
    }""")
    p.reload();hook(p);expect(p.locator('#continue')).to_be_visible()

def shot(p,name):
    if not OUT: return
    OUT.mkdir(parents=True,exist_ok=True)
    p.screenshot(path=str(OUT/name))

def no_kana(text):
    return not re.search(r'[ぁ-んァ-ヶ]',text)

def choice_geometry(p,phone):
    geo=p.evaluate("""()=>{
      const box=id=>{const e=document.getElementById(id),b=e.getBoundingClientRect();
        return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height,hidden:e.hidden,disabled:e.disabled}};
      return {choice:box('finish-choice'),settle:box('finish-settle'),extend:box('finish-extend'),
        mark:document.querySelector('.finish-mark').getBoundingClientRect().toJSON(),
        panel:box('finish'),vw:innerWidth,vh:innerHeight};
    }""")
    assert not geo['choice']['hidden'] and not geo['settle']['disabled'] and not geo['extend']['disabled'],geo
    assert geo['mark']['bottom']<=geo['choice']['top']+1,(phone,geo)
    assert geo['choice']['left']>=0 and geo['choice']['right']<=geo['vw']+1,geo
    assert geo['choice']['bottom']<=geo['vh']+1,geo
    assert geo['settle']['height']>=44 and geo['extend']['height']>=44,(phone,geo)
    return geo

def choice_flow(browser,phone):
    tag='phone' if phone else 'desktop'
    p=opened(browser,phone)
    stage_finish(p,3)
    p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    expect(p.locator('#finish-overtime')).to_contain_text('延長戦 12 秒')
    expect(p.locator('#finish-overtime')).to_contain_text('あと 60 枚で ＋60 枚')
    expect(p.locator('#finish-overtime')).to_contain_text('失敗は加算なし')
    geo=choice_geometry(p,phone)
    shot(p,f'finish-choice-{tag}.png')
    p.locator('#finish-extend').click()
    expect(p.locator('#finish')).to_be_hidden()
    expect(p.locator('#mode')).to_have_text('延長戦')
    assert active_slot(p)['overtime']['active'] is True
    assert p.evaluate("document.getElementById('hardware').inert") is False
    shot(p,f'overtime-active-{tag}.png')
    saved=active_slot(p)
    # Reload in the middle of overtime: the same countdown and target resume.
    p.reload();hook(p);p.locator('#continue').click()
    p.keyboard.press('KeyD')
    expect(p.locator('#mode')).to_have_text('延長戦')
    expect(p.locator('#objective')).to_contain_text('＋60 枚')
    resumed=active_slot(p)['overtime']
    assert resumed['active'] and resumed['until']==saved['overtime']['until'] and resumed['startEarned']==saved['overtime']['startEarned']
    # Run to the real timeout boundary with an empty table; base reward is kept.
    p.wait_for_function("window.live && window.live.s.overtime?.active")
    p.evaluate("window.live.s.t=window.live.s.overtime.until-2")
    expect(p.locator('#finish')).to_be_visible()
    expect(p.locator('#finish-title')).to_have_text('延長戦 時間切れ')
    expect(p.locator('#finish-extra')).to_contain_text('延長戦 時間切れ')
    expect(p.locator('#finish-extra')).to_contain_text('加算なし')
    o=active_slot(p)['overtime']
    assert o['result']=='timeout' and o['active'] is False and o.get('awarded') is None,o
    assert active_slot(p)['earned']==o['base'],(active_slot(p)['earned'],o)
    shot(p,f'overtime-timeout-{tag}.png')
    expect(p.locator('#panel-title')).to_have_text('勝負達成')
    assert '延長戦 時間切れ' in p.locator('#copy').inner_text()
    d=save_data(p)
    assert d['clears'][2] is True and d['slots'][3] is None,d
    p.context.close()
    print('CHOICE',tag,'geometry',round(geo['settle']['height']),'px button OK',flush=True)

def success_flow(browser,phone):
    tag='phone' if phone else 'desktop'
    p=opened(browser,phone)
    stage_finish(p,3)
    p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    p.locator('#finish-extend').click()
    expect(p.locator('#mode')).to_have_text('延長戦')
    p.wait_for_function("window.live && window.live.s.overtime?.active")
    p.evaluate("()=>{const m=window.live,s=m.s; m.credit(s.overtime.target-GoldOvertime.current(s),0,null);}")
    expect(p.locator('#finish-title')).to_have_text('延長戦 成功')
    expect(p.locator('#finish-extra')).to_contain_text('延長戦 成功　＋60 枚')
    o=active_slot(p)['overtime']
    assert o['result']=='success' and o['awarded']==60 and o['active'] is False,o
    total=active_slot(p)['earned']
    assert total==o['base']+120,(total,o)
    shot(p,f'overtime-success-{tag}.png')
    expect(p.locator('#panel-title')).to_have_text('勝負達成')
    assert '延長戦 成功' in p.locator('#copy').inner_text()
    d=save_data(p)
    assert d['clears'][2] is True and d['slots'][3] is None and d['bests']['stage:3']==total,d
    # Reload: no replay or duplicate bonus is offered from the cleared slot.
    p.reload();hook(p)
    expect(p.locator('#endless')).to_be_visible()
    assert p.locator('#continue').is_hidden()
    assert save_data(p)['clears'][2] is True and save_data(p)['slots'][3] is None
    p.context.close()
    print('SUCCESS',tag,'earned',total,'OK',flush=True)

def settle_and_retry(browser,phone):
    tag='phone' if phone else 'desktop'
    p=opened(browser,phone)
    stage_finish(p,3)
    p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    p.locator('#finish-settle').click()
    expect(p.locator('#panel-title')).to_have_text('勝負達成')
    d=save_data(p)
    assert d['slots'][3] is None and d['clears'][2] is True
    assert d['bests']['stage:3']>0
    p.get_by_role('button',name='再挑戦',exact=True).click()
    p.wait_for_function("window.live && window.live.s.level===3 && window.live.s.stats.shots===0")
    assert p.evaluate("window.live.s.bank")==48
    # Failure keeps real progress, personal best and a one-tap retry.
    p.context.close()

    p=opened(browser,phone)
    fixture(p,"s.bed=[];s.bank=0;s.stats.shots=s.initial;s.phase=.476;data.best=25;")
    p.locator('#continue').click()
    p.keyboard.press('Enter');p.keyboard.press('Space')
    expect(p.locator('#panel-title')).to_have_text('遊戯終了')
    copy=p.locator('#copy').inner_text()
    assert '最高回収 25 枚' in copy and '回収 0 枚' in copy,copy
    shot(p,f'failure-endless-{tag}.png')
    p.get_by_role('button',name='再挑戦',exact=True).click()
    p.wait_for_function("window.live && window.live.s.level===0 && window.live.s.stats.shots===0")
    assert p.evaluate("window.live.s.bank")==48
    p.context.close()

    p=opened(browser,phone)
    fixture(p,"s.level=1;s.earned=30;s.stats.ordinary=30;s.bank=0;s.stats.shots=s.initial+s.earned;s.bed=[];s.phase=.476;data.bests['stage:1']=50;")
    p.locator('#continue').click()
    p.keyboard.press('Enter');p.keyboard.press('Space')
    expect(p.locator('#panel-title')).to_have_text('遊戯終了')
    copy=p.locator('#copy').inner_text()
    assert '目標 32 枚' in copy and 'あと 2 枚' in copy and '自己最高 回収 50 枚' in copy,copy
    shot(p,f'failure-stage-{tag}.png')
    p.get_by_role('button',name='再挑戦',exact=True).click()
    p.wait_for_function("window.live && window.live.s.level===1 && window.live.s.stats.shots===0")
    p.context.close()

    p=opened(browser,phone)
    p.evaluate("""key=>{
      const data=new GoldSave.Save().data;
      const m=new GoldMachine.Machine({level:GoldJourney.LEVEL,seed:12345678}),s=m.s;
      s.earned=20;s.stats.ordinary=20;s.bank=0;s.stats.shots=s.initial+s.earned;
      s.bed=[];s.phase=.476;
      data.bests['floor:1']=35;
      if(!GoldSave.validState(s)) throw Error('journey failure fixture');
      data.slots[s.level]=s;data.order=[s.level];
      localStorage.setItem(key,JSON.stringify(data));
    }""",KEY)
    p.reload();hook(p);p.locator('#continue').click()
    p.keyboard.press('Enter');p.keyboard.press('Space')
    expect(p.locator('#panel-title')).to_have_text('第 1 階　巡礼終了')
    copy=p.locator('#copy').inner_text()
    assert '回収 20 /' in copy and 'あと ' in copy and '自己最高 回収 35 枚' in copy,copy
    shot(p,f'failure-journey-{tag}.png')
    p.get_by_role('button',name='再挑戦',exact=True).click()
    p.wait_for_function("window.live && window.live.s.level===GoldJourney.LEVEL && window.live.s.stats.shots===0 && !!window.live.s.run")
    p.context.close()
    print('RETRY',tag,'OK',flush=True)

def precision_flow(browser,phone):
    tag='phone' if phone else 'desktop'
    p=opened(browser,phone)
    p.evaluate("""()=>{
      const draw=GoldRenderer.prototype.draw;
      GoldRenderer.prototype.draw=function(...args){window.camera=this.view;return draw.apply(this,args)};
    }""")
    p.locator('#endless').click()
    p.wait_for_function("window.live && window.live.s.status==='play'")
    p.locator('#mute').click()
    assert p.locator('#mute').get_attribute('aria-pressed')=='true'
    p.evaluate("window.live.s.aim=200")
    expect(p.locator('#rengeki')).to_be_hidden()
    # Pre-warning glow is visible before the blue release window.
    p.wait_for_function("document.querySelector('#left.soon')!==null")
    shot(p,f'precision-soon-{tag}.png')
    for i in range(1,4):
        p.wait_for_function("window.live && GoldMachine.strikeSide(window.live.s)===1 && window.live.s.t-window.live.s.lastBump>=10")
        p.keyboard.press('q')
        p.wait_for_function(f"window.live.s.build.rengeki?.count==={i}")
    expect(p.locator('#rengeki')).to_be_visible()
    expect(p.locator('#rengeki')).to_have_class(re.compile('burst'))
    expect(p.locator('#rengeki-count')).to_have_text('連撃 3 / 3')
    expect(p.locator('#rengeki-time')).to_contain_text('発動')
    assert p.evaluate("GoldForge.rengekiMultiplier(window.live.s)")==1.5
    assert p.locator('#mute').get_attribute('aria-pressed')=='true'
    box=p.locator('#rengeki').bounding_box()
    assert box and box['x']>=0 and box['x']+box['width']<=p.viewport_size['width']+1
    shot(p,f'precision-burst-{tag}.png')
    # The streak help and the collection streak help must stay separate:
    # one rings the badge, the other only the shelf counter.
    seen=[]
    for _ in range(12):
        p.locator('#ask').click()
        topic=p.locator('#daruma-help-text').get_attribute('data-topic')
        seen.append(topic)
        if topic=='rengeki':
            expect(p.locator('#daruma-help-text')).to_contain_text('1.5')
            ring=p.locator('#daruma-rings rect').bounding_box()
            badge=p.locator('#rengeki').bounding_box()
            assert ring and badge,(ring,badge)
            assert abs(ring['x']+ring['width']/2-(badge['x']+badge['width']/2))<1.5,(ring,badge)
            assert abs(ring['y']+ring['height']/2-(badge['y']+badge['height']/2))<1.5,(ring,badge)
            assert ring['width']>=badge['width']+8 and ring['height']>=badge['height']+8,(ring,badge)
        elif topic=='chain':
            assert p.locator('#daruma-rings rect').count()==0
            assert p.locator('#daruma-rings ellipse').count()==2
            assert '合計額' in p.locator('#daruma-help-text').inner_text()
            assert p.evaluate("""()=>{
              const e=document.querySelectorAll('#daruma-rings ellipse')[1].getBoundingClientRect();
              const canvas=document.querySelector('#scene'),r=canvas.getBoundingClientRect(),v=window.camera;
              return Math.abs(e.x+e.width/2-r.x-(v.x+480*v.u)*r.width/canvas.offsetWidth)<1.5 &&
                Math.abs(e.y+e.height/2-r.y-(v.y+(v.shelf-32)*v.u)*r.height/canvas.offsetHeight)<1.5;
            }""")
        p.keyboard.press('Escape')
    assert seen[seen.index('rengeki')-1]=='chain',seen
    # Ordinary input remains valid outside the precision window.
    p.wait_for_function("window.live && window.live.s.phase>=.05 && window.live.s.phase<.18 && !window.live.s.locked")
    before=p.evaluate("({b:window.live.s.stats.bumps,c:window.live.s.build.rengeki.count})")
    p.keyboard.press('q')
    p.wait_for_function("window.live.s.stats.bumps>%d"%before['b'])
    after=p.evaluate("({b:window.live.s.stats.bumps,c:window.live.s.build.rengeki.count})")
    assert after['b']==before['b']+1 and after['c']==before['c'],(before,after)
    p.context.close()
    print('PRECISION',tag,'badge OK',flush=True)

def chinese_flow(browser):
    p=opened(browser,False)
    stage_finish(p,3)
    p.locator('#language').click()
    p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    offer=p.locator('#finish-overtime').inner_text()
    buttons=p.locator('.finish-actions').inner_text()
    assert no_kana(offer) and '加时赛' in offer and '直接结算' in buttons and '挑战加时赛' in buttons,(offer,buttons)
    shot(p,'finish-choice-zh.png')
    p.locator('#finish-extend').click()
    expect(p.locator('#mode')).to_have_text('加时赛')
    texts=p.locator('#plate').inner_text()+' '+p.locator('#tip').inner_text()
    assert no_kana(texts),(texts,)
    p.context.close()
    print('CHINESE finish/overtime OK',flush=True)

def journey_flow(browser):
    p=opened(browser,False)
    journey_finish(p)
    p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    offer=p.locator('#finish-overtime').inner_text()
    assert '延長戦 12 秒' in offer and '失敗は加算なし' in offer
    p.locator('#finish-extend').click()
    expect(p.locator('#mode')).to_have_text('延長戦')
    p.wait_for_function("window.live && window.live.s.overtime?.active")
    o=active_slot(p)['overtime']
    assert o['bonus']>=60 and o['target']==o['base']+o['bonus']
    p.evaluate("()=>{const m=window.live,s=m.s; m.credit(s.overtime.target-GoldJourney.score(s),0,null);}")
    expect(p.locator('#finish-title')).to_have_text('延長戦 成功')
    expect(p.locator('#panel.fork')).to_be_visible()
    assert '延長戦 成功' in p.locator('#copy').inner_text()
    s=active_slot(p)
    assert s['status']=='route' and s['overtime']['result']=='success'
    score=p.evaluate("s=>GoldJourney.score(s)",s)
    assert score==o['target']+o['bonus'],(score,o)
    assert s['overtime']['awarded']==o['bonus']
    copy=p.locator('#copy').inner_text()
    assert '延長戦 成功' in copy and f'この階の自己最高 回収 {score} 枚' in copy,copy
    # Reload at the fork keeps the same score and never pays again.
    p.reload();hook(p);p.locator('#continue').click()
    expect(p.locator('#panel.fork')).to_be_visible()
    assert '延長戦 成功' in p.locator('#copy').inner_text()
    assert f'この階の自己最高 回収 {score} 枚' in p.locator('#copy').inner_text()
    assert p.evaluate("s=>GoldJourney.score(s)",active_slot(p))==score
    p.locator('.road').first.click()
    p.wait_for_function("window.live && window.live.s.run.floor===2")
    assert active_slot(p).get('overtime') is None
    p.context.close()
    print('JOURNEY overtime route/reload OK',flush=True)


def vault_overtime(browser,mode):
    p=opened(browser,False)
    info=p.evaluate("""mode=>{
      const J=GoldJourney,O=GoldOvertime;
      const m=new GoldMachine.Machine({level:J.LEVEL,seed:881}),s=m.s;
      const settle=()=>{for(let i=0;i<20000&&s.status==='clearing';i++)m.settleWin();};
      const win=()=>{s.run.done=J.need(s.run);m.credit(J.target(s.run),0,null);};
      win();settle();if(!m.advance(0))throw Error('advance 1');
      win();settle();if(!m.advance(0))throw Error('advance 2');
      win();if(s.status!=='clearing'||!O.enter(m))throw Error('overtime entry');
      const o=s.overtime;
      if(mode==='success') m.credit(o.target-O.current(s),0,null);
      s.t=o.until-1;m.tick();
      settle();
      if(s.status!=='route'||!GoldSave.validState(s))throw Error('route fixture');
      const save=new GoldSave.Save();save.use(s);
      if(!save.write())throw Error('fixture save');
      return {bonus:o.bonus,gap:o.gap,awarded:o.awarded??0,earned:s.earned,result:o.result};
    }""",mode)
    p.reload();hook(p)
    expect(p.locator('#continue')).to_be_visible()
    p.locator('#continue').click()
    expect(p.locator('.stop').filter(has_text='宝物庫')).to_have_count(1)
    p.locator('.stop').filter(has_text='宝物庫').click()
    expect(p.locator('#panel-title')).to_have_text('宝物庫')
    p.locator('#actions button').first.click()
    p.wait_for_function("window.live && window.live.s.status==='vault'")
    assert p.evaluate("GoldSave.validState(live.s)") is True
    saved=active_slot(p)
    assert saved['status']=='vault',saved
    assert saved['overtime']['result']==mode,saved['overtime']
    assert saved['run']['floor']==3 and saved['run']['entry']==info['earned']
    assert saved['overtime'].get('awarded',0)==info['awarded']==(info['bonus'] if mode=='success' else 0)
    assert p.evaluate("s=>JSON.stringify(GoldSave.readFile(GoldSave.fileData(s)))===JSON.stringify(s)",saved)
    shot(p,f'vault-overtime-{mode}.png')
    # The next load used to mark the slot unreadable and drop every save.
    p.reload();hook(p)
    expect(p.locator('#continue')).to_be_visible()
    p.locator('#continue').click()
    p.wait_for_timeout(120)
    restored=active_slot(p)
    assert restored['status']=='vault',restored
    restored=restored['overtime']
    p.locator('#fire').click()
    p.wait_for_function("window.live && window.live.s.status==='vault'")
    assert restored==p.evaluate("live.s.overtime"),restored
    p.wait_for_function("t=>window.live.s.t>t",arg=saved['t'])
    p.wait_for_timeout(400)
    now=p.evaluate("({t:live.s.t,earned:live.s.earned,o:live.s.overtime,bank:live.s.bank})")
    assert now['o']==restored,now
    assert now['earned']<saved['earned']+info['bonus'],(now,saved,info)
    # Saving again from the resumed vault keeps the floor readable.
    p.locator('#pause-key').click()
    p.locator('#actions button').last.click()
    expect(p.locator('#endless')).to_be_visible()
    again=active_slot(p)
    assert again['status']=='vault' and again['overtime']['result']==mode
    assert again['overtime']==saved['overtime']
    # Compare with uninterrupted simulation, including legitimate vault drops.
    assert p.evaluate("""([start,end])=>{
      const m=new GoldMachine.Machine({state:start});
      while(m.s.t<end.t) m.tick();
      return m.s.bank===end.bank && m.s.earned===end.earned;
    }""",[saved,again])
    p.reload();hook(p)
    expect(p.locator('#continue')).to_be_visible()
    p.locator('#continue').click()
    p.wait_for_timeout(120)
    assert active_slot(p)['status']=='vault'
    p.locator('#fire').click()
    p.wait_for_function("window.live && window.live.s.status==='vault'")
    # Finish the vault, choose a road, and let the next floor clear the record.
    p.evaluate("live.s.t=live.s.run.until")
    expect(p.locator('.road').first).to_be_visible(timeout=10000)
    expect(p.locator('#copy')).to_contain_text('延長戦 成功' if mode=='success' else '延長戦 時間切れ')
    p.locator('.road').first.click()
    p.wait_for_function("window.live && window.live.s.run && window.live.s.run.floor===4")
    assert p.evaluate("live.s.overtime===undefined") is True
    assert p.evaluate("GoldSave.validState(live.s)") is True
    p.reload();hook(p)
    expect(p.locator('#continue')).to_be_visible()
    # A second slot still saves once the vault record is in storage.
    ok=p.evaluate("""()=>{
      const m=new GoldMachine.Machine({level:0,seed:99});
      const save=new GoldSave.Save();save.use(m.s);
      const ok=save.write();
      const slots=JSON.parse(localStorage.getItem(GoldSave.KEY)).slots;
      return {ok,journey:slots[GoldJourney.LEVEL]};
    }""")
    assert ok['ok'] is True,ok
    assert ok['journey']['status']=='play' and ok['journey']['run']['floor']==4,ok['journey']
    assert ok['journey'].get('overtime') is None,ok['journey']
    p.context.close()
    print('VAULT',mode,'overtime resume, resave and next floor OK',flush=True)

def journey_floor_retry(browser):
    p=opened(browser,False)
    entry=p.evaluate("""key=>{
      const data=new GoldSave.Save().data;
      const m=new GoldMachine.Machine({level:GoldJourney.LEVEL,seed:12345678}),s=m.s,r=s.run;
      r.done=GoldJourney.need(r);m.credit(GoldJourney.target(r),GoldJourney.target(r),null);
      for(let i=0;i<20000&&s.status!=='route';i++)m.tick();
      if(s.status!=='route'||!m.advance(0)) throw Error('floor 2 setup');
      const entry={floor:r.floor,bank:s.bank,earned:s.earned,shots:s.stats.shots,done:r.done};
      if(entry.floor!==2||!r.retry||r.retry.floor!==2) throw Error('floor 2 checkpoint');
      const file=GoldSave.fileData(s);
      GoldSave.readFile(file);
      for(const mutate of [
        rt=>rt.state.run.room=(rt.state.run.room+1)%6,
        rt=>rt.floor=rt.state.run.floor=3,
        rt=>rt.state.stats.curve=[]
      ]){
        const bad=JSON.parse(file);
        mutate(bad.run.run.retry);
        try {GoldSave.readFile(JSON.stringify(bad));}
        catch(e){if(e.message==='Invalid game file')continue;throw e;}
        throw Error('accepted a forged checkpoint');
      }
      m.credit(7,7,null);
      s.bank=0;s.stats.shots=s.initial+s.earned;s.bed=[];s.air=[];s.drops=[];s.transfer=[];s.phase=.476;
      if(!GoldSave.validState(s)) throw Error('floor 2 failure fixture');
      data.slots[s.level]=s;data.order=[s.level];localStorage.setItem(key,JSON.stringify(data));
      return entry;
    }""",KEY)
    p.reload();hook(p);p.locator('#continue').click()
    p.keyboard.press('Enter');p.keyboard.press('Space')
    expect(p.locator('#panel-title')).to_have_text('第 2 階　巡礼終了')
    expect(p.locator('#copy')).to_contain_text('再挑戦は第 2 階の入場時点から')
    p.get_by_role('button',name='再挑戦',exact=True).click()
    p.wait_for_function("window.live && window.live.s.level===GoldJourney.LEVEL && window.live.s.run?.floor===2 && window.live.s.status==='play'")
    got=p.evaluate("({floor:live.s.run.floor,bank:live.s.bank,earned:live.s.earned,shots:live.s.stats.shots,done:live.s.run.done})")
    assert got==entry,(got,entry)
    assert p.evaluate("GoldSave.validState(live.s)") is True
    p.wait_for_function("window.live.s.t>0")
    shot(p,'journey-floor2-retry.png')
    p.context.close()
    print('JOURNEY floor 2 retry OK',flush=True)



def guardian_overtime(browser):
    p=opened(browser,False)
    p.evaluate("""()=>{
      const m=new GoldMachine.Machine({level:GoldJourney.LEVEL,seed:12345678}),s=m.s,r=s.run;
      r.floor=20;r.room=10;r.elite=false;r.layout=0;
      r.startShot=s.stats.shots;r.startEarned=s.earned;
      GoldGuardian.enter(m);
      GoldJourney.capture(s);
      r.done=GoldJourney.need(r);
      s.t=r.guard.start+2700;
      m.credit(GoldJourney.target(r),GoldJourney.target(r),null);
      if(GoldJourney.won(s)) s.status='clearing';
      if(s.status!=='clearing'||!GoldSave.validState(s)) throw Error('guardian fixture');
      const save=new GoldSave.Save();save.use(s);if(!save.write()) throw Error('save');
    }""")
    p.reload();hook(p);p.locator('#continue').click()
    expect(p.locator('#finish-choice')).to_be_visible()
    expect(p.locator('#finish-overtime')).to_contain_text('投入は所持金から')
    p.locator('#finish-extend').click()
    p.wait_for_function("window.live && window.live.s.overtime?.active")
    assert p.evaluate("GoldGuardian.timeLeft(live.s)")>0
    before=p.evaluate("({shots:live.s.stats.shots,bank:live.s.bank,t:live.s.t})")
    p.locator('#fire').click()
    p.wait_for_function(f"window.live.s.stats.shots>{before['shots']}")
    assert p.evaluate("GoldGuardian.timeLeft(live.s)")>0
    o=active_slot(p)['overtime']
    assert o['active'] is True and o['floor']==20
    p.evaluate("live.s.t=live.s.overtime.until-1")
    expect(p.locator('#panel.fork')).to_be_visible(timeout=10000)
    s=active_slot(p)
    assert s['overtime']['result']=='timeout' and s['overtime']['active'] is False
    assert s['overtime'].get('awarded') is None and s['overtime']['gap']>0
    assert s['run']['floor']==20
    shot(p,'guardian-overtime-timeout.png')
    p.context.close()
    print('GUARDIAN overtime coin + timeout OK',flush=True)

def responsive_flow(browser):
    sizes=[(320,568,True),(390,844,True),(844,390,True),(768,1024,True),(1366,768,False),(1280,800,False)]
    for w,h,touch in sizes:
        ctx=browser.new_context(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,offline=True)
        p=ctx.new_page();p.on('pageerror',lambda e:errors.add(str(e)));p.set_default_timeout(7000)
        p.goto(URL);hook(p)
        stage_finish(p,3)
        p.locator('#continue').click()
        expect(p.locator('#finish-choice')).to_be_visible()
        choice_geometry(p,touch)
        if OUT and (w,h) in ((320,568),(844,390)):
            shot(p,f'finish-choice-{w}x{h}.png')
        ctx.close()
    print('RESPONSIVE finish choice bounds OK',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for phone in [False,True]:
            choice_flow(browser,phone)
            success_flow(browser,phone)
            settle_and_retry(browser,phone)
            precision_flow(browser,phone)
        responsive_flow(browser)
        chinese_flow(browser)
        journey_flow(browser)
        journey_floor_retry(browser)
        vault_overtime(browser,'success')
        vault_overtime(browser,'timeout')
        guardian_overtime(browser)
        browser.close()
    assert not errors,errors
    print('risk UI checks OK')

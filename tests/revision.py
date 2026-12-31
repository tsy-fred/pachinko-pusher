"""R1–R4 offline exercises. Isolated fixtures, then real pointer and keyboard input."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
from mobile import verify as mobile_ui
from controls import verify as controls_ui
from finish import verify as finish_ui

url = Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri()
output = Path(sys.argv[2]) if len(sys.argv)>2 else None
errors=[]
def photo(p,name):
    if output:
        output.mkdir(parents=True,exist_ok=True)
        p.screenshot(path=output/(name+'.jpg'),quality=88)
def state(p):
    return p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[4]')
def fixture(p,floor=0,setup='',level=4):
    p.evaluate("""([floor,level])=>{
      const save=new GoldSave.Save(),m=new GoldMachine.Machine({level,seed:3309}),s=m.s;
      if(floor){
        s.run.floor=floor;GoldJourney.capture(s);s.run.done=GoldJourney.need(s.run);
        m.credit(GoldJourney.target(s.run),0,null);
        for(let i=0;i<1000&&s.status!=='route';i++)m.tick();
      }
      """+setup+"""
      GoldSave.readFile(GoldSave.fileData(s));
      save.use(s);
      if(!save.write()) throw Error('fixture');
    }""",[floor,level])
    p.reload()
    p.click('#continue')
def button(p,name):
    return p.locator('#actions button').filter(has_text=name).first
def page(b,phone=False):
    p=b.new_page(offline=True,has_touch=phone,is_mobile=phone,
                 viewport=dict(width=390,height=844) if phone else dict(width=1280,height=800))
    p.set_default_timeout(8000)
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.add_init_script("""window.writes=[]; const put=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==='ougon-kikan:2') writes.push(v.length);
        return put.apply(this,arguments);
      };""")
    p.goto(url)
    p.wait_for_selector('#endless')
    return p

def endless_load(browser):
    for phone in (False,True):
        p=page(browser,phone)
        fixture(p,setup="""s.build.xp=336;
          for(let i=0;i<2;i++) m.choose(s.build.offer[1]);
          s.build.cycles=4;""",level=0)
        expect(p.locator('#status')).to_contain_text('高負荷')
        p.keyboard.press('c')
        expect(p.locator('#copy')).to_contain_text('焼鉛')
        p.locator('#actions .part').first.click()
        expect(p.locator('#status')).to_contain_text('高速運転')
        p.keyboard.press('Space')
        p.keyboard.press('m')
        saved=p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0]')
        assert saved['air'][0]['kind']=='lead' and saved['air'][0]['overheated']
        p.close()
    print('Endless load preview and third part on desktop and touch OK',flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    controls_ui(browser,url)
    mobile_ui(browser,url)
    finish_ui(browser,url)
    endless_load(browser)
    p=page(browser)
    fixture(p,setup='''s.build.xp=450;
      for(const i of [0,0,1,1,2,2])m.choose(s.build.offer[i]);
      s.build.pressure=GoldForge.LIMIT;''',level=0)
    photo(p,'wide')
    p.keyboard.press('c')
    button(p,'切替　磁力陣').click()
    button(p,'戻る').click()
    expect(p.locator('#blast b')).to_have_text('磁力陣')
    p.keyboard.press('b')
    p.keyboard.press('m')
    saved=p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0]')
    assert saved['gate'] and saved['build']['core']==1 and saved['build']['pressure']==0
    p.close()
    p=page(browser,True)
    p.tap('#endless')
    field=p.locator('#playfield').bounding_box()
    session=p.context.new_cdp_session(p)
    for kind,x in [('touchStart',.25),('touchMove',.8),('touchEnd',None)]:
        session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[] if x is None else [
            dict(x=field['x']+x*field['width'],y=field['y']+40,id=1)]))
    # 保存して戻る lives in the pause menu now; #home stays hidden in play.
    p.tap('#pause-key')
    p.locator('#actions button').last.tap()
    saved=p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0]')
    assert saved['aim']>700 and saved['stats']['shots']==0
    p.close()
    print('Mixed art switch and touch preview OK',flush=True)
    p=page(browser)
    p.click('#endless')
    p.evaluate("""()=>{
      const aim=GoldMachine.Machine.prototype.aim;
      GoldMachine.Machine.prototype.aim=function(x,...rest){
        window.lastAim=x;return aim.call(this,x,...rest);
      };
      const draw=GoldRenderer.prototype.draw;
      GoldRenderer.prototype.draw=function(s,...rest){
        window.hot=GoldForge.overheated(s);window.shots=s.stats.shots;
        return draw.call(this,s,...rest);
      };
    }""")
    field=p.locator('#playfield').bounding_box()
    x,y=field['x']+field['width']*.25,field['y']+80
    p.mouse.move(x,y)
    assert abs(p.evaluate('window.lastAim')-240)<3
    p.mouse.move(field['x']+field['width']*.89,field['y']+field['height']*.88)
    assert abs(p.evaluate('window.lastAim')-240)<3
    p.locator('#deck').hover()
    assert abs(p.evaluate('window.lastAim')-240)<3
    p.mouse.click(x,y)
    p.wait_for_function('window.shots===1')
    p.mouse.down()
    p.wait_for_function('window.hot')
    p.mouse.up()
    photo(p,'overheat')
    p.mouse.move(x+field['width']*.5,y)
    p.wait_for_function('window.hot===false')
    p.keyboard.press('m')
    fixture(p,0,'s.fate.hand=[21,8,18];s.fate.deck=[2,3,4];')
    card=p.locator('#fan button').first
    card.hover()
    expect(p.locator('#card-tip')).to_contain_text('伍 4 枚')
    expect(p.locator('#shade')).to_be_hidden()
    card.click(button='right')
    assert state(p)['fate']['hand']==[8,18] and state(p)['fate']['used']==0
    card.click()
    assert state(p)['fate']['used']==1
    p.hover('#left')
    p.mouse.down()
    expect(p.locator('#left.winding')).to_be_visible()
    p.wait_for_timeout(700)
    assert state(p)['stats']['bumps']==0
    p.mouse.up()
    p.keyboard.press('m')
    assert state(p)['stats']['bumps']==1 and state(p)['lastBump']==state(p)['lastCharge']
    fixture(p,0,'s.fate.hand=[21,8,18]; s.fate.deck=[2,3,4]; s.fate.ink=16;')
    p.keyboard.down('Space')
    p.keyboard.press('1')
    expect(p.locator('#copy')).to_contain_text('伍 4 枚')
    p.keyboard.up('Space')
    p.keyboard.press('1')
    assert state(p)['fate']['rain'][0]['left']==4
    fixture(p,0,"m.aim(240);m.fire();")
    p.keyboard.press('a')
    # The workshop menu pauses physics now, so the coin must land and light
    # the moon while the game is still live, before 改造 opens.
    p.wait_for_function("JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[4].build.marks===1")
    p.keyboard.press('c')
    expect(button(p,'一灯で交換')).to_be_enabled()
    p.keyboard.press('Escape')
    p.keyboard.press('F3')
    p.keyboard.down('q')
    p.wait_for_timeout(710)
    p.keyboard.up('q')
    p.keyboard.down('Space')
    p.wait_for_timeout(3100)
    p.keyboard.up('Space')
    expect(p.locator('#diagnostics')).to_contain_text('FPS')
    assert state(p)['lastCharge']>=0
    n=p.evaluate('writes.length')
    assert n<=13,n
    print('R1 live exchange, card preview, F3 and throttled writes',n,flush=True)
    fixture(p,0,'s.build.xp=600;m.choose(s.build.offer[0]);')
    p.keyboard.press('c')
    button(p,'装備一覧').click()
    photo(p,'upgrade')
    button(p,'強化　').click()
    assert len(state(p)['build']['upgrades'])==1
    for mobile in (False,True):
        q=page(browser,True) if mobile else p
        name='mobile' if mobile else 'desktop'
        fixture(q,1)
        photo(q,name+'-fork')
        q.click('.map-key')
        expect(q.locator('.road-map span')).to_have_count(4)
        photo(q,name+'-map')
        q.keyboard.press('Escape')
        before=state(q)['bank']
        button(q,'商店').click()
        button(q,'改造進度').click()
        assert state(q)['bank']==before-16
        expect(q.locator('.stop')).to_have_count(0)
        q.reload();q.click('#continue')
        expect(q.locator('.stop')).to_have_count(0)
        q.locator('.road').first.click()
        assert state(q)['run']['floor']==2
        fixture(q,3)
        button(q,'宝物庫').click()
        button(q,'無料').click()
        q.wait_for_timeout(700)
        # The exit key is hidden in play; save-and-return lives in the pause
        # menu on both desktop and touch pages.
        q.click('#pause-key')
        q.locator('#actions button').last.click()
        saved=state(q)
        assert saved['status']=='vault' and saved['run']['until']>saved['t']
        q.reload();q.click('#continue')
        assert state(q)==saved
        q.click('#left')
        q.wait_for_selector('.routes',timeout=17000)
        assert state(q)['run']['visit']==4 and 'prize' in state(q)['run']
        q.locator('.road').first.click()
        q.wait_for_timeout(350)
        photo(q,name+'-boss')
        assert state(q)['run']['guard']['phase']==1
        if mobile: q.context.close()
    for floor in [8,12,16,20,24]:
        fixture(p,floor-1)
        p.locator('.road').first.click()
        p.keyboard.press('Space')
        p.wait_for_timeout(600)
        assert state(p)['run']['floor']==floor
    fixture(p,0,"""s.run.elite=true;GoldJourney.capture(s);s.run.done=1;m.credit(GoldJourney.target(s.run),0,null);
      s.stats.shots+=s.bank;s.bank=0;""")
    p.keyboard.press('a')
    expect(p.locator('#copy')).to_contain_text('会心打か札連携 0 / 1')
    p.keyboard.press('Escape')
    raw=p.evaluate('localStorage.getItem(GoldSave.KEY)')
    for name in ['朱鬼','鉄鼠','雷神','大蛇','招き猫','黄金機関']:
        p.click('#experience')
        button(p,'門番稽古').click()
        button(p,name).click()
        p.keyboard.press('c')
        p.keyboard.press('2')
        p.keyboard.press('Space')
        p.keyboard.press('m')
        assert p.evaluate('localStorage.getItem(GoldSave.KEY)')==raw
    assert not errors,errors
    print('R2 charge, R3 upgrade, R4 map, shop, vault reload, six guardians and elite result OK')
    browser.close()

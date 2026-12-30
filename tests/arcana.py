"""Reach the fork with real inputs, then restore and choose it on a phone."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
URL=(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'index.html').as_uri()
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
KEY='ougon-kikan:2'

def photo(p,name):
    if out: p.screenshot(path=out/(name+'.jpg'),quality=94)
def artwork(p,selector):
    # A multi-megabyte inline image can silently disappear from a CSS
    # shorthand containing var(). Verify rendered styles as well as packaging.
    crop=p.locator(selector).first.evaluate("""async el=>{
      const css=getComputedStyle(el),bg=css.backgroundImage;
      if(!bg.startsWith('url("')) return 'missing image';
      const img=new Image();
      img.src=bg.slice(5,-2);
      await img.decode();
      const b=el.getBoundingClientRect();
      return img.naturalWidth>=1024 && img.naturalHeight>=1024 &&
        b.width>20 && b.height>20 && css.backgroundSize==='500% 500%';
    }""")
    assert crop is True,(selector,crop)
def prepared_hand(p):
    expect(p.locator('#fan button:enabled')).to_have_count(0)
    p.keyboard.press('m')
    p.evaluate('''()=>{
      const save=new GoldSave.Save(),s=save.data.slots[4];
      for(const id of [16,8,18,2]) GoldFate.acquire(s.fate,id);
      save.write();
    }''')
    p.reload()
    p.click('#continue')
def state(p):
    return p.evaluate('k=>JSON.parse(localStorage.getItem(k)).slots[4]',KEY)
def wait(p,check):
    p.wait_for_function('k=>{const s=JSON.parse(localStorage.getItem(k)).slots[4];return s&&('+check+');}',arg=KEY)
def action(p,name):
    return p.locator('#actions').get_by_text(name,exact=True)
def layout(p):
    failures=p.evaluate("""()=>{
      const ids=['deck','fire','left','right','aim','more','less','pause-key','home','forge-key','playfield'];
      const nodes=[...ids.map(id=>document.getElementById(id)),...document.querySelectorAll('#fan button:enabled')];
      const failures=[];
      for(const el of nodes){
        const b=el.getBoundingClientRect();
        if(!b.width||!b.height)continue;
        const name=el.id||el.title;
        if(b.x<-.5||b.y<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5) failures.push(name+' clipped');
        if(!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) failures.push(name+' obstructed');
      }
      const front=document.getElementById('playfield').getBoundingClientRect();
      const fan=document.getElementById('hand').getBoundingClientRect();
      if(front.bottom>fan.top+1&&front.right>fan.left+1)failures.push('tray overlaps hand');
      return failures;
    }""")
    assert not failures,failures
def shot(p,x):
    b=p.locator('#playfield').bounding_box()
    p.wait_for_timeout(230)
    p.mouse.click(b['x']+b['width']*x,b['y']+b['height']*.3)
def check(browser):
    errors=[]
    def page(w,h,touch=False):
        p=browser.new_page(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,offline=True)
        p.set_default_timeout(12000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda req:errors.append(req.url) if req.url.startswith(('http:','https:')) else None)
        p.add_init_script('Date.now=()=>3309') # reproducible machine seed only
        p.goto(URL)
        p.locator('#endless').wait_for()
        return p
    p=page(1536,1024)
    p.locator('#campaign').click()
    p.keyboard.press('Enter')
    prepared_hand(p)
    expect(p.locator('#fan button:enabled')).to_have_count(4)
    artwork(p,'#fan .picture')
    assert state(p)['run']['floor']==1
    for w,h in [(320,568),(360,740),(390,844),(414,896),(430,932),(768,1024),(800,800),
                (1280,720),(1366,768),(1920,1080),(1024,768),(852,393),(640,360),(1536,1024)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(100)
        layout(p)
    photo(p,'start')
    p.keyboard.press('h')
    expect(p.locator('.index>div')).to_have_count(22)
    artwork(p,'.index .picture')
    p.keyboard.press('Escape')
    p.keyboard.press('1')
    expect(p.locator('#panel-title')).to_have_text('塔')
    p.wait_for_timeout(320)
    photo(p,'tower')
    p.keyboard.press('Escape')
    assert state(p)['fate']['used']==0
    # Full card sequence with both pointer and keyboard. Two real currency
    # paths (slot spin & coins) must complete before any choices are offered.
    p.locator('#fan button').nth(2).click()
    expect(p.locator('#shade')).to_be_hidden()
    p.keyboard.press('1')
    p.keyboard.press('Enter')
    p.wait_for_timeout(410)
    p.keyboard.press('1')
    p.keyboard.press('1')
    wait(p,'s.fate.used===3&&s.fate.towers>=1')
    p.wait_for_timeout(280)
    photo(p,'collapse')
    shot(p,.25)
    wait(p,'s.build.marks===1')
    shot(p,.75)
    wait(p,'s.build.marks===3')
    shot(p,.5)
    wait(p,'s.run.done>=1')
    print('real seal and card combo',state(p)['earned'],flush=True)
    goal=p.evaluate('s=>GoldJourney.target(s.run)',state(p))
    assert goal==92
    for i in range(40):
        if state(p)['status']!='play':break
        x=.27 if i%2==0 else .73
        b=p.locator('#playfield').bounding_box()
        p.mouse.move(b['x']+x*b['width'],b['y']+b['height']*.25)
        p.mouse.down()
        p.wait_for_timeout(610)
        p.mouse.up()
        if i%3==1:p.keyboard.press('q' if i%2 else 'e')
    p.locator('.routes').wait_for()
    saved=state(p)
    assert saved['status']=='route' and saved['earned']>=goal and saved['stats']['shots']>0
    assert len(saved['run']['choices'])==2
    photo(p,'fork')
    with p.expect_download() as dl:action(p,'記録を書き出す').click()
    buf=dl.value.path().read_bytes()
    assert json.loads(buf)['run']==saved
    action(p,'保存して戻る').click()
    p.reload()
    p.locator('#continue').click()
    p.locator('.routes').wait_for()
    assert state(p)==saved
    p.locator('.road').first.click()
    assert state(p)['run']['floor']==2
    assert state(p)['run']['room']==saved['run']['choices'][0]['room']
    p.keyboard.press('m')
    q=page(390,844,True)
    q.locator('#settings').tap()
    action(q,'記録の管理').tap()
    q.locator('#record-file').set_input_files(dict(name='run.json',mimeType='application/json',buffer=buf))
    action(q,'この記録で再開').tap()
    expect(q.locator('.road')).to_have_count(2)
    assert state(q)==saved
    artwork(q,'.road-sign .picture')
    photo(q,'phone-fork')
    q.locator('.road').nth(1).tap()
    assert state(q)['run']['room']==saved['run']['choices'][1]['room']
    assert state(q)['run']['floor']==2
    q.locator('#fan button').first.tap()
    action(q,'捨てる').tap()
    q.locator('#fire').tap()
    wait(q,'s.stats.shots>s.run.startShot')
    layout(q)
    q.wait_for_timeout(380)
    photo(q,'phone-stage')
    q.locator('#home').tap()
    q.locator('#endless').tap()
    expect(q.locator('#fan button:enabled')).to_have_count(0)
    q.locator('#shop').tap()
    q.locator('#actions button').nth(2).tap()
    q.locator('#fan button').first.tap()
    action(q,'札を使う').tap()
    q.wait_for_timeout(280)
    photo(q,'phone-hand')
    assert not errors,errors
    print('14 layouts, deck, preview, discard, credit, fork export & restart, alternate route on touch OK')
    p.context.close();q.context.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    check(browser)
    browser.close()

# No interruption while choosing and no confirmation on direct cast.
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(offline=True)
    p.goto(URL)
    p.locator('#campaign').click()
    p.keyboard.press('Enter')
    prepared_hand(p)
    p.keyboard.down('Space')
    wait(p,'s.stats.shots>=1')
    for key,selector in [('1','.reading-panel'),('c','.draft')]:
        p.keyboard.press(key)
        p.locator(selector).wait_for()
        start=state(p)['stats']['shots']
        wait(p,'s.stats.shots>'+str(start))
        assert p.locator(selector).is_visible()
        p.keyboard.press('Escape')
    p.keyboard.up('Space')
    p.keyboard.press('Shift+1')
    wait(p,'s.fate.used===1')
    expect(p.locator('#shade')).to_be_hidden()
    expect(p.locator('#fan .linked').first).to_be_visible()
    p.keyboard.press('Shift+1')
    wait(p,'s.fate.used===2&&s.fate.towers>0')
    print('Held fire across both tactical panels, quick cast and link OK')
    browser.close()

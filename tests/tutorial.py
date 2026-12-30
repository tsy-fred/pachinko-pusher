"""Play the first visit with real inputs. No simulated hits or save fixtures."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright,expect
url=Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri()
def run(browser,w,h):
    touch=w<1000
    p=browser.new_page(offline=True,viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch)
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('#experience.first-visit')
    p.evaluate("""()=>{
      const update=GoldAudio.prototype.update;
      GoldAudio.prototype.update=function(...args){window.audioRack=this;update.apply(this,args)}
    }""")
    tap=p.tap if touch else p.click
    def photo(name):
        if len(sys.argv)>2:
            p.screenshot(path=str(Path(sys.argv[2])/f'teach{w}-{name}.jpg'),quality=88)
    def step(name):
        try:
            expect(p.locator('#game')).to_have_attribute('data-lesson',name,timeout=5400)
            p.wait_for_timeout(100)
            photo(name)
        except Exception:
            print(errors,p.locator('#coach').inner_text(),flush=True)
            photo('failed')
            raise
    tap('#language')
    expect(p.locator('#experience')).to_have_text('教学与试玩')
    photo('home')
    tap('#experience')
    expect(p.locator('#actions button').first).to_have_text('新手教学')
    photo('invite')
    tap('#learn')
    step('aim')
    p.wait_for_function('window.audioRack?.voice&&audioRack.buses.music.level>0&&audioRack.buses.music.level<1')
    def aim(x):
        if touch:
            rail=p.locator('#rail').bounding_box()
            p.touchscreen.tap(rail['x']+rail['width']*(x-50)/860,rail['y']+rail['height']/2)
        else:
            field=p.locator('#playfield').bounding_box()
            p.mouse.move(field['x']+field['width']*x/960,field['y']+30)
    if w==390:
        level=p.evaluate('audioRack.buses.music.level')
        p.wait_for_function('!audioRack.voice')
        assert p.evaluate('audioRack.buses.music.level')==level
        tap('#mute')
        p.wait_for_function('audioRack.out.gain.value<.001&&!audioRack.voice')
        tap('#mute')
        p.wait_for_function('audioRack.out.gain.value>.75&&audioRack.buses.music.level===.48')
    aim(240)
    step('shoot')
    def shot():
        if touch: tap('#fire')
        else: p.keyboard.press('Space')
    shot()
    step('collect')
    step('strike')
    if touch:
        box=p.locator('#left').bounding_box()
        c=p.context.new_cdp_session(p)
        c.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2,id=1)]))
    else: p.keyboard.down('q')
    p.wait_for_timeout(260)
    p.wait_for_selector('#left.precise.winding')
    if touch: c.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    else: p.keyboard.up('q')
    step('tower')
    def card():
        tap('#fan button:first-child')
        if touch: tap('#actions button:first-child')
    card()
    step('power')
    if w==390:
        expect(p.locator('#game')).to_have_attribute('data-lesson','tower',timeout=9500)
        card()
        step('power')
    card()
    step('moon')
    for x,name in [(240,'sun'),(720,'luck'),(480,'spin')]:
        aim(x)
        shot()
        step(name)
    p.wait_for_selector('#panel')
    photo('done')
    expect(p.locator('#panel-title')).to_have_text('出师啦！')
    tap('#actions button:last-child')
    if w!=390: assert p.evaluate('localStorage.getItem(GoldSave.KEY)') is None
    expect(p.locator('#experience.first-visit')).to_have_count(0)
    tap('#endless')
    p.keyboard.press('Space')
    p.keyboard.press('m')
    before=p.evaluate('localStorage.getItem(GoldSave.KEY)')
    assert before
    tap('#experience')
    tap('#learn')
    step('aim')
    tap('#home')
    assert p.evaluate('localStorage.getItem(GoldSave.KEY)')==before
    assert not errors,errors
    print(w,'OK',flush=True)
    p.close()
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for size in [(390,844),(1280,800),(844,390)]:
        run(b,*size)
    b.close()

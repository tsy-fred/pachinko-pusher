"""Follow actual mouse paths and key releases in an isolated, offline cabinet."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def verify(browser, url):
    p = browser.new_page(viewport=dict(width=1440, height=900), offline=True)
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.set_default_timeout(6000)
    p.goto(url)
    p.wait_for_selector('#endless')

    def load(setup):
        p.evaluate("""()=>{
          const save=new GoldSave.Save(),m=new GoldMachine.Machine({seed:3309}),s=m.s;
          """+setup+"""
          GoldSave.readFile(GoldSave.fileData(s));
          save.use(s);
          if(!save.write()) throw Error('save fixture');
        }""")
        p.reload()
        p.wait_for_selector('#continue')
        p.evaluate("""()=>{
          const proto=GoldRenderer.prototype,draw=proto.draw;
          proto.draw=function(s,...args){
            window.live=s;
            window.drawnAim=s.aim;
            draw.call(this,s,...args);
          };
        }""")
        p.click('#continue')
        p.wait_for_function('window.live && !document.querySelector("#game").hidden')
        # Wait for the new run's first draw before sending the next input.
        p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        p.wait_for_function('window.live && drawnAim===live.aim')

    def point(selector,x=.5,y=.5):
        b=p.locator(selector).bounding_box()
        return b['x']+x*b['width'],b['y']+y*b['height']

    def aim(x,y=.25):
        p.mouse.move(*point('#playfield',x,y))
        assert abs(p.evaluate('live.aim')-x*960)<2
        p.wait_for_function('drawnAim===live.aim')

    magnet="""s.build.xp=460;
      for(let i=0;i<2;i++) m.choose(s.build.offer[1]);
      s.build.pressure=GoldForge.LIMIT;"""
    load(magnet)
    expect(p.locator('#blast kbd')).to_have_text('B')
    # The first move entering the glass can be over the lower bed.
    aim(.24,.7)
    # Sub-column motion is visible immediately, with no easing or snapping.
    for fraction in [.27,.274,.278,.282,.49,.51,.52,.74]:
        aim(fraction)
    p.wait_for_timeout(145)
    p.mouse.move(*point('#blast'),steps=22)
    assert abs(p.evaluate('live.aim')-.74*960)<2
    p.mouse.click(*point('#blast'))
    assert abs(p.evaluate('live.build.focusX')-.74*960)<2
    assert p.evaluate('live.build.blasts===1 && !live.stats.shots')
    aim(.25)
    assert abs(p.evaluate('live.build.focusX')-.74*960)<2
    # Downward transit leaves the sight alone. A lateral sweep works below
    # the pins, as does every frame of a diagonal held drag and release.
    p.mouse.move(*point('#playfield',.68,.78))
    assert abs(p.evaluate('live.aim')-240)<2
    aim(.6,.78)
    p.mouse.down()
    aim(.82,.9)
    aim(.12,.12)
    aim(.32,.76)
    p.mouse.up()
    p.mouse.move(*point('#deck'),steps=9)
    assert abs(p.evaluate('live.aim')-.32*960)<2
    assert p.evaluate('live.stats.shots>0')
    # A pause over the frame between the glass and controls is not a
    # deliberate aim. The horizontal coordinate at the brass edge is ignored.
    load(magnet)
    aim(.72)
    p.wait_for_timeout(130)
    x,y=point('#playfield',0,.18)
    p.mouse.move(x-6,y,steps=18)
    p.wait_for_timeout(180)
    p.click('#blast')
    assert abs(p.evaluate('live.build.focusX')-.72*960)<2
    # A right click fires the art without feeding a coin or opening a menu.
    load(magnet)
    aim(.683)
    p.mouse.click(*point('#playfield',.683,.25),button='right')
    assert abs(p.evaluate('live.build.focusX')-.683*960)<2
    assert p.evaluate('!live.stats.shots && live.build.blasts===1 && live.gate>0')
    p.keyboard.press('b')
    assert p.evaluate('live.build.blasts===1')
    load("""s.build.xp=460;
      for(let i=0;i<3;i++) m.choose(s.build.offer[0]);
      s.build.pressure=GoldForge.LIMIT;""")
    expect(p.locator('#blast b')).to_have_text('天照砲')
    aim(.20)
    p.keyboard.press('b')
    assert p.evaluate('live.build.wave.power===2 && !live.stats.shots')
    assert not errors,errors
    print('Continuous aim, sweep and drag, magnetic lock, right click and B OK',flush=True)

    for x,key,side in [(.2,'q','left'),(.8,'e','right')]:
        load('m.aim('+str(960*x)+');')
        p.keyboard.down(key)
        expect(p.locator('#talk')).to_have_attribute('data-topic','rhythm')
        p.wait_for_function("side=>document.getElementById(side).classList.contains('precise')",arg=side)
        assert p.locator('#'+side+' span').inner_text()=='離す'
        p.keyboard.up(key)
        expect(p.locator('#talk')).to_have_attribute('data-topic','hit')
        expect(p.locator('.smack.precise')).to_have_count(0)
        assert p.evaluate('live.lastBump===live.lastCharge && live.stats.bumps===1')
    load('m.aim(220);')
    p.wait_for_function('window.live && live.aim===220 && drawnAim===220')
    p.keyboard.press('q')
    # The release commits in the keyup handler itself: no timer may be
    # needed before the bump is observable.
    assert p.evaluate('live.stats.bumps===1 && !live.lastCharge')
    expect(p.locator('.smack.precise')).to_have_count(0)

    load('for(const id of [2,7,4,17,11]) GoldFate.acquire(s.fate,id);')
    p.click('#language')
    expect(p.locator('#supply-tip')).to_contain_text('先出 女祭司')
    expect(p.locator('#fan .starter b')).to_have_text('女祭司')
    p.click('#cast')
    expect(p.locator('#fan .linked')).to_have_count(2)
    expect(p.locator('#cast')).to_contain_text('战车')
    expect(p.locator('#supply-tip')).to_contain_text('机巧 6 秒')
    p.click('#deck')
    expect(p.locator('.combo:visible')).to_have_count(3)
    t=p.evaluate('live.t')
    p.wait_for_timeout(160)
    assert p.evaluate('live.t')==t
    p.keyboard.press('Escape')
    p.click('#cast')
    expect(p.locator('#talk')).to_contain_text('机巧连携')
    assert p.evaluate('!live.fate.until && live.fate.purify===12')
    p.click('#pause-key')
    # The pause menu gained an auto-aim toggle after 遊戯再開; 遊び方 is third.
    p.locator('#actions button').nth(2).click()
    p.locator('.lessons button').filter(has_text='连携').click()
    p.locator('#actions button').filter(has_text='连携表').click()
    expect(p.locator('.combo:visible')).to_have_count(3)
    p.keyboard.press('Escape')
    expect(p.locator('.lesson img')).to_have_attribute('data-frame','combo')
    before=p.evaluate('[JSON.stringify(live),localStorage.getItem(GoldSave.KEY)]')
    trial=p.locator('.exercise')
    trial.locator('button').last.click()
    expect(trial).to_contain_text('先出女祭司')
    trial.locator('button').first.click()
    expect(trial).to_contain_text('6 秒')
    trial.locator('button').last.click()
    expect(trial).to_contain_text('机巧连携！')
    trial.locator('button').first.click()
    expect(trial).to_contain_text('超时',timeout=8000)
    p.locator('.lessons button').filter(has_text='会心').click()
    p.keyboard.press('q')
    expect(trial).to_contain_text('普通拍打')
    p.keyboard.down('q')
    expect(p.locator('figure.unlit')).to_have_count(1)
    p.wait_for_selector('.exercise .lit')
    p.keyboard.up('q')
    expect(trial).to_contain_text('成功')
    p.keyboard.down('q')
    p.keyboard.press('Escape')
    p.keyboard.up('q')
    assert p.evaluate('[JSON.stringify(live),localStorage.getItem(GoldSave.KEY)]')==before
    assert not errors,errors
    print('Guide exercises accept only the real windows and leave the paused game and save intact',flush=True)
    p.close()
    print('Both timed releases, ordinary slap, suggested pair, paused chart and illustrated link OK',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        verify(browser,Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri())
        browser.close()

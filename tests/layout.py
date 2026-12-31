"""Layout revision acceptance: glass baselines, hit rectangles, the Daruma
reading layer, menu pausing and the settings version.
Run: python3 -B tests/layout.py [index.html|dist/pachinko-pusher.html]
"""
import re
from itertools import combinations
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri()
errors = []

# On-screen glass baselines in transformed CSS px. The three documented in
# the layout plan must not shrink; the others pin this build.
GLASS = {1440:(752,427), 1280:(602,342), 320:(296,213), 844:(377,214), 667:(362,206)}


def settle(p):
    p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')


def rects(p):
    return p.evaluate("""()=>{
      const g=id=>{const e=document.getElementById(id);
        if(!e||e.hidden||!e.getClientRects().length) return null;
        const r=e.getBoundingClientRect();
        return {x:r.x,y:r.y,w:r.width,h:r.height};
      };
      return {glass:g('playfield'),pause:g('pause-key'),shop:g('shop'),ask:g('ask'),
        wallet:g('wallet'),score:g('score'),talk:g('talk'),mute:g('mute'),language:g('language'),
        plate:g('plate'),less:g('less'),more:g('more'),fire:g('fire'),cast:g('cast'),
        forge:g('forge-key'),blast:g('blast'),left:g('left'),right:g('right'),deck:g('deck'),
        version:g('version')};
    }""")


def state(p):
    return p.evaluate("""()=>{
      const s=window.live;
      return {t:s.t,shots:s.stats.shots,bank:s.bank,angle:s.angle,aim:s.aim,
        charge:s.charge,hand:JSON.stringify(s.fate.hand),
        menu:!document.getElementById('shade').hidden,
        help:!document.getElementById('daruma-help').hidden,
        muted:document.getElementById('mute').getAttribute('aria-pressed')};
    }""")


def saved_t(p):
    return p.evaluate("JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0].t")


def overlap(a,b):
    return a and b and a['x']<b['x']+b['w']-.5 and a['x']+a['w']>b['x']+.5 and \
           a['y']<b['y']+b['h']-.5 and a['y']+a['h']>b['y']+.5


def check_layout(p, width, height):
    r = rects(p)
    w,h = r['glass']['w'],r['glass']['h']
    base = GLASS.get(width)
    if base: assert w>=base[0]-2 and h>=base[1]-2, (width,height,'glass',w,h,base)
    else: assert w>=330 and h>=400, (width,height,'glass',w,h)
    if height>width:  # portrait: crown may touch the glass, never overlap it
        assert r['glass']['y']<=176, ('portrait glass top',r['glass']['y'])
    for key in ['pause','shop','less','more','fire','forge','blast']:
        assert r[key], (width,height,key,'hidden')
        assert r[key]['w']>=34 and r[key]['h']>=34, (width,height,key,r[key])
    if width in (1440,1280):
        # Reserve lights and timed effects are painted directly on the canvas.
        x,y,u=p.evaluate("""()=>{
          const e=document.querySelector('#scene'),b=e.getBoundingClientRect();
          return [b.x,b.y,b.width/e.offsetWidth];
        }""")
        for key,cx in [('reserve',108),('effect',1428)]:
            r[key]=dict(x=x+(cx-86)*u,y=y+244*u,w=172*u,h=46*u)
    if width<1280: r.pop("talk")  # Mobile speech is a transient overlay, not a control.
    for a,b in combinations(r,2):
        assert not overlap(r[a],r[b]), (width,height,a,b,'overlap',r[a],r[b])
    # Every visible key must be the top element at its own centre, so a
    # neighbouring meter explain layer can never intercept a real press.
    hit = p.evaluate("""ids=>{
      const out={};
      for(const id of ids) {
        const e=document.getElementById(id),b=e.getBoundingClientRect();
        const t=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        out[id]=t?.closest('#'+id)?true:(t?.id||t?.className||'none');
      }
      return out;
    }""",['shop','pause-key','less','more','fire','forge-key','blast','wallet','score'])
    for key in ['shop','pause-key','less','more','fire','forge-key','blast','wallet','score']:
        assert hit[key] is True, (width,height,key,'centre hit',hit[key])
    if width==1440:
        for key in ['pause','shop']:
            assert r[key]['w']>=44 and r[key]['h']>=44, (key,r[key])


def tap(p, selector, x=.5, y=.5):
    b = p.locator(selector).bounding_box()
    p.mouse.click(b['x']+b['width']*x, b['y']+b['height']*y)


def run(browser):
    p = browser.new_page(offline=True, viewport=dict(width=1440, height=900))
    p.set_default_timeout(8000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('#endless')

    meta = re.search(r'name="application-version" content="([^"]+)"',
                     Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').read_text()).group(1)
    for w,h in [(1440,900),(1280,720),(390,844),(320,568),(844,390),(667,375)]:
        p.set_viewport_size(dict(width=w,height=h))
        settle(p)
        expect(p.locator('#version')).to_be_hidden()
        assert p.locator('#endless').evaluate("""e=>{const r=e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
        p.click('#settings')
        expect(p.locator('#version')).to_have_text(meta)
        expect(p.locator('#version')).to_be_in_viewport()
        p.keyboard.press('Escape')
        p.click('#language')

    p.click('#endless')
    p.wait_for_selector('#game')
    p.evaluate("""()=>{
      const draw=GoldRenderer.prototype.draw;
      GoldRenderer.prototype.draw=function(s,...rest){window.live=s;return draw.call(this,s,...rest)};
    }""")
    settle(p)
    expect(p.locator('#version')).to_be_hidden()
    expect(p.locator('#daruma-help')).to_be_hidden()
    for w,h in [(1440,900),(1280,720),(390,844),(320,568),(844,390),(667,375)]:
        p.set_viewport_size(dict(width=w,height=h))
        settle(p)
        check_layout(p,w,h)
        for name in ['wallet','score']:
            tap(p,'#'+name,.5,.25)
            expect(p.locator('#daruma-help-text')).to_have_attribute('data-topic',name)
            p.keyboard.press('Escape')
            expect(p.locator('#daruma-help')).to_be_hidden()
    p.set_viewport_size(dict(width=1440,height=900))
    settle(p)
    before = state(p)

    # Open via the daruma face key. The bubble clears the lit face ring.
    p.click('#ask')
    expect(p.locator('#daruma-help')).to_be_visible()
    assert not state(p)['menu'] and state(p)['t']>=before['t']
    assert p.locator('#daruma-help-text').get_attribute('data-topic') in ('pressure','stroke')
    rings = p.locator('#daruma-rings ellipse').first.bounding_box()
    bubble = p.locator('#daruma-bubble').bounding_box()
    assert bubble['y']>=rings['y']+rings['height']-1 or bubble['y']+bubble['height']<=rings['y']+1, 'bubble covers face'
    assert p.locator('#daruma-help-text').inner_text().strip()

    # Clicking the face advances to the next topic; nothing else moves.
    topic = p.locator('#daruma-help-text').get_attribute('data-topic')
    p.mouse.click(rings['x']+rings['width']/2,rings['y']+rings['height']/2)
    expect(p.locator('#daruma-help')).to_be_visible()
    assert p.locator('#daruma-help-text').get_attribute('data-topic') != topic, 'face tap did not advance'

    # Tapping the dimmed glass, the coin feed, pause and mute each only
    # closes: no shots, no bank, no angle, no saved menu, no sound toggle,
    # and the sim never repays the paused seconds in one burst.
    for target,where in [('#playfield',(.5,.2)),('#fire',(.5,.5)),('#pause-key',(.5,.5)),('#mute',(.5,.5))]:
        t_pre = state(p)['t']
        tap(p,target,*where)
        expect(p.locator('#daruma-help')).to_be_hidden()
        now = state(p)
        for key in ['shots','bank','angle','charge','hand','menu','muted']:
            assert now[key]==before[key], (target,key,before[key],now[key])
        assert now['t']<=t_pre+10, (target,'repaid time',t_pre,now['t'])
        p.click('#ask')
        expect(p.locator('#daruma-help')).to_be_visible()

    # The quick-out button: tapping it while reading only closes the layer
    # and must not consume a card. Seed a playable hand while live so #cast
    # shows, then re-open the layer.
    p.keyboard.press('Escape')
    expect(p.locator('#daruma-help')).to_be_hidden()
    p.evaluate("GoldFate.acquire(window.live.fate,2)")
    expect(p.locator('#cast')).to_be_visible()
    hand_pre = state(p)['hand']
    p.click('#ask')
    expect(p.locator('#daruma-help')).to_be_visible()
    tap(p,'#cast',.5,.5)
    expect(p.locator('#daruma-help')).to_be_hidden()
    assert state(p)['hand']==hand_pre, 'tap-out consumed a card'
    assert not p.evaluate("window.live.fate.until"), 'tap-out quick-played a card'

    # Esc closes; Space never reaches the machine while reading.
    p.click('#ask')
    expect(p.locator('#daruma-help')).to_be_visible()
    p.keyboard.press('Space')
    p.keyboard.down('Space')
    p.wait_for_timeout(220)
    p.keyboard.up('Space')
    after = state(p)
    assert after['charge']==before['charge'] and after['shots']==before['shots'], 'space fired'
    p.keyboard.press('Escape')
    expect(p.locator('#daruma-help')).to_be_hidden()

    # Two contacts: only after the last pointer lifts may the layer close,
    # and the first release must not fall through to the machine.
    p.click('#ask')
    expect(p.locator('#daruma-help')).to_be_visible()
    help_box = p.locator('#daruma-help').bounding_box()
    session = p.context.new_cdp_session(p)
    def finger(fx,fy,ident):
        return dict(x=help_box['x']+help_box['width']*fx,y=help_box['y']+help_box['height']*fy,id=ident)
    session.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[finger(.3,.3,1),finger(.6,.3,2)]))
    session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[finger(.6,.3,2)]))
    p.wait_for_timeout(120)
    expect(p.locator('#daruma-help')).to_be_visible()
    assert state(p)['shots']==before['shots'], 'first lift fell through'
    session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    expect(p.locator('#daruma-help')).to_be_hidden()
    assert state(p)['shots']==before['shots']

    # The next real gesture works after closing.
    p.keyboard.press('a')
    assert state(p)['aim']!=before['aim'], 'input dead after help'

    # Menus pause the machine and never repay the pause as time.
    t_open = state(p)['t']
    p.keyboard.press('c')  # workshop
    expect(p.locator('#shade')).to_be_visible()
    saved_open = saved_t(p)
    p.wait_for_timeout(1200)
    assert saved_t(p)==saved_open, 'paused run kept writing'
    p.keyboard.press('Escape')
    expect(p.locator('#shade')).to_be_hidden()
    settle(p)
    t0 = state(p)['t']
    assert t0<t_open+40, ('menu reopened with repaid time',t_open,t0)
    p.wait_for_timeout(650)
    t1 = state(p)['t']
    assert 30<=t1-t0<=80, ('time resumed without compensation',t0,t1)

    # Card detail and the combo chart pause too.
    # Capture before the game handles the key, without an intervening frame.
    p.evaluate("window.addEventListener('keydown',()=>window.cardStart=live.t,{once:true,capture:true})")
    p.keyboard.press('1')
    expect(p.locator('#shade')).to_be_visible()
    assert p.locator('#panel').get_attribute('class')=='reading-panel'
    p.wait_for_timeout(500)
    assert state(p)["t"]==p.evaluate("window.cardStart"), 'card detail ran physics'
    p.keyboard.press('Escape')
    expect(p.locator('#shade')).to_be_hidden()
    settle(p)
    t2 = state(p)['t']
    p.click('#deck')
    expect(p.locator('#shade')).to_be_visible()
    p.wait_for_timeout(500)
    assert state(p)['t']>=t2-1 and state(p)['t']<=t2+6, ('deck chart ran physics',t2,state(p)['t'])
    p.keyboard.press('Escape')
    expect(p.locator('#shade')).to_be_hidden()

    p.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        run(browser)
        browser.close()
    assert not errors, errors
    print('Glass baselines, hit rects, reading layer, menu pause and version plate OK')

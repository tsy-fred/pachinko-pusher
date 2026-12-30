"""Recapture the in-game manual with the actual camera, controls and translations.
Run from the project root with the same offline Chromium as tests/revision.py.
The script only writes native JPEG screenshots, never a save on the user's profile.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path('assets/guide')
OUT.mkdir(exist_ok=True)
SOURCE = Path('index.html').resolve().as_uri()


def capture(p, name, selector='#cabinet', region=None):
    box = p.locator(selector).bounding_box()
    if region:
        scale = box['width'] / p.locator(selector).evaluate('e=>e.offsetWidth')
        x, y, w, h = region
        box = {'x': box['x'] + x*scale, 'y': box['y'] + y*scale,
               'width': w*scale, 'height': h*scale}
    path = OUT / (name+'.jpg')
    p.screenshot(path=path, type='jpeg', quality=87, clip=box, animations='disabled')
    print(name, path.stat().st_size, flush=True)


def load(p, sample):
    p.evaluate("""sample=>{
      const m=new GoldMachine.Machine({seed:3309,level:sample==='route'?4:0}),s=m.s;
      const save=new GoldSave.Save();
      if(sample==='hands') {
        for(const id of [16,8,4,17]) GoldFate.acquire(s.fate,id);
      }
      if(sample==='combo') {
        for(const id of [2,7,10,17,1]) GoldFate.acquire(s.fate,id);
        m.useCard(2);
      }
      if(sample==='strike'||sample==='unlit') {
        m.aim(218);
        while(s.phase<(sample==='strike'?.385:.32)) m.tick();
        if(!!GoldMachine.strikeSide(s)!==(sample==='strike')) throw Error('wrong light');
      }
      if(sample==='dial') {
        const b=s.build;
        m.choose(b.offer[0]);
        b.xp=41;
        m.choose(b.offer.find(id=>GoldForge.cards[id][0]===GoldForge.cards[b.cards[0]][0]));
        GoldForge.gain(m,223);
        m.credit(7,0,null);
        for(let i=0;i<10;i++) { while(s.t<s.nextShot) m.tick();m.aim(70+((94*i)%740));m.fire(); }
        m.hit('charge',0);
      }
      if(sample==='heat') {
        for(let i=0;i<4;i++) m.award('miss');
        m.aim(355);
        for(let i=0;i<4;i++) { while(s.t<s.nextShot) m.tick();m.fire(); }
      }
      if(sample==='route'){
        s.fate.hand=[19,13];s.fate.pool=[0,1,2,4,5,7,8,10,12,13,16,19,20];
        s.run.done=GoldJourney.need(s.run);m.credit(GoldJourney.target(s.run),0,null);
        for(let i=0;i<1000&&s.status!=='route';i++)m.tick();
      }
      save.use(s);if(!save.write()) throw Error('manual save');
    }""", sample)
    p.reload()
    p.click('#continue')
    p.wait_for_selector('#game')
    p.evaluate('document.fonts.ready')


def pair(p, name, selector='#cabinet', region=None):
    for language in ['ja','zh']:
        assert p.locator('html').get_attribute('lang').startswith(language)
        capture(p, name+language, selector, region)
        p.click('#language')


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(offline=True, viewport={'width':800,'height':1720}, is_mobile=True, has_touch=True)
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.add_init_script('Date.now=()=>3309')
    p.goto(SOURCE)
    p.click('#endless')
    h=p.locator('#cabinet').evaluate('e=>e.offsetHeight')
    pair(p,'touch',region=(0,h-416,1000,415))
    load(p,'bed')
    capture(p,'bed',region=(36,h-1156,928,490))
    capture(p,'gates',region=(36,444,928,548))
    load(p,'heat')
    capture(p,'heat',region=(163,444,665,323))
    load(p,'dial')
    pair(p,'dial',region=(0,0,1000,444))
    load(p,'hands')
    pair(p,'hands','#hand')
    load(p,'combo')
    p.wait_for_selector('#fan .linked')
    pair(p,'combo','#hand')
    load(p,'route')
    p.wait_for_selector('#panel.fork .road')
    buttons=p.locator('#actions')
    top=buttons.evaluate("e=>e.querySelector('.road').offsetHeight")
    pair(p,'route','#actions',(0,0,buttons.evaluate('e=>e.offsetWidth'),top+12))
    p.close()
    p=browser.new_page(offline=True,viewport={'width':1280,'height':990})
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(SOURCE)
    p.click('#endless')
    pair(p,'keys',region=(0,685,1536,333))
    load(p,'strike')
    p.wait_for_selector('#left.precise')
    pair(p,'strike',region=(0,416,960,464))
    load(p,'unlit')
    pair(p,'unlit',region=(0,416,960,464))
    assert not errors,errors
    browser.close()

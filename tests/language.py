"""Offline language checks. Run against index.html or the generated single file."""
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri()
errors = []

def check(page, name):
    report = page.evaluate("""() => {
      const visible = e => e.getClientRects().length && e.clientWidth;
      const elements = [...document.querySelectorAll('#viewport *')].filter(visible);
      const labels = elements.flatMap(e=>[e.title,e.getAttribute('aria-label')]).filter(Boolean);
      const clipped = elements.filter(e=>e.matches('button:not(.tarot), .tarot b, .tarot em, .tarot span, #plate, #panel, #tip, #status, .effect, .series, #supply-tip, .road-sign, #talk, .face, #copy, #actions') &&
        (e.scrollWidth>e.clientWidth+2 || (e.id!=='panel'&&e.scrollHeight>e.clientHeight+2)));
      const panel=document.querySelector('#panel');
      const rect=panel.getBoundingClientRect(), button=document.querySelector('#language').getBoundingClientRect();
      if(visible(panel) && (rect.bottom>innerHeight+1 || rect.top<0 || (rect.top<button.bottom && rect.left<button.right)))
        return ['', ['panel outside viewport or under switch',rect.toJSON()]];
      return [document.body.innerText+' '+labels.join(' '),clipped.map(e=>[e.id||e.className,e.innerText.slice(0,48),e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])];
    }""")
    if page.locator('html').get_attribute('lang')=='zh-CN':
        missed=re.findall(r'.{0,6}[ぁ-んァ-ヶ].{0,10}',report[0])
        if missed: errors.append((name,missed))
    if report[1]: errors.append((name,report[1]))

def run(browser,phone):
    p=browser.new_page(offline=True,has_touch=phone,is_mobile=phone,
        viewport=dict(width=360,height=740) if phone else dict(width=1440,height=900))
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(4000)
    p.goto(url)
    switch=p.locator('#language')
    toggle=switch.tap if phone else switch.click
    expect(p.locator('#endless')).to_have_text('無限遊戯')
    toggle()
    expect(p.locator('#endless')).to_have_text('无尽模式')
    p.reload()
    expect(switch).to_have_text('日本語')
    expect(p.locator('#endless')).to_be_visible()
    check(p,'home')
    # Check compound descriptions with digits, symbols and quoted card names.
    sources = [Path('index.html'), *Path('src').glob('*.js')]
    phrases = set()
    for file in sources:
        if file.name not in ('language.js','chinese.js'):
            phrases.update(re.findall(r'[一-龥ぁ-ヿ々ー。、！？＋「」0-9.]+',file.read_text()))
    missed = p.evaluate('''phrases=>phrases.map(GoldLanguage.text).filter(w=>/[ぁ-んァ-ヶ]/.test(w))''',list(phrases))
    assert not missed,missed
    assert p.evaluate("GoldLanguage.text('雷火　2 枚')")=='雷火　2 张'
    assert p.evaluate("GoldLanguage.text('機巧は鋳造休止を0.5秒短縮')")=='机巧铸轮冷却缩短0.5秒'
    for key in ['settings','experience','campaign','help']:
        p.click('#'+key)
        check(p,key)
        if key=='help':
            for i in range(4):
                p.locator('#actions button').nth(i).click()
                check(p,'help-'+str(i))
                if i==3: assert p.locator('.index > div').count()==22
                p.keyboard.press('Escape')
                if not p.locator('#shade').is_visible(): p.click('#help')
        p.keyboard.press('Escape')
    p.click('#endless')
    check(p,'play')
    p.click('#shop')
    check(p,'shop')
    p.locator('#actions button').first.click()
    for w,h in [(320,568),(390,844),(844,390),(768,1024),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate('() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        check(p,'play-'+str(w))
    p.set_viewport_size(dict(width=360,height=740) if phone else dict(width=1440,height=900))
    p.keyboard.press('c')
    expect(p.locator('#panel-title')).to_have_text('选择一张改造牌')
    before=p.locator('#actions').inner_text()
    toggle()
    expect(p.locator('#panel-title')).to_have_text('改造札を一枚選択')
    check(p,'draft-ja')
    toggle()
    assert before==p.locator('#actions').inner_text()
    check(p,'draft')
    p.locator('#actions .part').first.click()
    p.keyboard.press('1')
    check(p,'preview')
    p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    expect(p.locator('#panel-title')).to_have_text('暂停')
    raw=p.evaluate('localStorage.getItem(GoldSave.KEY)')
    toggle()
    expect(p.locator('#panel-title')).to_have_text('一時停止')
    assert raw==p.evaluate('localStorage.getItem(GoldSave.KEY)')
    p.locator('#actions button').last.click()
    for k in ['f','g']:
        p.keyboard.press(k)
        expect(p.locator('#game')).to_be_visible()
        toggle()
        check(p,k)
        p.keyboard.press('m')
    toggle()
    p.evaluate('''()=>{
      const save=new GoldSave.Save(),m=new GoldMachine.Machine({level:4,seed:3309}),s=m.s;
      s.run.done=GoldJourney.need(s.run);
      m.credit(GoldJourney.target(s.run),0,null);
      for(let i=0;i<1000&&s.status!=='route';i++)m.tick();
      save.use(s); save.write();
    }''')
    p.reload()
    p.click('#continue')
    expect(p.locator('.map-key')).to_have_text('巡礼地图')
    check(p,'routes')
    for button in ['.map-key','.stop']:
        p.locator(button).first.click()
        check(p,button)
        toggle()
        check(p,button+'-ja')
        toggle()
        p.keyboard.press('Escape')
    p.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for phone in [False,True]: run(browser,phone)
    p=browser.new_page(offline=True)
    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
    p.goto(url)
    p.click('#language')
    expect(p.locator('#endless')).to_have_text('无尽模式')
    expect(p.locator('#disk')).to_contain_text('无法保存')
    browser.close()
assert not errors,errors
print('Bilingual menus, card previews, draft, pause, storage, F/G and touch OK')

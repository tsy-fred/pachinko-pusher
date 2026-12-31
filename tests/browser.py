"""Offline Chromium checks. Fixtures live only in disposable browser contexts."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT / 'index.html').as_uri()
KEY = 'ougon-kikan:2'
errors = set()
remote = set()

def opened(browser, width=1366, height=768, touch=False, blocked=False):
    context = browser.new_context(viewport=dict(width=width, height=height), has_touch=touch,
                                  is_mobile=touch, offline=True)
    p = context.new_page()
    p.on('pageerror', lambda e: errors.add(str(e)))
    p.on('request', lambda r: remote.add(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.set_default_timeout(6000)
    if blocked:
        p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
    p.goto(URL)
    expect(p.locator('#endless')).to_be_visible()
    return p

def data(p):
    return p.evaluate("k => JSON.parse(localStorage.getItem(k))", KEY)

def run(p):
    d=data(p)
    return d['slots'][d['order'][0]] if d['order'] else None

def wait(p, condition, timeout=6000):
    p.wait_for_function("""key => { const d = JSON.parse(localStorage.getItem(key)), s = d?.slots[d.order[0]];
                        return !!s && (""" + condition + """); }""", arg=KEY, timeout=timeout)

def coords(p, selector, x=.5, y=.5):
    b = p.locator(selector).bounding_box()
    return (round(b['x'] + b['width'] * x), round(b['y'] + b['height'] * y))

def action(p, text):
    return p.locator('#actions').get_by_text(text, exact=True)

def leave(p):
    # "保存して戻る" now lives in the pause menu; the old header key is hidden
    # during play.
    p.locator('#pause-key').click()
    p.locator('#actions button').last.click()

def load_fixture(p, script):
    p.evaluate("""key=>{
      const data=new GoldSave.Save().data;
      const m=new GoldMachine.Machine({seed:12345678}),s=m.s;
      """ + script + """
      if (!GoldSave.validState(s)) throw Error('invalid fixture');
      data.slots[s.level]=s;data.order=[s.level];
      localStorage.setItem(key,JSON.stringify(data));
    }""", KEY)
    p.reload()
    expect(p.locator('#continue')).to_be_visible()


def continuity(browser):
    # Use a full v1 snapshot (even the pre-reveal symbols and live velocities)
    # without writing to any real profile. The source stays byte-identical.
    p=opened(browser)
    original=ROOT / 'dist/黄金機関.html'
    source=p
    if original.exists():
        source=p.context.new_page()
        source.goto(original.as_uri())
        expect(source.locator('#endless')).to_be_visible()
    legacy=source.evaluate("""()=>{
      const m=new GoldMachine.Machine({seed:411});
      m.aim(242,-4);m.fire();m.startRoll('grand');
      for(let i=0;i<14;i++)m.tick();
      const run=m.s;
      for(const k of ['forge','route','special','build','craft','nextCoin']) delete run[k];
      const value=JSON.stringify({version:1,run,best:731,clears:[false,true,false],
        settings:{sound:false,music:false,motion:false,reduced:true}});
      return value;
    }""")
    if source!=p:
        source.close()
        print('generated an in-flight snapshot in the original v1 release',flush=True)
    p.evaluate("v=>localStorage.setItem('ougon-kikan:1',v)",legacy)
    p.reload()
    # Export immediately, before entering and upgrading the original game.
    p.locator('#settings').click()
    action(p,'記録の管理').click()
    with p.expect_download() as capture:
        action(p,'記録を書き出す').click()
    portable=capture.value.path().read_text()
    exported=p.evaluate('v=>GoldSave.readFile(v)',portable)
    assert exported['build'] and exported['air'] and exported['roll']['age']==14
    assert p.evaluate("localStorage.getItem('ougon-kikan:1')")==legacy
    assert p.evaluate("k=>localStorage.getItem(k)",KEY) is None
    p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    p.locator('#continue').click()
    prev=run(p)
    before=json.loads(legacy)['run']
    for k,v in before.items():
        if k=='air':
            assert len(v)==len(prev['air'])
            for c,restored in zip(v,prev['air']):
                assert all(restored[key]==val for key,val in c.items())
        else:
            assert prev[k]==v, k
    assert prev==exported
    assert prev['roll']['age']==14 and prev['air'] and data(p)['best']==731
    assert data(p)['clears'][1] and data(p)['settings']['reduced']
    p.keyboard.press('KeyM')
    assert run(p)==prev
    # Switch between all three stage slots without touching the endless run.
    saved=[prev]
    for stage in range(1,4):
        p.locator('#campaign').click()
        p.locator('#actions button').nth(stage).click()
        p.locator('#fire').click()
        leave(p)
        expect(p.locator('#attract')).to_be_visible()
        saved.append(run(p))
        assert saved[stage]['level']==stage and saved[stage]['stats']['shots']==1
        assert data(p)['slots'][:stage+1]==saved
    saved.append(None)  # pilgrimage has its own fifth slot
    for stage in (2,3,1,0):
        p.reload()
        if stage:
            p.locator('#campaign').click()
            p.locator('#actions button').nth(stage).click()
        else:
            p.locator('#endless').click()
        action(p,'続きから').click()
        p.wait_for_timeout(130)
        assert run(p)==saved[stage]
        assert data(p)['slots']==saved
        leave(p)
    p.locator('#continue').click()
    p.keyboard.press('Escape')
    action(p,'最初から').click()
    action(p,'戻る').click()
    assert data(p)['slots']==saved
    action(p,'最初から').click()
    action(p,'新しく開始').click()
    leave(p)
    new_run=run(p)
    assert new_run['stats']['shots']==0 and data(p)['previous'][0]==prev
    p.reload()
    p.locator('#endless').click()
    p.locator('#actions button').filter(has_text='前の記録').click()
    action(p,'この記録で再開').click()
    assert run(p)==prev and data(p)['slots']==saved and data(p)['previous'][0]==new_run
    p.keyboard.press('KeyD')
    wait(p,"s.fever>0 && s.pot>0 && s.pot<500")
    leave(p)
    partial=run(p)
    p.locator('#campaign').click()
    p.locator('#actions button').nth(3).click()
    action(p,'続きから').click()
    leave(p)
    p.reload()
    p.locator('#endless').click()
    action(p,'続きから').click()
    p.wait_for_timeout(180)
    assert run(p)==partial and data(p)['slots'][1:]==saved[1:]
    p.keyboard.press('KeyA')
    wait(p,"s.pot===0")
    assert run(p)['stats']['jackpots']==1
    assert p.evaluate("localStorage.getItem('ougon-kikan:1')")==legacy
    p.context.close()
    p=opened(browser,390,844,True,True)
    p.locator('#endless').tap()
    p.locator('#fire').tap()
    leave(p)
    expect(p.locator('#panel-title')).to_have_text('保存不可')
    action(p,'一時的に戻る').tap()
    p.locator('#continue').tap()
    expect(p.locator('#balance')).to_have_text('0047')
    p.context.close()
    print('v1 read-only, four slots, cancel/restart/rollback, mid-payout switch and RAM-only return OK',flush=True)


def file_roundtrip(browser):
    # Real file download in a temporary profile. Feed exactly those bytes to
    # Chromium's file chooser in another isolated, offline, mobile profile.
    def take(p):
        with p.expect_download() as capture:
            action(p,'記録を書き出す').click()
        download=capture.value
        assert download.suggested_filename.endswith('.json')
        return download.path().read_bytes()

    def load(p,buf):
        with p.expect_file_chooser() as picker:
            action(p,'記録を読み込む').click()
        picker.value.set_files(dict(name='test.json',mimeType='application/json',buffer=buf))

    p=opened(browser)
    p.locator('#endless').click()
    p.keyboard.press('KeyC')
    p.keyboard.press('Digit2')
    p.mouse.click(*coords(p,'#playfield',.25,.36))
    wait(p,'s.build.marks===1')
    p.keyboard.press('Escape')
    snap=run(p)
    assert snap['air'] and len(snap['build']['cards'])==1
    action(p,'設定').click()
    action(p,'記録の管理').click()
    buf=take(p)
    assert json.loads(buf)['run']==snap
    p.context.close()

    q=opened(browser,390,844,True)
    q.locator('#campaign').tap()
    q.locator('#actions button').nth(1).tap()
    leave(q)
    q.locator('#endless').tap()
    leave(q)
    before=data(q)
    q.locator('#settings').tap()
    action(q,'記録の管理').tap()
    for invalid in (b'{',b'{}',b'x'*1048577):
        load(q,invalid)
        expect(q.locator('#panel-title')).to_have_text('読込不可')
        action(q,'戻る').tap()
        assert data(q)==before
    load(q,buf)
    expect(q.locator('#panel-title')).to_have_text('記録の読込')
    action(q,'戻る').tap()
    assert data(q)==before
    load(q,buf)
    action(q,'この記録で再開').tap()
    q.wait_for_timeout(260)
    assert run(q)==snap
    assert data(q)['previous'][0]==before['slots'][0]
    assert data(q)['slots'][1:]==before['slots'][1:]
    leave(q)
    q.reload()
    q.locator('#settings').tap()
    action(q,'記録の管理').tap()
    load(q,buf)
    action(q,'この記録で再開').tap()
    assert data(q)['previous'][0]==before['slots'][0]
    assert run(q)==snap
    q.locator('#fire').tap()
    wait(q,"s.t>"+str(snap['t']))
    q.context.close()

    blocked=opened(browser,blocked=True)
    blocked.locator('#endless').click()
    blocked.locator('#fire').click()
    leave(blocked)
    expect(blocked.locator('#panel-title')).to_have_text('保存不可')
    backup=json.loads(take(blocked))
    assert backup['run']['stats']['shots']==1
    blocked.context.close()
    print('file download, rejected and cancelled imports, cross-profile resume, rollback and storage-denied export OK',flush=True)


def swing_and_return(browser):
    p=opened(browser)
    load_fixture(p,'s.build.lastSeal=1;')
    p.locator('#continue').click()
    p.mouse.click(*coords(p,'#playfield',.25,.36))
    wait(p,'s.build.marks===1')
    p.wait_for_timeout(260)
    p.mouse.click(*coords(p,'#playfield',.75,.36))
    expect(p.locator('#tip')).to_contain_text('一発勝負')
    p.keyboard.press('KeyM')
    snap=run(p)
    assert snap['build']['open']-snap['build']['openedAt']==240
    p.reload()
    p.locator('#continue').click()
    p.wait_for_timeout(290)
    assert snap==run(p)
    p.mouse.click(*coords(p,'#playfield',.07,.36))
    expect(p.locator('#tip')).to_contain_text('判定中')
    leave(p)
    shot=run(p)
    assert shot['build']['solo']==shot['lastPaid'] and shot['stats']['shots']==3
    p.reload()
    p.locator('#continue').click()
    assert run(p)==shot
    p.keyboard.press('KeyD')
    wait(p,'!s.build.open && s.build.cooldown>s.t')
    assert run(p)['stats']['spins']==0 and run(p)['stats']['shots']==3
    p.context.close()
    print('moving pin, golden shot and failed swing restored OK',flush=True)


def close_reopen(pw):
    # The only persistent profile is created here and discarded with the test.
    with TemporaryDirectory(prefix='ougon-restore-') as profile:
        def launch():
            context=pw.chromium.launch_persistent_context(profile,headless=True,offline=True)
            p=context.pages[0]
            p.on('pageerror',lambda e:errors.add(str(e)))
            p.on('request',lambda r:remote.add(r.url) if r.url.startswith(('http:', 'https:')) else None)
            p.set_default_timeout(6500)
            p.goto(URL)
            expect(p.locator('#endless')).to_be_visible()
            return p

        p=launch()
        p.locator('#endless').click()
        p.mouse.click(*coords(p,'#playfield',.25,.35))
        leave(p)
        prev=data(p)
        assert prev['slots'][0]['air'] and len(prev['slots'][0]['build']['offer'])==3
        p.context.close()
        q=launch()
        q.locator('#continue').click()
        q.wait_for_timeout(380)
        assert data(q)==prev
        q.keyboard.press('KeyC')
        expect(q.locator('#actions .part')).to_have_count(3)
        q.keyboard.press('Escape')
        q.keyboard.press('KeyM')
        assert data(q)==prev

        # Cold state captured on the very frame the previous coin left.
        load_fixture(q,'m.fire();')
        q.locator('#continue').click()
        q.keyboard.press('Space')
        wait(q,'s.stats.shots===2')
        q.wait_for_timeout(580)
        q.keyboard.press('KeyM')
        assert run(q)['stats']['shots']==2

        # A pending tap must disappear on exit, even before the next frame.
        load_fixture(q,'m.fire();')
        q.locator('#continue').click()
        q.evaluate("""()=>{
          document.getElementById('fire').click();
          document.getElementById('pause-key').click();
          Array.from(document.querySelectorAll('#actions button')).at(-1).click();
        }""")
        expect(q.locator('#attract')).to_be_visible()
        q.locator('#continue').click()
        q.keyboard.press('KeyA')
        q.wait_for_timeout(630)
        leave(q)
        assert run(q)['t']>19 and run(q)['stats']['shots']==1
        q.context.close()
    print('full browser close/relaunch, exact state, one wake-up shot, cancellation before feed OK',flush=True)


def builds_and_returns(browser):
    p=opened(browser)
    p.locator('#endless').click()
    # Manual seal -> forfeit -> leave -> resume. An unopened offer stays put.
    p.mouse.click(*coords(p,'#playfield',.25,.35))
    wait(p,"s.build.marks===1")
    p.keyboard.press('KeyC')
    prior=run(p)['build']['offer']
    action(p,'一灯で交換').click()
    after=run(p)['build']
    assert after['redrawn'] and not after['marks'] and not set(after['offer']).intersection(prior)
    p.keyboard.press('Escape')
    p.keyboard.press('KeyM')
    p.reload()
    p.locator('#continue').click()
    p.keyboard.press('KeyC')
    expect(action(p,'交換済み')).to_be_disabled()
    assert run(p)['build']['offer']==after['offer']
    p.keyboard.press('Digit2')
    assert run(p)['build']['cards']==[after['offer'][1]]
    p.keyboard.press('KeyM')
    # A realistic late-game save gives the UI access to all six choices.
    load_fixture(p,"s.build.xp=GoldForge.ranks.at(-1);s.build.pressure=GoldForge.LIMIT;")
    p.locator('#continue').click()
    for rank in range(6):
        p.keyboard.press('KeyC')
        p.locator('.part').filter(has_text='機巧' if rank<3 else '雷火').first.click()
        assert len(run(p)['build']['cards'])==rank+1
        if rank==1:
            p.keyboard.press('KeyR')
            wait(p,"s.aim===720")
            assert run(p)['stats']['shots']==0
        if rank==2:
            expect(p.locator('#drive')).to_have_attribute('aria-pressed','true')
            p.keyboard.press('KeyR')
    p.keyboard.press('KeyB')
    wait(p,'s.build.wave && s.build.wave.age>=2')
    leave(p)
    before=run(p)
    assert before['build']['blasts']==1 and before['build']['wave']
    p.reload()
    p.locator('#continue').click()
    p.wait_for_timeout(400)
    assert run(p)==before
    p.keyboard.press('Escape')
    action(p,'設定').click()
    action(p,'補助　自動照準のみ').click()
    action(p,'戻る').click()
    action(p,'遊戯再開').click()
    p.keyboard.press('KeyR')
    wait(p,"!s.build.wave && s.stats.shots>=3")
    assert run(p)['build']['blasts']==1
    p.keyboard.press('Escape')
    paused=run(p)
    p.wait_for_timeout(340)
    assert run(p)==paused
    action(p,'保存して戻る').click()
    saved=run(p)
    p.locator('#continue').click()
    expect(p.locator('#drive')).to_have_attribute('aria-pressed','false')
    p.wait_for_timeout(510)
    assert run(p)==saved
    p.keyboard.press('KeyD')
    p.wait_for_timeout(510)
    assert run(p)['stats']['shots']==saved['stats']['shots']
    p.keyboard.press('KeyR')
    wait(p,f"s.stats.shots>{saved['stats']['shots']+1}")
    p.evaluate("window.dispatchEvent(new Event('blur'))")
    freeze=run(p)
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    p.wait_for_timeout(260)
    assert run(p)==freeze
    expect(p.locator('#drive')).to_have_attribute('aria-pressed','false')
    p.context.close()
    print('real seal and redraft, choice persistence, assisted aiming, single blast after reload, auto disarmed OK',flush=True)

def motion_and_preview(browser):
    p=opened(browser,375,812,True)
    p.locator('#endless').tap()
    p.locator('#forge-key').tap()
    p.locator('.part').last.tap()
    leave(p)
    saved=data(p)
    p.evaluate("""()=>{
      const draw=GoldSpectacle.prototype.draw;
      window.framesWithFlight=0;
      window.framesShaken=0;
      window.ignitions=0;
      GoldSpectacle.prototype.draw=function(s,v,hidden,reduced){
        const out=draw.call(this,s,v,hidden,reduced);
        if(this.dirty) framesWithFlight++;
        if(out) framesShaken++;
        if(s.build.wave) ignitions++;
        return out;
      };
    }""")
    p.locator('#experience').tap()
    p.locator('#actions button').filter(has_text='天照砲').tap()
    p.wait_for_function('()=>framesWithFlight>0 && framesShaken>0',timeout=9500)
    assert data(p)==saved
    p.locator('#home').tap()
    p.locator('#settings').tap()
    action(p,'演出軽減　切').tap()
    action(p,'戻る').tap()
    prev=data(p)
    p.evaluate('()=>{framesWithFlight=0;framesShaken=0;ignitions=0}')
    p.keyboard.press('KeyG')
    p.wait_for_function('()=>ignitions>6',timeout=9500)
    p.wait_for_timeout(990)
    assert p.evaluate('framesWithFlight+framesShaken')==0
    p.locator('#home').tap()
    assert data(p)==prev
    p.locator('#settings').tap()
    action(p,'演出軽減　入').tap()
    action(p,'戻る').tap()
    p.emulate_media(reduced_motion='reduce')
    p.locator('#nose').tap()
    expect(p.locator('#tip')).to_contain_text('払出',timeout=5500)
    assert p.evaluate('framesWithFlight+framesShaken')==0
    p.locator('#home').tap()
    assert data(p)==saved
    p.context.close()
    print('touch draft, non-saving auto exhibit, perspective and shake, system/user reduced motion OK',flush=True)

def keyboard_and_restore(browser):
    p=opened(browser)
    key=p.keyboard
    # First visit opens the explicit practice/experience dialog; Escape must
    # really return to the attract screen, then Enter on the focused lesson
    # dismisses it via the real keyboard path before the ordinary run.
    key.press('Enter')
    expect(p.locator('#panel')).to_contain_text('練習と体験')
    key.press('Escape')
    expect(p.locator('#panel')).to_be_hidden()
    expect(p.locator('#endless')).to_be_visible()
    expect(p.locator('#game')).to_be_hidden()
    assert p.evaluate("document.getElementById('experience').classList.contains('first-visit')")
    key.press('Enter')
    expect(p.locator('#panel')).to_contain_text('練習と体験')
    key.press('Enter')
    expect(p.locator('#game')).to_be_visible()
    assert p.evaluate("localStorage.getItem('ougon-kikan:lesson')")=='seen'
    p.reload()
    expect(p.locator('#endless')).to_be_visible()
    key=p.keyboard
    key.press('Enter')
    expect(p.locator('#game')).to_be_visible()
    key.down('Space')
    key.down('KeyD')
    key.down('ArrowRight')
    p.wait_for_timeout(390)
    key.up('KeyD')
    key.up('ArrowRight')
    key.press('KeyQ')
    wait(p, "s.stats.shots>=3 && s.stats.bumps===1 && s.angle>0 && s.aim>480")
    aim=run(p)['aim']
    p.mouse.move(*coords(p,'#playfield',.08))
    wait(p, "s.stats.shots>=4")
    assert abs(run(p)['aim']-aim)<1e-6
    key.up('Space')
    key.press('KeyE')
    n=run(p)['stats']['shots']
    p.wait_for_timeout(400)
    assert run(p)['stats']['shots']==n
    key.down('Space')
    p.wait_for_timeout(150)
    p.evaluate("window.dispatchEvent(new Event('blur'))")
    snapshot=run(p)
    key.up('Space')
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    p.wait_for_timeout(420)
    assert run(p)==snapshot
    key.press('Escape')
    expect(p.locator('#panel-title')).to_have_text('一時停止')
    key.press('Escape')
    key.press('Space')
    p.wait_for_timeout(250)
    p.reload()
    expect(p.locator('#continue')).to_be_visible()
    previous=run(p)
    assert previous['air']
    key.press('Enter')
    expect(p.locator('#game')).to_be_visible()
    p.wait_for_timeout(500)
    assert run(p)==previous
    expect(p.locator('#balance')).to_have_text(str(previous['bank']).zfill(4))
    key.press('KeyA')
    wait(p, f"s.t>{previous['t']}")
    assert run(p)['stats']['shots']==previous['stats']['shots']
    key.press('Escape')
    key.press('ArrowUp')
    key.press('Enter')
    expect(p.locator('#continue')).to_be_visible()
    previous=run(p)
    key.press('ArrowRight')
    key.press('Enter')
    expect(p.locator('#panel-title')).to_have_text('無限遊戯')
    action(p,'最初から').click()
    expect(p.locator('#panel-title')).to_have_text('最初から遊ぶ')
    key.press('Escape')
    key.press('Escape')
    assert run(p)==previous
    key.press('KeyF')
    expect(p.locator('#tip')).to_contain_text('払出',timeout=5500)
    key.down('Space')
    key.press('KeyQ')
    p.wait_for_timeout(440)
    key.up('Space')
    assert run(p)==previous
    key.press('Escape')
    key.press('ArrowUp')
    key.press('Enter')
    expect(p.locator('#continue')).to_be_visible()
    assert run(p)==previous
    p.context.close()
    print('keyboard, focus, resume, overwrite cancellation and isolated festival OK',flush=True)

def mouse_and_challenges(browser):
    p=opened(browser,1280,800)
    p.locator('#campaign').click()
    p.locator('#actions button').nth(2).click()
    assert run(p)['level']==2
    p.mouse.move(*coords(p,'#playfield',.19,.5))
    p.mouse.wheel(0,-70)
    p.mouse.down()
    wait(p,"s.stats.shots>=3 && s.aim<260 && s.angle<0")
    p.mouse.up()
    n=run(p)['stats']['shots']
    p.locator('#left').click()
    wait(p,"s.stats.bumps===1")
    assert run(p)['stats']['shots']==n
    p.locator('#pause-key').click()
    action(p,'設定').click()
    action(p,'効果音　入').click()
    action(p,'音楽　入').click()
    action(p,'戻る').click()
    action(p,'保存して戻る').click()
    p.locator('#endless').click()
    assert data(p)['slots'][2]['stats']['bumps']==1
    assert run(p)['level']==0 and run(p)['stats']['shots']==0
    assert not data(p)['settings']['sound'] and not data(p)['settings']['music']
    p.reload()
    load_fixture(p,"""
      s.level=1; s.earned=s.stats.ordinary=31;s.bank+=31;
      const coin=m.coin('gold',430);
      Object.assign(coin,{exit:1,fall:22,z:GoldBoard.END});
      s.drops.push(coin);s.phase=.45;
    """)
    p.locator('#continue').click()
    p.locator('#more').click()
    p.locator('#finish-settle').click()
    expect(p.locator('#panel-title')).to_have_text('勝負達成')
    assert data(p)['clears'][0]
    action(p,'次の勝負').click()
    action(p,'最初から').click()
    action(p,'新しく開始').click()
    assert run(p)['level']==2 and run(p)['bank']==48 and run(p)['earned']==0
    p.context.close()
    print('mouse, stage goal, next stage, settings and overwrite OK',flush=True)

def endings(browser):
    for mode in ['keyboard','mouse','touch']:
        p=opened(browser,390,844,True) if mode=='touch' else opened(browser)
        load_fixture(p,"s.bed=[];s.bank=0;s.stats.shots=s.initial;s.phase=.476;")
        if mode=='keyboard':
            p.keyboard.press('Enter')
            p.keyboard.press('Space')
        else:
            for selector in ['#continue','#fire']:
                getattr(p.locator(selector), 'tap' if mode=='touch' else 'click')()
        expect(p.locator('#panel-title')).to_have_text('遊戯終了')
        assert run(p) is None
        if mode=='keyboard':
            p.keyboard.press('Enter')
        else:
            getattr(action(p,'再挑戦'), 'tap' if mode=='touch' else 'click')()
        assert run(p)['bank']==48 and run(p)['stats']['shots']==0
        p.context.close()
    print('three independent terminal and restart paths OK',flush=True)

def awards(browser):
    p=opened(browser)
    load_fixture(p,"""
      s.bank=0;s.stats.shots=s.initial;s.charge=4;
      m.startRoll('grand');s.roll.age=GoldMachine.ROLL-1;
    """)
    p.locator('#continue').click()
    p.keyboard.press('ArrowLeft')
    wait(p,"s.fever>0 && s.pot<500 && s.pot>0")
    p.reload()
    expect(p.locator('#continue')).to_be_visible()
    saved=run(p)
    assert saved['stats']['jackpots']==1 and saved['charge']==4
    p.wait_for_timeout(520)
    p.locator('#continue').click()
    p.wait_for_timeout(310)
    assert run(p)==saved
    p.keyboard.press('KeyD')
    wait(p,"s.pot===0")
    s=run(p)
    assert s['stats']['jackpots']==1 and s['stats']['saves']==0 and s['bank']==s['earned']>=500
    assert s['stats']['extra']<650
    p.reload()
    load_fixture(p,"s.bank=0;s.stats.shots=s.initial;s.phase=.488;s.charge=4;s.bed=[];")
    p.locator('#continue').click()
    p.keyboard.press('KeyA')
    wait(p,"s.rescue && s.air[0]?.kind==='heavy'")
    p.reload()
    expect(p.locator('#continue')).to_be_visible()
    assert run(p)['stats']['saves']==1
    p.locator('#continue').click()
    p.keyboard.press('Space')
    expect(p.locator('#panel-title')).to_have_text('遊戯終了',timeout=9500)
    p.context.close()
    print('last roll, fever and heavy coin reloads OK',flush=True)

def mobile(browser):
    p=opened(browser,390,844,True)
    p.locator('#endless').tap()
    p.touchscreen.tap(*coords(p,'#aim',.23))
    p.locator('#more').tap()
    session=p.context.new_cdp_session(p)
    def finger(selector,i):
        x,y=coords(p,selector)
        return dict(x=x,y=y,id=i)
    def send(kind,points):
        session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=points))
    shot=finger('#fire',1)
    slap=finger('#left',2)
    send('touchStart',[shot])
    p.wait_for_timeout(280)
    send('touchStart',[shot,slap])
    expect(p.locator("#left.winding")).to_be_visible()
    old=run(p)['stats']['shots']
    wait(p, f"s.stats.shots>{old+1}")
    assert run(p)['stats']['bumps']==0
    send('touchEnd',[])
    wait(p,"s.stats.bumps===1 && s.aim<360 && s.angle>0")
    p.wait_for_timeout(200)
    n=run(p)['stats']['shots']
    p.wait_for_timeout(540)
    assert run(p)['stats']['shots']==n
    p.locator('#right').tap()
    wait(p,"s.stats.bumps===2")
    p.context.close()
    p=opened(browser,360,740,True,True)
    expect(p.locator('#disk')).to_be_visible()
    p.locator('#endless').tap()
    p.locator('#fire').tap()
    expect(p.locator('#balance')).to_have_text('0047')
    p.context.close()
    print('touch, simultaneous hold and bump, blocked storage OK',flush=True)

def festival_cycle(browser):
    p=opened(browser,390,844,True)
    p.locator('#campaign').tap()
    p.locator('#actions button').nth(1).tap()
    p.locator('#fire').tap()
    p.locator('#pause-key').tap()
    action(p,'保存して戻る').tap()
    saved=data(p)
    p.locator('#nose').tap()
    expect(p.locator('#tip')).to_contain_text('払出',timeout=6000)
    p.locator('#left').tap()
    p.locator('#fire').tap()
    p.set_viewport_size(dict(width=1180,height=760))
    expect(p.locator('#tip')).to_contain_text('黄金大祭',timeout=6000)
    p.keyboard.down('Space')
    p.keyboard.press('ArrowRight')
    p.keyboard.press('KeyE')
    p.wait_for_timeout(680)
    p.keyboard.up('Space')
    expect(p.locator('#continue')).to_be_visible(timeout=31000)
    assert data(p)==saved
    assert not p.locator('#shade').is_visible()
    p.context.close()
    print('complete festival cycle with orientation change, no record or save writes OK',flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    for check in [continuity,file_roundtrip,swing_and_return,builds_and_returns,motion_and_preview,keyboard_and_restore,mouse_and_challenges,endings,awards,mobile,festival_cycle]:
        if len(sys.argv)>2 and check.__name__ not in sys.argv[2:]: continue
        check(browser)
        assert not errors,errors
        assert not remote,remote
    browser.close()
    if len(sys.argv)<=2 or 'close_reopen' in sys.argv[2:]:
        close_reopen(pw)
        assert not errors,errors
        assert not remote,remote
    print('all offline browser checks passed')

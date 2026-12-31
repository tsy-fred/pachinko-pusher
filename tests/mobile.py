"""Exercise real touch contacts, illustrated help, and the two-language fork."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import sys


def inspect(p, selector):
    p.evaluate("""selector=>{
      for (const node of document.querySelectorAll(selector)) {
        if(!node.getClientRects().length) continue;
        const r=node.getBoundingClientRect();
        if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
           node.scrollWidth>node.clientWidth+3||node.scrollHeight>node.clientHeight+3) {
          throw Error([innerWidth,innerHeight,node.id||node.className,node.innerText,
            node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight,JSON.stringify(r)]);
        }
      }
    }""",selector)


def resize(p,w,h):
    p.set_viewport_size(dict(width=w,height=h))
    p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')


def touch(p):
    p.evaluate("""()=>{
      const draw=GoldRenderer.prototype.draw;
      GoldRenderer.prototype.draw=function(s,...rest){window.live=s;return draw.call(this,s,...rest)};
    }""")
    p.tap('#endless')
    cdp=p.context.new_cdp_session(p)

    def point(key,finger,ratio=.5):
        b=p.locator('#'+key).bounding_box()
        return dict(x=b['x']+b['width']*ratio,y=b['y']+b['height']/2,id=finger)

    def send(action,*points):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+action,touchPoints=list(points)))

    for w,h in [(390,844),(390,664),(320,568),(375,560),(360,780),(430,932),(768,1024),(640,360),(844,390)]:
        resize(p,w,h)
        inspect(p,'#supply-tip,#status,#plate,#angle,#tip,#home,#pause-key,#fire,#left,#right,.service,.meter,#aim')
        p.evaluate("""()=>{
          const rect=id=>document.getElementById(id).getBoundingClientRect();
          if(document.querySelector('.portrait')) {
            const order=['hand','fire','plate','aim'];
            order.slice(1).forEach((key,i)=>{
              if(rect(order[i]).bottom>rect(key).top+1) throw Error('overlap '+key);
            });
            if(rect('angle').bottom>rect('aim-handle').top+1) throw Error('thumb covers angle');
          }
          for(const key of ['left','right','blast','aim-handle','fire','home','pause-key','less','more','ask']) {
            // #home is expected to be hidden during ordinary play; any other
            // control in this list disappearing is a layout failure, not a
            // reason to skip its hit test.
            const el=document.getElementById(key);
            if(key==='home'&&el.hidden) continue;
            if(el.hidden||!el.getClientRects().length) throw Error(key+' unexpectedly hidden');
            const r=rect(key),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            if(!target?.closest('#'+(key==='aim-handle'?'aim':key))) throw Error(key+' covered by '+target?.id);
          }
          // The drive key moved into the pause menu; it appears only while
          // the auto assistant is actually running.
          if(!document.getElementById('drive').hidden) {
            const r=rect('drive'),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            if(!target?.closest('#drive')) throw Error('drive covered by '+target?.id);
          }
        }""")
    for w,h in [(390,844),(844,390)]:
        resize(p,w,h)
        # Safari-like reserved space and a dynamic toolbar. Hit-test at the
        # translated viewport origin, not a hardcoded page origin.
        top,right,bottom,left=(47,0,34,0) if h>w else (0,44,21,44)
        p.evaluate("""values=>document.querySelector('#viewport').style.inset=values.map(x=>x+'px').join(' ')""",
                   [top,right,bottom,left])
        p.wait_for_timeout(80)
        cab=p.locator('#cabinet').bounding_box()
        assert cab['x']>=left-.5 and cab['y']>=top-.5
        assert cab['y']+cab['height']<=h-bottom+.5 and cab['x']+cab['width']<=w-right+.5
        count=p.evaluate('live.stats.shots')
        a=point('rail',1,.18)
        send('Start',a)
        send('Move',point('fire',1))
        send('End')
        assert p.evaluate('live.stats.shots')==count
        # Releasing the slider leaves the second finger feeding coins.
        f=point('fire',2)
        send('Start',a)
        send('Start',a,f)
        end=point('rail',1,.9)
        send('Move',end,f)
        p.wait_for_function('live.aim>790')
        send('End',end)
        p.wait_for_function('n=>live.stats.shots>=n+3',arg=count)
        send('End')
        # Reverse release order. No ghost shots or stolen slider.
        send('Start',f)
        send('Start',f,a)
        send('End',f)
        fired=p.evaluate('live.stats.shots')
        send('Move',point('rail',1,.7))
        p.wait_for_function('live.aim>625&&live.aim<690')
        p.wait_for_timeout(300)
        assert p.evaluate('live.stats.shots')==fired
        send('Cancel')
        expect(p.locator('#aim.gripped,#fire.pressed')).to_have_count(0)
        send('Start',a)
        send('Start',a,f)
        p.evaluate("window.dispatchEvent(new Event('blur'))")
        send('End')
        p.evaluate("window.dispatchEvent(new Event('focus'))")
        p.tap('#more')
        fired=p.evaluate('live.stats.shots')
        p.wait_for_timeout(330)
        assert p.evaluate('live.stats.shots')==fired
        expect(p.locator('#aim.gripped,#fire.pressed')).to_have_count(0)
        p.evaluate("document.querySelector('#viewport').style.inset=''")
    p.close()
    print('Thumb clearance, safe insets, dual touch, two release orders, cancel and blur OK',flush=True)


def motion(p,grant):
    p.evaluate("""grant=>{
      Object.defineProperty(window,'DeviceMotionEvent',{configurable:true,value:{
        requestPermission:async()=>grant?'granted':'denied'
      }});
      window.shake=(x,t)=>{
        const e=new Event('devicemotion');
        Object.defineProperties(e,{acceleration:{value:{x,y:0,z:0}},timeStamp:{value:t}});
        window.dispatchEvent(e);
      };
    }""",grant)
    p.tap('#settings')
    key=p.locator('#actions .option').nth(2)
    key.tap()
    if grant: expect(key).to_have_attribute('aria-pressed','true')
    else: expect(p.locator('#copy')).to_contain_text('使用不可')
    p.keyboard.press('Escape')
    p.tap('#endless')
    p.evaluate('shake(0,100);shake(7.8,166);shake(-9,211);shake(0,241)')
    if not grant: p.tap('#left')
    p.tap('#pause-key')
    p.evaluate('shake(0,850);shake(-8.5,923)')
    p.keyboard.press('Escape')
    p.evaluate('shake(-8.5,940)')
    # 保存して戻る moved into the pause menu; the exit key is hidden in play.
    p.tap('#pause-key')
    p.locator('#actions button').last.tap()
    s=p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0]')
    assert s['stats']['bumps']==1 and s['side']==(-1 if grant else 1)
    p.close()


def manual(p):
    p.tap('#help')
    for width,height in [(320,568),(375,560),(390,844),(640,360),(844,390),(768,1024),(1440,900)]:
        resize(p,width,height)
        for i in range(10):
            p.locator('.lessons button').nth(i).tap()
            for _ in range(2):
                p.evaluate("document.querySelector('.lesson img').decode()")
                p.evaluate("""()=>{
                  const img=document.querySelector('.lesson img');
                  if(img.naturalWidth<400||document.querySelectorAll('.lesson .point').length!==6)
                    throw Error('unmarked photograph');
                  if(document.documentElement.lang==='zh-CN'&&/[ぁ-んァ-ヶ]/.test(document.querySelector('#panel').innerText))
                    throw Error('Japanese in the Chinese manual');
                }""")
                inspect(p,'#panel.manual,#copy,.lesson,.lessons,.notes')
                p.evaluate("document.querySelector('#language').click()")
    resize(p,390,844)
    p.locator('.lessons button').filter(has_text='会心').tap()
    button=p.locator('.exercise button')
    session=p.context.new_cdp_session(p)
    for action in ('touchCancel','touchEnd'):
        # Let the previous contact's cancel/layout settle before re-reading
        # the real button centre. Keep the same strict assertions for both.
        p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        b=button.bounding_box()
        finger=dict(x=b['x']+b['width']/2,y=b['y']+b['height']/2,id=1)
        session.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[finger]))
        p.wait_for_function("!!document.querySelector('.exercise .held')",polling='raf')
        # The blue window lasts only 19 frames. Poll on each frame so a
        # backoff interval cannot skip it when other browsers are running.
        if action=='touchEnd': p.wait_for_function("!!document.querySelector('.exercise .held.lit')",polling='raf')
        session.send('Input.dispatchTouchEvent',dict(type=action,touchPoints=[]))
        expect(p.locator('.exercise .held')).to_have_count(0)
    expect(p.locator('.exercise output')).to_contain_text('成功')
    p.locator('.lessons button').filter(has_text='連携').tap()
    for key in p.locator('.exercise button').all(): key.tap()
    expect(p.locator('.exercise output')).to_have_text('機巧連携！')
    p.keyboard.press('Escape')
    p.tap('#endless')
    p.tap('#language')
    # #ask now opens the dimmed reading layer; each open advances the
    # dynamic topic list, and the meter explain keys do the same.
    for topic in ['pressure','stroke','wallet','score','reserve','reels','forge','heat','special','chain','rhythm','pair']:
        p.tap('#ask')
        expect(p.locator('#daruma-help')).to_be_visible()
        expect(p.locator('#daruma-help-text')).to_have_attribute('data-topic',topic)
        # The bubble stays inside the viewport and clears the lit face.
        inspect(p,'#daruma-bubble')
        b=p.locator('#daruma-bubble').bounding_box()
        f=p.locator('#daruma-rings ellipse').first.bounding_box()
        assert b['y']>=f['y']+f['height'] or b['y']+b['height']<=f['y']
        p.keyboard.press('Escape')
        expect(p.locator('#daruma-help')).to_be_hidden()
    for key in ['score','wallet']:
        p.locator('#'+key+' .explain').tap()
        expect(p.locator('#daruma-help-text')).to_have_attribute('data-topic',key)
        p.keyboard.press('Escape')
        expect(p.locator('#daruma-help')).to_be_hidden()
        inspect(p,'#'+key)
    p.tap('#pause-key')
    # Pause menu gained the auto-aim toggle at index 1; 玩法 is third.
    p.locator('#actions button').nth(2).tap()
    p.locator('#actions button').nth(1).tap()
    expect(p.locator('[data-coin]')).to_have_count(p.evaluate('Object.keys(GoldForge.coins).length'))
    for i in range(3): p.locator('.chapters button').nth(i).tap()
    p.keyboard.press('Escape')
    p.locator('#actions button').nth(3).tap()
    expect(p.locator('[data-treasure]')).to_have_count(5)
    p.locator('.chapters button').nth(1).tap()
    expect(p.locator('.combo')).to_have_count(3)
    # Keep the card names (including 運命の輪) on a single line, without
    # squeezing the last group off the screen or into the central arrow.
    for width,height in [(320,568),(390,844),(844,390),(1440,900)]:
        resize(p,width,height)
        for _ in range(2):
            p.evaluate("""()=>{
              const cards=document.querySelectorAll('.combo span > i');
              const ids=GoldFate.chains.flatMap(([first,last])=>first.concat(last));
              if(cards.length!==ids.length) throw Error('incomplete chart');
              for(const card of cards) {
                const range=document.createRange();
                range.selectNodeContents(card.lastChild);
                const r=range.getBoundingClientRect(),box=card.getBoundingClientRect();
                if(range.getClientRects().length!==1||r.left<box.left-1||r.right>box.right+1)
                  throw Error('label split or clipped: '+card.innerText);
              }
              const leaf=document.querySelector('.combo').closest('.leaf');
              if(leaf.scrollWidth>leaf.clientWidth+1) throw Error('chart overflow');
            }""")
            p.tap('#language')
    p.locator('.chapters button').nth(2).tap()
    expect(p.locator('.index > div')).to_have_count(22)
    p.close()
    print('Ten bilingual illustrated lessons, live meter hints, treasures and coin atlas OK',flush=True)


def guardians(p):
    p.tap('#experience')
    p.get_by_role('button',name='門番稽古').tap()
    expect(p.locator('.rival .mask')).to_have_count(6)
    for w,h in [(320,568),(375,560),(390,844),(768,1024),(640,360),(844,390),(1440,900)]:
        resize(p,w,h)
        for lang in ['ja','zh-CN']:
            inspect(p,'#panel.dojo,.rival,.rival>span,.dojo #actions .line')
            assert p.locator('html').get_attribute('lang')==lang
            for i,total in enumerate([176,242,310,376,390,406]):
                expect(p.locator('.rival').nth(i)).to_contain_text(str(total))
            p.tap('#language')
    p.evaluate("""()=>{
      const ctx=document.createElement('canvas').getContext('2d');
      const paint=ctx.drawImage;
      const tiles=[];
      ctx.drawImage=function(img,x,y,...rest){
        const tr=this.getTransform();
        tiles.push({row:y/(img.naturalWidth/7),x:tr.e,y:tr.f});
        paint.call(this,img,x,y,...rest);
      };
      for(let id=0;id<6;id++){
        const m=new GoldMachine.Machine({level:4,seed:3309}),s=m.s;
        GoldJourney.practice(m,6+id);
        const n=GoldJourney.practiceRoom(6+id);
        if(n.floor!==s.run.floor||s.run.room!==n.room||GoldJourney.target(n)!==GoldJourney.target(s.run))
          throw Error('practice mismatch');
        while(GoldForge.canChoose(s.build)) m.choose(s.build.offer[0]);
        if(s.build.cards.length!==6) throw Error('practice upgrades');
        for(const t of [41,110,287])for(const rise of [.714,1.77,2.34])for(const reduced of [true,false]){
          s.run.guard.phase=1+[41,110,287].indexOf(t);
          s.t=t;s.run.guard.last=t===110?t:0;
          const pins=GoldGuardian.pins(s),state=JSON.stringify(s);
          tiles.length=0;
          if(!GoldSculptures.draw(ctx,{rise},s,pins,reduced)) throw Error('undecoded atlas');
          if(JSON.stringify(s)!==state) throw Error('paint modified machine');
          for(const pin of pins){
            const tile=tiles.find(v=>Math.hypot(pin.x-v.x,pin.y*rise-v.y)<.01);
            if(!tile) throw Error('pin missing at '+JSON.stringify(pin));
            if(id===3&&pin.kind&&t===110&&tile.row!==5) throw Error('missing bite');
          }
        }
      }
    }""")
    p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    p.evaluate("""()=>{
      const m=new GoldMachine.Machine({level:4,seed:3309}),s=m.s;
      s.run.floor=15;s.run.done=GoldJourney.need(s.run);
      m.credit(GoldJourney.target(s.run),0,null);
      for(let i=0;i<1000&&s.status==='clearing';i++) m.tick();
      const save=new GoldSave.Save();
      save.use(s);
      if(!save.write()) throw Error('Orochi fork');
    }""")
    p.reload()
    p.tap('#continue')
    expect(p.locator('.road-sign .mask')).to_have_count(2)
    for w,h in [(320,568),(390,844),(640,360),(1440,900)]:
        resize(p,w,h)
        for _ in range(2):
            inspect(p,'#panel.fork,.ticket,.road-sign,.mission,.benefit')
            expect(p.locator('.mission').first).to_contain_text('376')
            p.tap('#language')
    p.locator('.road').first.tap()
    expect(p.locator('#objective')).to_contain_text('0/3')
    expect(p.locator('#progress')).to_contain_text('/376')
    p.close()
    print('Six modeled guardians, exact joint positions, both languages and floor 16 entry OK',flush=True)


def fork(p):
    # A real cleared guardian with three occupied charm slots, two card draws
    # and multiple field drops yields the tallest pair of tickets.
    p.evaluate("""()=>{
      const m=new GoldMachine.Machine({level:4,seed:3309}),s=m.s;
      GoldJourney.practice(m,9);
      s.run.charms=['moon','claw','wing'];s.run.gifts=[5,1,1,1];
      s.fate.pool=GoldFate.cards.map((_,i)=>i);
      s.run.done=GoldJourney.need(s.run);
      m.credit(GoldJourney.target(s.run),0,null);
      for(let i=0;i<1000&&s.status!=='route';i++)m.tick();
      const save=new GoldSave.Save();
      save.use(s);
      if(s.status!=='route'||!save.write()) throw Error('fork setup');
    }""")
    p.reload()
    p.tap('#continue')
    expect(p.locator('#panel.fork .warning')).to_be_visible()
    expect(p.locator('.mission')).to_have_count(2)
    expect(p.locator('.benefit')).to_have_count(2)
    for w,h in [(320,568),(375,560),(390,844),(640,360),(844,390),(1366,768)]:
        resize(p,w,h)
        for _ in range(2):
            inspect(p,'#panel.fork,#actions .road,.ticket,.road-sign,.benefit,.mission,.depart')
            p.evaluate("""()=>{
              for(const key of ['.mission','.benefit','.depart']) {
                const [a,b]=[...document.querySelectorAll(key)].map(e=>e.getBoundingClientRect());
                if(Math.abs(a.y-b.y)>1) throw Error('unaligned '+key);
              }
            }""")
            p.tap('#language')
    before=p.evaluate('localStorage.getItem(GoldSave.KEY)')
    p.tap('.road-info')
    p.keyboard.press('Escape')
    p.tap('.map-key')
    p.locator('[data-step="0"][data-exit="1"]').tap()
    p.keyboard.press('Escape')
    assert p.evaluate('localStorage.getItem(GoldSave.KEY)')==before
    p.locator('.road').last.tap()
    s=p.evaluate('JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[4]')
    assert s['run']['floor']==17 and len(s['run']['charms'])==3 and 'moon' not in s['run']['charms']
    print('Post-guardian tickets, no reroll on details/map, and charm replacement OK',flush=True)
    p.close()


def verify(browser,url):
    errors=[]
    def open_game():
        p=browser.new_page(viewport=dict(width=390,height=844),offline=True,is_mobile=True,has_touch=True)
        p.set_default_timeout(6000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append(r.url) if r.url.startswith(('http:','https:')) else None)
        p.add_init_script('Date.now=()=>3309')
        p.goto(url)
        p.locator('#endless').wait_for()
        return p
    touch(open_game())
    for grant in (True,False): motion(open_game(),grant)
    print('Synthetic motion permission, rebound, pause and button fallback OK',flush=True)
    guardians(open_game())
    fork(open_game())
    manual(open_game())
    assert not errors,errors


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        verify(browser,Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri())
        browser.close()

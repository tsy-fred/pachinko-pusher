"""Offline visual checks. Optional output directory records a deterministic 60 Hz replay."""
from risk import opened,journey_finish,hook,active_slot,errors,OUT,shot
from playwright.sync_api import sync_playwright,expect
import subprocess

def choice(p):
    journey_finish(p)
    p.click('#continue')
    clock=p.locator('#finish-clock')
    expect(clock).to_have_text('10 秒後に道選び')
    p.wait_for_timeout(2150)
    p.evaluate("dispatchEvent(new Event('blur'))")
    left=active_slot(p)['choiceMs']
    assert 6500<left<=8000,left
    p.wait_for_timeout(1200)
    expect(clock).to_have_text('8 秒後に道選び')
    p.evaluate("dispatchEvent(new Event('focus'))")
    p.reload()
    hook(p)
    p.click('#continue')
    expect(clock).to_have_text('8 秒後に道選び')
    p.click('#language')
    expect(p.locator('#finish-reward')).to_have_text('加时赛 12 秒　再收集 60 枚，奖励 ＋60 枚')
    assert p.evaluate("GoldLanguage.text('延長戦 12 秒　あと 137 枚で ＋240 枚')")=='加时赛 12 秒　再收集 137 枚，奖励 ＋240 枚'
    shot(p,'choice-resumed.png')
    p.click('#finish-extend')
    saved=active_slot(p)
    assert 'choiceMs' not in saved and saved['overtime']['until']-saved['t']==720

def eyes(p,tag,zh):
    if zh:p.click('#language')
    shot(p,'home-'+tag+'.png')
    p.click('#settings')
    shot(p,'settings-'+tag+'.png')
    p.keyboard.press('Escape')
    p.evaluate("""()=>{
      const draw=GoldRenderer.prototype.draw;
      GoldRenderer.prototype.draw=function(...args){window.view=this;return draw.apply(this,args)};
    }""")
    p.click('#endless')
    for event,topic,eye in [('charged','pressure','左'),('award','stroke','右')]:
        p.evaluate('''event=>{
          view.barker.event(live.s,event,event==='award'?'grand':null);
          view.draw(live.s,live.s.t/60,0);
        }''',event)
        expect(p.locator('#talk')).to_have_attribute('data-topic',topic)
        expect(p.locator('#talk')).to_contain_text(eye+('眼' if zh else '目'))
        assert p.locator('#talk').evaluate('''el=>{
          const r=el.getBoundingClientRect(),scene=document.getElementById('scene').getBoundingClientRect();
          const scale=scene.width/view.view.w*(view.view.mobile?1000/1536:1);
          const right=scene.x+scene.width/2+(855-768+45)*scale;
          const bottom=scene.y+(106+45)*scale;
          return r.height>=22&&r.left>=0&&r.right<=innerWidth&&
            (r.left>=right||r.top>=bottom);
        }''')
        shot(p,'auto-'+topic+'-'+tag+'.png')
    p.click('#ask')
    for i,key in enumerate(['pressure','stroke']):
        label=p.locator('#daruma-help-text')
        expect(label).to_have_attribute('data-topic',key)
        expect(label).to_contain_text('左右'[i]+('眼' if zh else '目'))
        assert p.evaluate("""i=>{
          const [face,eye]=document.querySelectorAll('#daruma-rings ellipse');
          const curtain=document.getElementById('daruma-curtain');
          const x=eye.cx.baseVal.value,y=eye.cy.baseVal.value,cx=face.cx.baseVal.value;
          return (i?x>cx:x<cx)&&!curtain.isPointInFill(new DOMPoint(x,y))&&
            curtain.isPointInFill(new DOMPoint(2*cx-x,y))&&
            getComputedStyle(document.getElementById('spectacle')).visibility==='hidden';
        }""",i)
        expect(p.locator('#talk')).to_be_hidden()
        shot(p,key+'-'+tag+'.png')
        if not i:p.locator('#daruma-rings ellipse').first.click(force=True)
    p.keyboard.press('Escape')
    expect(p.locator('#ask')).to_be_focused()
    assert p.locator('#ask').evaluate("e=>e.matches(':focus-visible')&&getComputedStyle(e).outlineStyle==='solid'")
    expect(p.locator('#talk')).to_be_hidden()
    shot(p,'help-closed-'+tag+'.png')

def flight(p,tag):
    # Freeze the application clock. Drive the real machine and renderer one tick per frame.
    p.evaluate("""()=>{
      const tick=GoldMachine.Machine.prototype.tick;
      window.advance=()=>{tick.call(live);view.draw(live.s,live.s.t/60,1/60)};
      live.tick=()=>{};
      const s=live.s;
      s.motion=24;s.bed=[];s.drops=[];view.show.reset();
      for(const x of [40,132,236,316,422,482,560,644,728,828,920]){
        const b=live.coin('gold',x);b.z=GoldBoard.END-.1;b.vz=30;s.bed.push(b);
      }
      window.start=s.t;
    }""")
    frames=[]
    for i in range(43):
        p.evaluate('advance()')
        if i==1:assert p.evaluate('live.s.drops.length')==11
        if i==25:assert p.evaluate('view.show.flybys.length')==11
        if i in (0,15,24,33):shot(p,f'flight-{tag}-{i}.png')
        if OUT:frames.append(p.screenshot(type='jpeg',quality=94))
    assert p.evaluate("""()=>!view.show.flybys.length&&live.s.t-start===43&&
        getComputedStyle(document.getElementById('spectacle')).pointerEvents==='none'""")
    if frames:
        subprocess.run(['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','60','-i','-',
            '-filter_complex','[0:v]split[a][b];[b]setpts=4*PTS[slow];[a][slow]concat=n=2:v=1:a=0[out]',
            '-map','[out]','-r','60','-pix_fmt','yuv420p','-c:v','libx264','-crf','16',str(OUT/f'flight-{tag}.mp4')],
            input=b''.join(frames),check=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=opened(browser)
    choice(p)
    p.context.close()
    for tag,w,h,zh in [('desktop',1280,800,False),('phone',390,844,True),('landscape',844,390,True)]:
        p=opened(browser,tag!='desktop')
        p.set_viewport_size(dict(width=w,height=h))
        eyes(p,tag,zh)
        p.wait_for_function('window.live')
        flight(p,tag)
        p.context.close()
        print(tag,'OK',flush=True)
    assert not errors,errors
    browser.close()

"""Exercise the same embedded Sound files and Web Audio paths as file:// play."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

URL=(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'index.html').as_uri()
with sync_playwright() as pw:
    errors=[]
    browser=pw.chromium.launch()
    p=browser.new_page(offline=True)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(10000)
    p.goto(URL)
    p.locator('#endless').wait_for()
    p.evaluate("""()=>{
      const prev=GoldAudio.prototype.update;
      window.modes=[];
      GoldAudio.prototype.update=function(...args){
        prev.apply(this,args);
        if(!this.ctx) return;
        if(!window.rack){
          window.rack=this;
          window.meter=this.ctx.createAnalyser();
          meter.fftSize=4096;
          this.out.connect(meter);
          window.energy=()=>{
            const a=new Float32Array(meter.fftSize);
            meter.getFloatTimeDomainData(a);
            return Math.max(...a.map(Math.abs));
          };
        }
        if(this.alive&&modes.at(-1)!==this.mode)modes.push(this.mode);
      };
    }""")
    p.locator('#endless').click()
    p.wait_for_function("()=>window.rack?.score&&energy()>.007")
    # Compare an offline render spanning both seams to the recorded audio.
    report=p.evaluate("""async()=>{
      const result={};
      window.clocks=rack.score.tracks;
      for(const [id,{source}] of Object.entries(clocks)){
        const buf=source.buffer,sr=buf.sampleRate,L=source.loopEnd-source.loopStart;
        const period=Math.round(sr*L);
        const ctx=new OfflineAudioContext(2,period+sr*2,sr);
        const clone=ctx.createBufferSource();
        clone.buffer=buf;clone.loopStart=source.loopStart;clone.loopEnd=source.loopEnd;clone.loop=true;
        clone.connect(ctx.destination);clone.start(0,source.loopStart);
        const a=(await ctx.startRendering()).getChannelData(0);
        let peak=0,low=1,rms=0,error=0;
        for(let i=0;i<a.length;i++){
          if(!Number.isFinite(a[i])) throw Error('invalid sample');
          peak=Math.max(peak,Math.abs(a[i]));
          rms+=a[i]**2;
          if(i>=period) error+=(a[i]-a[i-period])**2;
        }
        const n=Math.round(sr*.5);
        for(let i=0;i+n<a.length;i+=n){
          let e=0;for(let j=i;j<i+n;j++) e+=a[j]**2;
          low=Math.min(low,Math.sqrt(e/n));
        }
        result[id]=[L,peak,Math.sqrt(rms/a.length),low,Math.sqrt(error/(a.length-period))];
      }
      result.cues=[];
      const buf=rack.effects, sr=buf.sampleRate, data=buf.getChannelData(0);
      for(let i=0;i<8;i++) {
        let peak=0;
        for(let j=2*i*sr;j<(2*i+1.5)*sr;j++) peak=Math.max(peak,Math.abs(data[j]));
        result.cues.push(peak);
      }
      return result;
    }""")
    print('seconds, peak, rms, lowest half-second, loop difference',report,flush=True)
    for id,bars in [('tsukiyo',24),('matsuri',24)]:
        length,peak,rms,low,difference=report[id]
        assert abs(length-bars*240/160)<.0001 and .02<peak<1 and rms>.02 and low>.005 and difference<.01
    assert min(report['cues'])>.05
    # A new run has an empty hand. Buy a card first so Escape returns from
    # its preview, instead of opening the pause panel on an empty slot.
    p.click('#shop')
    p.locator('#actions button').first.click()
    p.wait_for_selector('#fan .tarot:enabled')
    for key,panel in [('1','reading-panel'),('h','archive'),('c','draft')]:
        p.keyboard.press(key)
        p.wait_for_selector('#panel.'+panel)
        p.wait_for_timeout(350)
        assert p.evaluate('rack.alive && rack.buses.music.gain.value>.99 && clocks===rack.score.tracks'),panel
        p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    p.wait_for_function('rack.buses.music.gain.value<.001')
    p.keyboard.press('Escape')
    p.wait_for_function('rack.buses.music.gain.value>.99')
    p.keyboard.down('Space')
    p.wait_for_timeout(1600)
    p.keyboard.up('Space')
    p.keyboard.press('KeyM')
    p.keyboard.press('KeyG')
    p.wait_for_timeout(2800)
    assert p.evaluate('modes[0]')=='tsukiyo'
    p.wait_for_function("modes.includes('matsuri')")
    p.keyboard.press('KeyM')
    p.evaluate('modes.length=0')
    p.locator('#nose').click()
    p.wait_for_function("()=>modes.at(-1)==='matsuri'&&clocks.matsuri.fade.gain.value>.68")
    p.wait_for_timeout(420)
    assert p.evaluate("energy()>.006&&clocks.tsukiyo.fade.gain.value<.001")
    p.keyboard.press('KeyM')
    def settings(*switches):
        p.locator('#settings').click()
        for name in (*switches,'戻る'):
            p.locator('#actions').get_by_text(name,exact=True).click()
        p.locator('#continue').click()
        p.keyboard.press('Space')
        p.wait_for_timeout(580)
    settings('音楽　入','効果音　入')
    assert p.evaluate('energy()')<.0001
    p.keyboard.press('KeyM')
    settings('効果音　切')
    p.evaluate("rack.sfx('topple')")
    p.wait_for_function('energy()>.002')
    p.keyboard.press('KeyM')
    settings('音楽　切','効果音　入')
    p.wait_for_function("energy()>.01&&modes.at(-1)==='tsukiyo'")
    assert p.evaluate("clocks===rack.score.tracks && !rack.error")
    mute=p.locator('#mute')
    mute.click()
    p.wait_for_function('energy()<.0001')
    assert p.evaluate('rack.options.music && !rack.options.sound && rack.options.muted')
    mute.click()
    p.wait_for_function('energy()>.007')
    assert p.evaluate('rack.options.music && !rack.options.sound && clocks===rack.score.tracks')
    mute.click()
    modes=p.evaluate('modes')
    p.reload()
    assert mute.get_attribute('aria-pressed')=='true'
    p.locator('#continue').click()
    p.keyboard.press('Space')
    mute.click()
    assert mute.get_attribute('aria-pressed')=='false'
    assert not errors,errors
    print('unchanged clock through cards, play, exhibition, fever, pause and master mute OK',modes)
    browser.close()

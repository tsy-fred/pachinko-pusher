// macOS smoke test using the system WebKit engine and a disposable data store.
// From the project root: xcrun swift tests/webkit.swift [index.html]
import AppKit
import WebKit

let entry = CommandLine.arguments.dropFirst().first ?? "index.html"
let url = URL(fileURLWithPath: entry).standardizedFileURL
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
config.userContentController.addUserScript(WKUserScript(source: """
window.gameErrors=[];
addEventListener('error',e=>gameErrors.push(e.message||'resource'));
addEventListener('unhandledrejection',e=>gameErrors.push(String(e.reason)));
""", injectionTime: .atDocumentStart, forMainFrameOnly: true))
let view = WKWebView(frame: NSRect(x: 0,y: 0,width: 1366,height: 840), configuration: config)
view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
func stop(_ message: String) -> Never {
    print("WebKit failure",message)
    exit(1)
}

func evalJS(_ expression: String) -> String {
    var result: String?
    view.evaluateJavaScript(expression) { value, error in
        if let error {
            stop(String(describing: error))
        }
        result = value.map { String(describing: $0) } ?? ""
    }
    let limit = Date().addingTimeInterval(6)
    while result == nil && Date() < limit {
        RunLoop.main.run(until: Date().addingTimeInterval(0.015))
    }
    guard let value = result else { stop("timeout") }
    return value
}
func ready() {
    let deadline = Date().addingTimeInterval(15)
    while Date() < deadline {
        RunLoop.main.run(until: Date().addingTimeInterval(0.08))
        if !view.isLoading && evalJS("document.getElementById('cabinet')?.hidden===false ? 'ready' : 'wait'") == "ready" {return}
    }
    stop(evalJS("JSON.stringify([document.readyState,window.gameErrors])"))
}
ready()
let record = evalJS("""
(()=>{
  const el=id=>document.getElementById(id);
  const click=id=>el(id).click();
  const check=(b,msg)=>{if(!b)throw Error(msg)};
  const key=code=>document.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
  const data=()=>JSON.parse(localStorage.getItem(GoldSave.KEY));
  click('help');
  check(document.querySelectorAll('.lessons button').length===10,'illustrated help');
  document.querySelectorAll('.lessons button')[4].click();
  click('language');
  check(document.documentElement.lang==='zh-CN','language');
  check(document.querySelector('.lesson img').dataset.frame==='dial','gauges');
  click('language');key('Escape');
  click('endless');
  const art=getComputedStyle(document.querySelector('#deck .picture'));
  check(art.backgroundImage.startsWith('url(')&&art.backgroundSize==='500% 500%','tarot painting');
  key('KeyC');
  check(document.querySelectorAll('.part').length===3,'draft');
  key('Digit2');key('Space');key('KeyM');
  const slot=data().slots[0];
  check(slot.stats.shots===1&&slot.build.cards.length===1,'endless');
  check(!el('continue').hidden,'resume missing');
  click('campaign');el('actions').children[2].click();click('fire');click('home');
  check(data().slots[2].stats.shots===1&&data().slots[0].bank===GoldMachine.INITIAL-1,'independent slots');
  const raw=localStorage.getItem(GoldSave.KEY);
  click('experience');el('actions').children[2].click();
  check(document.querySelectorAll('.rival .mask').length===6,'guardian portraits');
  const m=new GoldMachine.Machine({level:4,seed:3309});
  GoldJourney.practice(m,9);
  const ctx=document.createElement('canvas').getContext('2d');
  check(GoldSculptures.draw(ctx,{rise:1.77},m.s,GoldGuardian.pins(m.s),false),'guardian artwork');
  check(GoldSculptures.turret(ctx,0,44,3,true)&&GoldSculptures.wheel(ctx),'moving fittings');
  el('actions').children[3].click();
  check(el('progress').innerText.includes('/376')&&el('objective').innerText.includes('/3'),'Orochi goal');
  key('KeyM');
  key('KeyG');check(el('drive').getAttribute('aria-pressed')==='true','auto');
  key('KeyM');click('nose');key('KeyM');
  check(localStorage.getItem(GoldSave.KEY)===raw,'trial changed storage');
  check(!gameErrors.length,'engine error');
  return JSON.stringify(data().slots[0]);
})()
""")
view.reload()
ready()
let restored = evalJS("""
(()=>{
  const el=id=>document.getElementById(id);
  el('endless').click();
  el('actions').children[0].click();
  if(el('game').hidden||el('drive').getAttribute('aria-pressed')!=='false') throw Error('resume');
  if(gameErrors.length)throw Error(gameErrors.join(', '));
  return JSON.stringify(JSON.parse(localStorage.getItem(GoldSave.KEY)).slots[0]);
})()
""")
if restored != record { stop("slot changed after reload") }
print("WebKit file URL, cards, guardians, moving fittings, independent slots, both exhibits and exact restore OK",entry)

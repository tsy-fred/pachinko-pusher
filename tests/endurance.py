"""Wall-clock play, without fast-forward or privileged game hooks.
The default requires a single run. --series also exercises natural ends and
restarts, counting only the active time observed in each completed game.
"""
from math import sin
import sys
from pathlib import Path
from time import monotonic
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parents[1] / "index.html").as_uri()
KEY = "ougon-kikan:2"

def main():
    build='--manual' not in sys.argv
    series='--series' in sys.argv
    prior_seconds=prior_best=rounds=0
    full_build=False
    order=['機巧','機巧','機巧','雷火','雷火','雷火']
    chosen=0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        p = browser.new_page(offline=True, viewport={"width": 1280, "height": 800})
        errors = set()
        p.on("pageerror", lambda e: errors.add(str(e)))
        p.set_default_timeout(7000)
        p.goto(URL)
        if build:
            p.click('#settings')
            p.get_by_text('補助　自動照準のみ',exact=True).click()
            p.get_by_text('戻る',exact=True).click()
        p.locator("#endless").click()
        field = p.locator("#playfield").bounding_box()
        p.evaluate("""() => {
          let last = performance.now();
          window.timing = {count: 0, slow: 0, max: 0};
          requestAnimationFrame(function sample(now) {
            const dt = now - last;
            timing.count++; timing.max = Math.max(timing.max,dt);
            if (dt > 50) timing.slow++;
            last = now; requestAnimationFrame(sample);
          });
        }""")
        started = monotonic()
        minute, i, sim = 0, 0, 0
        while sim < 600 and monotonic() - started < 760:
            if build and chosen < len(order) and p.locator('#craft-meter').text_content()=='選択可':
                p.keyboard.press('KeyC')
                p.locator('#actions .part').filter(has_text=order[chosen]).first.click()
                chosen+=1
                print('craft',chosen,order[chosen-1],'at',round(sim),'seconds',flush=True)
                if chosen==3:
                    p.keyboard.press('KeyR')
            if build and chosen>=3:
                assert p.locator('#drive').get_attribute('aria-pressed')=='true'
                if p.locator('#blast').is_enabled() and chosen<6:
                    p.keyboard.press('KeyB')
                p.wait_for_timeout(720)
            else:
                x = field["x"] + field["width"] * (.5 + .39 * sin(i * .168))
                if build:
                    x=field['x']+field['width']*[.25,.75,.5,.5,.16,.84][i%6]
                y = field["y"] + field["height"] * .36
                p.mouse.move(x, y)
                if i % 10 == 0:
                    p.mouse.down()
                    p.wait_for_timeout(680)
                    p.mouse.up()
                else:
                    p.mouse.click(x, y)
                if i % 14 == 5:
                    p.keyboard.press("KeyE" if i % 28 < 14 else "KeyQ")
                if not build and i % 30 == 8:
                    p.mouse.wheel(0, -48 if i % 60 < 30 else 48)
                p.wait_for_timeout(484 if build else 970)
            assert not errors, errors
            record = p.evaluate("""key=>{
              const data=JSON.parse(localStorage.getItem(key)),s=data.slots[0];
              return s?[s.t/60,s.stats.shots,s.earned,s.bank,s.stats.spins,s.stats.bumps,data.best,s.build.blasts]:null;
            }""", KEY)
            if series and record is None:
                expect_result=p.locator('#copy .result')
                expect_result.wait_for()
                assert '残金 0 枚' in p.locator('#copy').inner_text()
                total=int(expect_result.inner_text().split()[0])
                prior_best=max(prior_best,total)
                assert p.evaluate('k=>JSON.parse(localStorage.getItem(k)).best',KEY)==prior_best
                prior_seconds=sim
                rounds+=1
                print('natural end',rounds,'earned',total,'after',round(sim),'cumulative seconds',flush=True)
                p.get_by_role('button',name='再挑戦',exact=True).click()
                assert p.locator('#drive').get_attribute('aria-pressed')=='false'
                chosen=i=0
                continue
            assert record, "natural end before 10 min, inspect the game result"
            assert p.locator("#shade").is_hidden()
            sim, shots, earned, bank, spins, bumps, best, blasts = record
            sim+=prior_seconds
            assert bank == 48 + earned - shots and best == max(prior_best,earned)
            full_build=full_build or (chosen==6 and spins>=6 and blasts>=1)
            if sim // 60 > minute:
                minute = int(sim // 60)
                print("minute", minute, "shots", shots, "earned", earned, "balance", bank,
                      "spins", spins, "bumps", bumps, "blasts", blasts, flush=True)
            i += 1
        assert sim >= 600
        print("runtime", round(monotonic()-started, 2), "frame intervals", p.evaluate("timing"), flush=True)
        if series:
            print('active sessions',rounds+1,'total play time',round(sim,1),flush=True)
        if build:
            assert full_build
        p.keyboard.press("KeyM")
        prev=p.evaluate("k=>localStorage.getItem(k)",KEY)
        p.reload()
        p.locator("#continue").click()
        p.wait_for_timeout(900)
        assert p.locator('#drive').get_attribute('aria-pressed')=='false'
        assert prev==p.evaluate("k=>localStorage.getItem(k)",KEY)
        print("reopened identical after 10 min, automatic drive off", flush=True)
        browser.close()

if __name__ == "__main__":
    main()

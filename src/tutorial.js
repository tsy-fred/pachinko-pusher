// A disposable practice machine. Only events from real inputs advance a lesson.
(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  const key='ougon-kikan:lesson';
  function offered() {
    try { return !localStorage.getItem(key); } catch { return true; }
  }
  function dismiss(){
    $('experience').classList.remove('first-visit');
    try { localStorage.setItem(key,'seen'); } catch {}
  }
  const targets={moon:240,sun:720,luck:480};
  const titles=['一枚目','会心打','札の連携','福の抽選'];
  const steps={
    aim:[0,'左へつまみを動かそう','aim'],
    shoot:[0,'投入を一度押そう。長押しで連射。','fire'],
    collect:[0,'手前の金の矢印から落ちた分が収入じゃ。'],
    strike:[1,'左打を長押し。青く光ったら離そう。','left'],
    tower:[2,'鈴で札を入手。まず「塔」を使おう。','cards'],
    power:[2,'六秒以内に「力」で塔を崩そう！','cards'],
    moon:[3,'左の青帯から「月」を狙って投入。','fire'],
    sun:[3,'右の金帯から「日」を狙って投入。','fire'],
    luck:[3,'開門！ 新しい一枚を中央の「福」へ。','fire'],
    spin:[3,'福に命中！ 絵柄が揃うか見届けよう。']
  };
  function create(m,audio){
    const s=m.s,b=s.build,f=s.fate,game=$('game'),ring=$('lesson-ring');
    let step,at,miss=false,lit=false,linked=false,readyAt=0,paid=false,held=false;
    let subtitle='';
    function say(from,to,line){
      subtitle=line;
      audio.speak(from,to);
    }
    function enter(next){
      step=game.dataset.lesson=next;
      at=s.t;miss=false;lit=false;
      game.dataset.focus=steps[next][2]||'';
      if(next==='aim') say(0,4,'ほっほっほ！ よう来たのう！');
      if(next==='shoot') say(4,8.3,'さあ、ここを狙って……それっ！');
      if(next==='strike') {
        m.aim(240,0);
        say(8.55,14.4,'ぐーっと押さえて、青く光ったら…');
      }
      if(next==='tower'){
        f.hand=[]; f.held=0;
        GoldFate.acquire(f,16);GoldFate.acquire(f,8);
        say(16.9,20.6,'まずは塔のカードじゃ。');
      }
      if(next==='power') say(20.85,25.35,'お次は力のカードで、どーん！');
      if(next==='moon'){
        b.marks=b.first=b.open=b.cooldown=b.lastSeal=0;
        f.hand=[];
        m.aim(480,0);
        say(25.7,29.7,'お月さまと、お日さまじゃ。');
      }
      if(next==='luck') say(30,35.8,'もう一枚！ 真ん中の福を狙え！');
    }
    function event(type,value){
      if(step==='collect'&&type==='pay') paid=true;
      if(step==='strike'&&type==='target'&&value.kind==='strike'&&held) enter('tower');
      if(type==='link'&&step==='power') linked=true;
      if(type==='arcana'){
        if(step==='tower'&&value===16) enter('power');
        else if(step==='power'&&value===8&&linked) enter('moon');
      }
      if(type==='target'){
        if(step==='moon'&&value.kind==='moon') enter('sun');
        else if(step==='sun'&&value.kind==='sun') enter('luck');
        else if(step==='luck'&&value.kind==='spin') enter('spin');
      }
      if(step==='spin'&&type==='award') readyAt=s.t+90;
    }
    function tick(){
      // Let the player read at their own pace. A missed combo gets a fresh hand.
      if(step==='aim'&&s.aim<=360) enter('shoot');
      if(step==='collect'){
        if(s.t-at>=65&&!paid&&(s.t-at-65)%60===0){
          const lip=s.bed.filter(c=>!c.item&&c.kind==='gold'&&c.x>70&&c.x<880).sort((a,b)=>b.z-a.z)[0];
          if(lip){lip.vz+=450;s.motion=40;}
        }
        if(paid&&s.t-at>125) enter('strike');
      }
      if(step==='power'&&s.t>=f.until){
        // Remove the practice tower from the missed attempt before re-dealing.
        s.bed=s.bed.filter(c=>!(c.item==='tower'&&c.born>=at-1));
        enter('tower');miss=true;
      }
      if(step==='luck'&&b.open) b.open=s.t+480;
      if(step==='spin'&&readyAt&&s.t>=readyAt) return true;
      return false;
    }
    function fire(){
      if(s.t<s.nextShot) return;
      if(step==='shoot'){
        if(s.aim<=360&&m.fire()) enter('collect');
        return;
      }
      const x=targets[step];
      if(!x) return;
      if(Math.abs(s.aim-x)>95){miss=true;return;}
      // Gentle snap on the last quarter of the board, still using the normal
      // muzzle, travel, lane check, peg collisions and newly-paid coin rule.
      m.aim(x,0);
      if(m.fire()) s.bank=Math.max(10,s.bank);
    }
    function paint(v,winding){
      const [i,base]=steps[step];
      const x=targets[step];
      const blue=step==='strike'&&GoldMachine.strikeSide(s)===1;
      let hint=base;
      if(step==='aim'&&!v.mobile&&!v.compact) hint='マウスか A キーで左を狙おう。';
      if(step==='shoot'&&!v.mobile&&!v.compact) hint='クリックか空白キーで一枚投入。';
      if(step==='shoot'&&s.aim>360) hint='左を狙って一枚投入しよう。';
      if(step==='strike'){
        if(blue&&winding){
          hint='今じゃ！ 左打を離せ！';
          if(!lit){say(14.45,16.65,'今じゃ！ はなせ！');lit=true;}
        }else if(miss&&!winding) hint='もう一度！ 左打を押し続けて青で離そう。';
      }
      if(step==='tower'&&miss) hint='時間切れ。もう一度「塔」から！';
      if(step==='power') hint='「力」で連携！ 残り '+Math.ceil((f.until-s.t)/60)+' 秒';
      if(x&&miss&&Math.abs(s.aim-x)>95) hint='光る輪の真上に合わせてから投入しよう。';
      if(x&&Math.abs(s.aim-x)<=95) hint=step==='luck'?'中央にもう一枚！ 福で抽選じゃ。':'狙いはそこじゃ！ 投入を押そう。';
      GoldLanguage.write($('lesson-title'),(i+1)+' / 4　'+(audio.voice?subtitle:titles[i]));
      GoldLanguage.write($('lesson-tip'),hint);
      ring.hidden=!x;
      if(x){
        ring.style.left=v.x+v.u*x+'px';
        ring.style.top=v.y+v.u*v.rise*(step==='luck'?236:146)+'px';
      }
    }
    function bump(ms){
      held=ms>=200;
      m.bump(1,ms);
      held=false;
      s.heat=[];s.locked=0;
      if(step==='strike'){miss=true;lit=false;}
    }
    function stop(){
      audio.stopVoice();
      $('coach').hidden=ring.hidden=true;
      delete game.dataset.lesson;delete game.dataset.focus;
    }
    $('coach').hidden=false;
    enter('aim');
    return {event,tick,paint,fire,stop,bump,
      get striking(){return step==='strike';},
      get fixed(){return ['strike','tower','power','collect','spin'].includes(step);},
      get card(){return step==='tower'?16:step==='power'?8:null;}
    };
  }
  root.GoldTutorial={create,offered,dismiss};
})(globalThis);

(function(){
  'use strict';
  const { Machine, STEP, FEVER, ROLL, INITIAL, SHOT_INTERVAL } = GoldMachine;
  const { W, levels, clamp } = GoldBoard;
  const $ = id=>document.getElementById(id);
  const save = new GoldSave.Save(), {data} = save;
  const config = data.settings;
  const F=GoldForge, J=GoldJourney, A=GoldFate, O=GoldOvertime;
  const paintHand=GoldHand.mount(readCard,quickCard,()=>{ visibleFrame=true; });
  let lesson=null;
  let automatic=false, resumeShot=false;
  const audio = new GoldAudio(config);
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set(), pointers = new Map();
  const art=new Image(), festival=new Image();
  let machine, display, menu, pendingSave, lastSave=0, clock=0, delta=0, prev=0;
  let idle=true, demo=false, frozen=false, suspended=false, aimSource='', flash=0;
  let motionState='', visibleFrame=true;
  let sweep=null, boundsFor, bounds={};
  const charging=new Map(),feeds=new Map();
  const shake=GoldMotion.create();
  // A burst ends at input release. Flush any shots since the last checkpoint,
  // while leaving isolated taps on the normal coalescing interval.
  function endFeed(id){
    const start=feeds.get(id);
    feeds.delete(id);
    if(start!==undefined&&!demo&&!idle&&pendingSave&&machine.s.stats.shots>start+1&&!menu) persist();
  }
  let slowUntil=0,slowReady=0,towerUntil=0,urgentSave=false,finishAt=null;
  let finishOffer=null,finishDecided=null,finishSkip=false;
  let reading=null,readingTopic='',readingReturn=null,readingPointers=new Map(),readingClick=null,readingGrace=null;
  function slap(id,side){
    if(lesson&&(!lesson.striking||side!==1||charging.size)) return;
    if(!machine.s.locked) {
      charging.set(id,{side,start:performance.now()});
      display.barker.coachStrike(machine.s,side);
      visibleFrame=true;
    }
  }
  function lift(id,commit){
    const held=charging.get(id);
    if(commit&&isLive()&&held) {
      const ms=performance.now()-held.start;
      if(lesson) lesson.bump(ms);
      else machine.bump(held.side,ms);
    }
    if(held) visibleFrame=true;
    charging.delete(id);
  }
  const isLive=()=> !idle && !menu && !reading && !suspended && finishAt===null && machine.s.status!=='clearing';
  // Slow the machine while choosing. Keep the current shot input and
  // still sound like one uninterrupted phrase. Esc and background tabs mute.
  const playMusic=()=>!idle&&!suspended&&!frozen&&(!menu||
    ['reading-panel','routes','draft','workshop'].includes(menu.styleName)||
    (menu.styleName==='archive'&&menu.back===resume));
  const timeText=t=>Math.floor(t/3600)+'分'+String(Math.floor(t/60)%60).padStart(2,'0')+'秒';
  const write=GoldLanguage.write;
  const rengekiPips=$('rengeki').querySelectorAll('.rengeki-pips i');
  const onScreen=el=>!el.disabled && !!el.getClientRects().length;
  const firstButton=()=>menu?$('actions').querySelector('button:enabled'):
    $('experience').classList.contains('first-visit')?$('experience'):$(save.latest?'continue':'endless');
  const buttons=()=>Array.from((menu?$('panel'):$('attract')).querySelectorAll('button')).filter(onScreen);
  const monitor=GoldMonitor.create();
  function persist() {
    if (demo) return;
    const at=performance.now();
    $('disk').hidden=save.write(machine?.s);
    monitor.save(performance.now()-at);
    lastSave=machine?.s.t||0;
    pendingSave=urgentSave=false;
  }
  function bestKey(s) { return s.run?'floor:'+s.run.floor:s.level?'stage:'+s.level:null; }
  function bestFor(s) {
    if(s.run) return data.bests?.['floor:'+s.run.floor]||0;
    if(s.level) return data.bests?.['stage:'+s.level]||0;
    return data.best||0;
  }
  function noteBest(s) {
    if(demo||!s) return;
    if(s.run) {
      const key='floor:'+s.run.floor,value=J.score(s),best=data.bests??={};
      if(value>(best[key]||0)) best[key]=value;
    } else if(s.level) {
      const key='stage:'+s.level,best=data.bests??={};
      if(s.earned>(best[key]||0)) best[key]=s.earned;
    } else data.best=Math.max(data.best||0,s.earned);
  }
  function event(type,payload) {
    // Settlement still runs the exact machine. Do not play the whole tail
    // of the award queue as a single burst of particles and sound.
    if(finishAt!==null) return;
    lesson?.event(type,payload);
    // A cascade normally gets a dramatic pause. Keep the whole collapse at 60 Hz.
    if(type==='topple') { slowUntil=0; towerUntil=machine.s.t+96; }
    if(type==='cascade'&&machine.s.t>=towerUntil&&!demo&&!display.reduced&&machine.s.t>=slowReady){
      slowUntil=machine.s.t+18;
      slowReady=machine.s.t+270;
    }
    if(type==='pay') {
      flash=machine.s.t+10;
      if(!demo&&!machine.s.level) data.best=Math.max(data.best,machine.s.earned);
    }
    if(type!=='ping'&&type!=='push') pendingSave=true;
    if(type==='spin'||type==='award'||type==='pickup') urgentSave=true;
    display.event(machine.s,type,payload);
    audio.sfx(type,payload,machine.s.build.chain);
  }
  function release() {
    menu?.exercise?.reset();
    shake.clear();
    resumeShot=false;
    sweep=null;
    keys.clear();
    pointers.clear();feeds.clear();previews.clear();
    charging.clear();
    document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
  }
  function closeMenu() {
    if(reading) closeHelp(false);
    release();
    menu=null;
    $('shade').hidden=true;
    $('hardware').inert=false;
    $('actions').replaceChildren();
    delta=0;
    visibleFrame=true;
    if(document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  function dialog(title, body, options, back, focus=0, styleName="") {
    if(lesson&&styleName!=='reading-panel') audio.stopVoice();
    shake.clear();
    charging.clear();
    release();
    menu={back,styleName:styleName.split(' ')[0]};
    $('panel').className=styleName;
    $('hardware').inert=true;
    $('shade').hidden=false;
    write($('panel-title'),title);
    $('copy').innerHTML=body;
    $('actions').replaceChildren();
    for (const [caption,action,style='dark',pressed,label] of options) {
      const button=document.createElement('button');
      if(caption instanceof Node) button.append(caption);
      else button.textContent=caption;
      button.className='key '+style;
      if(label) button.setAttribute('aria-label',label);
      if(pressed==='disabled') button.disabled=true;
      else if(pressed!==undefined) button.setAttribute('aria-pressed',String(pressed));
      button.onclick=action;
      $('actions').append(button);
    }
    GoldLanguage.translate($('panel'));
    $('panel').scrollTop=0;
    const preferred=$('actions').children[focus];
    (preferred?.disabled?firstButton():preferred)?.focus({preventScroll:true});
    visibleFrame=true;
  }
  function teach() {
    GoldTutorial.dismiss();
    audio.unlock();
    play(0,null,'lesson');
  }
  function graduate() {
    dialog('免許皆伝！','<p>会心打も札の連携も、福の抽選も大成功！</p><p>次は自分の台で巡礼に出よう。</p>',[
      ['巡礼へ',()=>{standby();start(J.LEVEL);},'red line'],
      ['もう一度',teach],['台に戻る',standby]
    ],standby);
  }
  function standby() {
    lesson?.stop();
    lesson=null;
    closeMenu();
    idle=true;
    demo=frozen=automatic=false;
    aimSource='';
    clock=0;
    flash=0;
    machine=new Machine({seed:5043});
    display.effects=[];
    display.barker=GoldDaruma.create();
    $('talk').hidden=true;
    display.show.reset();
    $('cabinet').classList.add('standby');
    display.resize();
    $('game').hidden=true;
    $('nose').hidden=false;
    $('attract').hidden=false;
    $('experience').classList.toggle('first-visit',!save.latest&&GoldTutorial.offered());
    $('continue').hidden=!save.latest;
    write($('last-run'),save.latest?levels[save.latest.level].name+'　'+(save.latest.run?save.latest.run.floor+' 階':save.latest.bank+' 枚'):'');
    $('endless').classList.toggle('saved',!!data.slots[0]);
    $('campaign').classList.toggle('saved',data.slots.slice(1).some(Boolean));
    $('disk').hidden=save.ok;
    write($('score-label'),'最高回収');
    paintStatus();
  }
  function play(level,state=null,trial=false) {
    closeMenu();
    lesson?.stop();
    lesson=null;
    slowUntil=slowReady=towerUntil=0;urgentSave=false;
    machine=new Machine({level,state,seed:trial==='lesson'||trial?.room?3309:Date.now(),emit:event});
    idle=false;
    demo=trial;
    automatic=false;
    frozen=!!state;
    aimSource='';
    display.effects=[];
    display.barker=GoldDaruma.create();
    $('talk').hidden=true;
    display.show.reset();
    flash=0;
    pendingSave=false;
    clock=machine.s.t*STEP;
    $('cabinet').classList.remove('standby');
    display.resize();
    if(!state) machine.s.rise=display.view.physicalRise;
    $('attract').hidden=true;
    $('nose').hidden=true;
    $('game').hidden=false;
    write($('score-label'),machine.s.run?'本階回収':machine.s.level?'回収額':'総回収');
    if(demo==='lesson') {
      lesson=GoldTutorial.create(machine,audio);
    } else if(demo==='forge') {
      const b=machine.s.build;
      b.xp=F.ranks.at(-1);
      for(const school of [1,1,1,0,0,0]) machine.choose(b.offer.find(id=>F.cards[id][0]===school));
      b.pressure=F.LIMIT-12;
      b.nextAuto=35;
      automatic=true;
    } else if(demo?.room){
      J.practice(machine,demo.room);
    } else if (demo) {
      machine.startRoll('grand');
    } else {
      save.use(machine.s);
      if(machine.s.status==='route') recordFork();
      else persist();
    }
    paintStatus();
    visibleFrame=true;
    if(machine.s.status==='route') routes();
  }
  const runSummary=r=>'<b>'+levels[r.level].name+(r.run?'　第 '+r.run.floor+' 階':'')+'</b>　'+timeText(r.t)+
    '<br>所持金 '+r.bank+' 枚　回収 '+r.earned+' 枚';
  const modeBack=level=>level?selectStage:standby;
  function start(level) {
    const r=data.slots[level], backup=data.previous[level];
    const back=modeBack(level);
    if(!r&&!backup) { play(level); return; }
    const choices=[];
    if(r) choices.push(['続きから',()=>play(level,r),'green line']);
    if(backup) choices.push(['前の記録　'+backup.bank+' 枚',()=>restorePrevious(level,()=>start(level)),'amber line']);
    choices.push(['最初から',()=>r?restart(level,()=>start(level)):play(level),'dark'],['戻る',back]);
    dialog(levels[level].name,r?'<p>'+runSummary(r)+'</p>':'<p>前の記録が残っています。</p>',choices,back);
  }
  function restart(level,back) {
    const r=data.slots[level];
    const note=data.previous[level]?'前の控えを今回の記録で上書きします。':'今の記録は一つ前の控えに残ります。';
    dialog('最初から遊ぶ','<p>'+runSummary(r)+'</p><p class="minor">'+note+'<br>ほかの台の記録はそのままです。</p>',[
      ['戻る',back],['新しく開始',()=>play(level),'red']
    ],back);
  }
  function restorePrevious(level,back) {
    const previous=data.previous[level];
    dialog('前の記録','<p>'+runSummary(previous)+'</p><p class="minor">'+
      (data.slots[level]?'今の記録と前の控えを入れ替えます。':'この記録から再開します。')+'</p>',[
      ['戻る',back],['この記録で再開',()=>play(level,previous),'green']
    ],back);
  }
  function selectStage() {
    const choices=levels.slice(1,4).map((l,i)=>[
      l.name+'　'+(data.slots[i+1]?GoldBoard.stageGoal(data.slots[i+1]):l.target)+' 枚'+(data.slots[i+1]?'　続き':data.previous[i+1]?'　控え':data.clears[i]?'　済':''),
      ()=>start(i+1)
    ]);
    const run=data.slots[J.LEVEL]?.run;
    dialog('無限巡礼','<p>所持金が続く限り投入可能。回収とお題を達成しよう。<br>台と手札を引き継ぎ、四階ごとに門番へ。</p>'+
      '<p class="minor">第一階　回収 '+J.firstGoal+' 枚 ＋ 福に一度命中<br>月 → 日 → 福　／　最高踏破 '+data.floors+' 階</p>',[
      ['巡礼へ'+(run?'　第 '+run.floor+' 階':''),()=>start(J.LEVEL),'red line'],
      ...choices.map(([name,fn])=>['稽古　'+name,fn,'dark line']),['戻る',standby]
    ],standby);
  }
  function recordFork() {
    noteBest(machine.s);
    data.floors=Math.max(data.floors,machine.s.run.floor);
    persist();
  }
  function routes() {
    automatic=false;
    GoldRoads(machine,{dialog,persist,exportRun,goHome,floorBest:floor=>data.bests?.['floor:'+floor]||0,enter(){
      frozen=false;
      closeMenu();
      paintStatus();
    }});
  }
  function market(page=0) {
    const s=machine.s,f=s.fate;
    if(idle||s.level||s.status!=='play') return;
    const fits=id=>A.link(s,id)>=0||A.chains.some(([a,b])=>
      a.includes(id)&&b.some(i=>f.hand.includes(i))||b.includes(id)&&a.some(i=>f.hand.includes(i)));
    const shelf=A.cards.map((_,id)=>id).filter(id=>!f.hand.includes(id)).sort((a,b)=>Number(fits(b))-Number(fits(a)));
    const pages=Math.ceil(shelf.length/3);
    const pageKey=back=>{
      const face=document.createElement('span');
      face.innerHTML=GoldHand.arrow(back,'turn');
      return [face,()=>market((page+pages+(back?-1:1))%pages),'dark page-key',undefined,back?'前のページ':'次のページ'];
    };
    const offers=shelf.slice(page*3,page*3+3).map(id=>{
      const cost=A.price(f,id),node=document.createElement('span');
      node.className='offer';
      node.innerHTML=GoldHand.art(id)+'<span><b>'+A.cards[id][0]+'</b><small>'+(fits(id)?'◆ ':'')+A.cards[id][1]+'</small></span>'+
        '<span class="price"><b><svg aria-hidden="true"><use href="#token"/></svg>'+cost+' 枚</b>'+
        '<small>'+(s.bank>=cost?'残金 '+(s.bank-cost):'不足')+'</small></span>';
      return [node,()=>{if(A.buy(s,id)){persist();paintStatus();resume();}},fits(id)?'green line':'dark line',
        s.bank<cost||f.hand.length===A.CAP?'disabled':undefined];
    });
    dialog('商店','<p>所持金 '+s.bank+' 枚　'+(f.hand.length===A.CAP?'手札満杯':'◆ 連携')+'　'+(page+1)+' / '+pages+'</p>',
      [...offers,pageKey(true),pageKey(false),['戻る',resume,'amber']],resume,0,'routes market');
  }
  function folio(title,chapters,back,style,initial=0) {
    const heads=chapters.map(([name],i)=>'<button aria-pressed="'+(i===0)+'">'+name+'</button>').join('');
    const pages=chapters.map(([,html],i)=>'<div class="leaf"'+(i?' hidden':'')+'>'+html+'</div>').join('');
    dialog(title,'<div class="chapters">'+heads+'</div>'+pages,[['戻る',back,'green']],back,0,style+' folio');
    const tabs=$('copy').querySelectorAll('.chapters button'),leaves=$('copy').querySelectorAll('.leaf');
    tabs.forEach((button,i)=>{
      button.onclick=()=>{
        tabs.forEach((tab,j)=>{
          tab.setAttribute('aria-pressed',String(i===j));
          leaves[j].hidden=i!==j;
        });
      };
    });
    tabs[initial].onclick();
    tabs[initial].focus({preventScroll:true});
  }
  function handBook(back,initial=0) {
    const album=[...new Set([...data.album,...(!idle&&!demo?A.pool(machine.s.fate):[])])];
    folio('運命札と宝物',GoldHand.book(album,idle?null:machine.s.fate),back,'archive',initial);
    for(const canvas of $('copy').querySelectorAll('[data-treasure]')) {
      const item=canvas.dataset.treasure,tower=item==='tower';
      GoldTray.treasure(canvas.getContext('2d'),{item,z:0,vx:0,spin:0},81,tower?135:126,{t:0},0,tower?.6:1.48);
    }
  }
  function quickCard(index,discard=false) {
    if(!isLive()) return;
    const s=machine.s,id=s.fate.hand[index];
    if(id===undefined||s.status!=='play') return;
    if(lesson&&(discard||id!==lesson.card)) return;
    if(machine.useCard(id,discard)) {
      startInput();
      persist();
      paintStatus();
    } else if(!discard) machine.notice(A.blocked(s,id));
  }
  function readCard(index) {
    const s=machine.s,id=s.fate.hand[index];
    if(id===undefined||s.status!=='play'||idle) return;
    if(lesson&&id!==lesson.card) return;
    const blocked=A.blocked(s,id);
    const commit=discard=>{
      if(!machine.useCard(id,discard)) return;
      frozen=false;
      persist();
      resume();
      paintStatus();
    };
    const preview=GoldHand.focus(id,s);
    dialog(A.cards[id][0],preview,[
      ['札を使う',()=>commit(false),'red',blocked?'disabled':undefined],
      ['戻る',resume,'green'],...(lesson?[]:[['捨てる',()=>commit(true)]])
    ],resume,blocked?1:0,'reading-panel');
    menu.preview=preview;
    menu.slot=index;menu.card=id;
  }
  function goHome() {
    release();
    if(demo) { standby(); return; }
    if(idle) return;
    persist();
    if(save.ok) { standby(); return; }
    const why=save.reason==='conflict'?'別の画面で記録が更新されました。':
      save.reason==='unreadable'?'読み込めない記録があるため元の記録を保護しました。':'このブラウザでは記録できません。';
    dialog('保存不可','<p>'+why+'</p><p>この画面を閉じるまで、続きから遊べます。</p>',[
      ['遊戯再開',resume],['記録を書き出す',()=>exportRun(machine.s),'amber'],['一時的に戻る',standby,'green line']
    ],machine.s.status==='route'?routes:resume);
  }
  function training(){
    const choices=J.rooms.slice(6).map(([name],i)=>{
      const n=J.practiceRoom(6+i),tile=document.createElement('span');
      tile.innerHTML='<b>'+name.replace('門番・','')+'</b><span>回収 '+J.target(n)+' 枚'+(n.room===10?' ・ 45 秒':'')+'</span>'+
        '<span>'+GoldRoads.goal(n)+'</span>';
      tile.prepend(GoldSculptures.portrait(n.room));
      return [tile,()=>play(J.LEVEL,null,{room:n.room}),'rival'];
    });
    dialog('門番稽古','<p>改造は最初から六枚まで。記録には残りません。</p>',
      [...choices,['戻る',trials,'green line']],trials,0,'dojo');
  }
  function objectiveText(r,separator=' / '){
    const need=J.need(r);
    return J.rooms[r.room][1]+' '+Math.min(need,r.done)+separator+need+(r.done>=need?' ✓':'');
  }
  function practiceResult(){
    const s=machine.s,r=s.run,score=J.score(s),gap=Math.max(0,J.target(r)-score);
    dialog(s.status==='route'?'門番撃破':'稽古終了','<p>'+J.rooms[r.room][0]+'　回収 '+score+' / '+J.target(r)+
      (gap?'　あと '+gap+' 枚':'　達成')+'<br>'+objectiveText(r)+
      '</p><p class="minor">個人最高　記録対象外</p>',[
      ['再挑戦',()=>play(J.LEVEL,null,demo),'red'],['門番稽古',training],['台に戻る',standby,'green']
    ],standby);
  }
  function trials() {
    dialog('練習と体験','<p>達磨と一緒に、投入・会心打・札の連携・福の抽選を練習しよう。</p>'+
      '<p class="minor">記録や保存に影響しない試遊です。</p>',[
        ['達磨と練習',teach,'red line'],
        ['門番稽古',training,'amber line'],
        ['黄金大祭　F',()=>play(0,null,'fever')],
        ['全自動・天照砲　G',()=>play(0,null,'forge')],
        ['戻る',standby,'green line']
    ],standby);
    $('actions').firstElementChild.id='learn';
  }
  const fullDrive=()=>demo==='forge'||config.fullAuto;
  function toggleAuto() {
    if(lesson) return;
    const s=machine.s;
    if(s.status!=='play'||!startInput()) return;
    automatic=!automatic;
    release();
    machine.notice(automatic?(fullDrive()?'自動運転・投入開始':'照準補助・手動で投入'):'手動運転',70);
    audio.sfx('auto',automatic);
    paintStatus();
  }
  function discharge() {
    if(lesson) return;
    if(machine.s.status!=='play'||!F.ready(machine.s.build)||!startInput()) return;
    machine.blast();
    sweep=null;
    visibleFrame=true;
    paintStatus();
  }
  function mounts(b) {
    return '<div class="mounts">'+F.schools.map((g,i)=>{
      const n=F.count(b,i);
      return '<span style="--enamel:'+g.color+'"><b>'+g.name+'</b> '+
        [1,2,3].map(j=>'<i class="'+(j<=n?'lit':'')+'"></i>').join('')+
        (n>3?'＋':'')+'</span>';
    }).join('')+'</div>';
  }
  const endlessNotes={
    row:'連の受付が二秒に延長。最大三枚を回収。',
    furnace:'福を九回開くごとに祭を二枚追加。',
    spark:'四十八投ごとに爆を一枚放つ。',
    relay:'六十投ごとに鎖を一枚放つ。',
    vault:'六十投ごとに冠を一枚放つ。',
    黄金雷:'雷の近くの金を一枚、伍に変える。休止十五秒。',
    自動鋳造所:'百二十投ごとに台上の鉛を一枚、伍に変える。',
    錬金:'特殊貨六十枚で次弾が伍。奥義で鉛優先で一枚を伍に。三枚で拾と二倍。',
    link:'一秒以内の連続回収で最大二枚に。',
    crown:'連続回収数と同じ価値。最大四枚。',
    eater:'金貨を三枚まで吸収。一枚につき＋三、負荷上昇後は＋一。',
  };
  const describe=(key,normal)=>machine.s.level?normal:endlessNotes[key]||normal;
  function part(id,b) {
    const [school,title,desc]=F.cards[id], g=F.schools[school];
    const n=F.count(b,school)+1, num=Object.keys(F.cards).indexOf(id)%12;
    const active=F.synergies(b);
    const newCombo=F.synergies({...b,cards:[...b.cards,id]}).filter(row=>!active.includes(row));
    const next=['前列強押','吸引・閉門','鉛を鋳造'][school];
    const unlock=newCombo.length?newCombo.at(-1)[1]+' 解禁':n===1?'二枚で'+next:n===2?g.pair+'・'+next:n===3?g.full+' 解禁':'追加強化';
    const face=document.createElement('span');
    face.className='face';
    face.style.setProperty('--enamel',g.color);
    face.style.setProperty('--col',((num%4)/3*100)+'%');
    face.style.setProperty('--row',Math.floor(num/4)*50+'%');
    face.innerHTML='<span class="series">'+g.name+'　'+(n-1)+' → '+n+'</span><span class="etch"></span>'+
      '<b>'+title+'</b><span class="effect">'+describe(id,desc)+'</span><small>'+unlock+'</small>';
    return face;
  }
  function catalogue(back) {
    const b=machine.s.build;
    const text=F.schools.map((g,i)=>{
      const owned=b.cards.filter(id=>F.cards[id][0]===i);
      return '<p><b style="color:'+g.color+'">'+g.name+'　'+owned.length+' 枚</b>　'+describe(g.name,g.note)+'</p>'+
        owned.map(id=>'<p class="minor">◆ '+F.cards[id][1]+'　'+describe(id,F.cards[id][2])+'</p>').join('');
    }).join('');
    const active=F.synergies(b);
    const pairs=F.combos.map(row=>'<p class="minor">'+(active.includes(row)?'◆ ':'◇ ')+
      '<b>'+row[1]+'</b>　'+row[0].map((n,i)=>n?F.schools[i].seal+'×'+n:'').filter(Boolean).join(' ')+
      '　'+describe(row[1],row[2])+'</p>').join('');
    const inspect=()=>dialog('改造と連動','<section>'+text+pairs+'</section>',
      [['装備一覧に戻る',()=>catalogue(back),'green']],()=>catalogue(back),0,'workshop');
    const options=b.cards.map(id=>[(b.upgrades?.includes(id)?'強化済　':'強化　')+F.cards[id][1],()=>{
      if(F.upgrade(machine,id)){persist();catalogue(back);}
    },'option',!F.points(b)||b.upgrades?.includes(id)||machine.s.status!=='play'?'disabled':undefined]);
    const details=F.effects.map((effect,i)=>'<p><b style="color:'+F.schools[i].color+'">'+F.schools[i].seal+
      '</b>　'+(!machine.s.level&&i===2?'錬金は特殊貨三十枚ごとに金を一枚放つ':effect)+'</p>').join('');
    dialog('装備一覧',mounts(b)+'<p>強化残り '+F.points(b)+'　進度三百ごとに一点</p>'+
      '<section class="enhance">'+details+'</section><p class="minor">'+
      (active.length?'発動中　'+active.map(row=>row[1]).join('・'):'同系統を二枚ずつ揃えると連動')+'</p>',
      [...options,['改造と連動',inspect,'amber'],['戻る',back,'green']],back,0,'workshop');
  }
  function workshop() {
    if(idle) return;
    const s=machine.s,b=s.build;
    if(!demo) persist();
    const choices=[],available=F.canChoose(b)&&s.status==='play';
    const full=b.cards.length===F.ranks.length;
    const title=available?'改造札を一枚選択':'機関改造';
    let text=mounts(b);
    if(available) {
      text+='<p>二枚で奥義・三枚で進化　<span class="minor">装着 '+b.cards.length+' / 6</span></p>';
      if(!s.level&&b.cards.length===2) text+='<p class="minor">三枚目から高速運転。通常の金に焼鉛が混じります。</p>';
      b.offer.forEach(id=>choices.push([part(id,b),()=>{
        if(!machine.choose(id)) return;
        persist();
        resume();
      },'part']));
    } else {
      text+='<p>'+(full?'全六枚を装着済み':'次の改造まで　'+b.xp+' / '+F.ranks[b.cards.length])+'</p>'+
        '<p class="minor">投入・点灯・鋳造・抽選で進みます。</p>';
      text+='<section>'+F.schools.map((g,i)=>'<p><b>'+g.name+'</b>　'+describe(g.name,g.note)+'</p>').join('')+'</section>';
    }
    if(available&&s.level!==1) {
      const can=F.canRedraw(s);
      choices.push([b.redrawn?'交換済み':can?'一灯で交換':'片灯で交換',()=>{
        if(!F.redraw(machine)) return;
        persist();
        workshop();
      },can?'amber':'dark',can?undefined:'disabled']);
    }
    if(s.status==='play'&&F.canBlast(b)){
      text+='<p class="minor">奥義　'+F.artName(b)+'　'+F.artNotes[F.core(b)]+'</p>';
      for(const i of F.arts(b)) if(i!==F.core(b))
        choices.push(['切替　'+F.artName(b,i)+(i>=3?'　'+F.artNotes[i]:''),()=>{
          if(F.selectCore(s,i)){persist();workshop();}
        },'green']);
    }
    choices.push([F.points(b)?'装備一覧・強化 '+F.points(b):'装備一覧',()=>catalogue(workshop)],['戻る',resume,'green']);
    dialog(title,text,choices,resume,0,available?'draft':'workshop');
    if(available&&s.level!==1) menu.exchange=$('actions').children[3];
  }
  function paintBuild(s) {
    const b=s.build,choose=F.canChoose(b)&&s.status==='play';
    const canAuto=fullDrive(),canBlast=F.canBlast(b);
    const forge=$('forge-key'), drive=$('drive'), blast=$('blast');
    forge.classList.toggle('ready',choose);
    write($('craft-meter'),choose?'選択可':F.canChoose(b)?'待機中':b.cards.length===6?'装着済':b.xp+' / '+F.ranks[b.cards.length]);
    drive.disabled=s.status!=='play';
    write(drive.querySelector('b'),canAuto?'全自動':'照準補助');
    drive.hidden=!automatic;
    drive.classList.toggle('running',automatic);
    if(drive.getAttribute('aria-pressed')!==String(automatic)) drive.setAttribute('aria-pressed',String(automatic));
    write($('drive-meter'),automatic?(canAuto?'運転中':'追尾中'):'停止中');
    blast.disabled=s.status!=='play'||!F.ready(b);
    blast.classList.toggle('ready',!blast.disabled);
    write(blast.querySelector('b'),F.artName(b));
    const wait=Math.ceil(((b.timers.vent||0)-s.t)/60);
    write($('pressure'),!canBlast?'同系二枚':wait>0?'冷却 '+wait+'秒':Math.floor(100*b.pressure/F.LIMIT)+'％');
  }
  function balanceChart(s) {
    const canvas=document.createElement('canvas');
    canvas.width=1240;
    canvas.height=190;
    canvas.className='curve';
    canvas.setAttribute('aria-label','所持金の推移　最高 '+s.stats.peak+' 枚');
    GoldLanguage.translate(canvas);
    $('copy').querySelector('.result').after(canvas);
    const c=canvas.getContext('2d');
    c.scale(2,2);
    const start=s.initial??100,max=Math.max(s.stats.peak||start,start);
    const y=n=>85-71*n/max;
    const end=Math.max(1,s.t);
    const points=s.stats.curve.map(([t,b])=>[10+600*t/end,y(b)]);
    const g=c.createLinearGradient(0,0,0,90);
    g.addColorStop(0,'#feb33499');
    g.addColorStop(1,'#ff932212');
    c.beginPath();
    c.moveTo(10,87);
    for(const [x,z] of points)c.lineTo(x,z);
    c.lineTo(610,87);
    c.fillStyle=g;
    c.fill();
    c.setLineDash([7,6]);
    GoldDraw.path(c,[10,y(start),610,y(start)],null,'#f7cb8b99',1.5);
    c.setLineDash([]);
    c.lineJoin='round';
    GoldDraw.path(c,points.flat(),null,'#ffd879',3);
    GoldDraw.disc(c,610,y(s.bank),5,'#fffad7','#b76b28',2);
  }
  function recordEnd() {
    const s=machine.s;
    noteBest(s);
    save.finish(s.level);
    if(s.status==='clear') data.clears[s.level-1]=true;
    persist();
  }
  function result() {
    const s=machine.s;
    if (demo) { standby(); return; }
    const win=s.status==='clear';
    if(!win) recordEnd();
    const choices=[];
    if(win&&s.level<3) choices.push(['次の勝負',()=>start(s.level+1),'green']);
    const retry=()=>{
      if(s.run?.retry?.state&&s.run.retry.floor===s.run.floor) {
        const snapshot=JSON.parse(JSON.stringify(s.run.retry.state));
        snapshot.run.retry=JSON.parse(JSON.stringify(s.run.retry));
        play(s.level,snapshot);
        frozen=false;
        visibleFrame=true;
        return;
      }
      play(s.level);
    };
    choices.push(['再挑戦',retry,win?'dark':'red'],['台に戻る',standby]);
    const complete=win&&data.clears.every(Boolean);
    const ot=s.overtime,best=bestFor(s);
    const goal=s.run?J.target(s.run):s.level?GoldBoard.stageGoal(s):0;
    const collected=s.run?J.score(s):s.earned,gap=goal?Math.max(0,goal-collected):0;
    const overtimeText=ot?.result==='success'?'延長戦 成功　＋'+ot.bonus+' 枚':
      ot?.result==='timeout'?'延長戦 時間切れ'+(ot.gap!==undefined?'　あと '+ot.gap+' 枚届かず':'')+'　加算なし':'';
    const progress=s.run
      ?'回収 '+collected+' / '+goal+(gap?'　あと '+gap+' 枚':'　達成')+'　'+objectiveText(s.run)
      :s.level?'目標 '+goal+' 枚　'+(gap?'あと '+gap+' 枚':'達成')+'　回収 '+s.earned+' 枚'
      :'回収 '+s.earned+' 枚　最高回収 '+best+' 枚';
    const record=s.run?'自己最高 回収 '+best+' 枚':s.level?'自己最高 回収 '+best+' 枚':'';
    dialog(s.run?'第 '+s.run.floor+' 階　巡礼終了':complete?'全勝達成':win?'勝負達成':'遊戯終了',
      (s.run?'<p>'+J.rooms[s.run.room][0]+'　'+(!GoldGuardian.timeLeft(s)?'時間切れ':'所持金切れ')+'<br>'+progress+
        (J.challenge(s.run)?'<br>'+ (J.remaining(s.run)?'✗ ':'✓ ')+'会心打か札連携 '+(s.run.skill||0)+' / '+J.challenge(s.run)+
          (J.remaining(s.run)?'　会心打か札連携があと '+J.remaining(s.run)+' 回必要':''):'')+'</p>':'')+
      '<p>'+levels[s.level].name+'　回収総額</p><div class="result">'+s.earned+' 枚</div>'+
      (!s.run?'<p class="minor">'+progress+'</p>':'')+
      (record?'<p class="minor">'+record+'</p>':'')+
      (s.run&&s.run.retry?.floor===s.run.floor&&!win?'<p class="minor">再挑戦は第 '+s.run.floor+' 階の入場時点から。この階で得た回収は失われます。</p>':'')+
      (overtimeText?'<p class="minor">'+overtimeText+'</p>':'')+
      '<p class="minor">所持金推移　最高 '+(s.stats.peak??s.initial??100)+' 枚　残金 '+s.bank+' 枚</p>'+
      '<p>投入 '+s.stats.shots+'　没収 '+s.stats.lost+'　遊戯 '+timeText(s.t)+'</p>'+
      '<p class="minor">運命札 '+s.fate.used+' 枚　宝物 '+s.fate.items+' 個　金貨塔 '+s.fate.towers+' 基</p>'+
      '<p class="minor">抽選 '+s.stats.spins+' 回　大当り '+s.stats.jackpots+' 回　救命 '+s.stats.saves+' 回</p>'+
      (s.build.record?'<p class="minor">'+(s.build.record>=40?'称号・黄金の連鎖王　':'')+'最大連鎖 ＋'+s.build.record+' 枚</p>':'')+
      '<p class="minor">瞬間回収 ＋'+s.build.biggest+' 枚　鋳造 '+s.build.stamped+'　奥義 '+s.build.blasts+' 回</p>',
      choices,standby);
    balanceChart(s);
  }
  function resume() {
    closeMenu();
    audio.unlock();
  }
  function pause() {
    if(idle) return;
    if(!demo) persist();
    const s=machine.s;
    dialog('一時停止','<p>'+(lesson?'達磨と練習':demo?'練習と体験':levels[s.level].name)+'　'+timeText(s.t)+'</p>'+
      '<p>所持金 <b>'+s.bank+'</b>　回収 <b>'+s.earned+'</b>　投入 <b>'+s.stats.shots+'</b></p>'+
      (s.run?'<p>'+J.rooms[s.run.room][0]+'<br>'+J.rooms[s.run.room][2]+'</p>'+
        '<p class="minor">路銀 ＋'+Math.min(5,s.run.gifts[0])*4+' 枚'+(s.run.gifts[1]?'　筆 装着':'')+
        s.run.charms.map(id=>'<br>'+J.charms[id].slice(0,2).join('　')).join('')+'</p>':''),[
        ['遊戯再開',resume,'red line'],
        ...(lesson?[]:[['自動照準　'+(automatic?'切る':'入れる'),()=>{ resume(); toggleAuto(); },'option',automatic]]),
        ['遊び方',instructions],['設定',()=>settings()],
        ...(demo?[]:[['最初から',()=>restart(s.level,pause)]]),
        [demo?'体験終了':save.ok?'保存して戻る':'台に戻る',goHome,'green line']
      ],resume);
  }
  function leavePanel() {
    if(idle) standby();
    else pause();
  }
  let chapter=0;
  function instructions() {
    const page=GoldGuide.page(chapter,display.view.mobile||display.view.compact||navigator.maxTouchPoints>0);
    dialog(page.title,page.html,[
      ['仕掛けを見る',mechanisms],['金貨図鑑',coinBook],['機関改造',buildGuide],
      [page.combo?'連携表':'札と宝物',()=>handBook(instructions,page.combo?1:0),page.combo?'amber':'dark'],
      ['操作一覧',controlsGuide],['戻る',leavePanel,'green']
    ],leavePanel,0,'manual');
    const buttons=$('copy').querySelectorAll('.lessons button');
    buttons.forEach((button,i)=>button.onclick=()=>{chapter=i;instructions();});
    buttons[chapter].focus({preventScroll:true});
    menu.exercise=GoldGuide.exercise();
    GoldGuide.refresh();
  }
  function controlsGuide() {
    const touch=display.view.mobile||display.view.compact;
    const controls=touch?
      'タップで投入、ドラッグで照準のみ。下のつまみで照準。'+
      GoldHand.arrow(true)+GoldHand.arrow()+'で角度調整。「投入」を長押しで連射。':
      'マウスで照準、ホイールで角度調整。左を長押しで連射。奥義は B キーか盤面を右クリック。';
    dialog('操作一覧','<section><p><b>一枚ずつ投入</b>　'+controls+'</p>'+
      '<p><b>手前に落とす</b>　押し台から手前に落ちた金貨を回収。両脇の赤い穴に落ちると没収。</p>'+
      '<p><b>運命札</b>　'+(touch?'札をタップして詳細を確認。'+GoldHand.arrow()+'で即使用。':
        'マウスを重ねて確認。左クリックで使用、右クリックで捨てる。タップで詳細。1～5 で選択、Enter で使用。H で図鑑。')+'</p>'+
      '<p><b>過熱</b>　同じ場所で六連射すると鉛だけになる。移動か休止で冷却。改造三枚で制限解除。</p>'+
      '<p><b>台を叩く</b>　狙った側を押し、青く光る間に離すと会心打。一秒で溜めは最大。連打で一時休止。</p>'+
      '<p><b>連撃</b>　会心打・札連携・福・鋳造輪・門番の命中を続けると連撃。三回で六秒間、回収1.5倍。成功を重ねると最大十秒まで延長。</p>'+
      '<p><b>延長戦</b>　目標達成後、そのまま精算するか十二秒の延長戦へ。目標枚数に届けば追加報酬、届かなければ加算なし。既得の回収は保持。</p>'+
      '<p class="minor">'+(touch?'設定で振動検知を有効にすると、左右に軽く振って叩けます。':
        'A / D 移動　'+GoldHand.arrow(true)+' / '+GoldHand.arrow()+' 角度　Space 連射<br>Q / E 打撃　Esc 一時停止　M 保存して戻る')+'</p></section>',[
        ['戻る',instructions,'green']
      ],instructions);
  }
  function mechanisms() {
    dialog('月と日を灯す','<section>'+
      '<p><b>月・日</b>　左の青帯から月、右の金帯から日へ。月が先なら抽選時に閉門。日が先なら金・鉛が雷に変わり加圧。</p>'+
      '<p><b>福</b>　開門後に投入して八秒以内に当てると一回抽選。九秒間冷却。</p>'+
      '<p><b>振り子</b>　前回と同じ側から灯すと福が左右に動く。四秒間、最初の一投だけ有効。命中で圧力＋十二。逆から灯すと通常の福に。</p>'+
      '<p><b>前夜祭</b>　六灯点くと六秒間、特殊貨の回収が二倍に。七が三つ揃うと五百枚と二十四秒の大祭。</p>'+
      '<p><b>命</b>　四灯で救命金貨を装填。<b>押</b>　押し台強化。<b>門</b>　両脇を閉鎖。</p>'+
      '<p class="minor">台を叩くと同じ側の鋳造輪が内側へ。輪が光る時に金・鉛を当てて特殊貨に。</p></section>',[
        ['金貨図鑑',coinBook,'green'],['機関改造',buildGuide,'red'],['戻る',instructions]
      ],instructions);
  }
  function coinBook() {
    const groups=[
      ['額面',['gold','lead','ten','five','festival','double']],
      ['着地',['thunder','magnet','seal','bomb','frost','tether','heavy']],
      ['特殊貨',[]]
    ];
    const assigned=groups.flatMap(([,keys])=>keys);
    groups[2][1]=Object.keys(F.coins).filter(k=>!assigned.includes(k));
    const chapters=groups.map(([name,keys])=>[name,'<div class="glossary">'+keys.map(key=>{
      const [name,,color,desc]=F.coins[key];
      return '<div><canvas width="128" height="128" aria-hidden="true" data-coin="'+key+'"></canvas>'+
        '<span><b style="color:'+color+'">'+name+'</b>　'+describe(key,desc)+'</span></div>';
    }).join('')+'</div>']);
    folio('金貨図鑑',chapters,instructions,'directory');
    for(const canvas of document.querySelectorAll('[data-coin]'))
      GoldDraw.token(canvas.getContext('2d'),{id:0,kind:canvas.dataset.coin},64,64,55,1);
  }
  function buildGuide() {
    dialog('機関改造','<section><p>「改造」が光ったら三枚から一枚選ぶ。投入と仕掛けで次の改造へ。装着は一局に六枚まで。二枚で奥義、三枚で進化。二系統を二枚ずつ揃えると混成奥義も選べる。改造で切替。対応する札連携で加圧＋80。設定で自動照準か全自動を選び、Rで起動。</p>'+
      (machine.s.level?'':'<p>無限遊戯は福四回または九百投で高負荷、装着三枚で高速運転。特殊貨と宝物が減り、通常の金の一部が焼鉛に。赤い印の鉛は釘で精錬できません。</p>')+
      F.schools.map(g=>'<p><b style="color:'+g.color+'">'+g.name+' 二枚</b>　'+describe(g.name,g.note)+'</p>').join('')+
      '<p class="minor">C 改造　1・2・3 選択　R 自動　B 奥義<br>復帰時は自動停止。月か日の片方だけを灯した時、灯りを消して一度だけ札を交換可能。</p></section>',[
      ['仕掛け',mechanisms],['金貨図鑑',coinBook],['戻る',instructions,'green']
    ],instructions);
  }
  async function toggleMotion() {
    if (config.motion) { config.motion=false; motionState=''; }
    else {
      try {
        const sensor=window.DeviceMotionEvent;
        if (!sensor) throw Error();
        if(sensor.requestPermission && await sensor.requestPermission()!=='granted') throw Error();
        config.motion=true;
        motionState='';
      } catch {
        config.motion=false;
        motionState='端末の振動検知は使用不可。左打・右打をご利用ください。';
      }
    }
    saveSettings();
    if(menu) settings(2);
  }
  function saveSettings() {
    $('disk').hidden=save.write();
    display.reduced=config.reduced||reducedQuery.matches;
  }
  function exportRun(s) {
    const file=new Blob([GoldSave.fileData(s)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    const stamp=new Date().toISOString().replace(/[-:.Z]/g,'').replace('T','-').slice(0,15);
    link.download='黄金機関-'+levels[s.level].name+'-'+stamp+'.json';
    link.hidden=true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function pickFile() {
    const input=$('record-file');
    input.value='';
    input.click();
  }
  async function readRun(event) {
    const file=event.target.files[0],caller=menu;
    if(!file||!idle||!caller) return;
    let s;
    try {
      if(file.size>GoldSave.MAX_FILE) throw Error();
      s=GoldSave.readFile(await file.text());
    } catch {
      if(menu===caller) dialog('読込不可','<p>この台で書き出した記録を選んでください。</p>'+
        '<p class="minor">保存中の記録は変更されていません。</p>',[['戻る',records,'green']],records);
      return;
    }
    if(menu!==caller||!idle) return;
    const level=s.level,active=data.slots[level],prior=data.previous[level];
    const same=r=>r&&JSON.stringify(r)===JSON.stringify(s);
    const match=same(active)?active:same(prior)?prior:null;
    const notice=!active||match===active?'ほかの記録に影響はありません。':
      match===prior?'現在の記録と前の控えを入れ替えます。':
      prior?'前の控えを現在の記録で上書きします。':'現在の記録は一つ前の控えに残ります。';
    dialog('記録の読込','<p>'+runSummary(s)+'</p><p class="minor">'+notice+
      (save.ok?'':'<br>保存不可・この画面を閉じるまで有効です。')+'</p>',[
        ['戻る',records],['この記録で再開',()=>{
          if(!level) data.best=Math.max(data.best,s.earned);
          play(level,match||s);
        },'green']
      ],records);
  }
  function records() {
    const s=idle?save.latest:machine.s;
    const back=()=>settings(5);
    const options=[];
    if(s) options.push(['記録を書き出す',()=>exportRun(s),'amber line']);
    if(idle) options.push(['記録を読み込む',pickFile,'green line']);
    options.push(['戻る',back]);
    dialog('記録の管理',(s?'<p>'+runSummary(s)+'</p>':'')+
      '<p class="minor">一局の盤面と改造札をファイルに保存。<br>'+
      (idle?'別の台は再開してから書き出せます。':'読込は待機画面の「設定」から。')+'</p>',options,back);
  }
  function settings(selected=0) {
    const options = [['sound','効果音'],['music','音楽'],['motion','振動検知'],['reduced','演出軽減']].map(([key,name],i)=>
      [name+'　'+(config[key]?'入':'切'),key==='motion'?toggleMotion:()=>{
        config[key]=!config[key];
        if(config[key]) audio.unlock();
        saveSettings();
        settings(i);
      },'option',config[key]]);
    options.push(['補助　'+(config.fullAuto?'全自動（投入あり）':'自動照準のみ'),()=>{
      automatic=false;
      config.fullAuto=!config.fullAuto;
      saveSettings();
      settings(4);
    },'option',config.fullAuto]);
    if(!demo) options.push(['記録の管理',records,'amber line']);
    dialog('設定','<p id="version" class="minor">'+versionText()+'</p><p>無限遊戯　最高回収 <b>'+data.best+' 枚</b></p>'+
      '<p class="minor">'+(save.ok?'このブラウザに自動保存':'保存不可・ページを閉じると失われます')+'</p>'+
      (motionState?'<p class="minor">'+motionState+'</p>':''),[...options,['戻る',leavePanel,'red line']],leavePanel,selected);
  }

  const down=code=>keys.has(code)?1:0;
  function held(action) {
    for (const item of pointers.values()) if(item===action) return true;
    return false;
  }
  function startInput() {
    if (!isLive()) return false;
    frozen=false;
    audio.unlock();
    return true;
  }
  // A save can be less than one feed interval after the previous coin. Honour
  // an explicit tap to wake and shoot, without advancing time or skipping the
  // lock. It is never persisted and is cancelled by a menu, blur or exit.
  function manualShot(waking=false) {
    const s=machine.s;
    if(lesson){lesson.fire();return;}
    if(machine.fire()) resumeShot=false;
    else if(waking&&s.bank>0&&s.status==='play'&&s.nextShot>s.t&&s.nextShot-s.t<=Math.max(19,SHOT_INTERVAL)) {
      resumeShot=true;
    }
  }
  function control() {
    const s=machine.s;
    s.rise=display.view.physicalRise;
    if(automatic) machine.drive(fullDrive());
    const move=down('KeyD')-down('KeyA');
    const turn=down('ArrowRight')-down('ArrowLeft')+Number(held('more'))-Number(held('less'));
    if(!lesson?.fixed&&(move||turn)) machine.aim(s.aim+move*8.2,s.angle+turn*.87);
    if(resumeShot || down('Space') || held('fire') || held('playfield')) manualShot();
  }
  // The board and rail only move on a cabinet resize. Never force layout in
  // the middle of a mouse sweep by measuring again after each HUD update.
  function aimBounds(id) {
    if(boundsFor!==display.view) { boundsFor=display.view; bounds={}; }
    return bounds[id]??=$(id==='aim'?'rail':id).getBoundingClientRect();
  }
  // The sight itself is continuous. Keep a separate return position for a
  // trip to the buttons, without delaying or filtering the moving pointer.
  const REST_MS=100;
  function mouseAim(event,id,drag=false) {
    if(lesson?.fixed) return;
    const rect=aimBounds(id),v=display.view;
    const {clientX:x,clientY:y,timeStamp:at}=event;
    const pins=y>=rect.top&&y<=rect.top+rect.height*v.shelf/v.height;
    const mouse=id==='playfield'&&event.pointerType==='mouse';
    const hovering=mouse&&event.type==='pointermove'&&!drag;
    const old=sweep?.outside?null:sweep;
    const across=hovering&&(!old||!old.pins&&Math.abs(x-old.x)>Math.abs(y-old.y));
    if(hovering) {
      const dx=old?x-old.x:0;
      const turned=old&&dx*old.dx<0&&Math.min(Math.abs(dx),Math.abs(old.dx))>3;
      const anchor=old&&(turned||at-old.at>=REST_MS)?machine.s.aim:old?.anchor;
      sweep={x,y,at,pins,dx,anchor};
    }
    // Passing down through the pile on the way to a card leaves aim alone.
    // Moving across it, or dragging a held shot, can aim over the whole bed.
    if(id==='playfield'&&!pins&&!drag&&!across) return;
    const u=clamp((x-rect.left)/rect.width,0,1);
    machine.aim(id==='aim'?50+(W-100)*u:u*W);
    if(hovering) sweep.anchor??=machine.s.aim;
    else sweep=mouse?{x,y,at,pins,dx:0,anchor:machine.s.aim}:null;
    aimSource='pointer';
    visibleFrame=true;
  }
  function enterControl(e) {
    if(lesson?.fixed) {sweep=null;return;}
    if(!sweep||e.pointerType!=='mouse'||e.buttons||!e.target.closest('button,#hand')) return;
    if(isLive()&&!automatic&&aimSource==='pointer'&&sweep.anchor!=null) {
      machine.aim(sweep.anchor);
      visibleFrame=true;
    }
    sweep=null;
  }
  function press(id,event) {
    const waking=frozen;
    if(!startInput()) return;
    if(!['left','right'].includes(id)&&(id!=='fire'||fullDrive())) automatic=false;
    const s=machine.s;
    if(id==='playfield'||id==='aim') mouseAim(event,id);
    if(id==='fire'||id==='playfield'&&event.pointerType!=='touch') manualShot(waking);
    if(id==='left'||id==='right') slap(event.pointerId??id,id==='left'?1:-1);
    if(!lesson&&(id==='more'||id==='less')) machine.aim(s.aim,s.angle+(id==='more'?3:-3));
  }
  const previews=new Map();
  function bindPointer(id) {
    const el=$(id);
    el.addEventListener('pointerdown',e=>{
      if(!isLive()) return;
      if(id==='playfield'&&e.pointerType==='mouse'&&e.button===2) {
        e.preventDefault();
        discharge();
        return;
      }
      if(e.button!==0) return;
      e.preventDefault();
      const preview=id==='playfield'&&e.pointerType==='touch';
      // Each contact keeps its original job until release, even outside the key.
      if(id==='aim'&&held('aim')) return;
      if(preview) previews.set(e.pointerId,{x:e.clientX,y:e.clientY,waking:frozen});
      pointers.set(e.pointerId,preview?'preview':id);
      if(!preview&&(id==='fire'||id==='playfield')) feeds.set(e.pointerId,machine.s.stats.shots);
      el.setPointerCapture(e.pointerId);
      press(id,e);
    });
    const releasePointer=e=>{
      if(id==='playfield'&&pointers.get(e.pointerId)==='preview'){
        pointers.delete(e.pointerId);
        const start=previews.get(e.pointerId);
        previews.delete(e.pointerId);
        if(e.type==='pointerup'&&start&&!start.dragged&&isLive()) manualShot(start.waking);
      } else if(pointers.get(e.pointerId)===id) {
        lift(e.pointerId,e.type==='pointerup');
        pointers.delete(e.pointerId);
        endFeed(e.pointerId);
      }
    };
    for(const event of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(event,releasePointer);
    if(id==='playfield'||id==='aim') {
      el.addEventListener('pointermove',e=>{
        if(!isLive()) return;
        if(pointers.get(e.pointerId)==='preview'){
          const start=previews.get(e.pointerId);
          if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>7) start.dragged=true;
          mouseAim(e,id,start.dragged);
        } else if(pointers.get(e.pointerId)===id) mouseAim(e,id,true);
        else if(!automatic&&id==='playfield'&&e.pointerType==='mouse'&&!e.buttons&&!pointers.size&&
          !down('KeyA')&&!down('KeyD')&&!(aimSource==='keys'&&down('Space'))) {
          mouseAim(e,id);
        }
      });
    } else el.addEventListener('click',e=>{ if(e.detail===0) { press(id,e); lift(e.pointerId??id,true); } });
  }
  function keyboard(e) {
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    const k=e.code;
    if(document.activeElement===$('mute')&&['Space','Enter','NumpadEnter'].includes(k)) {
      e.preventDefault();
      if(!e.repeat) $('mute').click();
      return;
    }
    if(finishAt!==null||machine.s.status==='clearing') {
      const active=document.activeElement;
      const choice=active instanceof HTMLElement?active.closest('#finish-choice'):null;
      if(['Space','Enter'].includes(k)&&choice&&!e.repeat) {
        e.preventDefault();
        active.click();
        return;
      }
      if(['Space','Enter','Escape'].includes(k)) e.preventDefault();
      return;
    }
    if(k==='F3') { e.preventDefault();if(!e.repeat) monitor.toggle();return; }
    if(k==='Escape') {
      e.preventDefault();
      if(e.repeat) return;
      if(menu) menu.back();
      else if(!idle) pause();
      return;
    }
    if(menu || idle) {
      if(menu?.exercise?.press?.(e)) return;
      if(menu&&!idle&&k==='KeyM'&&!e.repeat&&['routes','reading-panel','draft','archive'].includes(menu.styleName)) {
        goHome(); return;
      }
      if(menu?.styleName==='reading-panel'&&k==='Digit'+(menu.slot+1)&&!e.repeat) {
        $('actions').firstElementChild.click();return;
      }
      if(!menu&&k==='KeyG'&&!e.repeat) { audio.unlock(); play(0,null,'forge'); return; }
      if(menu?.back===resume && k==='KeyC'&&!e.repeat) { resume(); return; }
      if(menu?.styleName==='draft'&&['Digit1','Digit2','Digit3'].includes(k)&&!e.repeat) {
        $('actions').children[Number(k.at(-1))-1].click(); return;
      }
      if(!menu && k==='KeyF'&&!e.repeat) { $('nose').click(); return; }
      const list=buttons();
      if(!menu) list.push($('nose'));
      const globals=[$('language'),$('mute')];
      if(!menu||k==='Tab'||globals.includes(document.activeElement)) list.push(...globals);
      const index=list.indexOf(document.activeElement);
      if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Tab'].includes(k)) {
        e.preventDefault();
        const direction=k==='ArrowLeft'||k==='ArrowUp'||(k==='Tab'&&e.shiftKey)?-1:1;
        const next=index===-1&&k==='Tab'?0:((index===-1?0:index)+direction+list.length)%list.length;
        list[next].focus();
      } else if(['Space','Enter','NumpadEnter'].includes(k)) {
        e.preventDefault();
        if(!e.repeat) (index>=0?list[index]:firstButton())?.click();
      }
      return;
    }
    if(lesson&&(['KeyS','KeyC','KeyR','KeyB','KeyH','ArrowLeft','ArrowRight'].includes(k)||
      (lesson.fixed&&['KeyA','KeyD','Home','End'].includes(k)))) return;
    if(/^Digit[1-5]$/.test(k)&&!e.repeat) {
      const slot=Number(k.at(-1))-1;
      if(e.shiftKey) quickCard(slot);
      else readCard(slot);
      return;
    }
    if(k==='KeyS'&&!e.repeat&&!machine.s.level){market();return;}
    if(k==='KeyH'&&!e.repeat) { handBook(resume,2);return; }
    if(k==='KeyC' && !e.repeat) { workshop(); return; }
    if(k==='KeyR' && !e.repeat) { toggleAuto(); return; }
    if(k==='KeyB' && !e.repeat) { discharge(); return; }
    if(k==='KeyM' && !e.repeat) { e.preventDefault(); goHome(); return; }
    if(document.activeElement===$('aim')&&['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)) {
      e.preventDefault();
      if(!startInput()) return;
      automatic=false;
      sweep=null;
      aimSource='keys';
      machine.aim(k==='Home'?50:k==='End'?W-50:machine.s.aim+(['ArrowRight','ArrowUp'].includes(k)?1:-1)*(W-100)/100);
      visibleFrame=true;
      return;
    }
    if(!['Space','KeyQ','KeyE','KeyA','KeyD','ArrowLeft','ArrowRight'].includes(k)) return;
    e.preventDefault();
    const waking=frozen;
    if(e.repeat||!startInput())return;
    if(!['KeyQ','KeyE'].includes(k)&&(k!=='Space'||fullDrive())) automatic=false;
    keys.add(k);
    const s=machine.s;
    if(k==='KeyQ'||k==='KeyE') slap(k,k==='KeyQ'?1:-1);
    else if(k==='Space') {
      if(sweep) sweep.anchor=s.aim;
      feeds.set(k,s.stats.shots);manualShot(waking);
    }
    else {
      sweep=null;
      aimSource='keys';
      // A tap between two animation ticks must still move the mechanism.
      machine.aim(s.aim+8*(down('KeyD')-down('KeyA')),s.angle+1.5*(down('ArrowRight')-down('ArrowLeft')));
    }
  }
  function device(e) {
    if(lesson||!config.motion||!isLive()||frozen) return;
    const side=shake.sample(e,screen.orientation?.angle??window.orientation??0);
    if(side) machine.bump(side);
  }
  function background() {
    if(!suspended&&finishOffer&&!finishDecided)
      machine.s.choiceMs=Math.ceil(Math.min(CHOICE_MS,Math.max(0,finishAt+CHOICE_MS-performance.now())));
    closeHelp(false);
    release();
    if(!idle&&!demo&&!menu) persist();
    if(!idle) frozen=true;
    automatic=false;
    suspended=true;
    visibleFrame=true;
    audio.silence();
    delta=0;
  }
  function foreground() {
    if(document.hidden) return;
    if(suspended&&finishOffer&&!finishDecided)
      finishAt=performance.now()+(machine.s.choiceMs??CHOICE_MS)-CHOICE_MS;
    suspended=false;
    if(lesson&&!menu) {frozen=false;audio.unlock();}
    prev=performance.now();
    visibleFrame=true;
  }
  function versionText() {
    const meta=document.querySelector('meta[name="application-version"]');
    return meta?.content||'';
  }
  const HELP_NEXT='顔をもう一度で次へ　ほかで終了';
  function helpGeometry() {
    const v=display.view,s=machine.s;
    const el=$('cabinet'),cw=parseFloat(el.style.width)||v.w,ch=parseFloat(el.style.height)||v.h;
    const rect=$('scene').getBoundingClientRect(),sx=rect.width/cw,sy=rect.height/ch;
    const point=(x,y)=>({x:rect.left+x*sx,y:rect.top+y*sy});
    const ellipse=(x,y,rx,ry)=>({kind:'e',x:rect.left+x*sx,y:rect.top+y*sy,rx:rx*sx,ry:ry*sy});
    const dom=(id,pad=6)=>{
      const node=$(id);
      if(!node||node.hidden||!node.getClientRects().length) return null;
      const r=node.getBoundingClientRect();
      if(r.width<1||r.height<1) return null;
      return {kind:'r',x:r.left-pad,y:r.top-pad,w:r.width+pad*2,h:r.height+pad*2};
    };
    const crown=(x,y)=>{
      if(v.mobile){ const k=1000/1536; return [x*k,y*k]; }
      if(v.compact) return [x+(v.w-1536)/2,y];
      return [x,y];
    };
    const game=(x,y)=>point(v.x+x*v.u,v.y+y*v.u);
    const scale=v.mobile?1000/1536:1;
    const faceC=crown(772,130);
    const list=[ellipse(faceC[0],faceC[1],198*scale,138*scale)];
    const add=item=>{ if(item) list.push(item); };
    const topic=readingTopic;
    if(topic==='wallet') add(dom('wallet'));
    else if(topic==='score') add(dom('score'));
    else if(topic==='pressure'||topic==='stroke'){
      const c=crown(GoldRenderer.eyeX(topic),106);
      add(ellipse(c[0],c[1],45*scale,45*scale));
    } else if(topic==='reserve'){
      if(!s.level){
        if(v.mobile) add(ellipse(405,232,76,32));
        else if(v.compact) add(ellipse(v.x/2,84,66,30));
        else add(ellipse(108,267,86,30));
      }
    } else if(topic==='reels'){
      if(GoldBoard.hasReels(s.level)) add(ellipse(v.x+480*v.u,v.y+154*v.rise*v.u,105*v.u,55*v.u));
    } else if(topic==='heat'){
      const c=game(s.aim,34*v.rise);
      add(ellipse(c.x,c.y,88*v.u,74*v.u));
    } else if(topic==='chain'){
      add(ellipse(v.x+480*v.u,v.y+(v.shelf-32)*v.u,190*v.u,52*v.u));
    } else if(topic==='rengeki'){
      add(dom('rengeki')||ellipse(v.x+480*v.u,v.y+(v.shelf-32)*v.u,190*v.u,52*v.u));
    } else if(topic==='pair'){
      add(dom('fan')||dom('deck'));
    } else if(topic==='rhythm'){
      const l=dom('left'),r=dom('right');
      if(l||r){ add(l); add(r); } else add(dom('playfield'));
    } else if(topic==='forge') add(dom('forge-key')||dom('plate'));
    else if(topic==='quota'||topic==='special'){
      add(dom('progress')||dom('plate'));
    } else if(topic==='lead'){
      add(dom('forge-key')||dom('playfield'));
    }
    return {list,face:list[0],canvas:point};
  }
  function helpPath(item) {
    if(item.kind==='e') {
      const {x,y,rx,ry}=item;
      return `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${rx*2} 0a${rx} ${ry} 0 1 0 ${-rx*2} 0Z`;
    }
    const x=item.x,y=item.y,w=item.w,h=item.h,r=Math.min(18,w/2,h/2);
    return `M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+h-r}Q${x+w} ${y+h} ${x+w-r} ${y+h}H${x+r}Q${x} ${y+h} ${x} ${y+h-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`;
  }
  function helpOverlaps(a,b) {
    return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  }
  function positionHelp() {
    if(!reading) return;
    const W=innerWidth,H=innerHeight,g=helpGeometry();
    reading.face=g.face;
    const svg=$('daruma-shade');
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    svg.setAttribute('width',W);svg.setAttribute('height',H);
    // An even-odd cutout nested inside the face would darken the selected eye.
    const holes=(g.list.length===2&&['pressure','stroke'].includes(readingTopic)?g.list.slice(1):g.list).map(helpPath).join('');
    $('daruma-curtain').setAttribute('d',`M0 0H${W}V${H}H0Z${holes}`);
    const rings=[];
    for(const item of g.list) {
      if(item.kind==='e') rings.push(`<ellipse cx="${item.x}" cy="${item.y}" rx="${item.rx}" ry="${item.ry}" fill="none" stroke="#ffe9a0" stroke-width="3" vector-effect="non-scaling-stroke"/>`);
      else { const r=Math.min(18,item.w/2,item.h/2); rings.push(`<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" rx="${r}" fill="none" stroke="#ffe9a0" stroke-width="3" vector-effect="non-scaling-stroke"/>`); }
    }
    $('daruma-rings').innerHTML=rings.join('');
    const bubble=$('daruma-bubble'),text=$('daruma-help-text');
    write(text,reading.line);
    write($('daruma-help-next'),HELP_NEXT);
    bubble.style.left='0px';bubble.style.top='0px';
    const bw=bubble.offsetWidth,bh=bubble.offsetHeight;
    const avoid=g.list.map(item=>item.kind==='e'?{left:item.x-item.rx,top:item.y-item.ry,right:item.x+item.rx,bottom:item.y+item.ry}:{left:item.x,top:item.y,right:item.x+item.w,bottom:item.y+item.h});
    for(const id of ['mute','language']) {
      const n=$(id); if(n&&n.getClientRects().length) avoid.push(n.getBoundingClientRect());
    }
    const face=g.face,fr={left:face.x-face.rx,top:face.y-face.ry,right:face.x+face.rx,bottom:face.y+face.ry};
    const maxW=Math.max(140,Math.min(W-24,(display.view.mobile?360:520)));
    bubble.style.maxWidth=maxW+'px';
    const placedW=Math.min(bw,maxW),placedH=bubble.offsetHeight;
    const candidates=[];
    const centerX=Math.max(12,Math.min(W-placedW-12,(W-placedW)/2));
    candidates.push({left:centerX,top:fr.bottom+10});
    candidates.push({left:centerX,top:Math.min(H-placedH-12,Math.max(12,fr.bottom+6))});
    if(display.view.mobile){
      const glass=parseFloat($('playfield').style.top)||444;
      const glassTop=$('playfield').getBoundingClientRect().top;
      candidates.push({left:centerX,top:Math.max(12,glassTop+placedH*0.5)});
      candidates.push({left:centerX,top:Math.max(12,glassTop+placedH*1.6)});
    }
    candidates.push({left:centerX,top:Math.max(12,H-placedH-12)});
    let pick=candidates.find(c=>{
      const r={left:c.left,top:c.top,right:c.left+placedW,bottom:c.top+placedH};
      return r.left>=0&&r.right<=W&&r.top>=0&&r.bottom<=H&&!avoid.some(a=>helpOverlaps(r,a));
    })||candidates[0];
    bubble.style.left=pick.left+'px';bubble.style.top=pick.top+'px';
  }
  function helpLine(res) {
    reading.line=res.line;
    readingTopic=res.key;
    const text=$('daruma-help-text');
    text.dataset.topic=res.key;
    write(text,res.line);
    write($('daruma-help-next'),HELP_NEXT);
    positionHelp();
  }
  function openHelp(topic=null) {
    if(idle||reading) return;
    release();
    readingReturn=document.activeElement instanceof HTMLElement?document.activeElement:null;
    reading={line:''};readingPointers.clear();readingClick=null;clearTimeout(readingGrace);readingGrace=null;
    $('cabinet').inert=true;
    $('hardware').inert=true;
    $('daruma-help').hidden=false;
    const res=display.barker.ask(machine.s,topic||undefined);
    helpLine(res);
    $('daruma-help').focus({preventScroll:true});
    visibleFrame=true;
  }
  function advanceHelp() {
    if(!reading) return;
    helpLine(display.barker.next(machine.s));
    visibleFrame=true;
  }
  function closeHelp(restore=true) {
    if(!reading) return;
    reading=null;readingPointers.clear();readingClick=null;clearTimeout(readingGrace);readingGrace=null;
    display.barker.dismissHelp();
    $('talk').hidden=true;
    $('daruma-help').hidden=true;
    $('daruma-curtain').setAttribute('d','');
    $('daruma-rings').replaceChildren();
    $('cabinet').inert=false;
    $('hardware').inert=!!menu;
    const back=readingReturn;readingReturn=null;
    if(restore&&back&&back.isConnected&&back.getClientRects().length) back.focus({preventScroll:true});
    else if(document.activeElement===$('daruma-help')) document.activeElement.blur();
    prev=performance.now();
    visibleFrame=true;
  }
  function faceHit(x,y) {
    const f=reading?.face||helpGeometry().face;
    const dx=(x-f.x)/(f.rx||1),dy=(y-f.y)/(f.ry||1);
    return dx*dx+dy*dy<=1;
  }
  function bindHelp() {
    const help=$('daruma-help');
    const stop=e=>{ if(!reading) return; e.stopPropagation(); if(e.cancelable) e.preventDefault(); };
    // Each contact owns its gesture. The layer only closes on a complete,
    // undragged click after every pointer has lifted: drags cancel, a
    // multi-finger session never falls through to the machine, and lifting
    // one finger of two must not act.
    help.addEventListener('pointerdown',e=>{
      if(!reading) return;
      e.stopPropagation();
      readingPointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
      readingClick=null;
      try{help.setPointerCapture(e.pointerId);}catch{}
    },true);
    help.addEventListener('pointermove',e=>{
      if(!reading) return;
      e.stopPropagation();
      const g=readingPointers.get(e.pointerId);
      if(g&&Math.hypot(e.clientX-g.x,e.clientY-g.y)>10) g.moved=true;
    },true);
    const end=e=>{
      if(!reading) return;
      e.stopPropagation();
      if(e.cancelable) e.preventDefault();
      const g=readingPointers.get(e.pointerId);
      readingPointers.delete(e.pointerId);
      if(readingPointers.size>0) return;
      // Capture loss trails the pointerup: a settled click must survive it.
      if(e.type==='lostpointercapture') return;
      if(e.type!=='pointerup'||!g) { readingClick=null; return; }
      if(g.moved) { readingClick=null; return; }
      readingClick=faceHit(e.clientX,e.clientY)?'next':'close';
      // A multi-finger session never synthesizes the click. The layer stays
      // on top for a short grace so nothing can fall through, then closes.
      clearTimeout(readingGrace);
      readingGrace=setTimeout(()=>{ if(reading&&readingClick) closeHelp(); },80);
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture']) help.addEventListener(type,end,true);
    help.addEventListener('click',e=>{
      if(!reading) return;
      e.preventDefault();e.stopPropagation();
      clearTimeout(readingGrace);readingGrace=null;
      const action=readingClick;readingClick=null;
      if(action==='next') advanceHelp();
      else if(action==='close') closeHelp();
    },true);
    help.addEventListener('wheel',stop,{capture:true,passive:false});
    help.addEventListener('contextmenu',stop,true);
    help.addEventListener('dblclick',stop,true);
    window.addEventListener('keydown',e=>{
      if(!reading) return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat) return;
      if(e.code==='Escape') closeHelp();
      else if(['Space','Enter','NumpadEnter'].includes(e.code)) advanceHelp();
      else if(e.code==='Tab') $('daruma-help').focus({preventScroll:true});
    },true);
    window.addEventListener('keyup',e=>{
      if(!reading) return;
      e.preventDefault();e.stopImmediatePropagation();
    },true);
    window.addEventListener('resize',()=>{ if(reading) positionHelp(); });
  }
  function bind() {
    const mute=$('mute');
    function showMute() {
      mute.setAttribute('aria-pressed',String(config.muted));
      mute.title=GoldLanguage.text(config.muted?'消音を解除':'消音');
    }
    showMute();
    mute.onmousedown=e=>e.preventDefault();
    mute.onclick=()=>{
      audio.toggleMute();
      showMute();
      saveSettings();
    };
    $('language').onmousedown=e=>e.preventDefault();
    $('language').onclick=()=>{
      GoldLanguage.toggle();
      showMute();
      GoldGuide.refresh();
      display.level=-1;
      visibleFrame=true;
    };
    bindHelp();
    $('endless').onclick=()=>start(0);
    $('campaign').onclick=selectStage;
    $('record-file').onchange=readRun;
    $('settings').onclick=()=>settings();
    $('help').onclick=()=>{chapter=0;instructions();};
    $('continue').onclick=()=>{ if(save.latest) play(save.latest.level,save.latest); };
    $('nose').onclick=()=>play(0,null,'fever');
    for(const key of document.querySelectorAll('.explain')) key.onclick=()=>{
      if(!isLive()) return;
      openHelp(key.dataset.hint||null);
    };
    $('experience').onclick=trials;
    $('forge-key').onclick=workshop;
    $('shop').onclick=()=>market();
    $('deck').onclick=()=>handBook(resume,1);
    $('drive').onclick=toggleAuto;
    $('blast').onclick=discharge;
    $('playfield').addEventListener('pointerleave',e=>{
      if(!sweep||e.pointerType!=='mouse') return;
      // A pause on the brass surround must not turn an edge crossing into
      // a new aim. Only the time actually spent on the glass counts.
      if(e.timeStamp-sweep.at>=REST_MS) sweep.anchor=machine.s.aim;
      sweep.outside=true;
    });
    $('hardware').addEventListener('pointerover',enterControl);
    $('pause-key').onclick=pause;
    $('home').onclick=goHome;
    $('finish-settle').onclick=settleFinish;
    $('finish-extend').onclick=extendFinish;
    for (const id of ['playfield','fire','left','right','less','more','aim']) bindPointer(id);
    document.addEventListener('keydown',keyboard);
    document.addEventListener('keyup',e=>{
      menu?.exercise?.lift?.(e.code);
      keys.delete(e.code);lift(e.code,true);endFeed(e.code);
    });
    document.addEventListener('click',e=>{
      if(e.target.closest('button:not(#mute)')) { audio.unlock(); audio.sfx('ui'); }
    },true);
    $('game').addEventListener('wheel',e=>{
      if(lesson||!isLive() || !(e.deltaY||e.deltaX)) return;
      e.preventDefault();
      startInput();
      automatic=false;
      machine.aim(machine.s.aim,machine.s.angle+Math.sign(e.deltaY||e.deltaX)*2);
    },{passive:false});
    reducedQuery.addEventListener?.('change',()=>{
      display.reduced=config.reduced||reducedQuery.matches;
      if(display.reduced) display.show.reset();
      visibleFrame=true;
    });
    window.addEventListener('devicemotion',device);
    const resize=()=>{sweep=null;display.resize();visibleFrame=true;};
    new ResizeObserver(resize).observe($('viewport'));
    window.addEventListener('blur',background);
    window.addEventListener('focus',foreground);
    window.addEventListener('pagehide',background);
    window.addEventListener('pageshow',foreground);
    document.addEventListener('visibilitychange',()=>document.hidden?background():foreground());
    document.addEventListener('contextmenu',e=>{if(e.target.closest('#cabinet'))e.preventDefault();});
  }

  function meter(id,n) {
    const el=$(id);
    const str=String(n).padStart(4,'0');
    if(el.textContent===str) return;
    write(el,str);
    el.classList.toggle('long',str.length>4);
    el.classList.toggle('wide',str.length>5);
  }
  function paintStatus() {
    const s=machine.s,ot=O.active(s)?s.overtime:null;
    $('home').hidden=!(lesson||demo);
    meter('balance',idle?INITIAL:s.bank);
    meter('earned',idle?data.best:s.run?J.score(s):s.earned);
    $('balance').classList.toggle('low',!idle&&s.bank<=10);
    $('balance').classList.toggle('paid',!idle&&s.t<flash);
    const badge=$('rengeki');
    if(idle) { badge.hidden=true; return; }
    $('cabinet').classList.toggle('reduced',display.reduced);
    display.preview=paintHand(s,menu?.styleName==='reading-panel'?menu.card:undefined,isLive());
    const mobile=display.view.mobile;
    write($('home'),lesson?'案内終了':demo?'体験\n終了':save.ok?'保存して\n戻る':'台に\n戻る');
    const name=levels[s.level].name;
    paintBuild(s);
    const load=['無限遊戯','高負荷','高速運転'][F.load(s)];
    const special='特殊貨 '+s.build.collected;
    const [mode,progress,objective]=ot?
      ['延長戦','残り '+Math.ceil((ot.until-s.t)/60)+'秒','あと '+Math.max(0,ot.target-(s.run?J.score(s):s.earned))+' 枚 → ＋'+ot.bonus+' 枚']:
      s.run?
      [s.run.floor+'階','回収 '+J.score(s)+'/'+J.target(s.run),objectiveText(s.run,'/')]:
      demo==='forge'?['全自動試演','残り '+Math.ceil(45-s.t/60)+' 秒','']:
      demo?['大当り体験','記録対象外','']:
      s.level?[name,'回収 '+s.earned+'/'+GoldBoard.stageGoal(s),special]:
      [load,'最高回収 '+data.best,special];
    let tip=mobile?'つまみで照準　長押しで連射':'A D 移動　← → 角度　Space 連射　Q E 打撃';
    if(!mobile && aimSource!=='keys' && (s.stats.shots===0||Math.floor(s.t/360)%2)) tip='盤面を押して連射　ホイールで角度調整';
    if(s.level&&s.t<300) tip=levels[s.level].hint;
    const b=s.build;
    if(s.level!==1) tip=b.marks===1?'月護・閉門　右の日を狙え':b.marks===2?'日輪・雷撃　左の月を狙え':
      b.cooldown>s.t?'冷却 '+Math.ceil((b.cooldown-s.t)/60)+' 秒　鋳造輪を狙え':'左から月　右から日　点灯後は福へ';
    if(s.level!==1&&b.lastSeal&&!b.marks&&s.t>=b.cooldown) {
      tip=b.lastSeal===1?'日からなら固定　月からなら振り子':'月からなら固定　日からなら振り子';
    }
    if(s.run&&s.run.done<J.need(s.run)&&!b.marks) tip=J.rooms[s.run.room][2];
    if(b.festival) tip='前夜祭　特殊貨二倍　残り '+Math.ceil(b.festival/60)+' 秒';
    if(!b.cards.length&&s.stats.shots<5&&!b.marks&&!b.open) tip='「改造」で一枚選択　同系二枚で奥義';
    if(s.noticeUntil>s.t) tip=s.message;
    if(!b.open&&!b.marks&&s.noticeUntil<=s.t&&!s.level&&F.slag(s)) tip='焼鉛は釘で精錬不可　鋳造輪を狙え';
    if(F.overheated(s)) tip='過熱・鉛のみ　照準をずらして冷却';
    if(F.ready(b)) tip=F.artName(b)+(mobile||display.view.compact?'　発動可能':'　B / 盤面を右クリック');
    if(b.open) {
      const instruction=GoldBoard.swinging(b)?(b.solo?'振り子・判定中':'振り子・一発勝負'):'福・開門　中央へ';
      tip=instruction+'　残り '+Math.ceil((b.open-s.t)/60)+' 秒';
    }
    if(b.wave) tip=b.wave.power>1?'天照砲・一斉放出':'大放電';
    if(s.fever) tip='黄金大祭　回収二倍　残り '+Math.ceil(s.fever/60)+' 秒';
    if(s.fever>FEVER-201) tip='大当り　払出 ＋'+(500-s.pot)+' 枚　回収二倍';
    if(demo==='fever'&&!s.stats.jackpots) tip='七・七・七を狙え！';
    if(!s.bank) tip=s.rescue?'救命金貨・最後の一押し':'精算中　打撃可能';
    if(J.remaining(s.run)&&!b.open) tip='技 あと'+J.remaining(s.run)+'回　青点灯で同側打撃か札連携';
    if(s.run?.guard&&!b.open&&s.status==='play') tip=GoldGuardian.hint(s);
    if(s.run?.room===9&&!b.open&&s.run.done>=J.need(s.run)) tip='蛇頭達成　回収はあと '+Math.max(0,J.target(s.run)-J.score(s))+' 枚';
    if(!GoldGuardian.timeLeft(s)) tip='時間切れ　最後の精算中';
    if(s.status==='vault') tip='宝物庫　残り '+Math.ceil((s.run.until-s.t)/60)+' 秒　打撃で回収 ＋'+(s.earned-s.run.entry);
    if(ot) tip='延長戦　残り '+Math.ceil((ot.until-s.t)/60)+' 秒　あと '+Math.max(0,ot.target-(s.run?J.score(s):s.earned))+' 枚で ＋'+ot.bonus+' 枚';
    if(frozen) tip=s.run?J.rooms[s.run.room][2]:mobile||display.view.compact?'操作すると再開します':'キー操作・クリックで再開';
    if(finishAt!==null) tip=s.overtime?.result==='timeout'?'延長戦 時間切れ':s.overtime?.result==='success'?'延長戦 成功':'目標達成';
    write($('mode'),mode);
    write($('progress'),progress);
    write($('objective'),objective);
    $('objective').hidden=!objective;
    write($('tip'),tip);
    const ren=F.rengeki(s),showRen=!demo&&s.status==='play'&&(ren.count>0||ren.burst>0);
    badge.hidden=!showRen;
    if(showRen) {
      badge.classList.toggle('burst',ren.burst>0);
      badge.classList.toggle('soon',ren.burst<=0&&ren.count>0&&ren.count<ren.threshold);
      write($('rengeki-count'),'連撃 '+ren.count+' / '+ren.threshold);
      const sec=Math.ceil((ren.burst>0?ren.burst:ren.until)/60);
      write($('rengeki-time'),ren.burst>0?'発動 ×1.5　残り '+sec+' 秒':'あと '+sec+' 秒');
      rengekiPips.forEach((pip,i)=>pip.classList.toggle('lit',i<Math.min(ren.threshold,ren.count)));
    }
    write($('angle'),(s.angle>=.5?'+':'')+Math.round(s.angle)+'°');
    if(mobile||display.view.compact) {
      const pos=(s.aim-50)/(W-100);
      const handle=$('aim-handle');
      if(handle.position!==pos) {
        handle.position=pos;
        handle.style.left=(pos*100)+'%';
        $('aim').setAttribute('aria-valuenow',String(Math.round(pos*100)));
      }
      $('aim').classList.toggle('gripped',held('aim'));
    }
    const strike=GoldMachine.strikeSide(s);
    for(const side of ['left','right']) {
      const el=$(side),lit=strike===(side==='left'?1:-1);
      el.classList.toggle('precise',lit);
      const soon=!lit&&!s.locked&&s.t-s.lastBump>=10&&strike===0&&!menu&&s.status==='play'&&s.phase>=.22&&s.phase<.34&&Math.sign(W/2-s.aim)===(side==='left'?1:-1);
      el.classList.toggle('soon',soon);
      el.classList.toggle('overheat',!!s.locked);
      const remaining=Math.ceil(s.locked/60);
      const cooldown=s.locked?s.locked/GoldMachine.LOCK:Math.max(0,1-(s.t-s.lastBump)/10);
      el.classList.toggle('cooling',cooldown>0);
      if(cooldown) el.style.setProperty('--wind',(1-cooldown)*100+'%');
      const winding=[...charging.values()].find(h=>h.side===(side==='left'?1:-1));
      el.classList.toggle('winding',!!winding);
      const percent=winding?Math.min(100,Math.floor((performance.now()-winding.start)/10)):0;
      if(winding) el.style.setProperty('--wind',percent+'%');
      write(el.querySelector('span'),lit?(winding?'離す':'会心'):side==='left'?'左打':'右打');
      write(el.querySelector('small'),winding?percent+'%':s.locked?remaining+' 秒':side==='left'?'Q':'E');
      el.classList.toggle('pressed',s.t-s.lastBump<8 && (s.side===1)===(side==='left'));
    }
    lesson?.paint(display.view,charging.size>0);
    $('fire').classList.toggle('pressed',held('fire')||held('playfield')||keys.has('Space'));
  }
  // A win latches on the triggering simulation step, even when caused by
  // a card, a key release, or a hit while the draft is open. The banner
  // lives only in the view. A save can resume the deterministic clearing
  // checkpoint, or the completed fork, never a second copy of the payout.
  const CHOICE_MS=10000;
  function countdown(s,ms) {
    write($('finish-clock'),Math.ceil(ms/1000)+(s.run?' 秒後に道選び':' 秒後に自動精算'));
  }
  function showFinishChoice(s,offer) {
    const choice=$('finish-choice');
    if(!offer) { choice.hidden=true; return; }
    write($('finish-reward'),'延長戦 '+offer.seconds+' 秒　あと '+offer.remaining+' 枚で ＋'+offer.bonus+' 枚');
    write($('finish-settle'),'このまま精算');
    write($('finish-extend'),s.bank<1?'所持金なし':'延長戦に挑む');
    $('finish-settle').disabled=false;
    $('finish-extend').disabled=s.bank<1;
    choice.hidden=false;
  }
  function settleFinish() {
    if(finishAt===null||machine.s.status!=='clearing'||finishDecided) return;
    finishDecided='settle';finishSkip=true;visibleFrame=true;
  }
  function extendFinish() {
    if(finishAt===null||machine.s.status!=='clearing'||finishDecided||!finishOffer) return;
    if(suspended||machine.s.bank<1||performance.now()>=finishAt+CHOICE_MS) return;
    const old=finishAt;
    finishAt=null;
    if(!O.enter(machine)) { finishAt=old; return; }
    delete machine.s.choiceMs;
    $('finish-choice').hidden=true;
    $('finish').hidden=true;
    $('hardware').inert=false;
    finishOffer=null;finishDecided=null;finishSkip=false;
    clock=machine.s.t*STEP;
    delta=0;slowUntil=0;
    release();
    automatic=frozen=false;
    if(!demo) persist();
    paintStatus();
    visibleFrame=true;
  }
  function finishFrame(now) {
    const s=machine.s,banner=$('finish');
    const tally=()=>{
      const collected=s.run?J.score(s):s.earned,goal=s.run?J.target(s.run):GoldBoard.stageGoal(s);
      const overtimeText=s.overtime?.result==='success'?'延長戦 成功　＋'+s.overtime.bonus+' 枚':
        s.overtime?.result==='timeout'?'延長戦 時間切れ'+(s.overtime.gap!==undefined?'　あと '+s.overtime.gap+' 枚届かず':'')+'　加算なし':'';
      write($('finish-total'),'回収 '+collected+' / '+goal);
      write($('finish-extra'),overtimeText||(collected>goal?'うち超過 '+(collected-goal)+' 枚':''));
      paintStatus();
    };
    prev=now;
    if(finishAt===null) {
      if(menu) closeMenu();
      release();
      automatic=frozen=false;
      delta=slowUntil=0;
      finishAt=now;
      finishDecided=null;finishSkip=false;
      finishOffer=!demo&&s.status==='clearing'?O.offer(s):null;
      if(finishOffer) {
        const ms=Number.isFinite(s.choiceMs)?Math.max(0,Math.min(CHOICE_MS,s.choiceMs)):CHOICE_MS;
        finishAt=now+ms-CHOICE_MS;
        countdown(s,ms);
      }
      $('hardware').inert=true;
      display.show.reset();
      display.effects=[];
      display.falls=[];
      audio.sfx('floor');
      write($('finish-title'),s.overtime?.result==='timeout'?'延長戦 時間切れ':s.overtime?.result==='success'?'延長戦 成功':s.run?'第 '+s.run.floor+' 階　踏破':'目標達成');
      showFinishChoice(s,finishOffer);
      tally();
      banner.hidden=false;
      if(!demo) persist();
      visibleFrame=true;
    } else if(s.status==='clearing') {
      const hasResult=!!s.overtime?.result;
      if(finishOffer&&!finishDecided) {
        const left=Math.max(0,finishAt+CHOICE_MS-now);
        countdown(s,left);
        if(!left) finishDecided='settle';
      }
      const ready=finishOffer?finishDecided:(hasResult?now-finishAt>=1200:true);
      if(ready) {
        delete s.choiceMs;
        // Spend a bounded portion of this frame on unrendered physics. Even
        // jackpot and rain drops keep their original order, multipliers and RNG.
        const deadline=performance.now()+6;
        do { machine.settleWin(); } while(s.status==='clearing'&&performance.now()<deadline);
        if(s.status!=='clearing') {
          if(!demo) {
            if(s.status==='route') recordFork();
            else recordEnd();
          }
          tally();
          visibleFrame=true;
        }
      }
    }
    if(visibleFrame) {
      display.draw(s,s.t*STEP,0);
      $('talk').hidden=true;
      visibleFrame=false;
    }
    const hold=finishOffer?CHOICE_MS:s.overtime?.result?1200:980;
    if(s.status==='clearing'||now-finishAt<(finishSkip?0:hold)) return;
    banner.hidden=true;
    $('finish-choice').hidden=true;
    finishAt=null;finishOffer=null;finishDecided=null;finishSkip=false;
    clock=s.t*STEP;
    if(demo?.room) practiceResult();
    else if(s.status==='route') routes();
    else result();
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if(reading) { prev=now; if(visibleFrame&&display){ display.draw(machine.s,machine.s.t*STEP,0); visibleFrame=false; } return; }
    if(!suspended&&!idle&&(finishAt!==null||machine.s.status==='clearing')) { finishFrame(now);return; }
    menu?.exercise?.step(now);
    if(suspended || ((menu||frozen)&&!visibleFrame)) { prev=now; return; }
    // Keep the idle dial moving at 30 Hz. On a high-refresh display render
    // only when there is a new 60 Hz mechanical state to show.
    if(idle && !visibleFrame && now-prev<32) return;
    const elapsed=Math.max(0,Math.min(.2,(now-prev)/1000));
    prev=now;
    let dt=frozen?0:menu?0:elapsed;
    if(idle) {
      const s=machine.s;
      if(!display.reduced) clock+=dt;
      s.phase=(clock/3.1)%1;
      s.face=8+70*(.5-.5*Math.cos(s.phase*Math.PI*2));
    } else if(!menu&&!frozen) {
      if(!display.reduced&&machine.s.t<slowUntil) dt*=.45;
      if(lesson?.striking&&charging.size&&GoldMachine.strikeSide(machine.s)===1) dt*=.15;
      delta+=dt;
      if(delta+.00025<STEP && !visibleFrame) return;
      dt=0;
      while(delta+.00025>=STEP&&!menu) {
        control();
        if(machine.s.status==='clearing') { finishFrame(now);return; }
        const before=monitor.start();
        machine.tick();
        monitor.tick(before);
        delta-=STEP;
        dt+=STEP;
        const s=machine.s;
        if(s.status==='clearing') { finishFrame(now);return; }
        if(lesson?.tick()){graduate();break;}
        if(demo?.room&&['route','over'].includes(s.status)){practiceResult();break;}
        if(s.status==='route') { persist();routes();break; }
        if(s.status==='over'||s.status==='clear') { result(); break; }
        if(demo&&!lesson&&!demo.room&&s.t>=(demo==='forge'?45*60:FEVER+ROLL)) { standby(); break; }
      }
      clock=machine.s.t*STEP;
      if(!idle&&!demo&&!menu&&(urgentSave||machine.s.t-lastSave>=(pendingSave?30:75))) persist();
    }
    if(!idle||visibleFrame) paintStatus();
    audio.update(machine.s,playMusic(),!!lesson);
    if(idle) display.preview=undefined;
    display.draw(machine.s,clock,dt,idle);
    monitor.frame(now,machine.s);
    visibleFrame=false;
  }
  art.onload=()=>{
    display=new GoldRenderer(art,festival);
    display.reduced=config.reduced||reducedQuery.matches;
    bind();
    standby();
    if(location.hash==='#tutorial') trials();
    $('loading').hidden=true;
    $('cabinet').hidden=false;
    requestAnimationFrame(frame);
  };
  art.onerror=()=>write($('loading'),'画像を読み込めません');
  art.src='assets/iron.png';
  festival.src='assets/dawn.png';
})();

// The barker reads a live machine, but has no place in the save or the
// simulation. A question can interrupt a quip. Explanations get reading time.
(function(root){
  'use strict';
  const F=root.GoldForge, A=root.GoldFate;
  function hints(s) {
    const b=s.build;
    return {
      wallet:'左の所持金は、今使える枚数じゃ。',
      score:s.run?'右はこの階の回収。支給は別じゃ。':'右は回収の合計。使っても減らんぞ。',
      pressure:F.canBlast(b)?'左目は奥義の圧力。満タンで撃て！':'左目は奥義の圧力。同系二枚で解禁じゃ。',
      stroke:s.fever?'右目は大祭の残り時間じゃ！':'右目は押し台の動きじゃ。青く光ったら離せ！',
      forge:'改造の数字は経験値。貯めると次の一枚じゃ。',
      reserve:s.charge===4?'救命の四灯、残金ゼロで一押しじゃ！':'「命」で緑の灯を四つ。残金ゼロで助けるぞ。',
      reels:b.festival?'前夜祭！特殊貨の回収が倍じゃ。':'絵柄の上は '+b.lights+'/6　あと '+(6-b.lights)+' 灯で特殊貨が倍じゃ！',
      heat:'砲口の六目盛は熱じゃ。狙いをずらせ！',
      chain:'連は続けて回収した数。右はその合計額じゃ。',
      rengeki:'三つの技を続けて当てると連撃。六秒間、回収1.5倍じゃ！',
      rhythm:'狙った側の打撃ボタンが青く光ったら離せ！',
      pair:'連携表で同じ段の左から右へ。六秒以内じゃ！',
      special:'特殊貨の数字は手前に落とした枚数じゃ。',
      quota:'この階は回収とお題、両方を満たすんじゃ。',
      lead:F.has(b,'sieve')?'鉛は零枚。違う釘二本で精錬じゃ！':'鉛は零枚。違う釘三本で精錬じゃ！',
    };
  }

  function create() {
    let voice=null,index=0,strikeAt=-1;
    const seen=new Set();
    const listFor=s=>['pressure','stroke','wallet','score',...(!s.level?['reserve']:[]),
      ...(root.GoldBoard.hasReels(s.level)?['reels']:[]),...(s.build.cards.length<6?['forge']:[]),
      ...(s.build.cards.length<3?['heat']:[]),s.run?'quota':'special','chain',
      ...(F.rengeki(s).count>0||F.rengeki(s).burst>0?['rengeki']:[]),'rhythm','pair'];
    function say(s,line,mood,priority=1,duration=143,topic='') {
      if(voice&&priority<6) {
        if(voice.line===line&&voice.until+170>s.t) return;
        if(voice.until>s.t&&(priority<voice.priority||priority===voice.priority&&voice.until>s.t+65)) return;
      }
      voice={line,mood,priority,topic,until:s.t+duration};
      if(topic) seen.add(topic);
    }
    function ask(s,topic) {
      const list=listFor(s);
      const key=topic||list[index++%list.length];
      const line=hints(s)[key];
      say(s,line,null,6,260,key);
      return {key,line};
    }
    function next(s) {
      const list=listFor(s),cur=voice?.topic,i=list.indexOf(cur);
      const key=list[i<0?index++%list.length:(i+1)%list.length];
      const line=hints(s)[key];
      say(s,line,null,6,260,key);
      return {key,line};
    }
    function coachStrike(s,side) {
      if(s.aim===480) say(s,'中央では光らん。まず左右どちらかを狙え！',null,4,170,'center');
      else if((s.aim-480)*side>0) say(s,s.aim<480?'左を狙ったら左打じゃ！':'右を狙ったら右打じゃ！',null,4,163,'side');
      else if(!seen.has('hit')) say(s,hints(s).rhythm,null,4,184,'rhythm');
    }
    function read(s) {
      // Warn before the first few forward strokes, while there is still
      // time to hold the key. Asking a question takes precedence.
      if(s.status==='play'&&s.stats.shots&&!s.locked&&s.aim!==480&&s.phase<.22&&
         !seen.has('rhythm')&&!seen.has('hit')) say(s,hints(s).rhythm,null,3,186,'rhythm');
      if(s.status==='play'&&!seen.has('pair')&&s.fate.hand.length>1) {
        const pair=A.pairing(s);
        if(pair&&!pair.seconds) say(s,A.cards[pair.from][0]+' → '+A.cards[pair.to][0]+'\n六秒以内で連携じゃ！','wink',3,213,'pair');
      }
      if(!voice||voice.until<=s.t) return null;
      if(voice.topic==='reels'&&voice.priority!==5) voice.line=hints(s).reels;
      return voice;
    }
    function event(s,k,p) {
      const coach=(key,priority=2)=>{
        if(!seen.has(key)) say(s,hints(s)[key],null,priority,232,key);
      };
      const bark=(...args)=>say(s,...args);
      if(k==='fire') {
        if(s.stats.shots===1) coach('wallet');
        if(s.stats.shots===3&&s.aim===480&&!seen.has('center')&&!seen.has('hit')) coachStrike(s,1);
        if(p.overheated) {
          if(F.overheated(s)) bark('砲口が真っ赤じゃ。場所を変えい！','laugh',4,188,'heat');
          else if(!seen.has('slag')) bark('赤い傷の鉛は釘で直らんぞ。','watch',3,190,'slag');
        } else if(p.kind==='lead') coach('lead',3);
        if(s.bank===10) bark('あと十枚かい？','laugh',3);
      }
      if(k==='card') coach(p.n===2?'pressure':'forge');
      if(k==='draft'&&F.canChoose(s.build)) bark('改造が光ったぞ。次の一枚じゃ！','wink',2,185,'forge');
      if(k==='charged') bark('左目が満タンじゃ。奥義を撃て！',null,4,186,'pressure');
      if(k==='target'&&p.kind==='charge') {
        if(s.charge===4) bark(hints(s).reserve,'star',4,212,'reserve');
        else coach('reserve',3);
      }
      if(k==='target'&&p.kind==='strike') {
        strikeAt=s.t;
        bark('会心じゃ！狙った列を強く押したぞ！','star',5,136,'hit');
      }
      if(k==='target'&&p.kind==='guardian'&&s.run?.room===9&&s.run.done===root.GoldJourney.need(s.run))
        bark('頭はもう十分じゃ！あとは手前に落とせ！','star',5,162);
      if(k==='bump'&&s.t!==strikeAt&&!seen.has('miss')&&s.aim!==480&&(s.aim-480)*p<0)
        bark('今のは普通打。青く光る間に離すんじゃ！',null,4,196,'miss');
      if(k==='spin') bark('さあ、賽は投げた','watch',3,117);
      if(k==='open') bark('今だ、福を射抜け！','wink',4);
      if(k==='shut') bark('おや、惜しいねえ','laugh',2);
      if(k==='phase') bark(p===3?'最終相、参るぞ！':'第弐相、開幕！','shock',4,100);
      if(k==='theft') bark('一枚、頂いたぞ','laugh',2,85);
      if(k==='deadline') bark('時間切れじゃ！','shock',4,90);
      if(k==='topple') bark('わしの塔がっ！','shock',3);
      if(k==='loss'&&p.item) bark('そいつは頂くぞ','laugh',2);
      if(k==='pickup') bark('宝を取られたか！','shock',2);
      if(k==='pay'&&p.coin) {
        if(s.build.chain>=3) coach('chain');
        else if(F.activeCoin(p.coin.kind)&&!s.run) coach('special');
        else coach('score');
        if(p.amount>=5) bark('持っていきおった','shock');
      }
      if((k==='discard'||k==='arcana')&&voice?.topic==='pair'&&voice.priority<5) voice=null;
      if(k==='arcana') {
        const pair=A.pairing(s);
        if(pair?.from===p&&pair.seconds) {
          const line=pair.to===undefined?'連携表で相手を探せ！':'次は「'+A.cards[pair.to][0]+'」\n六秒以内で連携じゃ！';
          bark(line,'watch',4,200,'pair');
        } else bark('その札を切るか！','watch');
      }
      if(k==='link') {
        const [,,name,effect]=A.chains[p];
        bark(name+'連携！'+effect+'！','star',5,155,'pair');
      }
      if(k==='award') {
        if(p==='grand') bark('大当り！右目が大祭の残り時間じゃ。','star',5,202,'stroke');
        else if(s.build.lights<5&&!seen.has('reels')) coach('reels',4);
        else bark(p==='miss'?'残念、またおいで':'やりおるな！',p==='miss'?'laugh':'star',3,158);
      }
      if(k==='festival') bark('六灯そろった！六秒間、特殊貨が倍じゃ。','star',5,208,'reels');
      if(k==='blast') bark('こいつは一大事！','shock',4);
      if(k==='rescue') bark('緑の四灯で救命金貨じゃ！','shock',5,169,'reserve');
      if(k==='route') {
        if(s.run.room===9) bark('胴を避けて、頭に投じた金貨を当てろ！','watch',4,210);
        else if(!seen.has('quota')) coach('quota',3);
        else bark('次は '+root.GoldJourney.rooms[s.run.room][0]+' だ','wink',3);
      }
    }
    function dismissHelp() {
      if(voice?.priority===6) voice=null;
    }
    return {ask,next,event,read,coachStrike,dismissHelp};
  }
  root.GoldDaruma={create};
})(globalThis);

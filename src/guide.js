// Native offline screenshots of the same cabinet, captured by tools/guide.py.
// Marker anchors are percentages of a specific photograph, never screen pixels.
(function(root) {
  'use strict';
  const photos={
    bed:['assets/guide/bed.jpg'], gates:['assets/guide/gates.jpg'], heat:['assets/guide/heat.jpg'],
    touch:['assets/guide/touchja.jpg','assets/guide/touchzh.jpg'],
    keys:['assets/guide/keysja.jpg','assets/guide/keyszh.jpg'],
    dial:['assets/guide/dialja.jpg','assets/guide/dialzh.jpg'],
    hands:['assets/guide/handsja.jpg','assets/guide/handszh.jpg'],
    combo:['assets/guide/comboja.jpg','assets/guide/combozh.jpg'],
    strike:['assets/guide/strikeja.jpg','assets/guide/strikezh.jpg'],
    unlit:['assets/guide/unlitja.jpg','assets/guide/unlitzh.jpg'],
    route:['assets/guide/routeja.jpg','assets/guide/routezh.jpg']
  };
  const touch=['操作','つまみで狙う','touch',[
    [38,82,47,82,'照準','下のつまみを左右に。両端の矢印で角度を変える。'],
    [67,26,61,17,'投入','短く押すと一枚。長押しで連射。盤面のドラッグは照準だけ。'],
    [94,33,89,23,'打撃','狙った側を長押し。青く光った瞬間に離すと会心打。']
  ]];
  const keys=['操作','照準と投入','keys',[
    [52,44,55,67,'照準','マウスで狙い、矢印かホイールで角度調整。'],
    [78,42,78,65,'投入','左クリックかスペースキーで投入。押したまま動かして連射。'],
    [16,28,10,28,'打撃','左打は Q、右打は E。青く光ったら離す。']
  ]];
  const chapters=[
    ['回収','手前に落とす','bed',[
      [9,21,19,20,'投入','狙った列に投入。上の段から下の段へ金貨を押し出す。'],
      [40,92,48,93,'手前','金の矢印から落ちた分だけ所持金が増える。宝物もここへ。'],
      [87,65,97,64,'両脇','赤い穴に落ちたら没収。鍵で左右を閉じよう。']
    ]],
    touch,
    ['抽選','月・日から福へ','gates',[
      [15,34,23,43,'月','砲口を左の青帯に移し、月に当てる。'],
      [85,34,77,43,'日','右の金帯から日を狙う。どちらが先でも開門。'],
      [59,80,52,74,'福','両方が点いたら新しく投入。福に当てて抽選！']
    ]],
    ['点灯','六つの灯と砲口','heat',[
      [15,23,24,9,'熱','砲口の横は連射の熱。六つ埋まったら狙いをずらす。'],
      [52,23,42,11,'予告','次は割れた鉛。価値はゼロ。赤い傷がなければ異なる釘三本で精錬。'],
      [67,56,60,67,'前夜祭','大当り以外の抽選ごとに一灯。六灯で六秒間、特殊貨が倍に。']
    ]],
    ['計器','左と右の読み方','dial',[
      [6,29,9,42,'所持金','今使える枚数。投入で減り、手前の回収で増える。'],
      [93,29,91,42,'回収','今までの収入。巡礼ではこの階の回収を数える。'],
      [36,38,37,50,'命','無限遊戯で「命」に当てて四灯。残金ゼロで救命金貨が出る。']
    ]],
    ['改造','奥義を撃つ','dial',[
      [6,78,12,84,'改造','数字は経験値。光ったら三択から一枚。'],
      [36,8,43,14,'左目','同系二枚で解禁。圧力が満ちたら奥義ボタン、B キーか盤面を右クリック。'],
      [64,8,57,14,'右目','押し台に合わせて動く。大祭中は残り時間。達磨を押すと解説。']
    ]],
    ['手札','塔から力へ','hands',[
      [7,72,9,48,'発見','鈴を手前へ。左の連携表で相手を確認。'],
      [15,31,21,39,'先','金の「先」から一枚。塔を出して金貨塔を落とす。'],
      [51,30,46,37,'続','六秒以内に力で塔を崩す。雷火連携で雷も落ちる。']
    ]],
    ['連携','女教皇から戦車へ','combo',[
      [8,74,9,46,'起点','同じ段の左から一枚。ここでは女教皇を使用済み。'],
      [35,33,30,37,'続','青枠から一枚。戦車で機巧連携、浄化と補充。'],
      [88,70,75,73,'残り時間','制限は六秒。矢印ボタンで光った札をすぐに出せる。']
    ]],
    ['会心','青く光ったら離す','strike',[
      [23,67,16,74,'同じ側','左を狙って左打を押す。右なら右打。真ん中では光らない。'],
      [54,27,56,49,'青い光','押し台の矢印とボタンが光る間に離す。消えていれば普通打。'],
      [70,81,60,75,'会心','狙った列を強く押す。溜め打ちも重なる。']
    ]],
    ['分岐','任務と報酬を比べる','route',[
      [42,31,25,33,'任務','回収額とお題を両方達成。難路には追加の条件も。'],
      [42,64,29,62,'報酬','支給は出発時に加算。台上の宝物や金貨は手前に落とす。'],
      [92,91,83,91,'出発','必要なら先に一か所寄り道。進みたい道を押して出発。']
    ]]
  ];
  function refresh() {
    for(const photo of document.querySelectorAll('#panel.manual .lesson img')) {
      const [ja,zh]=photos[photo.dataset.frame];
      photo.src=document.documentElement.lang==='zh-CN'&&zh?zh:ja;
    }
  }
  function page(index,phone) {
    const [,title,frame,marks]=index===1&&!phone?keys:chapters[index];
    const nav=chapters.map(([label],i)=>'<button aria-pressed="'+(i===index)+'">'+label+'</button>').join('');
    const badge=i=>'<i class="point p'+i+'" aria-hidden="true">'+(i+1)+'</i>';
    const arrows=marks.map(([x,y,X,Y],i)=>
      '<line class="p'+i+'" x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" vector-effect="non-scaling-stroke"/>').join('');
    const pins=marks.map(([x,y],i)=>'<span style="left:'+x+'%;top:'+y+'%">'+badge(i)+'</span>').join('');
    const notes=marks.map(([,,,,label,desc],i)=>'<div>'+badge(i)+'<span><b>'+label+'</b>　'+desc+'</span></div>').join('');
    const practice=frame==='strike'||frame==='combo'?'<footer class="exercise" data-kind="'+frame+'">'+
      '<output aria-live="polite"></output>'+(frame==='strike'?
        '<button aria-keyshortcuts="Q">左打　Q</button>':
        '<button>女教皇</button>'+root.GoldHand.arrow()+'<button>戦車</button>')+'</footer>':'';
    const picture='<figure><img alt="" data-frame="'+frame+'">'+
      (frame==='strike'?'<img alt="" data-frame="unlit">':'')+
      '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">'+arrows+'</svg>'+pins+'</figure>';
    return {title,combo:frame==='combo'||frame==='hands',html:'<nav class="lessons" aria-label="遊び方">'+nav+'</nav><section class="lesson">'+
      picture+'<div class="notes">'+notes+practice+'</div></section>'};
  }
  // Only the parts being taught run on this private machine. No live input,
  // wallet, audio, saved RNG or normal session clock is used by the exercises.
  function exercise() {
    const bar=document.querySelector('#panel.manual .exercise');
    if(!bar) return;
    const [first,last]=bar.querySelectorAll('button');
    const caption=bar.querySelector('output'),write=root.GoldLanguage.write;
    const strike=!last,figure=document.querySelector('.lesson figure');
    const label=navigator.maxTouchPoints>0?'左打':'左打　Q';
    const startText=strike?'長押しで練習':'二枚で練習';
    let m,origin,contact,success=false;
    function reset(text=startText) {
      m=null;contact=null;
      first.classList.remove('lit','held');
      last?.classList.remove('lit');
      figure.classList.remove('unlit');
      write(caption,text);
      if(strike) write(first,label);
    }
    function start(id) {
      if(m) return;
      success=false;
      m=new root.GoldMachine.Machine({seed:3309,emit:(k,p)=>{
        if(k==='link'||k==='target'&&p.kind==='strike') success=true;
      }});
      origin=performance.now();
      contact=id;
      if(strike) {
        m.aim(218);
        first.classList.add('held');
        write(caption,'青くなるまで待て');
        figure.classList.add('unlit');
      } else {
        for(const card of [2,7]) root.GoldFate.acquire(m.s.fate,card);
        m.useCard(2);
        last.classList.add('lit');
        step(origin);
      }
    }
    function step(now) {
      if(!m) return;
      const tick=Math.floor((now-origin)/1000/root.GoldMachine.STEP);
      if(strike) {
        while(m.s.t<tick) { m.s.t++;m.stroke(); }
        const lit=root.GoldMachine.strikeSide(m.s)===1;
        if(first.classList.contains('lit')===lit) return;
        figure.classList.toggle('unlit',!lit);
        first.classList.toggle('lit',lit);
        write(first,lit?'離す':label);
        write(caption,lit?'今じゃ！':'次の青を待て');
      } else {
        m.s.t=Math.max(0,tick);
        const pair=root.GoldFate.pairing(m.s);
        if(!pair) reset('時間切れ。もう一度');
        else write(caption,'残り '+pair.seconds+' 秒');
      }
    }
    function lift(id) {
      if(!m||contact!==id) return;
      m.bump(1,performance.now()-origin);
      reset(success?'会心！　成功':'普通打。青で離そう');
    }
    reset();
    if(!strike) {
      first.onclick=()=>start();
      last.onclick=()=>{
        step(performance.now());
        if(!m) { write(caption,'先に女教皇を');return; }
        m.useCard(7);
        reset(success?'機巧連携！':'時間切れ。もう一度');
      };
      return {step,reset};
    }
    first.onpointerdown=e=>{
      if(e.button!==0||m) return;
      e.preventDefault();first.setPointerCapture(e.pointerId);start(e.pointerId);
    };
    first.onpointerup=e=>lift(e.pointerId);
    first.onlostpointercapture=first.onpointercancel=e=>{if(contact===e.pointerId) reset();};
    first.onclick=e=>{ if(!e.detail) m?lift('click'):start('click'); };
    return {step,reset,lift,press(e){
      if(e.code!=='KeyQ'&&!(document.activeElement===first&&['Space','Enter'].includes(e.code))) return false;
      e.preventDefault();
      if(!e.repeat) start(e.code);
      return true;
    }};
  }
  root.GoldGuide={page,refresh,exercise};
})(globalThis);

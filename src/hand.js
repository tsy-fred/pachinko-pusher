(function(root) {
  'use strict';
  const A=root.GoldFate;
  const $=id=>document.getElementById(id);
  const serial='0 I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' ');
  const art=id=>'<i class="picture" style="--cx:'+((id%5)*25)+'%;--cy:'+Math.floor(id/5)*25+'%"></i>';
  const arrow=(left=false,die='pointer')=>'<svg aria-hidden="true" class="arrow'+(left?' reverse':'')+'"><use href="#'+die+'"/></svg>';
  const {family}=A;
  const cardName=id=>A.cards[id][0];
  function badge(id) {
    const i=family(id);
    if(i<0) return '';
    const start=A.chains[i][0].includes(id);
    return '<strong aria-hidden="true" class="crest '+(start?'start':'finish')+'" style="--cx:'+((i+2)*25)+'%;--cy:100%"><i class="picture"></i>'+arrow(!start)+'</strong>';
  }
  const face=id=>art(id)+badge(id)+'<em>'+serial[id]+'</em><b class="'+(id===12?'long':'')+'">'+A.cards[id][0]+'</b>';
  const risk=id=>[0,4,7,12,13,15,21].includes(id);
  const tag=id=>risk(id)?'代償あり':'一回限り';
  function book(album,f) {
    const pages=[0,1,2,-1].map(i=>{
      const title=A.chains[i]?.[2]||'単独';
      return '<h3>'+title+'</h3><div class="index">'+A.cards.map(([name,,body],id)=>{
        if(family(id)!==i) return '';
        const seen=album.includes(id), held=f?.hand.includes(id);
        const pair=A.chains[i]?.slice(0,2).find(list=>!list.includes(id));
        const note=pair?'　'+arrow(!A.chains[i][0].includes(id))+pair.map(j=>A.cards[j][0]).join('・'):'';
        return '<div class="'+(seen?'':'unknown')+'">'+art(id)+'<p><b>'+serial[id]+'　'+name+
          (held?' ◆ 手札':f?.pool?.includes(id)?' ◆ 解禁':'')+'</b>　'+(seen?body+note:'未収集・鈴か商店')+'</p></div>';
      }).join('')+'</div>';
    }).join('');

    const treasure=Object.entries(A.items).map(([item,[title,text,color]])=>
      '<div><canvas width="162" height="162" data-treasure="'+item+'" aria-hidden="true"></canvas>'+
      '<span><b style="color:'+color+'">'+title+'</b>'+text+'</span></div>').join('');
    const combo=A.chains.map(([a,b,name,effect])=>{
      const group=ids=>'<span>'+ids.map(i=>'<i class="'+(f?.hand.includes(i)?'in-hand':'')+'">'+art(i)+cardName(i)+'</i>').join('')+'</span>';
      return '<div class="combo"><b>'+name+'　'+effect+'</b><div>'+group(a)+arrow()+group(b)+'</div></div>';
    }).join('');
    return [
      ['宝物','<h3>宝物は手前に落とせ。両脇は没収。</h3><div class="treasures">'+treasure+'</div>'],
      ['連携','<p>同じ段から二枚。改造なしでも連携できる。</p>'+
        '<div class="order"><b>先に一枚</b><em>六秒以内</em><b>次に一枚</b></div>'+combo+
        '<p class="minor">別の起点を出すと組み直し。同系の改造で強化。</p>'],
      ['運命札','<p>手札は五枚まで。タップで詳細。不要な札は捨てられる。</p>'+
        '<p class="minor">鈴か商店で発見。補充は今局の解禁札のみ。</p>'+pages]
    ];
  }
  function sequence(id,s) {
    const row=A.chains[family(id)];
    if(!row) return '';
    const [first,last,name,effect]=row;
    const icons=ids=>ids.map(i=>s.fate.hand.includes(i)?'<em>'+cardName(i)+'</em>':cardName(i)).join('・');
    const start=first.includes(id),ready=A.link(s,id)>=0;
    const lead=start?cardName(id):ready?cardName(s.fate.setup):icons(first);
    const follow=start?icons(last):cardName(id);
    const seconds=ready?Math.ceil((s.fate.until-s.t)/60)+' 秒':'六秒以内';
    return '<div class="sequence"><strong>'+name+'連携　'+seconds+'</strong>　'+effect+
      '<div>'+lead+arrow()+follow+'</div></div>';
  }
  function focus(id,s) {
    const [,brief,desc]=A.cards[id];
    const stop=A.blocked(s,id);
    const gone=Math.floor(s.bed.filter(c=>!c.item&&c.kind!=='heavy').length/2);
    const stats={
      12:'赤い印の '+gone+' 枚消失 → 金雨 '+(gone+12)+' 枚',
      13:'赤い印の十二枚を失う',
      15:'回収二倍と祭の倍率は重複しない',
      20:'奪還できる金貨　'+Math.min(24,s.fate.lost)+' 枚',
      21:'手札 '+(s.fate.hand.length-1)+' 枚 → 伍 '+(s.fate.hand.length-1)*2+' 枚',
    };
    return '<div class="reading"><div class="tarot">'+face(id)+'</div><section><b>'+brief+'</b><small class="'+(risk(id)?'danger':'')+'">'+tag(id)+'</small>'+
      '<p>'+desc+'</p>'+(stop?'<p class="danger">'+stop+'</p>':stats[id]?'<p class="minor">'+stats[id]+'</p>':'')+sequence(id,s)+'</section></div>';
  }
  function mount(select,quick,invalidate) {
    const tip=document.createElement('aside');
    tip.id='card-tip';
    tip.hidden=true;
    $('hand').append(tip);
    let previous='';
    const cast=$('cast'),castName=cast.querySelector('span');
    const [hint,link,follow]=$('supply-tip').children;
    const buttons=[];
    let hovered=-1;
    for(let i=0;i<A.CAP;i++) {
      const button=document.createElement('button');
      button.className='tarot';
      button.setAttribute('aria-keyshortcuts',String(i+1));
      let mouse=false;
      button.onpointerdown=e=>{ mouse=e.pointerType==='mouse'; };
      button.onclick=e=>e.detail&&mouse?quick(i):select(i);
      button.oncontextmenu=e=>{
        e.preventDefault();
        if(mouse&&e.button===2) quick(i,true);
      };
      button.onpointerenter=e=>{ if(e.pointerType==='mouse') { hovered=i; invalidate(); } };
      button.onpointerleave=()=>{ hovered=-1; invalidate(); };
      $('fan').append(button);
      buttons.push(button);
    }
    const update=root.GoldLanguage.write;
    return function paint(s,preview,live) {
      const f=s.fate,pair=A.pairing(s);
      const pending=!!pair?.seconds;
      if(!live) hovered=-1;
      const card=f.hand[hovered];
      tip.hidden=card===undefined;
      if(!tip.hidden) {
        preview=card;
        const html=focus(card,s)+'<footer>左クリックで使用、右クリックで捨てる</footer>';
        if(previous!==html) {
          tip.innerHTML=previous=html;
          root.GoldLanguage.translate(tip);
        }
      }
      buttons.forEach((el,i)=>{
        const id=f.hand[i];
        if(el.slotId!==id||!el.hasChildNodes()) {
          el.slotId=id;
          el.removeAttribute('title');
          el.removeAttribute('aria-label');
          if(id===undefined) {
            el.innerHTML='<svg aria-hidden="true"><use href="#slot"/></svg>';el.disabled=true;
            el.setAttribute('aria-label','空き');
          } else {
            const mark=A.chains[family(id)];
            const step=mark?'<i class="step" aria-hidden="true">'+(mark[0].includes(id)?'先':'続')+'</i>':'';
            el.innerHTML=face(id)+'<span>'+(i+1)+'</span>'+step;
            el.disabled=false;
            const chain=A.chains[family(id)];
            const role=chain?'　'+chain[2]+(chain[0].includes(id)?'・起点':'・連携'):'';
            el.setAttribute('aria-label',(i+1)+'　'+A.cards[id].join('　')+role);
          }
          root.GoldLanguage.translate(el);
        }
        const follow=pair&&pair.group[1].includes(id)&&!A.blocked(s,id);
        el.classList.toggle('starter',!!pair&&!pending&&pair.from===id);
        el.classList.toggle('partner',!!follow&&!pending);
        el.classList.toggle('linked',!!follow&&pending);
        el.classList.toggle('risk',risk(id));
        el.classList.toggle('sacrifice',(preview===0||preview===21)&&id!==undefined&&id!==preview);
      });
      update($('hand-count'),f.hand.length+' / '+A.CAP);
      const next=pending?pair.to:pair?.from??f.hand.find(id=>!A.blocked(s,id))??f.hand[0];
      $('shop').hidden=!!s.level;
      cast.hidden=next===undefined;
      if(cast.slotId!==next||cast.run!==f) {
        cast.run=f; cast.slotId=next;
        cast.onclick=()=>quick(f.hand.indexOf(next));
        cast.removeAttribute('aria-label');
        if(next!==undefined) cast.setAttribute('aria-label','すぐに使う　'+A.cards[next][0]);
        root.GoldLanguage.translate(cast);
      }
      cast.classList.toggle('linked',pending);
      update(castName,next===undefined?'':cardName(next));
      const bonus=f.debt?'鉛の代償　残り '+f.debt+' 投':f.rapid>s.t?'高速　残り '+Math.ceil((f.rapid-s.t)/60)+' 秒':
        f.fold>s.t?'釘収納　残り '+Math.ceil((f.fold-s.t)/60)+' 秒':f.purify?'浄化　残り '+f.purify+' 投':'';
      const fallback=f.held?'札を使うと自動補充':next===undefined?'鈴を手前へ':A.cards[next][1];
      const sequel=pair?.to===undefined?'':cardName(pair.to);
      const lead=pair?(pending?pair.group[2]+' '+pair.seconds+' 秒'+(sequel?'':'　接続不可'):'先に '+cardName(pair.from)):
        A.cards[card]?.[1]||bonus||fallback;
      $('supply-tip').classList.toggle('counting',pending);
      update(hint,lead);
      link.toggleAttribute('hidden',!sequel);
      update(follow,sequel);
      return preview;
    };
  }
  root.GoldHand={mount,book,focus,art,arrow};
})(globalThis);

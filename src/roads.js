// A fork has two committed exits and one optional stop. All submenus use
// the same machine and return to the same offers, without rolling again.
(function(root){
  'use strict';
  const E=root.GoldExpedition,J=root.GoldJourney,A=root.GoldFate;
  function goal(n) {
    const sequence=(...words)=>words.join(GoldHand.arrow());
    const objective=['福に命中','鋳造',sequence('月','日','福'),sequence('日','月','福'),
      '宝物回収','特殊貨回収','福に命中','鋳造','塔を崩す','蛇頭に命中','塔を崩す',sequence('鋳造','福','倒塔')][n.room];
    return objective+(n.room===11?'':' × '+J.need(n));
  }
  root.GoldRoads=function(machine,{dialog,persist,enter,exportRun,goHome,floorBest}){
    function steps(r,bank) {
      const base=r.floor-r.floor%4;
      const end=base+4;
      return '<div class="steps">'+[1,2,3,4].map(i=>{
        const n=base+i;
        return '<i class="'+(n<=r.floor?'past':n===r.floor+1?'now':'')+'">'+(n<=r.floor?'✓':n)+'</i>';
      }).join('')+'<b>'+J.rooms[J.guardian(end)][0]+'</b><span><svg aria-hidden="true"><use href="#token"/></svg>所持金 '+bank+'</span></div>';
    }
    function roadMap(path=[0,0,0,0]){
      let r=machine.s.run;
      const trail=[...(r.history||[]),r.room].map(i=>J.rooms[i][0]).join(' → ');
      const rows=path.map((pick,depth)=>{
        const exits=r.choices.map((v,i)=>'<button data-step="'+depth+'" data-exit="'+i+'" aria-pressed="'+(i===pick)+'">'+
          (J.boss(v)?'★★★':v.elite?'★★':'★')+' '+J.rooms[v.room][0]+'<small>'+GoldBoard.layoutNames[v.layout]+' ・ '+J.gifts[v.gift][0]+'</small></button>').join('');
        r=J.branch(r,pick);
        return '<div><span>'+r.floor+'階<br>'+E.stops(r).map(i=>E.sites[i]).join('・')+'</span>'+exits+'</div>';
      }).join('');
      dialog('巡礼絵図','<p>第 '+machine.s.run.floor+' 階　踏破</p><p class="minor">'+trail+'</p><div class="road-map preview">'+rows+'</div>',
        [['分岐に戻る',routes,'green']],routes,0,'routes');
      for(const button of document.querySelectorAll('[data-step]')) button.onclick=()=>{
        path[+button.dataset.step]=+button.dataset.exit;
        roadMap(path);
      };
    }
    function stop(site){
      const s=machine.s,r=s.run;
      const charm=J.charms[E.gift(r)];
      const details=['金貨で機関や手札を整える。',charm[1]+(r.charms.length===3?'　交換・'+J.charms[r.charms[0]][0]:''),
        '強化点は改造の装備一覧で使用。交換時も強化を引き継ぐ。',
        '危険な道は二分の一で大判の雨。外れは次の八投が鉛。','投入は休み。照準を合わせて叩き、手前に落とせ。'];
      const actions=E.options(s,site).map(([name,cost],index)=>[name+'　'+(cost?cost+' 枚 → '+(cost>s.bank?'不足':s.bank-cost):'無料'),()=>{
        if(!E.visit(machine,site,index)) return;
        persist();
        if(s.status==='vault'){
          enter();
        }else routes();
      },'amber line',cost>s.bank?'disabled':undefined]);
      dialog(E.sites[site],'<p>'+details[site]+'</p><p>所持金 '+s.bank+' 枚　寄り道は一度だけ</p>',
        [...actions,['戻る',routes]],routes,0,'routes');
    }
    function details() {
      const s=machine.s,r=s.run;
      const rows=r.choices.map((_,i)=>{
        const n=J.preview(r,i),[name,,rule]=J.rooms[n.room],charm=J.charms[n.charm];
        return '<section class="itinerary"><b>'+name+'　'+GoldBoard.layoutNames[n.layout]+'</b>'+
          '<p>'+rule+'</p>'+(J.challenge(n)?'<p>会心打か札連携 × '+J.challenge(n)+'</p>':'')+
          (n.gift===0?'<p>路銀　支給額に今回の増額分を含む。</p>':'')+
          (n.gift===2&&!J.rewards(s,n).mallet?'<p>台が満杯のため小槌なし。</p>':'')+
          (charm?'<p>御守「'+charm[0]+'」　'+charm[1]+'</p>':'')+'</section>';
      }).join('');
      dialog('道の詳細','<p>第 '+r.floor+' 階　'+J.rooms[r.room][0]+'　回収 '+J.score(s)+' 枚</p>'+
        rows+'<p class="minor">支給は出発時に加算。台上の金貨と宝物は手前に落とすと獲得。</p>',
        [['分岐に戻る',routes,'green']],routes,0,'routes');
    }
    function sign(s,n) {
      const loot=J.rewards(s,n),{cards,held}=J.previewCards(s.fate,n);
      const relic=J.charms[n.charm],skill=J.challenge(n);
      const name=J.rooms[n.room][0].replace('門番・','');
      const art=cards[0]??relic?.[2]??[11,1,18,19,7,10,15,13,16,9,4,21][n.room];
      const field=[loot.bell&&'鈴',loot.mallet&&'小槌',loot.ten&&'拾',loot.five&&'伍 × '+loot.five].filter(Boolean);
      const bonus=[
        n.gift===0&&'毎階 ＋4 込み',
        loot.xp&&'改造 ＋'+loot.xp,
        field.length&&'台上　'+field.join('・'),
        cards.length&&'手札　'+cards.map(id=>A.cards[id][0]).join('・'),
        held&&'補充予約 ＋1',
        relic&&'御守　'+relic[0]
      ].filter(Boolean);
      const card=document.createElement('span');
      card.className='ticket';
      card.innerHTML='<span class="road-sign">'+(J.boss(n)?'':GoldHand.art(art))+'<span><em>'+
        (J.boss(n)?'門番':n.elite?'難路':'街道')+'　'+GoldBoard.layoutNames[n.layout]+'</em><strong>'+name+'</strong></span></span>'+
        '<span class="mission"><b><svg aria-hidden="true"><use href="#sight"/></svg>任務</b>'+
        '<strong>回収 '+J.target(n)+' 枚</strong><span>'+goal(n)+'</span>'+
        (skill?'<span class="condition">会心打か札連携 × '+skill+'</span>':n.room===10?'<span class="condition">45 秒以内</span>':'')+
        '</span><span class="benefit"><b><svg aria-hidden="true"><use href="#token"/></svg>報酬</b>'+
        '<strong>支給 ＋'+loot.stipend+' 枚</strong>'+bonus.map(value=>'<span>'+value+'</span>').join('')+
        '</span><span class="depart">出発'+GoldHand.arrow(false,'turn')+'</span>';
      if(J.boss(n)) card.querySelector('.road-sign').prepend(GoldSculptures.portrait(n.room));
      return card;
    }
    function routes() {
      const s=machine.s,r=s.run;
      const choices=r.choices.map((_,i)=>[sign(s,J.preview(r,i)),()=>{
        if(!machine.advance(i)) return;
        persist();enter();
      },(i?'red':'green')+' road']);
      const replace=J.boss(r)&&r.charms.length===3?'<p class="warning">御守「'+J.charms[r.charms[0]][0]+'」と交換</p>':'';
      const visits=r.visit===undefined?E.stops(r).map(i=>[E.sites[i],()=>stop(i),'amber stop']):[];
      let report='';
      if(s.overtime?.result) report=(s.overtime.result==='success'?'延長戦 成功 ＋'+s.overtime.bonus+' 枚':
        '延長戦 時間切れ'+(s.overtime.gap!==undefined?'　あと '+s.overtime.gap+' 枚届かず':'')+'　加算なし');
      if(r.visit!==undefined){
        let result='';
        if(r.visit===4) result='回収 ＋'+r.prize;
        if(r.visit===3) result=!r.purchase?'鈴':r.seed%2?'拾を五枚獲得':'鉛の代償・八投';
        report=(report?report+'　':'')+E.sites[r.visit]+' 訪問済み　'+result;
      }
      const best=floorBest?.(r.floor)||0;
      report=(report?report+'　':'')+'この階の自己最高 回収 '+best+' 枚';
      dialog('第 '+(r.floor+1)+' 階　道を選ぶ',steps(r,s.bank)+replace+(report?'<p class="minor">'+report+'</p>':''),[
          ...choices,...visits,['巡礼絵図',()=>roadMap(),'dark map-key'],['道の詳細',details,'dark road-info'],
          ['記録を書き出す',()=>exportRun(s),'dark file-key'],['保存して戻る',goHome,'dark file-key']
        ],goHome,0,'routes fork');
      if(visits.length) {
        const label=document.createElement('span');
        label.className='stop-label';
        root.GoldLanguage.write(label,'出発前に一か所まで');
        document.querySelector('#actions .stop').before(label);
      }
    }
    routes();
  };
  root.GoldRoads.goal=goal;
})(globalThis);

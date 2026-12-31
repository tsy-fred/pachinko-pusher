(function (root) {
  'use strict';
  const KEY = 'ougon-kikan:2', LEGACY = 'ougon-kikan:1';
  const fate=typeof module!=='undefined'?require('./fate.js'):root.GoldFate;
  const journey=typeof module!=='undefined'?require('./journey.js'):root.GoldJourney;
  const overtime=typeof module!=='undefined'?require('./overtime.js'):root.GoldOvertime;
  const {levels,stageGoal}=typeof module!=='undefined'?require('./board.js'):root.GoldBoard;
  const ids = [0, 1, 2, 3, journey.LEVEL];
  function fresh() {
    return { version: 2, album: [], best: 0, bests: {}, floors:0, clears: [false,false,false], order: [],
      slots: ids.map(()=>null), previous: ids.map(()=>null),
      settings: { muted: false, sound: true, music: true, motion: false, reduced: false, fullAuto: false } };
  }
  const forge=typeof module!=='undefined'?require('./forge.js'):root.GoldForge;
  const kinds=Object.keys(forge.coins);
  const { ROLL, INITIAL }=typeof module!=='undefined'?require('./machine.js'):root.GoldMachine;
  const symbols = a=>Array.isArray(a)&&a.length===3&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=4);
  function validState(s) {
    if (!s || !ids.includes(s.level) || !['play','clearing','route','vault'].includes(s.status)) return false;
    if(s.choiceMs!==undefined && (s.status!=='clearing'||s.overtime?.used||
      !Number.isInteger(s.choiceMs)||s.choiceMs<0||s.choiceMs>10000)) return false;
    if(s.stageRevision!==undefined&&(!levels[s.level].target||s.stageRevision!==2)) return false;
    if(s.status==='clearing' && s.level!==journey.LEVEL &&
      (!s.level || s.earned<stageGoal(s))) return false;
    if(!forge.valid(s.build, s.t)) return false;
    const numbers=['t','bank','earned','seed','drawSeed','id','angle','aim','phase','face','nextShot','power',
      'rise','gate','double','charge','fever','pot','queue','locked','restFace','motion','lastBump','reelWait'];
    if (!numbers.every(k=>Number.isFinite(s[k])) || s.rise<.5 || s.rise>4) return false;
    if (!Array.isArray(s.heat) || !symbols(s.reels) || !Array.isArray(s.stats?.curve) || !s.hits) return false;
    if (!s.stats.curve.every(row=>Array.isArray(row)&&row.length===2&&row.every(Number.isFinite))) return false;
    const spent=s.stats.spent??0;
    if(!Number.isSafeInteger(spent)||spent<0) return false;
    if (![INITIAL,100].includes(s.initial??100) || s.bank<0 || s.bank!==(s.initial??100)-s.stats.shots-spent+s.earned || s.stats.ordinary+s.stats.extra!==s.earned) return false;
    if(!fate.valid(s)||!journey.valid(s)||!overtime.valid(s)) return false;
    if(s.run?.retry) {
      const rt=s.run.retry,snap=rt.state,r=s.run;
      if(!snap?.build||snap.level!==s.level||snap.status!=='play'||snap.run?.retry!==undefined||
        snap.overtime!==undefined||!validState(snap)) return false;
      const sr=snap.run;
      // The snapshot is this floor's entry point, so its immutable per-floor
      // metadata must match the live run and it must pass the same strict
      // checks a human-entered file would. Tampering one side alone cannot
      // move the retry to another floor, room or fake history.
      if(rt.floor!==r.floor||sr.floor!==rt.floor||sr.room!==r.room||sr.revision!==r.revision||
        sr.seed!==r.seed||sr.elite!==r.elite||sr.layout!==r.layout||
        ['gifts','charms','history'].some(key=>JSON.stringify(sr[key])!==JSON.stringify(r[key]))||
        sr.startShot!==r.startShot||sr.startEarned!==r.startEarned||
        sr.startShot!==snap.stats.shots||snap.earned!==sr.startEarned||
        sr.done!==0||(sr.skill||0)!==0||sr.choices.length!==0||
        snap.t>s.t||snap.stats.shots>s.stats.shots||snap.earned>s.earned||!strict(snap)) return false;
    }
    if (s.roll && (!symbols(s.roll.symbols) || !Number.isInteger(s.roll.age) ||
      !['grand','rain','power','gate','rare','miss'].includes(s.roll.prize))) return false;
    if (s.rain && (!kinds.includes(s.rain.kind)||!Number.isInteger(s.rain.count)||s.rain.count<=0||!Number.isFinite(s.rain.next))) return false;
    const seen = new Set();
    if(s.upper===undefined && s.transfer===undefined) { s.upper=[]; s.transfer=[]; }
    if(s.awaitScrape!==undefined&&typeof s.awaitScrape!=='boolean') return false;
    if(s.shut!==undefined&&typeof s.shut!=='boolean') return false;
    if(s.slide!==undefined&&(!Number.isInteger(s.slide)||s.slide<0||s.slide>12)) return false;
    if(s.gateMax!==undefined&&(!Number.isFinite(s.gateMax)||s.gateMax<0)) return false;
    for (const zone of ['air','upper','transfer','bed','drops']) {
      if (!Array.isArray(s[zone])) return false;
      for(const c of s[zone]) {
        if (!c || seen.has(c.id) || !kinds.includes(c.kind)) return false;
        if(c.item!==undefined&&(!s.fate||zone==='air'||c.kind!=='gold'||typeof c.item!=='string'||!Object.hasOwn(fate.items,c.item)||
          c.mass!==(c.item==='tower'?3:1))) return false;
        if(!root.GoldAlloy.valid(c,s.t)) return false;
        if (![c.id,c.x,c.vx,c.r,c.spin,c.mass,c.vz,zone==='air'?c.y:c.z].every(Number.isFinite)) return false;
        if (zone==='air' && (![c.age,c.vy].every(Number.isFinite) || (c.paid&&!Array.isArray(c.touched)))) return false;
        if((zone==='upper'||zone==='transfer')&&(!Number.isFinite(c.vy)||c.item!==undefined||
          (c.arrival!==undefined&&!Number.isSafeInteger(c.arrival)))) return false;
        if(zone==='transfer'&&(!Number.isInteger(c.flight)||c.flight<0||c.flight>=10)) return false;
        if (zone==='drops' && !Number.isFinite(c.fall)) return false;
        seen.add(c.id);
      }
    }
    return true;
  }

  // One human-selected game at a time. Machine preferences, the high score
  // table and all unrelated slots stay on the original device.
  const MAX_FILE=1024*1024;
  function fileData(s) {
    if(!validState(s)) throw Error('No playable run');
    // Settings are accessible before a migrated v1 game has ever been played.
    // Initialise the new mechanics on the exported copy, never the old record.
    const run=s.build&&s.fate?s:JSON.parse(JSON.stringify(s));
    if(!run.build) forge.install(run);
    fate.install(run);
    return JSON.stringify({game:'ougon-kikan',version:2,run});
  }
  // Whole-number invariants every genuine machine state keeps. Human-entered
  // files and embedded retry snapshots run them; a forged snapshot cannot
  // dodge the file checks by hiding inside the wrapper.
  function strict(s) {
    const natural=n=>Number.isSafeInteger(n)&&n>=0;
    const counters=['shots','lost','recovered','ordinary','extra','jackpots','spins','saves','bumps','peak'];
    if(![s.t,s.id,s.earned,s.bank,s.nextShot,s.pot,s.queue,s.locked,s.fever,
      ...counters.map(k=>s.stats[k])].every(natural)||s.stats.curve.length>1300||!s.stats.curve.length) return false;
    if(typeof s.message!=='string'||!s.heat.every(natural)||!s.stats.curve.every(row=>row.every(natural))) return false;
    if(s.settling&&!natural(s.settling.peakAt)) return false;
    if(!Object.values(s.hits).every(natural)||!Object.values(s.build.timers).every(natural)) return false;
    if(![0,1,2,3].includes(s.build.marks)||s.build.pressure<0||s.build.pressure>forge.LIMIT||
      (s.build.open&&(s.build.openedAt<0||s.build.openedAt>=s.build.open||s.build.marks!==3))||
      (s.build.solo&&!s.air.some(c=>c.id===s.build.solo&&c.paid))) return false;
    if((s.rain&&s.rain.count>24)||(s.roll&&(s.roll.age<0||s.roll.age>=ROLL))) return false;
    if(s.air.length+s.upper.length+s.transfer.length+s.bed.length+s.drops.length>650) return false;
    for(const c of [...s.air,...s.upper,...s.transfer,...s.bed,...s.drops]) {
      if(!natural(c.id)||c.id>s.id||![1,3].includes(c.mass)||!(c.meals?c.r===20+c.meals*2:([20,26].includes(c.r)||c.item&&c.r===36))) return false;
      if([c.x,c.y??0,c.z??0,c.vx,c.vz,c.vy??0].some(n=>!Number.isFinite(n)||Math.abs(n)>8192)) return false;
      if(c.landed!==undefined&&!natural(c.landed)) return false;
      if(c.scatter!==undefined&&(!natural(c.scatter)||c.scatter>s.t)) return false;
    }
    return true;
  }

  function readFile(text) {
    const invalid=()=>{throw Error('Invalid game file');};
    if(typeof text!=='string'||text.length>MAX_FILE) invalid();
    const file=JSON.parse(text,(key,value)=>{
      if(key==='__proto__'||key==='constructor'||key==='prototype') invalid();
      if(typeof value==='number'&&!Number.isFinite(value)) invalid();
      return value;
    });
    if(file?.game!=='ougon-kikan'||file.version!==2||!validState(file.run)||!file.run.build) invalid();
    const s=file.run;
    if(!strict(s)) invalid();
    fate.install(s);
    return s;
  }

  function readData(old) {
    if (![1,2].includes(old.version)) throw Error('Unknown save version');
    const data=fresh();
    if (Number.isSafeInteger(old.best) && old.best>0) data.best=old.best;
    if (old.bests && typeof old.bests==='object' && !Array.isArray(old.bests)) {
      for (const [k,v] of Object.entries(old.bests)) {
        if (/^(stage:[1-3]|floor:\d+)$/.test(k) && Number.isSafeInteger(v) && v>0) data.bests[k]=v;
      }
    }
    if (Number.isSafeInteger(old.floors)&&old.floors>0) data.floors=old.floors;
    if (Array.isArray(old.clears)) data.clears=data.clears.map((_,i)=>old.clears[i]===true);
    for(const k of Object.keys(data.settings)) {
      if(typeof old.settings?.[k]==='boolean') data.settings[k]=old.settings[k];
    }
    if (old.version===1) {
      // Parse a copy. The original file and the :1 key always remain playable.
      if(validState(old.run)) data.slots[old.run.level]=old.run;
    } else {
      for(const group of ['slots','previous']) {
        for(const i of ids) {
          const s=old[group]?.[i];
          if(s?.level===i && validState(s)) data[group][i]=s;
        }
      }
    }
    data.album=[...new Set([...(Array.isArray(old.album)?old.album:[]),
      ...[...data.slots,...data.previous].flatMap(s=>s?.fate?.pool||s?.fate?.hand||[])])]
      .filter(i=>Number.isInteger(i)&&i>=0&&i<fate.cards.length);
    const order=Array.isArray(old.order)?old.order:[];
    data.order=[...new Set([...order,...ids])].filter(i=>ids.includes(i)&&data.slots[i]);
    return data;
  }

  class Save {
    constructor(getStorage = () => root.localStorage) {
      this.data = fresh();
      this.snapshots=new WeakMap();
      this.ok = true;
      this.reason = '';
      try {
        this.storage = getStorage();
        this.raw = this.storage.getItem(KEY);
        const source = this.raw ?? this.storage.getItem(LEGACY);
        if (source) {
          try {
            const stored=JSON.parse(source);
            this.data=readData(stored);
            // A damaged slot must not vanish when opening a healthy one.
            // Let the player export the good slots, keep the original untouched.
            if(stored.version===2&&['slots','previous'].some(group=>
              !Array.isArray(stored[group])||ids.some(i=>stored[group][i]!=null&&!this.data[group][i]))) {
              this.reason='unreadable';
            }
          }
          catch {
            // Never overwrite an unreadable or newer local file on autosave.
            if (this.raw) this.reason='unreadable';
          }
        }
        this.storage.setItem(KEY+'-check','1');
        this.storage.removeItem(KEY+'-check');
        this.ok=!this.reason;
      } catch { this.ok=false; }
    }
    get latest() { return this.data.slots[this.data.order[0]] || null; }
    use(state) {
      const i=state.level, d=this.data;
      const active=d.slots[i];
      // New game or swapping back to the pre-restart run, only after confirmation.
      if(active && active!==state) { this.snapshots.delete(active);d.previous[i]=active; }
      else if(!active && d.previous[i]===state) d.previous[i]=null;
      d.slots[i]=state;
      d.order=[i,...d.order.filter(n=>n!==i)];
    }
    finish(i) {
      this.data.slots[i]=null;
      this.data.order=this.data.order.filter(n=>n!==i);
    }
    // Only the live machine mutates between two app checkpoints.
    // Default to a full refresh for migrations, settings and external callers.
    encode(live) {
      if(!live) {
        this.snapshots=new WeakMap();
        return JSON.stringify(this.data);
      }
      const {slots,previous,...meta}=this.data;
      const pack=group=>group.map(state=>{
        if(!state) return 'null';
        if(state===live||!this.snapshots.has(state)) this.snapshots.set(state,JSON.stringify(state));
        return this.snapshots.get(state);
      }).join(',');
      return JSON.stringify(meta).slice(0,-1)+',"slots":['+pack(slots)+'],"previous":['+pack(previous)+']}';
    }
    write(live) {
      try {
        if(this.reason==='unreadable') return false;
        if (this.storage.getItem(KEY)!==this.raw) {
          // A stale second tab must not replace the newer state.
          this.reason='conflict';
          this.ok=false;
          return false;
        }
        if(live?.fate) this.data.album=[...new Set([...this.data.album,...fate.pool(live.fate)])];
        const raw=this.encode(live);
        if(raw!==this.raw) this.storage.setItem(KEY,raw);
        this.raw=raw;
        this.ok=true;
        this.reason='';
      } catch { this.ok=false; }
      return this.ok;
    }
  }
  const api={Save, KEY, LEGACY, validState, MAX_FILE, fileData, readFile};
  root.GoldSave=api;
  if (typeof module!=='undefined') module.exports=api;
})(globalThis);

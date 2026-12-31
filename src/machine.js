(function (root) {
  'use strict';
  const { W, R, END, MAX_ANGLE, DESKTOP_RISE, levels, stageGoal, advanceAir, Bed, clamp } =
    typeof module !== 'undefined' ? require('./board.js') : root.GoldBoard;

  const forge = typeof module!=='undefined' ? require('./forge.js') : root.GoldForge;
  const fate = typeof module!=='undefined'?require('./fate.js'):root.GoldFate;
  const journey = typeof module!=='undefined'?require('./journey.js'):root.GoldJourney;
  const overtime = typeof module!=='undefined'?require('./overtime.js'):root.GoldOvertime;
  const STEP = 1 / 60, INITIAL = 48, SHOT_INTERVAL = 11, FULL = 4;
  const interval=s=>s.fate.rapid>s.t||s.fever?6:s.build.cards.length>=3?8:SHOT_INTERVAL;
  const FEVER = 24 * 60, ROLL = 122, LOCK = 270;
  // Per spin. The principal payout is independent of the shot RNG and of
  // the symbols used to decorate non-winning rolls.
  const GRAND_CHANCE = 1 / 5000;
  const prizes = {
    miss:  { label: 'もう一枚' },
    power: { label: '押し台強化', icon: 1 },
    gate:  { label: '両門閉鎖', icon: 2 },
    rain:  { label: '金貨の雨', icon: 3 },
    rare:  { label: '倍増金貨', icon: 4 },
    grand: { label: '黄金大祭', icon: 0 },
  };
  const isDouble = (s,c) => s.fever>0 || s.double>0 || (s.build.festival>0 && c && forge.activeCoin(c.kind));
  const noop = () => {};
  const canBump=s=>(s.status==='play'||s.status==='vault')&&!s.locked&&s.t-s.lastBump>=10;
  // The painted lamps and the release handler must agree even during lockout.
  const strikeSide=s=>canBump(s)&&s.phase>=.34&&s.phase<.46?Math.sign(W/2-s.aim):0;
  const muzzle = s => {
    const a = s.angle * Math.PI / 180;
    return { x: s.aim + Math.sin(a) * 37, y: 12 + Math.cos(a) * 32 };
  };
  function base(level, seed) {
    return {
      level, rise: DESKTOP_RISE, seed: seed >>> 0 || 1, drawSeed: (seed+0x9e3779b9) >>> 0 || 1,
      t: 0, id: 0, status: 'play', ...(levels[level].target?{stageRevision:2}:{}),
      initial: INITIAL, bank: INITIAL, earned: 0, aim: W / 2, angle: 0, nextShot: 0, lastPaid: -1,
      air: [], bed: [], drops: [], phase: 0, face: 8, motion: 0, restFace: 78,
      charge: 0, rescue: false, power: 0, gate: 0, fever: 0, double: 0,
      heat: [], locked: 0, lastBump: -100, side: 0,
      roll: null, queue: 0, reels: [1, 0, 3], reelWait: 0, rain: null, pot: 0,
      settling: null, message: '', noticeUntil: 0, hits: {},
      stats: { shots: 0, lost: 0, recovered: 0, ordinary: 0, extra: 0, jackpots: 0, spins: 0, saves: 0,
        bumps: 0, peak: INITIAL, curve: [[0, INITIAL]] },
    };
  }

  class Machine {
    constructor({ level = 0, seed = Date.now(), state, emit = noop } = {}) {
      this.s = state || base(level, seed);
      this.emit = emit;
      this.physics = new Bed();
      this.s.upper ??= [];
      this.s.transfer ??= [];
      if (!state) this.stock();
      forge.install(this.s);
      fate.install(this.s,!state);
      journey.install(this.s);
      if(!state) {
        // Stock without consuming either gameplay random stream.
        for(let i=0;i<45;i++) this.s.upper.push({
          id:++this.s.id,kind:'gold',x:i<23?40+i*40:60+(i-23)*40,z:i<23?20:56,
          vx:0,vz:0,vy:0,r:R,mass:1,spin:i*2.4,paid:false,born:-1000
        });
        if(this.s.run) journey.capture(this.s);
      }
    }
    // Both streams are part of the save. Cosmetic particles and audio use neither.
    random(stream='seed') {
      let x = this.s[stream] || this.s.seed;
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      this.s[stream] = x >>> 0;
      return this.s[stream] / 4294967296;
    }
    coin(kind, x) {
      return { id: ++this.s.id, kind, x, vx: 0, vz: 0, r: kind === 'heavy' ? 26 : R,
        mass: kind === 'heavy' ? 3 : 1, spin: this.random() * 6.28, paid: false, born: this.s.t };
    }
    stock() {
      const bed = this.s.bed;
      const extras = { '0.4':'five', '0.18':'link', '1.1':'magnet', '1.9':'thunder', '2.13':'twin', '2.19':'lead',
        '3.4':'seal', '3.15':'five', '4.10':'double', '4.18':'link', '5.2':'thunder', '5.13':'magnet' };
      for (let row = 0; row < 6; row++) {
        const count = 23 - row % 2;
        for (let j = 0; j < count; j++) {
          if (row > 1 && this.random() < 0.046) continue;
          let kind = extras[row+'.'+j] || 'gold';
          if(!this.s.level&&['double','five'].includes(kind)&&row>0) kind='gold';
          const c = this.coin(kind, W / 2 + (j - (count - 1) / 2) * 41 + this.random() * 38 - 19);
          c.z = END - 12 - row * 35.4 + this.random()*33 - 16.5 + 8*Math.sin(j*.82);
          if (row === 0 && j === 4) c.z = END - 2;
          c.born = -1000;
          bed.push(c);
        }
      }
      // Settle an imperfect pile before opening the front and side chutes.
      // Leave one red five almost overhanging the lip for a well-timed slap.
      for(let i=0;i<48;i++) {
        this.physics.contacts(bed);
        for(const c of bed) {
          c.x=clamp(c.x,c.r,W-c.r);
          c.z=clamp(c.z,100,END-2);
        }
        bed[4].z=END-2;
      }
    }
    aim(x, angle = this.s.angle) {
      this.s.aim = clamp(x, 50, W - 50);
      this.s.angle = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
    }
    fire() {
      const s = this.s;
      if (s.bank < 1 || s.status !== 'play' || s.t < s.nextShot || !root.GoldGuardian.timeLeft(s)) return false;
      if(root.GoldGuardian.blocked(s)) return false;
      const pos = muzzle(s), angle = s.angle * Math.PI / 180;
      const c = this.coin(s.build.next, pos.x);
      c.y = pos.y;
      c.vx = Math.sin(angle) * 340 + this.random() * 42 - 21;
      c.vy = Math.cos(angle) * 260;
      c.touched = [];
      c.age = 0;
      c.paid = true;
      s.lastPaid = c.id;
      s.nextShot = s.t + interval(s);
      s.bank--;
      s.stats.shots++;
      forge.shot(this,c);
      fate.shot(this,c);
      if(s.run?.room===7&&(s.stats.shots-s.run.startShot)%4===0) {
        c.kind='lead';c.overheated=true;
      }
      s.air.push(c);
      this.emit('fire', c);
      journey.invoke(this,'fire');
      root.GoldGuardian.shot(this);
      return true;
    }
    release(kind, x, heavy = false) {
      const c = this.coin(kind, x);
      c.vx = (this.random() - 0.5) * (heavy ? 60 : 230);
      c.vy = heavy ? 185 : 120;
      c.y = 12;
      c.age = 0;
      this.s.air.push(c);
      return c;
    }
    bump(side,heldMs=0) {
      const s = this.s;
      if (!canBump(s)) return false;
      // Catch the forward stroke on the same side as the sight.
      const precise=side!==0&&strikeSide(s)===side;
      s.lastBump = s.t;
      s.side = side;
      s.stats.bumps++;
      forge.bump(s);
      s.heat.push(s.t);
      if (s.heat.length >= 3) {
        s.locked = LOCK;
        s.heat = [];
        this.notice('過熱・打撃休止', 90);
      }
      for (const c of s.air) {
        c.vx = clamp(c.vx + 185 * side / c.mass, -440, 440);
        c.vy -= 64;
      }
      for (const c of s.bed) {
        const proximity = side > 0 ? 1 - c.x / W : c.x / W;
        const strength = (0.35 + proximity * 0.75) / c.mass;
        c.vx += side * (46 + 65 * this.random()) * strength;
        c.vz += (this.random() * 143 - 62) * strength;
      }
      if(precise) {
        if(forge.count(s.build,1)>=2&&s.stats.shots>(s.build.timers.preciseShot||0)){
          s.build.timers.preciseShot=s.stats.shots;
          forge.gain(this,38);
        }
        for(const c of s.bed) c.vz+=345*Math.max(0,1-Math.abs(c.x-s.aim)/125)/c.mass;
        this.notice('会心打・狙った列を強押',65);
        // Never let an empty machine keep its settlement alive with free strikes.
        if(forge.has(s.build,'storm')&&s.stats.shots>(s.build.timers.stormShot||0)){
          s.build.timers.stormShot=s.stats.shots;
          this.release('thunder',s.aim);
        }
        forge.precision(this,'strike');
        journey.progress(s,'strike');
        journey.invoke(this,'strike');
        this.emit('target',{kind:'strike',i:0,peg:{x:s.aim,y:0}});
      }
      s.motion = 32;
      if(heldMs>=300) {
        s.lastCharge=s.t;
        const power=Math.min(heldMs/1000,1)*(precise?520:290);
        for(const c of s.bed) c.vz+=power*Math.max(0,1-Math.abs(c.x-s.aim)/190)/c.mass;
        this.emit('chargedSlap',{x:s.aim,z:s.face});
        if(!s.locked) this.notice(precise?'会心・溜め打ち':'溜め打ち',60);
      }
      journey.invoke(this,'bump');
      this.emit('bump', side);
      return true;
    }
    receive(c) {
      const s=this.s;
      if(s.build.solo===c.id) forge.miss(this,c);
      c.z=c.r;
      c.vx*=.32;
      c.vz=c.kind==='heavy'?1280:110+Math.min(280,Math.abs(c.vy)*.23);
      c.arrival=s.t;
      delete c.touched;
      s.upper.push(c);
      s.awaitScrape=true;
      this.emit('feed',c);
    }
    land(c) {
      const s = this.s;
      const heavy = c.kind === 'heavy';
      c.z = s.face + c.r + 6;
      c.vz = heavy ? 380 : 92 + Math.abs(c.vy) * 0.21;
      c.vx *= 0.31;
      c.landed = s.t;
      delete c.touched;
      if (heavy) {
        for (const b of s.bed) {
          const dx = b.x - c.x, force = Math.max(0, 1 - Math.abs(dx) / 238);
          b.vz += 222 * force;
          b.vx += Math.sign(dx) * 56 * force;
        }
        s.power = Math.max(s.power, 192);
      }
      root.GoldAlloy.activate(this,c);
      forge.landed(this,c);
      if(c.kind==='thunder') this.topple(c.x,185);
      s.bed.push(c);
      s.motion = 40;
      this.emit('land', c);
    }
    notice(text, ticks = 112) {
      this.s.message = text;
      this.s.noticeUntil = this.s.t + ticks;
    }
    contact(c) { forge.contact(this,c); }
    topple(x,r) {
      fate.impact(this,x,r);
    }
    onTower() { journey.progress(this.s,'tower'); }
    hit(kind,i,coin,peg) {
      if(kind==='guardian') {
        const ok=root.GoldGuardian.hit(this,coin,peg);
        if(ok) forge.precision(this,'guardian');
        return ok;
      }
      const first=this.s.build.first;
      const active=forge.hit(this,kind,i,coin,peg);
      if(active) {
        fate.hit(this,kind);
        journey.invoke(this,kind);
        journey.progress(this.s,kind,first);
        if(kind==='spin'||kind==='forge') forge.precision(this,kind);
        this.s.hits[i]=this.s.t;
        this.emit('target',{kind,i,peg});
      }
      return active;
    }
    choose(id) { return forge.choose(this,id); }
    useCard(id,discard=false) {
      const linked=!discard&&fate.link(this.s,id)>=0;
      if(!fate.play(this,id,discard)) return false;
      if(!discard) journey.invoke(this,'card');
      if(linked) { forge.precision(this,'link'); journey.progress(this.s,'link'); }
      return true;
    }
    advance(index) { return journey.advance(this,index); }
    blast() { return forge.blast(this); }
    drive(full=false) { forge.drive(this,full); }
    startRoll(forced) {
      const s = this.s;
      if (!forced && (s.roll || s.reelWait || s.queue < 1)) return;
      if (!forced) s.queue--;
      const r = this.random('drawSeed');
      const prize = forced || (r < GRAND_CHANCE ? 'grand' : r < 0.043 ? 'rain'
        : r < 0.067 ? 'rare' : r < 0.185 ? 'gate' : r < 0.39 ? 'power' : 'miss');
      let symbols;
      if (prize === 'miss') {
        const decor = Math.floor(r * 8192);
        symbols = [decor%5, Math.floor(decor/5)%5, Math.floor(decor/25)%5];
        if (symbols.every(v => v === symbols[0])) symbols[2] = (symbols[0] + 1) % 5;
      } else symbols = Array(3).fill(prizes[prize].icon);
      // Choose before animation. A save at any reel stop leads to this same outcome.
      s.roll = { prize, symbols, age: 0 };
      s.stats.spins++;
      this.emit('spin');
    }
    award(prize) {
      const s = this.s;
      if (prize === 'grand') {
        s.fever = FEVER;
        s.stats.jackpots++;
        s.pot += 500;
        s.rain = { count: 24, next: s.t, kind: 'festival' };
        s.gate = Math.max(s.gate, 6 * 60);
      }
      if (prize === 'rain') s.rain = { count: 5, next: s.t, kind: 'gold' };
      if (prize === 'power') s.power = Math.max(s.power, 12 * 60);
      if (prize === 'gate') s.gate = Math.max(s.gate, 9 * 60);
      if (prize === 'rare') this.release('double', 470);
      if (prize !== 'miss') this.notice(prizes[prize].label, 121);
      this.emit('award', prize);
      forge.onRoll(this,prize);
    }
    reels() {
      const s = this.s;
      if (s.roll) {
        const t = ++s.roll.age;
        if (t === 76 || t === 99 || t === ROLL) this.emit('click', t);
        if (t >= ROLL) {
          const { symbols, prize } = s.roll;
          s.reels = symbols;
          s.roll = null;
          s.reelWait = prize === 'miss' ? 28 : 63;
          this.award(prize);
        }
      } else if (s.reelWait) s.reelWait--;
      else if (s.queue) this.startRoll();
      if (s.rain && s.t >= s.rain.next) {
        this.release(s.rain.kind, 74 + this.random() * (W - 148));
        s.rain.next += 7;
        if (!--s.rain.count) s.rain = null;
      }
      if (s.pot && s.t % 6 === 0) {
        const part = Math.min(25, s.pot);
        s.pot -= part;
        this.credit(part, 0, null);
      }
    }
    credit(amount, ordinary, coin) {
      const s = this.s;
      s.earned += amount;
      s.bank += amount;
      s.stats.peak=Math.max(s.stats.peak??INITIAL,s.bank);
      s.stats.ordinary += ordinary;
      s.stats.extra += amount - ordinary;
      if(s.run) journey.progress(s,'credit');
      else if (s.level && s.status==='play' && !overtime.active(s) && s.earned>=stageGoal(s)) s.status='clearing';
      forge.payout(this,amount);
      this.emit('pay', { amount, coin });
    }
    collect() {
      const s = this.s;
      for (let i = s.drops.length - 1; i >= 0; i--) {
        const c = s.drops[i];
        if (++c.fall < 23) continue;
        s.drops.splice(i, 1);
        if (c.exit !== 1) {
          s.stats.lost++;
          if(!c.item&&c.kind!=='heavy') s.fate.lost++;
          this.emit('loss', c);
          continue;
        }
        if(c.item) {
          fate.collect(this,c);
          if(c.item!=='tower') {
            journey.invoke(this,'item');
            journey.progress(s,'item');
          }
          continue;
        }
        if(c.fuse) root.GoldAlloy.detonate(this,c);
        const face=forge.value(this,c);
        if (!face) { this.emit('empty',c); continue; }
        s.stats.recovered++;
        if(forge.activeCoin(c.kind)) { journey.progress(s,'special'); }
        const mult=forge.rengekiMultiplier(s),base=face*(isDouble(s,c)?2:1),b=s.build;
        let amount=base;
        if(mult>1) {
          // Carry the half-coin remainder instead of rounding every coin up:
          // ten ordinary coins under x1.5 pay 15, never 20.
          const r=b.rengeki,carry=r&&Number.isSafeInteger(r.carry)?r.carry:0;
          const halves=carry+base*3;
          amount=Math.min(face*3,Math.floor(halves/2));
          if(r) r.carry=halves%2;
        }
        b.combo=(b.chain===1?0:b.combo||0)+amount;
        b.record=Math.max(b.record||0,b.combo);
        this.credit(amount,c.kind==='gold'?1:0,c);
        if(b.chain===8||b.combo>=40&&b.combo-amount<40) this.emit('cascade',c);
        if (c.kind === 'double') {
          s.double = Math.max(s.double, 480);
          this.notice('金印・回収二倍');
        }
      }
    }
    stroke() {
      const s = this.s;
      const fast = forge.isHot(s) || s.power;
      const before = s.phase;
      s.phase = (s.phase + 1 / (fast ? 104 : 158)) % 1;
      if(s.phase<before) s.awaitScrape=false;
      const peak = before < 0.5 && s.phase >= 0.5;
      const depth = fast ? 106 : 70;
      const target = 8 + depth * (0.5 - 0.5 * Math.cos(Math.PI * 2 * s.phase));
      s.face = clamp(target, s.face - 3.3, s.face + 3.3);
      if (peak) this.emit('push', !!fast);
      return peak;
    }
    finish(status) {
      const s = this.s;
      s.status = status;
      s.stats.curve.push([s.t, s.bank]);
      this.emit('finish', status);
    }
    // The normal tick is the only place that can award a coin, expire a
    // bonus or advance a reel. Rush small batches after success only. A
    // retry on the terminal state is a no-op, even at a saved fork.
    settleWin() {
      for(let i=0;i<12&&this.s.status==='clearing';i++) this.tick();
    }
    checkEnd(peak,enteredClear=false) {
      const s = this.s;
      if (overtime.active(s)) { s.settling=null; return; }
      if (s.bank > 0 && s.status === 'play' && root.GoldGuardian.timeLeft(s)>0) {
        s.rescue = false;
        s.settling = null;
        return;
      }
      // Only real unfinished consequences delay the test. Bumps never reset it.
      if (s.awaitScrape || s.transfer.length || s.air.length || s.roll || s.queue || s.rain || s.pot || s.build.wave || s.fate.rain.length || s.bed.some(c=>c.fuse||c.kick)) {
        s.settling = null;
        return;
      }
      if (!s.settling) s.settling = { peakAt: 0 };
      if (peak && !s.settling.peakAt) s.settling.peakAt = s.t;
      // A last coin can land after an empty wallet already waited a full
      // stroke. Still expose the winning checkpoint before retiring the run.
      if (enteredClear) return;
      if (!s.settling.peakAt || s.t - s.settling.peakAt < 38 || s.drops.length) return;
      if (s.status === 'clearing'&&s.run) journey.settle(this);
      else if (s.status === 'clearing') this.finish('clear');
      else if (!s.level && s.charge === FULL && !s.rescue) {
        s.charge = 0;
        s.rescue = true;
        s.stats.saves++;
        s.settling = null;
        this.release('heavy', W / 2, true);
        this.notice('救命金貨・出動！', 132);
        this.emit('rescue');
      } else this.finish('over');
    }
    tick() {
      const s = this.s;
      if (!['play','clearing','vault'].includes(s.status)) return;
      const playing=s.status==='play';
      s.t++;
      for (const k of ['locked', 'power', 'gate', 'fever', 'double']) {
        if (s[k] && --s[k] === 0) this.emit('expire', k);
      }
      while (s.heat.length && s.t - s.heat[0] > 150) s.heat.shift();
      root.GoldGuardian.tick(this);
      forge.tick(this);
      fate.tick(this);
      root.GoldAlloy.tick(this);
      this.reels();
      const previous=s.face;
      const peak = this.stroke();
      advanceAir(this);
      this.physics.feed(this,s.face-previous);
      const closed=!!s.gate;
      if(closed!==!!s.shut) this.emit('latch',closed);
      s.shut=closed;
      s.gateMax=closed?Math.max(s.gate,s.gateMax||0):0;
      s.slide=clamp((s.slide||0)+(closed?1:-1),0,12);
      this.physics.move(this);
      this.collect();
      overtime.tick(this);
      if (s.t % (s.level ? 60 : 180) === 0) {
        s.stats.curve.push([s.t, s.bank]);
        // On very long jackpot runs thin the older points, retaining the start
        // and the overall trajectory instead of truncating the first act.
        if (s.stats.curve.length > 1200) {
          s.stats.curve = s.stats.curve.filter((_,i)=>i>=600 || i%2===0);
        }
      }
      if(s.status==='vault') root.GoldExpedition.vault(this);
      else this.checkEnd(peak,playing&&s.status==='clearing');
    }
  }

  const api = { Machine, STEP, INITIAL, SHOT_INTERVAL, interval, FULL, FEVER, ROLL, LOCK, prizes, isDouble, muzzle, strikeSide };
  root.GoldMachine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

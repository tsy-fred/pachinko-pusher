// Cabinet coordinates stay fixed across desktop, portrait and saved games.
(function (root) {
  'use strict';
  const W = 960, H = 356, R = 20, END = 314;
  const SHELF = 101;
  const PORT = [104, 285];
  const MAX_ANGLE = 36;
  const DESKTOP_RISE = (611 * W / 1076 - 54 - END * .57) / H;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const levels = [
    { name: '無限遊戯', target: 0, hint: '左右から月と日を灯し、中央の福へ' },
    { name: '壱・千本扇', target: 64, hint: '「押」で強化　動く輪で金貨を鋳造' },
    { name: '弐・双龍門', target: 130, hint: '「門」で両脇を閉鎖　月と日で開錠' },
    { name: '参・金満堂', target: 200, hint: '月・日を点灯　福が開いたら中央へ' },
    { name: '無限巡礼', target: 0, hint: '回収とお題を達成' },
  ];
  // A practice board already in progress keeps the goal it was shown.
  const stageGoal=s=>levels[s.level].target/(s.stageRevision===2?1:2);
  const targets = {
    spin:   { glyph: '福', color: '#ff8062' },
    moon:   { glyph: '月', color: '#a6daff' },
    sun:    { glyph: '日', color: '#ffd278' },
    charge: { glyph: '命', color: '#89ecc3' },
    gate:   { glyph: '門', color: '#7defeb' },
    power:  { glyph: '押', color: '#ffc982' },
    forge:  { glyph: '鋳', color: '#f4cc98' },
  };

  const hasReels = level=>level!==1;
  function build(level) {
    const pegs = [], rails = [];
    function row(y, xs) {
      for (const x of xs) pegs.push({ x, y, r: 9, cam:y>120&&x>110&&x<850&&x!==480 });
    }
    function button(kind, x, y, r=21) {
      pegs.push({ x, y, kind, r });
    }
    function rail(x, y, X, Y) {
      rails.push({ x, y, X, Y, r: 7 });
    }
    function pair(x, y, X, Y) {
      rail(x, y, X, Y);
      rail(W - x, y, W - X, Y);
    }
    // The bright intake lanes have a clean first shot. The central divider
    // folds down only while both outer seals are engaged.
    if (level === 1) {
      row(82, [174, 276, 378, 480, 582, 684, 786]);
      row(151, [121, 223, 325, 635, 737, 839]);
      row(210, [68, 170, 272, 374, 586, 688, 790, 892]);
      row(294, [122, 396, 564, 838]);
      button('power', 480, 241);
      pair(18, 102, 64, 151);
    } else if (level === 2) {
      row(82, [84, 167, 313, 393, 480, 567, 647, 793, 876]);
      row(153, [135, 825]);
      row(221, [190, 386, 574, 770]);
      row(302, [60, 145, 815, 900]);
      button('gate', 93, 218);
      button('gate', 867, 218);
      pair(351, 151, 305, 185);
      pair(441, 291, 387, 320);
    } else if (level === 3) {
      row(78, [67, 149, 305, 397, 480, 563, 655, 811, 893]);
      row(136, [108, 170, 305, 655, 790, 852]);
      row(204, [67, 149, 315, 380, 580, 645, 811, 893]);
      row(258, [108, 167, 385, 575, 793, 852]);
      row(318, [67, 149, 391, 480, 569, 811, 893]);
      pair(7, 145, 40, 180);
    } else if(level>=4) {
      // Keep the three seal lanes readable even on a dense pilgrimage board.
      row(82,[74,160,320,404,480,556,640,800,886]);
      if(level===4) {
        row(144,[100,355,605,860]);
        row(204,[65,146,330,630,814,895]);
        pair(405,248,350,313);
        pair(110,264,162,320);
        button('gate',104,305);
      } else if(level===5) {
        row(142,[105,165,310,650,795,855]);
        row(246,[131,315,395,565,645,829]);
        row(313,[75,193,767,885]);
        pair(46,173,111,209);
        button('power',480,308);
      } else {
        row(153,[118,362,598,842]);
        row(216,[60,183,293,390,570,667,777,900]);
        row(315,[106,403,557,854]);
        pair(82,232,145,289);
        button('power',480,311);
      }
    } else {
      row(84, [93, 176, 304, 384, 480, 576, 656, 784, 867]);
      row(152, [158, 339, 621, 802]);
      row(211, [190, 303, 382, 578, 657, 770]);
      row(295, [142, 403, 557, 818]);
      button('charge', 105, 217);
      button('power', 855, 217);
      pair(4, 136, 42, 165);
      pair(4, 274, 65, 314);
    }
    if(hasReels(level)) {
      pegs.find(p=>p.x===480).spring=true;
      button('moon',240,level===3?176:146,23);
      button('sun',720,level===3?176:146,23);
      button('spin',480,236,23);
    }
    // Cam-driven stamping wheels. Their centres and velocities are shared by
    // the contact solver and the renderer, including the tick of a reload.
    button('forge',270,289,17);
    button('forge',690,289,17);
    return { pegs, rails };
  }

  const boards = [0,1,2,3].map(build);
  // Only free play has lives. Give that socket an active use in the ascent.
  const chidori={...boards[0],pegs:boards[0].pegs.map(p=>p.kind==='charge'?{...p,kind:'gate'}:p)};
  const variants=[chidori,boards[2],boards[3],build(4),build(5),build(6)];
  const boardFor=s=>s.run?variants[s.run.layout]:boards[s.level];
  const layoutNames=['千鳥','双龍','密林','八橋','風車','扇谷'];
  // Starting with the same seal as the previous spin drives a physical cam.
  // The traces, pin contact solver and powered sight use the same centreline.
  const swinging=b=>!!b?.open&&!!b.first&&b.first===b.lastSeal;
  function luckX(s,ahead=0) {
    const b=s.build,t=s.t+ahead;
    if(swinging(b)) {
      const direction=b.first===1?-1:1;
      return W/2+direction*60*Math.sin((t-b.openedAt)*Math.PI/60);
    }
    if(b?.glide) {
      const f=clamp((t-b.glide.t)/20,0,1);
      return W/2+b.glide.offset*(1-f)**2;
    }
    return W/2;
  }
  function position(p,s) {
    if (p.spring && s.build?.open>s.t) return null;
    if(p.cam) {
      if(s.fate?.fold>s.t||((s.fever||s.build?.festival)&&p.y>230)) return null;
      const sign=p.x<480?1:-1;
      const mark=s.build?.marks||0;
      const lit=!!(mark&(sign>0?1:2));
      const tilt=lit?14:mark?-7:0;
      const speed=Math.PI*2/(s.fever||s.power?118:s.run?.elite?142:212);
      const phase=p.y*.029+Math.abs(p.x-480)*.012;
      const shift=t=>sign*Math.min(mark===3?Math.abs(p.x-480)-93:40,tilt+(lit?19:11)*Math.sin(t*speed+phase));
      const dx=shift(s.t);
      return {...p,x:p.x+dx,vx:60*(shift(s.t+1)-dx)};
    }
    if (p.kind==='spin' && (swinging(s.build)||s.build?.glide)) {
      const x=luckX(s);
      return {...p,x,vx:60*(luckX(s,1)-x)};
    }
    if (p.kind!=='forge') return p;
    const side=p.x<480?-1:1;
    const period=s.level===3||s.run?.layout===2?156:s.level===1?288:212;
    const speed=Math.PI*2/period;
    const a=s.t*speed+side*.64;
    const age=s.t-s.lastBump;
    const slap=s.side===-side&&age>=0&&age<32;
    const plunger=dt=>{
      const wave=43*Math.sin(a+speed*dt);
      const lift=slap?Math.sin((age+dt)*Math.PI/32)**2:0;
      return wave*(1-lift)-43*side*lift;
    };
    const dx=plunger(0);
    return { ...p, x:p.x+dx, vx:60*(plunger(1)-dx), turn:a, slap };
  }

  // Resolve a sphere against the nearest point on a brass guide or peg.
  function collide(machine, c, obstacle, i, rise) {
    const rail = obstacle.X !== undefined;
    let x = obstacle.x, y = obstacle.y * rise;
    if (rail) {
      const dx = obstacle.X - x, dy = obstacle.Y * rise - y;
      const t = clamp(((c.x - x) * dx + (c.y - y) * dy) / (dx*dx+dy*dy), 0, 1);
      x += t * dx;
      y += t * dy;
    }
    const dx = c.x - x, dy = c.y - y, min = c.r + obstacle.r;
    if (dx * dx + dy * dy >= min * min) return;
    const d = Math.sqrt(dx * dx + dy * dy) || 0.01, nx = dx / d, ny = dy / d;
    c.x = x + nx * (min + 0.03);
    c.y = y + ny * (min + 0.03);
    const vn = nx * (c.vx-(obstacle.vx||0)) + ny * c.vy;
    if (vn >= 0) return;
    const impulse = -vn * (c.kind === 'heavy' || c.age>195 ? 1.16 : rail ? 1.33 : 1.54);
    c.vx = clamp(c.vx + nx * impulse,-465,465);
    c.vy += ny * impulse;
    if (Math.abs(nx) < 0.14 && Math.abs(c.vx) < 32) {
      c.vx += (c.vx < 0 ? -1 : 1) * 41;
    }
    // A sprung divider breaks up the otherwise almost straight stream from
    // the default muzzle. It can kick only once per paid coin.
    if (obstacle.spring && c.paid && !c.diverted && ny<-.4 && vn < -32) {
      c.vx=(Math.sign(c.vx)||1)*(272+machine.random()*82);
      c.diverted=true;
      machine.s.hits[i]=machine.s.t;
    }
    c.spin += c.vx * 0.001;
    if (vn < -42) machine.emit('ping', { x, y:y/rise, i, v: -vn });
    if (c.paid && i>=0 && !c.touched.includes(i)) {
      machine.contact(c, i);
      c.touched.push(i);
      if (!obstacle.kind) return;
      // Once per coin, even after the same wheel comes back around.
      if (!machine.s.level && obstacle.kind==='spin') {
        const dir=Math.sign(Math.abs(nx)>.2?nx:c.vx)||1;
        c.vx=dir*(270+machine.random()*120);
        if(ny<0) c.vy=Math.min(c.vy,-155);
      }
      machine.hit(obstacle.kind, i, c, obstacle);
    }
  }

  function advanceAir(machine) {
    const state = machine.s;
    const rise = state.rise;
    if(!state.air.length) return;
    const { pegs, rails } = boardFor(state);
    const active = pegs.map(p=>position(p,state));
    if(state.run?.guard) active.push(...root.GoldGuardian.pins(state));
    for (let i = state.air.length - 1; i >= 0; i--) {
      const c = state.air[i];
      c.age++;
      c.vy += 12.2;
      c.vx *= 0.996;
      c.spin += c.vx / 1080;
      // Solve in screen-proportional units so round pins have round hit areas
      // on tall phones too. Return to canonical coordinates before saving.
      c.y *= rise;
      c.vy *= rise;
      const steps = Math.max(1,Math.ceil(Math.hypot(c.vx,c.vy)/720));
      for(let part=0;part<steps;part++) {
        c.x += c.vx / (60*steps);
        c.y += c.vy / (60*steps);
        if (c.x < c.r || c.x > W - c.r) {
          c.x = clamp(c.x, c.r, W - c.r);
          c.vx *= -0.63;
        }
        if (c.y < 20 && c.vy < 0) c.vy = Math.abs(c.vy) * 0.45;
        // A stalled coin tips out of the plane of the pins after a long rattle.
        if (c.age < 210) {
          for (let j = 0; j < active.length; j++) if(active[j]&&(c.kind!=='ghost'||active[j].kind)) collide(machine, c, active[j], j, rise);
          for (const rail of rails) collide(machine, c, rail, -1, rise);
        }
      }
      c.y /= rise;
      c.vy /= rise;
      if(c.age>=210) c.vy=Math.max(c.vy,285);
      if (c.y >= H) {
        state.air.splice(i, 1);
        machine.receive(c);
      }
    }
  }

  // The push bed is a second plane with its own depth axis z. A small uniform
  // grid keeps contact resolution local even while a shower is landing.
  const CELLS = 20, CELL = 72;
  class Bed {
    constructor() {
      this.head = new Int32Array(CELLS * 9);
      this.next = new Int32Array(256);
    }
    contacts(coins) {
      if (coins.length > this.next.length) this.next = new Int32Array(coins.length * 2);
      this.head.fill(-1);
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        const cx = clamp(1 + Math.floor(c.x / CELL), 1, CELLS - 2);
        const cz = clamp(1 + Math.floor(c.z / CELL), 1, 7);
        const cell = cz * CELLS + cx;
        for (let y = -CELLS; y <= CELLS; y += CELLS) {
          for (let x = -1; x <= 1; x++) {
            for (let j = this.head[cell + y + x]; j !== -1; j = this.next[j]) {
              const b = coins[j];
              const dx = b.x - c.x, dz = b.z - c.z, sum = c.r + b.r;
              const d2 = dx * dx + dz * dz;
              if (d2 >= sum * sum - 0.001) continue;
              const d = Math.sqrt(d2) || 0.001;
              const offset = (sum - d) / d;
              const weight = c.mass / (b.mass + c.mass);
              const ox = d2 ? dx * offset : sum, oz = dz * offset;
              b.x += ox * weight;
              b.z += oz * weight;
              c.x -= ox * (1 - weight);
              c.z -= oz * (1 - weight);
            }
          }
        }
        this.next[i] = this.head[cell];
        this.head[cell] = i;
      }
    }
    // Fixed scraper at z=0. The lip travels with the lower ram. A coin
    // that sticks to the plate moves back and forth until crowded forward.
    feed(machine, travel) {
      const s=machine.s, coins=s.upper;
      for(const c of coins) {
        c.z+=travel*.46+c.vz/60;
        c.x+=c.vx/60;
        c.spin+=c.vx/1500;
        c.vx*=.88;
        c.vz*=.89;
      }
      for(let pass=0;pass<3;pass++) {
        this.contacts(coins);
        for(const c of coins) {
          c.x=clamp(c.x,c.r,W-c.r);
          c.z=Math.max(c.r,c.z);
        }
      }
      for(let i=coins.length-1;i>=0;i--) {
        const c=coins[i];
        if(c.z<SHELF+s.face) continue;
        coins.splice(i,1);
        c.flight=0;
        s.transfer.push(c);
      }
      for(let i=s.transfer.length-1;i>=0;i--) {
        const c=s.transfer[i];
        c.x=clamp(c.x+c.vx/60,c.r,W-c.r);
        if(++c.flight<10) continue;
        s.transfer.splice(i,1);
        delete c.flight;
        machine.land(c);
      }
    }
    move(machine) {
      const s = machine.s;
      const bed = s.bed;
      if (!s.motion && s.face <= s.restFace) return;
      let awake = false;
      for (const c of bed) {
        c.x += c.vx / 60;
        c.z += c.vz / 60;
        c.spin += c.vx / 1500;
        c.vx *= 0.88;
        c.vz *= 0.88;
        if (Math.abs(c.vx) + Math.abs(c.vz) < 0.7) c.vx = c.vz = 0;
        else awake = true;
      }
      for (let n = 0; n < 4; n++) {
        for (const c of bed) {
          c.z = Math.max(s.face + c.r, c.z);
          if (s.gate || c.z < PORT[0] || c.z > PORT[1]) {
            if(s.gate && c.z>=PORT[0] && c.z<=PORT[1] &&
               (c.x<c.r && c.vx<0 || c.x>W-c.r && c.vx>0)) c.vx*=-.55;
            c.x = clamp(c.x, c.r, W - c.r);
          }
        }
        this.contacts(bed);
      }
      for (let i = bed.length - 1; i >= 0; i--) {
        const c = bed[i];
        let exit = 0;
        if (c.z >= END) exit = 1;
        else if (!s.gate && c.z >= PORT[0] && c.z <= PORT[1]) {
          if (c.x < 0 || c.x > W) exit = c.x < 0 ? -2 : 2;
          else if (c.x < 14 || c.x > W - 14) {
            c.vx += c.x < 14 ? -9 : 9;
            awake = true;
          }
        }
        if (exit) {
          bed.splice(i, 1);
          c.exit = exit;
          c.fall = 0;
          s.drops.push(c);
        }
      }
      s.motion = awake ? 24 : Math.max(0, s.motion - 1);
      if (s.motion || s.face > s.restFace) s.restFace = s.face;
    }
  }

  const api = { W, H, R, END, SHELF, PORT, MAX_ANGLE, DESKTOP_RISE, clamp, levels, stageGoal, targets, boards, boardFor, layoutNames, position, swinging, luckX, hasReels, advanceAir, Bed };
  root.GoldBoard = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

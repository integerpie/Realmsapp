import type {
  Alliance,
  Animal,
  AnimalType,
  City,
  Kingdom,
  Relation,
  Stance,
  ToolDef,
  ToolId,
  Unit,
  WorldEventFx,
  WorldSnapshot,
} from './types';
import { worldAudio } from './audio';

export const GRID_W = 108;
export const GRID_H = 72;
export const GRID_N = GRID_W * GRID_H;

const PREFIXES = [
  'Ar', 'Bel', 'Cor', 'Dun', 'Eth', 'Fal', 'Gor', 'Hel', 'Ith', 'Kar',
  'Lun', 'Mor', 'Nor', 'Os', 'Pyr', 'Ral', 'Sol', 'Tar', 'Vor', 'Zan',
];
const K_SUFFIXES = ['ia', 'land', 'mark', 'gard', 'heim', 'ora', 'on'];
const C_SUFFIXES = ['ton', 'burg', 'ford', 'haven', 'wick', 'stead'];

export const TOOLS: ToolDef[] = [
  { id: 'inspect', category: 'rule', label: 'Inspect', hint: 'Click any city or kingdom territory to inspect and select it', continuous: false },
  { id: 'found', category: 'rule', label: 'Found', hint: 'Found a new sovereign kingdom on open habitable land', continuous: false },
  { id: 'city', category: 'rule', label: 'Add City', hint: 'Construct a new city belonging to the selected kingdom', continuous: false },
  { id: 'settle', category: 'rule', label: 'Settle', hint: 'Dispatch settlers from the selected kingdom to a target site', continuous: false },
  { id: 'bless', category: 'rule', label: 'Bless', hint: 'Bless the nearest city with +10 population prosperity', continuous: false },
  { id: 'people', category: 'rule', label: 'Migrants', hint: 'Spawn migrants on land to bolster the selected kingdom', continuous: false },

  { id: 'raise', category: 'terrain', label: 'Raise', hint: 'Drag across the world to raise island elevation', continuous: true },
  { id: 'lower', category: 'terrain', label: 'Lower', hint: 'Drag across the world to carve valleys and seas', continuous: true },
  { id: 'grass', category: 'terrain', label: 'Grass', hint: 'Paint fertile grassland plains', continuous: true },
  { id: 'forest', category: 'terrain', label: 'Forest', hint: 'Paint dense woodland groves', continuous: true },
  { id: 'sand', category: 'terrain', label: 'Sand', hint: 'Sculpt golden coastal beaches and dunes', continuous: true },
  { id: 'mount', category: 'terrain', label: 'Mountain', hint: 'Raise rugged alpine stone ridges', continuous: true },
  { id: 'water', category: 'terrain', label: 'Water', hint: 'Carve ocean channels and bays', continuous: true },

  { id: 'claim', category: 'borders', label: 'Claim', hint: 'Paint sovereign borders directly for the selected kingdom', continuous: true },
  { id: 'unclaim', category: 'borders', label: 'Unclaim', hint: 'Erase kingdom borders to return territory to wilderness', continuous: true },
  { id: 'target', category: 'borders', label: 'Target', hint: 'Order the selected kingdom to focus its war effort on one enemy city', continuous: false },
  { id: 'blockade', category: 'borders', label: 'Blockade', hint: 'Dispatch a warship fleet to blockade an enemy coastal city', continuous: false },
  { id: 'capital', category: 'borders', label: 'Capital', hint: 'Elevate a city to become the capital of its kingdom', continuous: false },
  { id: 'annex', category: 'borders', label: 'Annex', hint: 'Transfer a city directly to the selected kingdom', continuous: false },
  { id: 'incite', category: 'borders', label: 'Incite', hint: 'Spark a rebellion in a non-capital city', continuous: false },
  { id: 'free', category: 'borders', label: 'Free City', hint: 'Grant a non-capital city peaceful independence', continuous: false },

  { id: 'sheep', category: 'wildlife', label: 'Sheep', hint: 'Release a flock of sheep onto grassy meadows', continuous: false },
  { id: 'deer', category: 'wildlife', label: 'Deer', hint: 'Release deer into open plains and forest clearings', continuous: false },
  { id: 'wolf', category: 'wildlife', label: 'Wolves', hint: 'Unleash wolves that hunt wildlife and harass travelers', continuous: false },
  { id: 'fish', category: 'wildlife', label: 'Fish', hint: 'Stock coastal waters with schools of fish', continuous: false },

  { id: 'smite', category: 'disasters', label: 'Meteor', hint: 'Call down a meteor strike that craters land and destroys cities', continuous: false },
  { id: 'volc', category: 'disasters', label: 'Volcano', hint: 'Erupt a volcanic peak that reshapes the surrounding terrain', continuous: false },
  { id: 'quake', category: 'disasters', label: 'Quake', hint: 'Trigger a tectonic earthquake across the region', continuous: false },
  { id: 'fire', category: 'disasters', label: 'Wildfire', hint: 'Ignite forests and scorch nearby settlements', continuous: false },
  { id: 'plague', category: 'disasters', label: 'Plague', hint: 'Unleash a widespread pestilence across nearby cities', continuous: false },
  { id: 'flood', category: 'disasters', label: 'Flood', hint: 'Submerge low-lying coastal plains beneath a tidal surge', continuous: false },
];

const rnd = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

const VIVID_KINGDOM_PALETTE: Array<[number, number, number]> = [
  [239, 59, 66],   // Royal Crimson
  [44, 130, 255],  // Azure Sapphire
  [255, 191, 36],  // Imperial Gold
  [180, 76, 255],  // Amethyst Violet
  [255, 107, 43],  // Solar Ember
  [18, 209, 219],  // Reef Cyan
  [244, 63, 148],  // Rose Magenta
  [99, 102, 241],  // Cobalt Indigo
  [251, 146, 60],  // Tangerine
  [236, 72, 153],  // Fuchsia
];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

function makeNoise(scale: number) {
  const gw = Math.ceil(GRID_W / scale) + 2;
  const gh = Math.ceil(GRID_H / scale) + 2;
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = Math.random();
  return (px: number, py: number) => {
    const fx = px / scale;
    const fy = py / scale;
    const ix = fx | 0;
    const iy = fy | 0;
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const u = smooth(fx - ix);
    const v = smooth(fy - iy);
    const a = g[iy * gw + ix];
    const b = g[iy * gw + ix + 1];
    const c = g[(iy + 1) * gw + ix];
    const d = g[(iy + 1) * gw + ix + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

export class WorldSimulation {
  public readonly hh = new Float32Array(GRID_N);
  public readonly ff = new Uint8Array(GRID_N);
  public readonly own = new Int16Array(GRID_N);
  public readonly claim = new Int16Array(GRID_N);
  public readonly comp = new Int16Array(GRID_N);

  public K: Kingdom[] = [];
  public C: City[] = [];
  public U: Unit[] = [];
  public AN: Animal[] = [];
  public R: Record<string, Relation> = {};
  public BL: Alliance[] = [];
  public LOG: string[] = [];

  public csz: number[] = [];
  public sel = -1;
  public tick = 0;
  public nid = 0;
  public cid = 0;

  public terrainDirty = true;
  public compDirty = true;
  public overlayDirty = true;
  public uiVersion = 0;

  public speed = 1;
  public brush = 3;
  public autoColonize = true;
  public autoDiplomacy = true;
  public noWar = false;
  public noRevolt = false;

  public hintText = 'Click a city to inspect its kingdom, or select a tool below to sculpt the world';
  public allianceDraft: number[] | null = null;
  public pendingFx: WorldEventFx[] = [];

  private lastSculptAudio = 0;

  constructor() {
    this.claim.fill(-1);
    this.own.fill(-1);
    this.newWorld();
  }

  public idx(x: number, y: number): number {
    return y * GRID_W + x;
  }

  public ok(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
  }

  public walk(i: number): boolean {
    return this.hh[i] >= 0.4 && this.hh[i] < 0.9;
  }

  public kget(id: number): Kingdom | undefined {
    return this.K.find((k) => k.id === id);
  }

  public kname(id: number): string {
    return this.kget(id)?.name ?? '?';
  }

  public say(msg: string) {
    this.LOG.unshift(`Y${(this.tick / 70) | 0} · ${msg}`);
    if (this.LOG.length > 250) this.LOG.length = 250;
    this.uiVersion++;
  }

  public setHint(msg: string) {
    this.hintText = msg;
    this.uiVersion++;
  }

  public emitFx(fx: WorldEventFx) {
    this.pendingFx.push(fx);
  }

  public newWorld() {
    const n1 = makeNoise(26);
    const n2 = makeNoise(12);
    const n3 = makeNoise(5.5);
    const n4 = makeNoise(4.5);

    for (let j = 0; j < GRID_H; j++) {
      for (let i = 0; i < GRID_W; i++) {
        const dx = (i / GRID_W - 0.5) * 2;
        const dy = (j / GRID_H - 0.5) * 2;
        const d = Math.hypot(dx, dy);
        const v = 0.55 * n1(i, j) + 0.3 * n2(i, j) + 0.15 * n3(i, j);
        const k = this.idx(i, j);
        this.hh[k] = Math.max(0.05, Math.min(1, v + 0.28 - d * 0.48));
        this.ff[k] = n4(i, j) > 0.54 ? 1 : 0;
      }
    }

    this.K = [];
    this.C = [];
    this.U = [];
    this.R = {};
    this.LOG = [];
    this.AN = [];
    this.BL = [];
    this.own.fill(-1);
    this.claim.fill(-1);
    this.sel = -1;
    this.tick = 0;
    this.nid = 0;
    this.cid = 0;
    this.allianceDraft = null;
    this.terrainDirty = true;
    this.compDirty = true;
    this.overlayDirty = true;

    this.mkComp();

    const pos: Array<[number, number]> = [];
    for (let t = 0; t < 900 && pos.length < 4; t++) {
      const a = (Math.random() * GRID_W) | 0;
      const b = (Math.random() * GRID_H) | 0;
      const i = this.idx(a, b);
      if (
        this.hh[i] < 0.46 ||
        this.hh[i] > 0.74 ||
        (this.csz[this.comp[i]] ?? 0) < 180 ||
        pos.some((p) => Math.hypot(p[0] - a, p[1] - b) < 24)
      ) {
        continue;
      }
      pos.push([a, b]);
    }
    pos.forEach((p) => this.newK(p[0], p[1], undefined, true));

    // Seed ambient wildlife across the archipelago
    for (let t = 0; t < 180 && this.AN.length < 36; t++) {
      const x = (Math.random() * GRID_W) | 0;
      const y = (Math.random() * GRID_H) | 0;
      const i = this.idx(x, y);
      const type: AnimalType = this.hh[i] < 0.4 ? 'fish' : Math.random() < 0.55 ? 'sheep' : 'deer';
      if (this.aok(type, i)) {
        this.AN.push({ t: type, x, y, f: 30 });
      }
    }

    this.updOwn();
    this.say('A new archipelago awakens. Sculpt the land, crown kingdoms, and guide their fate.');
    this.sel = this.K.length ? this.K[0].id : -1;
    this.setHint('Drag to orbit · Scroll to zoom · Click a city to inspect or select a tool');
    this.uiVersion++;
  }

  public mkComp() {
    this.comp.fill(-1);
    this.csz = [];
    let n = 0;
    for (let s = 0; s < GRID_N; s++) {
      if (this.comp[s] >= 0 || !this.walk(s)) continue;
      const q = [s];
      this.comp[s] = n;
      for (let h = 0; h < q.length; h++) {
        const i = q[h];
        const a = i % GRID_W;
        const b = (i / GRID_W) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!this.ok(a + dx, b + dy)) continue;
            const j = this.idx(a + dx, b + dy);
            if (this.comp[j] < 0 && this.walk(j)) {
              this.comp[j] = n;
              q.push(j);
            }
          }
        }
      }
      this.csz[n++] = q.length;
    }
    this.compDirty = false;
  }

  public path(a: number, b: number, water = false): number[] | null {
    if (a === b) return [];
    const pv = new Int32Array(GRID_N).fill(-1);
    const q = [a];
    pv[a] = a;
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (i === b) break;
      const a1 = i % GRID_W;
      const b1 = (i / GRID_W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!this.ok(a1 + dx, b1 + dy)) continue;
          const j = this.idx(a1 + dx, b1 + dy);
          if (pv[j] < 0 && (water ? this.hh[j] < 0.4 : this.walk(j))) {
            pv[j] = i;
            q.push(j);
          }
        }
      }
    }
    if (pv[b] < 0) return null;
    const p: number[] = [];
    for (let i = b; i !== a; i = pv[i]) p.push(i);
    return p.reverse();
  }

  public rel(a: number, b: number): Relation {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    return (
      this.R[key] ||
      (this.R[key] = {
        s: 'peace',
        v: 0,
        a: Math.min(a, b),
        b: Math.max(a, b),
      })
    );
  }

  public setRel(a: number, b: number, s: Relation['s'], v: number) {
    const r = this.rel(a, b);
    r.s = s;
    r.v = v;
  }

  public peaceAll() {
    for (const e in this.R) {
      const r = this.R[e];
      if (r.s === 'war') {
        r.s = 'peace';
        r.v = -5;
        r.reb = 0;
      }
    }
    for (const u of this.U) {
      if (u.t === 'w' || u.t === 'ws' || u.t === 'wb') {
        const h = this.near(u.x, u.y, u.k, 999);
        const k = this.kget(u.k);
        if (h) h.pop += Math.max(0, u.n);
        if (k && u.t === 'ws') k.ships = (k.ships | 0) + 1;
        u.n = 0;
      }
    }
    this.U = this.U.filter((u) => u.n > 0);
    this.say('No-war mode enabled: all active wars have ended.');
    this.uiVersion++;
  }

  public war(a: number, b: number, forced = false, quiet = false) {
    if (this.noWar && !forced) {
      if (!quiet) this.setHint('No-war mode is active. Use the War diplomacy button to declare manually.');
      return;
    }
    if (this.rel(a, b).s === 'war') return;
    this.setRel(a, b, 'war', -80);
    this.say(`${this.kname(a)} declared war on ${this.kname(b)}`);
    if (!quiet) worldAudio.playWarHorn();

    for (const k of this.K) {
      if (k.id === a || k.id === b) continue;
      const ra = this.rel(k.id, a).s;
      const rb = this.rel(k.id, b).s;
      if (ra === 'ally' && rb !== 'ally') this.war(k.id, b, false, true);
      else if (rb === 'ally' && ra !== 'ally') this.war(k.id, a, false, true);
    }
    this.uiVersion++;
  }

  public newK(px: number, py: number, customName?: string, silent = false): Kingdom {
    const id = this.nid++;
    let rgb: [number, number, number];
    if (id < VIVID_KINGDOM_PALETTE.length) {
      rgb = [...VIVID_KINGDOM_PALETTE[id]];
    } else {
      let hue = (id * 137.5) % 360;
      if (hue > 85 && hue < 160) hue = (hue + 95) % 360;
      rgb = hslToRgb(hue, 0.92, 0.54);
    }
    const k: Kingdom = {
      id,
      name: customName?.trim() || rnd(PREFIXES) + rnd(K_SUFFIXES),
      rgb,
      col: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
      mil: 25 + ((Math.random() * 40) | 0),
      boats: 0,
      ships: 0,
      stance: 'neutral',
      hap: 62,
      gold: 30,
    };
    this.K.push(k);
    this.addCity(id, px, py, 14);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (this.ok(px + dx, py + dy) && Math.hypot(dx, dy) <= 3 && this.walk(this.idx(px + dx, py + dy))) {
          this.own[this.idx(px + dx, py + dy)] = id;
        }
      }
    }
    this.overlayDirty = true;
    this.sel = id;
    if (!silent) {
      this.say(`Kingdom of ${k.name} was founded`);
      this.emitFx({ kind: 'found', gx: px, gy: py, radius: 3, color: k.col });
      worldAudio.playFound();
    }
    this.uiVersion++;
    return k;
  }

  public addCity(k: number, px: number, py: number, pop: number): City {
    const c: City = {
      id: this.cid++,
      k,
      x: px,
      y: py,
      pop,
      cap: !this.C.some((o) => o.k === k),
      name: rnd(PREFIXES) + rnd(C_SUFFIXES),
    };
    this.C.push(c);
    this.overlayDirty = true;
    this.uiVersion++;
    return c;
  }

  public fixCap(k: number) {
    const cs = this.C.filter((c) => c.k === k);
    if (cs.length && !cs.some((c) => c.cap)) {
      cs.sort((a, b) => b.pop - a.pop)[0].cap = true;
      this.say(`${this.kname(k)} moved its capital to ${cs[0].name}`);
    }
  }

  public dead(k: number) {
    if (this.C.some((c) => c.k === k)) return;
    const o = this.kget(k);
    if (!o) return;
    for (let i = 0; i < GRID_N; i++) {
      if (this.own[i] === k || this.claim[i] === k) {
        this.own[i] = -1;
        this.claim[i] = -1;
      }
    }
    this.K = this.K.filter((z) => z.id !== k);
    this.pruneBL();
    this.U = this.U.filter((u) => u.k !== k);
    for (const e in this.R) {
      if (this.R[e].a === k || this.R[e].b === k) delete this.R[e];
    }
    if (this.sel === k) this.sel = this.K.length ? this.K[0].id : -1;
    this.say(`${o.name} has fallen`);
    this.overlayDirty = true;
    this.uiVersion++;
  }

  public rmCity(c: City) {
    this.C = this.C.filter((o) => o !== c);
    this.fixCap(c.k);
    this.dead(c.k);
    this.overlayDirty = true;
    this.uiVersion++;
  }

  public near(px: number, py: number, k: number | null, maxDist: number): City | null {
    let best: City | null = null;
    let bd = maxDist;
    for (const c of this.C) {
      if (k !== null && c.k !== k) continue;
      const d = Math.hypot(c.x - px, c.y - py);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  private area(gx: number, gy: number, r: number, fn: (i: number, dist: number) => void) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= r && this.ok(gx + dx, gy + dy)) {
          fn(this.idx(gx + dx, gy + dy), d);
        }
      }
    }
  }

  private hurt(gx: number, gy: number, r: number, factor: number, msg: string, killUnits: boolean) {
    this.say(msg);
    for (const c of this.C.slice()) {
      if (Math.hypot(c.x - gx, c.y - gy) <= r) {
        c.pop *= factor;
        if (c.pop < 4) {
          this.say(`${c.name} was destroyed`);
          this.rmCity(c);
        }
      }
    }
    if (killUnits) {
      this.U = this.U.filter((u) => Math.hypot(u.x - gx, u.y - gy) > r);
      this.AN.forEach((z) => {
        if (Math.hypot(z.x - gx, z.y - gy) <= r) z.dead = 1;
      });
    }
    this.terrainDirty = true;
    this.compDirty = true;
    this.uiVersion++;
  }

  public aok(t: AnimalType, i: number): boolean {
    if (t === 'fish') return this.hh[i] < 0.4 && this.hh[i] > 0.14;
    return this.walk(i) && this.hh[i] >= 0.44 && this.hh[i] < 0.8;
  }

  private ani() {
    for (const a of this.AN) {
      if (a.dead || Math.random() < 0.5) continue;
      const p = a.x + ((Math.random() * 3) | 0) - 1;
      const q = a.y + ((Math.random() * 3) | 0) - 1;
      if (this.ok(p, q) && this.aok(a.t, this.idx(p, q))) {
        a.x = p;
        a.y = q;
      }
      if (a.t === 'wolf') {
        a.f = (a.f ?? 30) - 1;
        if (a.f <= 0) {
          a.dead = 1;
          continue;
        }
        const prey = this.AN.find(
          (o) => !o.dead && o.t !== 'wolf' && o.t !== 'fish' && Math.abs(o.x - a.x) < 2 && Math.abs(o.y - a.y) < 2,
        );
        if (prey) {
          prey.dead = 1;
          a.f = 30;
          if (this.AN.length < 140 && Math.random() < 0.4) {
            this.AN.push({ t: 'wolf', x: a.x, y: a.y, f: 30 });
          }
        }
        const u = this.U.find((o) => o.t !== 'w' && Math.hypot(o.x - a.x, o.y - a.y) < 1.5);
        if (u && Math.random() < 0.3) {
          u.n -= 1;
          this.say('Wolves attacked travelers');
        }
      } else if (Math.random() < 0.014 && this.AN.length < 140) {
        this.AN.push({ t: a.t, x: a.x, y: a.y });
      }
    }
    this.AN = this.AN.filter((a) => !a.dead);
  }

  private grow() {
    const L: Record<number, number[]> = {};
    for (let i = 0; i < GRID_N; i++) {
      const o = this.own[i];
      if (o < 0) continue;
      if (!this.walk(i)) {
        this.own[i] = -1;
        this.claim[i] = -1;
        continue;
      }
      (L[o] || (L[o] = [])).push(i);
    }

    for (const c of this.C) {
      const i = this.idx(c.x, c.y);
      if (this.own[i] !== c.k && this.claim[i] < 0) {
        this.own[i] = c.k;
        (L[c.k] || (L[c.k] = [])).push(i);
      }
    }

    for (const k of this.K) {
      const cs = this.C.filter((c) => c.k === k.id);
      const l = L[k.id] || [];
      const bud = cs.reduce((s, c) => s + 12 + c.pop * 3, 0);
      if (!cs.length) continue;

      if (l.length < bud) {
        for (let t = 0; t < 55 + cs.length * 22; t++) {
          const i = l[(Math.random() * l.length) | 0];
          if (i == null) break;
          const a = (i % GRID_W) + ((Math.random() * 3) | 0) - 1;
          const b = ((i / GRID_W) | 0) + ((Math.random() * 3) | 0) - 1;
          if (!this.ok(a, b)) continue;
          const j = this.idx(a, b);
          const h = this.hh[j];
          if (this.own[j] >= 0 || !this.walk(j) || !cs.some((c) => this.comp[this.idx(c.x, c.y)] === this.comp[j])) {
            continue;
          }
          if (Math.random() < (h < 0.45 ? 0.5 : h >= 0.78 ? 0.12 : this.ff[j] ? 0.45 : 0.9)) {
            this.own[j] = k.id;
            l.push(j);
          }
        }
      } else if (l.length > bud * 1.1) {
        for (let t = 0; t < 25; t++) {
          const i = l[(Math.random() * l.length) | 0];
          if (i == null) break;
          const a = i % GRID_W;
          const b = (i / GRID_W) | 0;
          if (this.claim[i] >= 0 || cs.some((c) => c.x === a && c.y === b)) continue;
          if (
            (a > 0 && this.own[i - 1] !== k.id) ||
            (a < GRID_W - 1 && this.own[i + 1] !== k.id) ||
            (b > 0 && this.own[i - GRID_W] !== k.id) ||
            (b < GRID_H - 1 && this.own[i + GRID_W] !== k.id)
          ) {
            this.own[i] = -1;
          }
        }
      }
    }
  }

  public updOwn() {
    this.grow();
    this.overlayDirty = true;
  }

  public shore(a: number, b: number, r = 2): number {
    let bi = -1;
    let bd = 99;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!this.ok(a + dx, b + dy)) continue;
        const i = this.idx(a + dx, b + dy);
        const d = Math.hypot(dx, dy);
        if (this.hh[i] < 0.4 && d < bd) {
          bd = d;
          bi = i;
        }
      }
    }
    return bi;
  }

  private lnd(a: number, b: number): number {
    let bi = -1;
    let bd = 99;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (!this.ok(a + dx, b + dy)) continue;
        const i = this.idx(a + dx, b + dy);
        const d = Math.hypot(dx, dy);
        if (this.walk(i) && d < bd) {
          bd = d;
          bi = i;
        }
      }
    }
    return bi;
  }

  public settle(c: City, tx?: number, ty?: number): boolean {
    if (c.pop < 12 || this.U.length > 150) return false;
    let best: [number, number] | null = null;
    let bs = -1;
    const tries = tx == null ? 50 : 1;
    const ci = this.comp[this.idx(c.x, c.y)];
    const kk = this.kget(c.k);
    if (!kk) return false;
    const nav = kk.boats > 0 && this.shore(c.x, c.y) >= 0;

    for (let t = 0; t < tries; t++) {
      let a: number;
      let b: number;
      if (tx == null || ty == null) {
        const an = Math.random() * Math.PI * 2;
        const d = 7 + Math.random() * (nav ? 30 : 14);
        a = Math.round(c.x + Math.cos(an) * d);
        b = Math.round(c.y + Math.sin(an) * d);
      } else {
        a = tx;
        b = ty;
      }
      if (!this.ok(a, b)) continue;
      const i = this.idx(a, b);
      if (
        !this.walk(i) ||
        (this.comp[i] !== ci && !(nav && this.shore(a, b) >= 0)) ||
        (this.own[i] >= 0 && this.own[i] !== c.k) ||
        this.C.some((o) => Math.hypot(o.x - a, o.y - b) < 5)
      ) {
        continue;
      }
      let s = Math.random() * 3;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (this.ok(a + dx, b + dy)) {
            const h = this.hh[this.idx(a + dx, b + dy)];
            if (h >= 0.45 && h < 0.78) s++;
          }
        }
      }
      if (s > bs) {
        bs = s;
        best = [a, b];
      }
    }

    if (!best) return false;
    const far = this.comp[this.idx(best[0], best[1])] !== ci;
    const sc = this.shore(c.x, c.y);
    const p = far
      ? this.path(sc, this.shore(best[0], best[1]), true)
      : this.path(this.idx(c.x, c.y), this.idx(best[0], best[1]));
    if (!p) return false;
    if (far) kk.boats--;
    c.pop -= 7;
    this.U.push({
      t: far ? 'b' : 's',
      k: c.k,
      x: far ? sc % GRID_W : c.x,
      y: far ? (sc / GRID_W) | 0 : c.y,
      p,
      pi: 0,
      n: 7,
      tx: best[0],
      ty: best[1],
    });
    return true;
  }

  private arrive(u: Unit) {
    const home = this.near(u.x, u.y, u.k, 999);
    const vk = this.kget(u.k);
    if (vk) {
      if (u.t === 'b') vk.boats++;
      if (u.t === 'ws') vk.ships++;
    }
    if (u.t === 'm') {
      if (home) home.pop += u.n;
      return;
    }
    if (u.t === 's' || u.t === 'b') {
      if (u.tx != null && u.ty != null) {
        const i = this.idx(u.tx, u.ty);
        if (
          this.walk(i) &&
          (this.own[i] < 0 || this.own[i] === u.k) &&
          !this.C.some((o) => Math.hypot(o.x - u.tx!, o.y - u.ty!) < 4) &&
          this.kget(u.k)
        ) {
          const c = this.addCity(u.k, u.tx, u.ty, u.n);
          this.say(`${this.kname(u.k)} colonized ${c.name}`);
          this.emitFx({ kind: 'found', gx: c.x, gy: c.y, radius: 2, color: this.kget(u.k)?.col });
          return;
        }
      }
      if (home) home.pop += u.n;
      return;
    }

    const t = this.C.find((c) => c.id === u.cid);
    if (t && t.k !== u.k && this.rel(u.k, t.k).s === 'war' && u.t === 'ws' && Math.hypot(t.x - u.x, t.y - u.y) > 3) {
      const l = this.lnd(u.x, u.y);
      const p = l >= 0 ? this.path(l, this.idx(t.x, t.y)) : null;
      if (p && this.U.length < 170) {
        this.U.push({ t: 'w', k: u.k, x: l % GRID_W, y: (l / GRID_W) | 0, p, pi: 0, n: u.n, s: u.s, cid: u.cid });
        this.say(`${this.kname(u.k)} troops landed near ${t.name}`);
      } else if (home) {
        home.pop += u.n;
      }
      return;
    }

    if (!t || t.k === u.k || this.rel(u.k, t.k).s !== 'war') {
      if (t && t.k === u.k) t.pop += u.n;
      else if (home) home.pop += u.n;
      return;
    }

    const ak = this.kget(u.k);
    const dk = this.kget(t.k);
    if (!ak || !dk) return;

    const ma = ak.mil;
    const mb = dk.mil;
    const A = u.n * ma * (0.6 + (ak.hap ?? 55) / 150);
    const D = t.pop * 0.5 * mb * (dk.rebel && this.tick - dk.rebel < 3000 ? 2 : 1) + (t.cap ? 40 : 10);

    if (A > D) {
      const old = t.k;
      const sv = Math.max(2, u.n * (1 - D / A));
      t.cap = false;
      t.orig = old;
      t.occ = this.tick;
      t.k = u.k;
      t.pop = Math.max(4, sv * 2) + (u.s || 0);
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const a = t.x + dx;
          const b = t.y + dy;
          if (this.ok(a, b) && this.own[this.idx(a, b)] === old && this.claim[this.idx(a, b)] < 0) {
            this.own[this.idx(a, b)] = u.k;
          }
        }
      }
      this.say(`${this.kname(u.k)} captured ${t.name} from ${this.kname(old)}`);
      this.emitFx({ kind: 'capture', gx: t.x, gy: t.y, radius: 3, color: ak.col });
      dk.mil = Math.max(1, dk.mil - 6);
      dk.hap = Math.max(0, (dk.hap ?? 55) - 12);
      ak.hap = Math.min(100, (ak.hap ?? 55) + 8);
      this.fixCap(old);
      this.dead(old);
      this.overlayDirty = true;
    } else {
      if (u.t === 'ws' && vk && Math.random() < 0.5) vk.ships = Math.max(0, (vk.ships | 0) - 1);
      t.pop = Math.max(1, t.pop - (A / mb) * 0.6);
      this.say(`${t.name} repelled ${this.kname(u.k)}`);
    }
  }

  private units() {
    for (const u of this.U) {
      if (u.pi < u.p.length) {
        const i = u.p[u.pi++];
        u.x = i % GRID_W;
        u.y = (i / GRID_W) | 0;
      } else if (u.t === 'wb' && this.C.some((c) => c.id === u.cid && this.rel(u.k, c.k).s === 'war')) {
        u.sit = 1;
      } else {
        u.done = 1;
      }
    }

    for (const a of this.U) {
      if (a.t[0] === 'w' && a.n > 0) {
        for (const b of this.U) {
          if (
            b.t[0] === 'w' &&
            b.n > 0 &&
            a.k !== b.k &&
            this.rel(a.k, b.k).s === 'war' &&
            Math.hypot(a.x - b.x, a.y - b.y) < 2 &&
            Math.random() < 0.5
          ) {
            const ma = this.kget(a.k)?.mil ?? 30;
            const mb = this.kget(b.k)?.mil ?? 30;
            a.n -= mb / ma;
            b.n -= ma / mb;
          }
        }
      }
    }

    const done = this.U.filter((u) => u.done && u.n > 0);
    this.U = this.U.filter((u) => !u.done && u.n > 0);
    done.forEach((u) => this.arrive(u));
  }

  private econ() {
    for (const c of this.C.slice()) {
      if (!this.walk(this.idx(c.x, c.y))) {
        this.say(`${c.name} was swallowed by the sea`);
        this.rmCity(c);
        continue;
      }
      let f = 0;
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          if (!this.ok(c.x + dx, c.y + dy)) continue;
          const i = this.idx(c.x + dx, c.y + dy);
          const h = this.hh[i];
          if (h >= 0.45 && h < 0.78) f += this.ff[i] ? 0.7 : 1;
          else if (h >= 0.4 && h < 0.45) f += 0.3;
        }
      }
      c.cv = 16 + f * 0.55 + (c.cap ? 14 : 0);
      c.pop += c.pop < c.cv ? Math.max(0.15, c.pop * 0.07 * (1 - c.pop / c.cv)) : -(c.pop - c.cv) * 0.1;

      const bl = this.U.filter((u) => u.t === 'wb' && u.sit && u.cid === c.id);
      c.blk = bl.length;
      if (c.blk) {
        c.pop = Math.max(2, c.pop - c.blk * 1.2);
        if (Math.random() < 0.1) this.say(`${c.name} is under naval blockade`);
      }

      const k = this.kget(c.k);
      if (k && !c.blk && this.shore(c.x, c.y) >= 0 && c.pop > 12) {
        if ((k.boats | 0) + (k.ships | 0) < 14 && k.gold > 25 && Math.random() < (k.stance === 'aggressive' ? 0.25 : 0.12)) {
          k.gold -= 22;
          const atWar = Object.values(this.R).some((r) => r.s === 'war' && (r.a === k.id || r.b === k.id));
          if ((k.mil > 25 || atWar) && Math.random() < 0.6) k.ships = (k.ships | 0) + 1;
          else k.boats = (k.boats | 0) + 1;
          c.pop -= 2;
        }
      }

      const prey = this.AN.filter((a) => a.t !== 'wolf' && a.t !== 'fish' && !a.dead && Math.hypot(a.x - c.x, a.y - c.y) < 6);
      if (prey.length && Math.random() < 0.3) {
        prey[0].dead = 1;
        c.pop += 1.5;
      }

      if (this.autoColonize && this.C.length < 68 && c.pop > c.cv * 0.7 && c.pop > 14 && Math.random() < 0.3) {
        this.settle(c);
      }
    }

    this.kEcon();
  }

  private kEcon() {
    for (const k of this.K) {
      const cs = this.C.filter((c) => c.k === k.id);
      const nw = Object.values(this.R).filter((r) => r.s === 'war' && (r.a === k.id || r.b === k.id)).length;
      const bk = cs.filter((c) => c.blk).length;
      const pp = cs.reduce((s, c) => s + c.pop, 0);

      if (k.hap == null) k.hap = 60;
      if (k.gold == null) k.gold = 30;

      const inc = cs.reduce((s, c) => s + (c.blk ? 0 : c.pop * 0.03), 0) * (0.4 + k.hap / 100);
      const up = k.mil * 0.014 * (1 + cs.length * 0.25) + ((k.boats | 0) + (k.ships | 0) * 2) * 0.3 + nw * (1.2 + k.mil * 0.02);
      k.gold = Math.max(-300, k.gold + inc - up);

      const cost = 25 + k.mil * 1.2;
      if (k.gold > cost + 20 && inc > up && k.mil < 90) {
        k.gold -= cost;
        k.mil += 1 + (k.stance === 'aggressive' ? 0.5 : 0);
      }
      k.mil = Math.max(1, Math.min(100, k.mil - 0.05 - Math.max(0, k.mil - (12 + Math.sqrt(pp) * 5)) * 0.03 - (k.gold < 0 ? 0.4 : 0)));

      const ov = cs.reduce((s, c) => s + c.pop / (c.cv || 30), 0) / Math.max(1, cs.length);
      const tg =
        60 +
        (k.gold > 0 ? Math.min(10, k.gold / 10) : -22) -
        nw * 7 -
        bk * 6 -
        Math.max(0, cs.length - 5) * 2.5 -
        Math.max(0, ov - 1.1) * 25 -
        (k.stance === 'aggressive' ? 4 : 0) -
        ((k.lossT ?? 0) > 0 ? 15 : 0) -
        cs.filter((c) => c.occ && this.tick - c.occ < 4000 && c.orig !== k.id).length * 3 +
        (nw ? 0 : 5);
      k.lossT = Math.max(0, (k.lossT ?? 0) - 1);
      k.hap = Math.max(0, Math.min(100, k.hap + (tg - k.hap) * 0.08));

      if (k.fz) {
        k.gold = k.fz.g;
        k.mil = k.fz.m;
        k.hap = k.fz.h;
      }

      const rk = (key: 'hap' | 'mil' | 'gold') =>
        this.K.filter((z) => (z[key] || 0) > (k[key] || 0)).length / Math.max(1, this.K.length - 1);
      const sc = (rk('hap') + rk('mil') + rk('gold')) / 3;

      const wasE = k.emp;
      k.emp = this.K.filter((z) => z.over === k.id).length >= 2;
      if (k.emp && !wasE) this.say(`${k.name} ascended to an empire`);
      if (wasE && !k.emp) this.say(`${k.name} is no longer an empire`);

      if (k.over != null) {
        const ovk = this.kget(k.over);
        if (!ovk) k.over = null;
        else {
          const tb = Math.max(0, inc * 0.15);
          k.gold -= tb;
          ovk.gold = (ovk.gold || 0) + tb;
          if (!this.noRevolt && k.hap < 30 && Math.random() < 0.01) {
            k.over = null;
            this.say(`${k.name} broke free from ${ovk.name}`);
            this.war(k.id, ovk.id);
          }
        }
      }

      if (cs.length >= 4 && !nw && k.stance === 'aggressive' && Math.random() < 0.004) {
        const wk = this.K.find(
          (z) =>
            z.id !== k.id &&
            !z.over &&
            z.mil < k.mil * 0.6 &&
            this.C.filter((c) => c.k === z.id).length <= 3 &&
            this.rel(k.id, z.id).s === 'peace',
        );
        if (wk) this.war(k.id, wk.id);
      }

      if (cs.length >= 4 && nw && Math.random() < 0.03) {
        const vs = this.K.find(
          (z) =>
            z.id !== k.id &&
            !z.over &&
            this.rel(k.id, z.id).s === 'war' &&
            z.mil < k.mil * 0.6 &&
            this.C.filter((c) => c.k === z.id).length <= 3,
        );
        if (vs) {
          this.setRel(k.id, vs.id, 'peace', 0);
          this.vassal(k.id, vs.id);
        }
      }

      if (nw && Math.random() < 0.06 * nw) {
        if ((k.ships | 0) > 0 && Math.random() < 0.5) {
          k.ships--;
          if (Math.random() < 0.5) this.say(`${k.name} lost a warship in battle`);
        } else if ((k.boats | 0) > 0) {
          k.boats--;
        }
      }

      const oc = cs.filter((c) => c.occ && this.tick - c.occ < 4000 && c.orig !== k.id).length;
      const big = 1 + Math.min(1.5, (cs.length - 1) * 0.12 + pp / 400);
      k.risk =
        cs.length > 1
          ? Math.min(
              99,
              ((k.hap < 55 ? ((55 - k.hap) / 55) * (0.2 + sc * 1.6) * 50 : 0) + oc * 8 + Math.max(0, cs.length - 6) * 5) *
                big,
            )
          : 0;

      if (!this.noRevolt && k.risk > 0 && this.tick - (k.lr ?? 0) > 1100 / (1 + cs.length * 0.15) && Math.random() < (k.risk / 100) * 0.04) {
        const cp = cs.find((c) => c.cap) || cs[0];
        const wt = (c: City) =>
          (c.occ && this.tick - c.occ < 4000 && c.orig !== k.id ? 1000 : 0) + Math.hypot(c.x - cp.x, c.y - cp.y);
        const rb = cs.filter((c) => !c.cap && c.pop >= 8).sort((p, q) => wt(q) - wt(p))[0];
        if (rb) {
          k.lr = this.tick;
          const waves = 1 + (Math.random() < cs.length * 0.08 ? 1 : 0) + (Math.random() < cs.length * 0.04 ? 1 : 0);
          this.secede(rb, waves);
        }
      }
    }
  }

  public vassal(a: number, b: number) {
    const A = this.kget(a);
    const B = this.kget(b);
    if (!A || !B || a === b || B.over === a) return;
    if (A.over === b) A.over = null;
    B.over = a;
    this.setRel(a, b, 'ally', 60);
    for (const k of this.K) if (k.over === b) k.over = a;
    this.say(`${B.name} became a vassal of ${A.name}`);
    this.uiVersion++;
  }

  private overseas(c: City): boolean {
    const k = this.kget(c.k);
    if (!k || c.pop < 16 || this.U.length > 150) return false;
    const sc = this.shore(c.x, c.y, 6);
    if (sc < 0) return false;
    if (!(k.boats > 0)) {
      if ((k.gold || 0) >= 20) {
        k.gold -= 20;
        k.boats = 1;
      } else {
        return false;
      }
    }
    const ci = this.comp[this.idx(c.x, c.y)];
    let best = -1;
    let bd = 1e9;
    for (let t = 0; t < 350; t++) {
      const i = (Math.random() * GRID_N) | 0;
      const a = i % GRID_W;
      const b = (i / GRID_W) | 0;
      if (!this.walk(i) || this.comp[i] === ci || this.own[i] >= 0 || this.shore(a, b, 2) < 0 || this.C.some((o) => Math.hypot(o.x - a, o.y - b) < 6)) {
        continue;
      }
      const d = Math.hypot(a - c.x, b - c.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return false;
    const a = best % GRID_W;
    const b = (best / GRID_W) | 0;
    const p = this.path(sc, this.shore(a, b, 2), true);
    if (!p) return false;
    k.boats--;
    c.pop -= 7;
    this.U.push({ t: 'b', k: c.k, x: sc % GRID_W, y: (sc / GRID_W) | 0, p, pi: 0, n: 7, tx: a, ty: b });
    this.say(`${k.name} set sail to colonize overseas`);
    return true;
  }

  private trade(r: Relation) {
    const a = this.kget(r.a);
    const b = this.kget(r.b);
    if (!a || !b) return;
    a.gold = (a.gold || 0) + 3;
    b.gold = (b.gold || 0) + 3;
    r.v = Math.min(100, r.v + 5);
  }

  public secede(c: City, nw = 1) {
    if (this.noRevolt) {
      this.setHint('No-revolt mode is active, so cities remain loyal.');
      return;
    }
    if (c.orig != null && c.orig !== c.k && this.kget(c.orig)) {
      const o = c.k;
      const ko = this.kget(o);
      c.k = c.orig;
      c.occ = 0;
      c.orig = null;
      c.pop = Math.max(c.pop * 0.7, 4);
      if (ko) {
        ko.lossT = 60;
        ko.hap = Math.max(0, (ko.hap ?? 55) - 6);
      }
      this.say(`${c.name} rose up against ${this.kname(o)} and returned to ${this.kname(c.k)}`);
      this.overlayDirty = true;
      this.uiVersion++;
      return;
    }
    this.uprising(this.kget(c.k), nw, c);
  }

  private uprising(o: Kingdom | undefined, nw: number, seed: City | null, cw = false) {
    if (!o || this.noRevolt) return;
    const al = this.C.filter((c) => c.k === o.id);
    if (al.length < 2) return;
    let pool = Math.random() < (cw ? 0.15 : 0.03) ? al.slice() : al.filter((c) => !c.cap);
    if (!pool.length) return;
    const cp = al.find((c) => c.cap) || al[0];
    const sv = this.sel;
    const ns: Kingdom[] = [];
    const dc = (a: City, b: City) => Math.hypot(a.x - b.x, a.y - b.y);

    for (let w = 0; w < nw && pool.length; w++) {
      const sz = Math.max(1, Math.round(pool.length * (cw ? Math.random() : Math.random() ** 2)));
      const s =
        w === 0 && seed && pool.includes(seed)
          ? seed
          : pool.slice().sort((p, q) => dc(q, cp) - dc(p, cp))[0];
      const grp = pool
        .filter((c) => dc(c, s) < (sz > 3 ? 70 : 30))
        .sort((p, q) => dc(p, s) - dc(q, s))
        .slice(0, sz);
      if (!grp.includes(s)) grp.unshift(s);
      pool = pool.filter((c) => !grp.includes(c));
      const pp = s.pop;
      const nm = s.name;
      this.C = this.C.filter((z) => z !== s);
      const k = this.newK(s.x, s.y, undefined, true);
      const nc = this.C[this.C.length - 1];
      nc.pop = pp;
      nc.name = nm;
      for (const g of grp) {
        if (g !== s) {
          g.k = k.id;
          g.cap = false;
          g.occ = 0;
          g.orig = null;
        }
      }
      k.stance = rnd(['peaceful', 'neutral', 'aggressive']);
      k.mil = Math.max(8, o.mil * 0.85);
      k.gold = 40;
      k.hap = 70;
      k.rebel = this.tick;
      ns.push(k);
      this.say(`${grp.length > 1 ? `${grp.length} cities around ${nm}` : nm} rebelled against ${o.name} as ${k.name}`);
    }

    this.sel = sv;
    o.hap = Math.max(0, (o.hap ?? 55) - 10 * ns.length);
    this.overlayDirty = true;

    const all = ns.concat(
      this.K.filter((z) => z.id !== o.id && !ns.includes(z) && this.rel(z.id, o.id).s === 'war' && !!this.rel(z.id, o.id).reb),
    );
    if (all.length > 1) {
      for (const a of all) for (const b of all) if (a.id < b.id) this.setRel(a.id, b.id, 'ally', 70);
      const ln = `${o.name} Uprising League`;
      const existing = this.BL.find((b) => b.name === ln);
      if (existing) {
        for (const z of all) if (!existing.m.includes(z.id)) existing.m.push(z.id);
      } else {
        this.BL.push({ id: this.cid++, name: ln, m: all.map((z) => z.id) });
      }
      this.say(`Rebels of ${o.name} united in the ${ln}`);
    }

    for (const z of this.K) {
      if (z.id === o.id || all.includes(z)) continue;
      const r0 = this.rel(z.id, o.id);
      if (r0.s === 'war' || r0.v < -30) {
        for (const n of ns) {
          this.setRel(z.id, n.id, 'ally', 60);
          n.mil += 5;
          n.gold += 15;
        }
        this.say(`${z.name} backed the rebels against ${o.name}`);
      }
    }

    for (const n of ns) {
      this.war(n.id, o.id);
      const rr = this.rel(n.id, o.id);
      rr.reb = 1;
      rr.t0 = this.tick;
    }
    this.fixCap(o.id);
    this.dead(o.id);
    this.uiVersion++;
  }

  private pruneBL() {
    const n = this.BL.length;
    this.BL = this.BL.filter((b) => {
      b.m = b.m.filter((id) => this.kget(id));
      if (b.m.length >= 2) return true;
      this.say(`The ${b.name} dissolved`);
      return false;
    });
    if (this.BL.length !== n) this.uiVersion++;
  }

  private balance() {
    this.pruneBL();
    if (this.K.length < 2) return;
    const n = this.C.length;
    const cnt: Record<number, number> = {};
    for (const c of this.C) cnt[c.k] = (cnt[c.k] | 0) + 1;

    for (const k of this.K) {
      const m = cnt[k.id] | 0;
      if (!this.noRevolt && m >= 4 && (k.hap ?? 55) < 30 && this.tick - (k.lr ?? 0) > 1100 && Math.random() < 0.04 + m * 0.008) {
        k.lr = this.tick;
        this.say(`Civil war erupted in ${k.name}`);
        this.uprising(k, 2 + ((Math.random() * Math.min(3, m >> 1)) | 0), null, true);
      }
    }

    this.BL = this.BL.filter(
      (b) => !b.name.startsWith('Coalition against ') || this.K.some((z) => `Coalition against ${z.name}` === b.name && (cnt[z.id] | 0) >= n * 0.3),
    );
    if (this.noWar) return;
    const H = this.K.slice().sort((a, b) => (cnt[b.id] | 0) - (cnt[a.id] | 0))[0];
    if (!H || (cnt[H.id] | 0) < 8 || (cnt[H.id] | 0) < n * 0.4) return;
    const nm = `Coalition against ${H.name}`;
    if (this.BL.some((b) => b.name === nm)) return;

    const o = this.K.filter((z) => z.id !== H.id && z.over !== H.id && H.over !== z.id)
      .sort((a, b) => (cnt[b.id] | 0) - (cnt[a.id] | 0))
      .slice(0, 5);
    if (o.length < 2) return;
    for (const a of o) for (const b of o) if (a.id < b.id) this.setRel(a.id, b.id, 'ally', 65);
    this.BL.push({ id: this.cid++, name: nm, m: o.map((z) => z.id) });
    this.say(`${o.map((z) => z.name).join(', ')} formed a coalition against ${H.name}`);
    for (const z of o) this.war(z.id, H.id);
  }

  private wars() {
    if (this.U.length > 160) return;
    for (const e in this.R) {
      const r = this.R[e];
      if (r.s !== 'war') continue;
      for (const [a, b] of [
        [r.a, r.b],
        [r.b, r.a],
      ]) {
        const A = this.kget(a);
        const B = this.kget(b);
        if (!A || !B) continue;
        const jp = { aggressive: 0.9, neutral: 0.6, peaceful: 0.3 }[A.stance || 'neutral'];
        const fc = A.focus != null ? this.C.find((z) => z.id === A.focus && z.k === b) : null;
        const df = B.focus != null ? this.C.find((z) => z.id === B.focus && z.k === a) : null;

        for (const c of this.C) {
          if (c.k !== a || c.pop < 14 || Math.random() > 0.45) continue;
          if (!(df && Math.hypot(df.x - c.x, df.y - c.y) < 16) && Math.random() > jp) continue;
          const ci = this.comp[this.idx(c.x, c.y)];
          const cand = fc ? [fc] : this.C.filter((o) => o.k === b);
          const ds = (o: City) => Math.hypot(o.x - c.x, o.y - c.y);
          const land = cand.filter((o) => this.comp[this.idx(o.x, o.y)] === ci).sort((p, q) => ds(p) - ds(q))[0];
          const n = Math.min(14, (c.pop * 0.4) | 0);
          if (land) {
            const p = this.path(this.idx(c.x, c.y), this.idx(land.x, land.y));
            if (!p) continue;
            c.pop -= n;
            this.U.push({ t: 'w', k: a, x: c.x, y: c.y, p, pi: 0, n, cid: land.id });
            continue;
          }
          const sc = this.shore(c.x, c.y, 12);
          if (sc < 0 || c.pop < 16) continue;
          if (!(A.ships > 0)) {
            if ((A.gold || 0) >= 25) {
              A.gold -= 25;
              A.ships = 1;
            } else continue;
          }
          const t = cand.filter((o) => this.shore(o.x, o.y, 12) >= 0).sort((p, q) => ds(p) - ds(q))[0];
          if (!t) continue;
          const p = this.path(sc, this.shore(t.x, t.y, 12), true);
          if (!p) continue;
          A.ships--;
          const sx = c.pop > 26 ? 6 : 0;
          c.pop -= n + sx;
          this.U.push({ t: 'ws', k: a, x: sc % GRID_W, y: (sc / GRID_W) | 0, p, pi: 0, n, s: sx, cid: t.id });
        }
      }
    }
  }

  private diplo() {
    const ct: Record<string, number> = {};
    for (let i = 0; i < GRID_N; i++) {
      const o = this.own[i];
      if (o < 0) continue;
      const a = i % GRID_W;
      for (const j of [a < GRID_W - 1 ? i + 1 : -1, i + GRID_W < GRID_N ? i + GRID_W : -1]) {
        if (j < 0 || this.own[j] < 0 || this.own[j] === o) continue;
        ct[`${Math.min(o, this.own[j])}-${Math.max(o, this.own[j])}`] = 1;
      }
    }

    for (const e in this.R) {
      const r = this.R[e];
      const A = this.kget(r.a);
      const B = this.kget(r.b);
      if (!A || !B) continue;
      const c = ct[e];

      if (r.s === 'war') {
        r.v = Math.min(100, r.v + 8);
        if (r.reb && this.tick - (r.t0 || 0) > 420) {
          const P = A.rebel ? B : A;
          if (Math.random() < 0.2 + (P.hap < 45 ? 0.25 : 0) + (P.gold < 0 ? 0.15 : 0)) {
            r.reb = 0;
            this.setRel(r.a, r.b, 'peace', -5);
            this.say(`${A.name} and ${B.name} signed peace: rebels secured independence`);
            continue;
          }
        }
        const sa = A.stance;
        const sb = B.stance;
        const pc = sa === 'peaceful' || sb === 'peaceful' ? 0.7 : sa === 'aggressive' || sb === 'aggressive' ? 0.12 : 0.35;
        if (r.v > -20 && Math.random() < pc) {
          this.setRel(r.a, r.b, 'peace', -10);
          this.say(`${A.name} and ${B.name} made peace`);
        }
      } else if (r.s === 'ally') {
        r.v = Math.min(100, r.v + 1);
        this.trade(r);
      } else {
        if (r.v > -20 && (c || (A.boats > 0 && B.boats > 0))) this.trade(r);
        if (c) r.v = Math.max(-100, r.v - 7);
        else r.v -= Math.sign(r.v) * 2;
        const ag = A.stance === 'aggressive' || B.stance === 'aggressive';
        const nt = A.stance === 'neutral' || B.stance === 'neutral';
        if (ag) r.v -= 3;
        if (((ag && r.v <= -25) || (nt && r.v <= -60)) && Math.random() < 0.5) {
          this.war(r.a, r.b);
        }
      }
    }
  }

  public step() {
    this.tick++;
    if (this.compDirty) this.mkComp();
    this.units();
    if (this.tick % 5 === 0 || this.overlayDirty) this.updOwn();
    if (this.tick % 7 === 0) this.econ();
    if (this.tick % 35 === 0 && this.autoColonize) {
      for (const c of this.C.slice()) {
        if (this.C.length < 75 && c.pop > (c.cv || 30) * 0.5 && Math.random() < (this.kget(c.k)?.emp ? 0.5 : 0.25)) {
          this.overseas(c);
        }
      }
    }
    if (this.tick % 2 === 0) this.ani();
    if (this.tick % 20 === 0) this.wars();
    if (this.tick % 70 === 0 && this.autoDiplomacy) {
      this.diplo();
      this.balance();
      this.uiVersion++;
    }
  }

  public applyTool(tool: ToolId, gx: number, gy: number, isClick: boolean, customKingdomName?: string) {
    if (!this.ok(gx, gy)) return;

    if (this.allianceDraft) {
      if (!isClick) return;
      const c = this.near(gx, gy, null, 3.5);
      if (c) this.toggleAllianceDraft(c.k);
      return;
    }

    const def = TOOLS.find((t) => t.id === tool);
    if (!def) return;

    if (def.continuous) {
      for (let dy = -this.brush; dy <= this.brush; dy++) {
        for (let dx = -this.brush; dx <= this.brush; dx++) {
          const a = gx + dx;
          const b = gy + dy;
          if (!this.ok(a, b) || Math.hypot(dx, dy) > this.brush - 0.3) continue;
          const i = this.idx(a, b);
          if (tool === 'raise') this.hh[i] = Math.min(1, this.hh[i] + 0.045);
          else if (tool === 'lower') this.hh[i] = Math.max(0.02, this.hh[i] - 0.045);
          else if (tool === 'grass') {
            this.hh[i] = Math.min(0.7, Math.max(0.5, this.hh[i]));
            this.ff[i] = 0;
          } else if (tool === 'forest') {
            this.hh[i] = Math.min(0.7, Math.max(0.5, this.hh[i]));
            this.ff[i] = 1;
          } else if (tool === 'water') {
            this.hh[i] = 0.2;
            this.ff[i] = 0;
          } else if (tool === 'sand') {
            this.hh[i] = 0.42;
            this.ff[i] = 0;
          } else if (tool === 'mount') {
            this.hh[i] = 0.82;
            this.ff[i] = 0;
          } else if (tool === 'claim') {
            if (this.sel >= 0 && this.walk(i)) {
              this.own[i] = this.sel;
              this.claim[i] = this.sel;
            }
          } else if (tool === 'unclaim') {
            this.own[i] = -1;
            this.claim[i] = -1;
          }
        }
      }
      this.terrainDirty = true;
      this.compDirty = true;
      this.overlayDirty = true;
      const now = performance.now();
      if (now - this.lastSculptAudio > 110) {
        worldAudio.playSculpt(tool === 'water' || tool === 'lower');
        this.lastSculptAudio = now;
      }
      return;
    }

    if (!isClick) return;
    const i = this.idx(gx, gy);

    if (tool === 'inspect') {
      const c = this.near(gx, gy, null, 3.8);
      if (c) {
        this.sel = c.k;
        this.overlayDirty = true;
        this.setHint(`${c.name} · ${this.kname(c.k)}${c.cap ? ' (Capital)' : ''} · Pop ${c.pop | 0}/${(c.cv ?? 30) | 0}`);
        worldAudio.playClick();
      } else if (this.own[i] >= 0) {
        this.sel = this.own[i];
        this.overlayDirty = true;
        this.setHint(`Selected ${this.kname(this.sel)} territory`);
        worldAudio.playClick();
      }
    } else if (tool === 'found') {
      if (!this.walk(i) || this.C.some((o) => Math.hypot(o.x - gx, o.y - gy) < 3)) {
        this.setHint('Needs habitable land away from existing cities');
      } else {
        this.newK(gx, gy, customKingdomName);
      }
    } else if (tool === 'city') {
      if (this.sel < 0) return this.setHint('Select a kingdom first');
      if (!this.walk(i) || this.C.some((o) => Math.hypot(o.x - gx, o.y - gy) < 3)) {
        this.setHint('Cannot place a city on water, peaks, or too close to another city');
      } else {
        const c = this.addCity(this.sel, gx, gy, 8);
        this.own[i] = this.sel;
        this.say(`${this.kname(this.sel)} built ${c.name}`);
        this.emitFx({ kind: 'found', gx, gy, radius: 2, color: this.kget(this.sel)?.col });
        worldAudio.playFound();
      }
    } else if (tool === 'settle') {
      if (this.sel < 0) return this.setHint('Select a kingdom first');
      const ci = this.comp[i];
      const kk = this.kget(this.sel);
      const cs = this.C.filter(
        (c) => c.k === this.sel && (this.comp[this.idx(c.x, c.y)] === ci || ((kk?.boats ?? 0) > 0 && this.shore(c.x, c.y) >= 0)),
      ).sort((a, b) => Math.hypot(a.x - gx, a.y - gy) - Math.hypot(b.x - gx, b.y - gy));
      const sent = cs.some((c) => this.settle(c, gx, gy));
      this.setHint(sent ? 'Settlers are marching toward the site' : 'Needs a city with 12+ pop and reachable free land');
      if (sent) worldAudio.playClick();
    } else if (tool === 'bless') {
      const c = this.near(gx, gy, null, 6);
      if (c) {
        c.pop += 10;
        this.say(`${c.name} received a royal blessing (+10 pop)`);
        this.emitFx({ kind: 'bless', gx: c.x, gy: c.y, radius: 2.5 });
        worldAudio.playBless();
      }
    } else if (tool === 'people') {
      if (this.sel < 0 || !this.walk(i)) return this.setHint('Select a kingdom, then click habitable land');
      const c = this.near(gx, gy, this.sel, 999);
      if (!c) return;
      const p = this.path(i, this.idx(c.x, c.y));
      if (p && this.U.length < 150) {
        this.U.push({ t: 'm', k: this.sel, x: gx, y: gy, p, pi: 0, n: 6 });
        this.setHint(`Migrants heading to ${c.name}`);
      } else {
        c.pop += 6;
      }
      worldAudio.playClick();
    } else if (tool === 'sheep' || tool === 'deer' || tool === 'wolf' || tool === 'fish') {
      for (let t = 0; t < 4; t++) {
        const a = gx + ((Math.random() * 5) | 0) - 2;
        const b = gy + ((Math.random() * 5) | 0) - 2;
        if (this.ok(a, b) && this.aok(tool, this.idx(a, b))) {
          this.AN.push({ t: tool, x: a, y: b, f: 30 });
        }
      }
      worldAudio.playClick();
    } else if (tool === 'volc') {
      this.area(gx, gy, 4, (j, d) => {
        this.hh[j] = Math.max(this.hh[j], 0.97 - d * 0.06);
        this.ff[j] = 0;
      });
      this.hurt(gx, gy, 5, 0.1, 'A volcano erupted across the island', true);
      this.emitFx({ kind: 'volcano', gx, gy, radius: 5 });
      worldAudio.playDisaster();
    } else if (tool === 'quake') {
      this.area(gx, gy, 8, (j) => {
        this.hh[j] = Math.max(0.04, Math.min(1, this.hh[j] + (Math.random() - 0.5) * 0.3));
      });
      this.hurt(gx, gy, 8, 0.65, 'An earthquake shook the realm', false);
      this.emitFx({ kind: 'quake', gx, gy, radius: 8 });
      worldAudio.playDisaster();
    } else if (tool === 'fire') {
      this.area(gx, gy, 7, (j) => {
        if (Math.random() < 0.85) this.ff[j] = 0;
      });
      this.hurt(gx, gy, 7, 0.8, 'Wildfire tore through the woodland', true);
      this.emitFx({ kind: 'fire', gx, gy, radius: 7 });
      worldAudio.playDisaster();
    } else if (tool === 'incite') {
      const c = this.near(gx, gy, null, 3.5);
      if (!c) return;
      if (c.cap) return this.setHint('A capital cannot revolt — move the capital first');
      this.secede(c);
      worldAudio.playWarHorn();
    } else if (tool === 'free') {
      const c = this.near(gx, gy, null, 3.5);
      if (!c) return;
      if (c.cap || this.C.filter((z) => z.k === c.k).length < 2) return this.setHint('Pick a non-capital city');
      const o = c.k;
      c.orig = null;
      this.secede(c);
      const nk = this.K[this.K.length - 1];
      if (nk && nk.id !== o) {
        this.setRel(nk.id, o, 'peace', 20);
        this.rel(nk.id, o).reb = 0;
        this.say(`${c.name} was granted peaceful independence`);
      }
      worldAudio.playFound();
    } else if (tool === 'capital') {
      const c = this.near(gx, gy, null, 3.5);
      if (!c) return;
      this.C.forEach((z) => {
        if (z.k === c.k) z.cap = false;
      });
      c.cap = true;
      this.say(`${c.name} is now the capital of ${this.kname(c.k)}`);
      this.uiVersion++;
      worldAudio.playFound();
    } else if (tool === 'annex') {
      const c = this.near(gx, gy, null, 3.5);
      if (!c || this.sel < 0 || c.k === this.sel) return this.setHint('Select your kingdom, then click another kingdom city');
      const o = c.k;
      c.cap = false;
      c.k = this.sel;
      c.orig = null;
      c.occ = 0;
      this.say(`${c.name} was annexed by ${this.kname(this.sel)}`);
      this.fixCap(o);
      this.dead(o);
      this.overlayDirty = true;
      this.uiVersion++;
      worldAudio.playClick();
    } else if (tool === 'blockade') {
      const c = this.near(gx, gy, null, 3.5);
      const A = this.kget(this.sel);
      if (!A || !c || c.k === this.sel) return this.setHint('Select your kingdom, then click an enemy coastal city');
      const t = this.shore(c.x, c.y);
      const src = this.C.filter((z) => z.k === this.sel && z.pop >= 10 && this.shore(z.x, z.y) >= 0).sort(
        (p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y),
      )[0];
      if (t < 0 || !(A.ships > 0) || !src) return this.setHint('Requires a warship, a coastal home city, and a coastal target');
      const sc = this.shore(src.x, src.y);
      const p = this.path(sc, t, true);
      if (!p) return this.setHint('No open sea route to target');
      this.war(this.sel, c.k);
      A.ships--;
      src.pop -= 4;
      this.U.push({ t: 'wb', k: this.sel, x: sc % GRID_W, y: (sc / GRID_W) | 0, p, pi: 0, n: 6, cid: c.id });
      this.say(`${A.name} dispatched a naval blockade to ${c.name}`);
      worldAudio.playWarHorn();
    } else if (tool === 'target') {
      const c = this.near(gx, gy, null, 3.5);
      const A = this.kget(this.sel);
      if (!A || !c || c.k === this.sel) return this.setHint('Select your kingdom, then click an enemy city');
      A.focus = c.id;
      this.war(this.sel, c.k);
      this.say(`${A.name} focused all forces on ${c.name}`);
      this.uiVersion++;
    } else if (tool === 'plague') {
      this.hurt(gx, gy, 13, 0.5, 'A dark plague swept across the settlements', false);
      this.emitFx({ kind: 'plague', gx, gy, radius: 13 });
      worldAudio.playDisaster();
    } else if (tool === 'flood') {
      this.area(gx, gy, 9, (j) => {
        if (this.hh[j] < 0.53 && this.hh[j] >= 0.4) {
          this.hh[j] = 0.35;
          this.ff[j] = 0;
        }
      });
      this.hurt(gx, gy, 9, 0.8, 'A great tidal flood inundated the coast', false);
      this.emitFx({ kind: 'flood', gx, gy, radius: 9 });
      worldAudio.playDisaster();
    } else if (tool === 'smite') {
      const r = Math.max(this.brush, 3);
      for (const c of this.C.slice()) {
        if (Math.hypot(c.x - gx, c.y - gy) <= r) {
          c.pop -= 18;
          if (c.pop <= 0) {
            this.say(`${c.name} was obliterated by a meteor`);
            this.rmCity(c);
          }
        }
      }
      this.U = this.U.filter((u) => Math.hypot(u.x - gx, u.y - gy) > r);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const a = gx + dx;
          const b = gy + dy;
          if (this.ok(a, b) && Math.hypot(dx, dy) <= r * 0.72) {
            const j = this.idx(a, b);
            if (this.hh[j] > 0.42) this.hh[j] = 0.38;
            this.ff[j] = 0;
          }
        }
      }
      this.terrainDirty = true;
      this.compDirty = true;
      this.overlayDirty = true;
      this.emitFx({ kind: 'meteor', gx, gy, radius: r });
      worldAudio.playDisaster();
    }
  }

  public performAction(a: number, b: number, action: string, customName?: string) {
    if (action.startsWith('bx')) {
      const B = this.BL.find((z) => z.id === a);
      if (B) {
        if (action === 'bx+') {
          if (this.kget(b) && !B.m.includes(b)) {
            for (const o of B.m) this.setRel(o, b, 'ally', 60);
            B.m.push(b);
            this.say(`${this.kname(b)} joined ${B.name}`);
          }
        } else if (action === 'bx-') {
          if (B.m.includes(b)) {
            B.m = B.m.filter((z) => z !== b);
            for (const o of B.m) this.setRel(o, b, 'peace', 0);
            this.say(`${this.kname(b)} left ${B.name}`);
            this.pruneBL();
          }
        } else {
          this.BL = this.BL.filter((z) => z !== B);
          this.say(`The ${B.name} was dissolved`);
        }
      }
      this.uiVersion++;
      return;
    }

    if (action === 'vas' || action === 'rls') {
      const A = this.kget(a);
      const B = this.kget(b);
      if (A && B) {
        if (action === 'vas') this.vassal(a, b);
        else if (B.over === a) {
          B.over = null;
          this.say(`${B.name} was released by ${A.name}`);
        }
      }
      this.uiVersion++;
      return;
    }

    if (action === 'rn') {
      const k = this.kget(a);
      const v = customName?.trim();
      if (k && v) {
        this.say(`${k.name} is now called ${v}`);
        k.name = v;
      }
      this.uiVersion++;
      return;
    }

    if (['tr', 'untr', 'bt', 'sh', 'st0', 'st1', 'st2', 'all', 'g+', 'g-', 'h+', 'h-', 'frz', 'rev'].includes(action)) {
      const k = this.kget(a);
      if (!k) return;
      if (action === 'frz') {
        k.fz = k.fz ? null : { g: k.gold || 0, m: k.mil, h: k.hap ?? 55 };
        this.say(k.fz ? `${k.name}: treasury, military and morale frozen` : `${k.name} thawed`);
      } else if (action === 'rev') {
        const cp = this.C.find((c) => c.k === k.id && c.cap);
        const cs = this.C.filter((c) => c.k === k.id && !c.cap);
        if (cp && cs.length) {
          this.secede(cs.sort((p, q) => Math.hypot(q.x - cp.x, q.y - cp.y) - Math.hypot(p.x - cp.x, p.y - cp.y))[0]);
        } else {
          this.say('No non-capital city available to revolt');
        }
      } else if (action === 'g+') k.gold = (k.gold || 0) + 50;
      else if (action === 'g-') k.gold = Math.max(-80, (k.gold || 0) - 50);
      else if (action === 'h+') k.hap = Math.min(100, (k.hap ?? 55) + 10);
      else if (action === 'h-') k.hap = Math.max(0, (k.hap ?? 55) - 10);
      else if (action === 'tr') k.mil = Math.min(100, k.mil + 10);
      else if (action === 'untr') k.mil = Math.max(1, k.mil - 10);
      else if (action === 'bt') k.boats = (k.boats | 0) + 1;
      else if (action === 'sh') k.ships = (k.ships | 0) + 1;
      else if (action === 'all') {
        k.focus = null;
        this.say(`${k.name} now wages war across whole kingdoms`);
      } else {
        const stances: Stance[] = ['peaceful', 'neutral', 'aggressive'];
        k.stance = stances[Number(action[2])] ?? 'neutral';
        this.say(`${k.name} adopted a ${k.stance} stance`);
      }
      if (k.fz) k.fz = { g: k.gold || 0, m: k.mil, h: k.hap ?? 55 };
      this.uiVersion++;
      worldAudio.playClick();
      return;
    }

    const r = this.rel(a, b);
    if (action === 'war') {
      const A = this.kget(a);
      if (A) A.focus = null;
      this.war(a, b, true);
    } else if (action === 'peace' && r.s === 'war') {
      this.setRel(a, b, 'peace', -10);
      this.say(`${this.kname(a)} and ${this.kname(b)} signed peace`);
    } else if (action === 'ally') {
      if (r.s === 'war') this.say('Cannot ally while at war');
      else if (r.s !== 'ally') {
        this.setRel(a, b, 'ally', Math.max(r.v, 50));
        this.say(`${this.kname(a)} allied with ${this.kname(b)}`);
      }
    } else if (action === 'brk' && r.s === 'ally') {
      this.setRel(a, b, 'peace', 0);
      this.say(`${this.kname(a)} broke its alliance with ${this.kname(b)}`);
    } else if (action === 'gift') {
      r.v = Math.min(100, r.v + 25);
    } else if (action === 'ins') {
      r.v = Math.max(-100, r.v - 25);
    }
    this.uiVersion++;
    worldAudio.playClick();
  }

  public startAllianceDraft() {
    this.allianceDraft = [];
    this.setHint('Alliance draft: click 2 or more kingdoms in the list or on the map, then Confirm');
    this.uiVersion++;
  }

  public cancelAllianceDraft() {
    this.allianceDraft = null;
    this.setHint('Alliance draft cancelled');
    this.uiVersion++;
  }

  public toggleAllianceDraft(id: number) {
    if (!this.allianceDraft) return;
    this.allianceDraft = this.allianceDraft.includes(id)
      ? this.allianceDraft.filter((z) => z !== id)
      : [...this.allianceDraft, id];
    this.setHint(`Alliance draft: ${this.allianceDraft.map((k) => this.kname(k)).join(', ') || 'none'}`);
    this.uiVersion++;
  }

  public confirmAlliance(name?: string) {
    if (!this.allianceDraft || this.allianceDraft.length < 2) {
      this.setHint('Select at least 2 kingdoms to form an alliance');
      return false;
    }
    const members = [...this.allianceDraft];
    const nm = name?.trim() || `League of ${this.kname(members[0])} & ${this.kname(members[1])}`;
    this.BL.push({ id: this.cid++, name: nm, m: members });
    for (const a of members) for (const b of members) if (a < b) this.setRel(a, b, 'ally', Math.max(60, this.rel(a, b).v));
    this.say(`The ${nm} was formed: ${members.map((id) => this.kname(id)).join(', ')}`);
    this.allianceDraft = null;
    this.uiVersion++;
    worldAudio.playFound();
    return true;
  }

  public snap(): string {
    const data: WorldSnapshot = {
      tick: this.tick,
      nid: this.nid,
      cid: this.cid,
      sel: this.sel,
      K: this.K,
      C: this.C,
      R: this.R,
      U: this.U,
      AN: this.AN,
      BL: this.BL,
      LOG: this.LOG,
      h: Array.from(this.hh, (v) => Math.round(v * 1000)),
      f: Array.from(this.ff),
      o: Array.from(this.own),
      c: Array.from(this.claim),
    };
    return JSON.stringify(data);
  }

  public restore(jsonStr: string): boolean {
    try {
      const d = JSON.parse(jsonStr) as WorldSnapshot;
      if (!Array.isArray(d.h) || d.h.length !== GRID_N) {
        this.setHint('Invalid world snapshot dimensions');
        return false;
      }
      this.K = d.K || [];
      this.C = d.C || [];
      this.R = d.R || {};
      this.U = d.U || [];
      this.AN = d.AN || [];
      this.BL = d.BL || [];
      this.LOG = d.LOG || [];
      this.tick = d.tick || 0;
      this.nid = d.nid || 0;
      this.cid = d.cid || 0;
      this.sel = d.sel ?? -1;
      d.h.forEach((v, i) => {
        this.hh[i] = v / 1000;
      });
      this.ff.set(d.f);
      this.own.set(d.o);
      this.claim.set(d.c);
      this.terrainDirty = true;
      this.compDirty = true;
      this.overlayDirty = true;
      this.mkComp();
      this.updOwn();
      this.pruneBL();
      if (this.noWar) this.peaceAll();
      this.uiVersion++;
      return true;
    } catch {
      this.setHint('Load failed: invalid world save data');
      return false;
    }
  }
}

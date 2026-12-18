export type Stance = 'peaceful' | 'neutral' | 'aggressive';
export type RelationStatus = 'peace' | 'war' | 'ally';
export type UnitType = 's' | 'b' | 'w' | 'ws' | 'wb' | 'm';
export type AnimalType = 'sheep' | 'deer' | 'wolf' | 'fish';

export type ToolId =
  | 'inspect'
  | 'found'
  | 'city'
  | 'settle'
  | 'bless'
  | 'smite'
  | 'raise'
  | 'lower'
  | 'grass'
  | 'forest'
  | 'water'
  | 'sand'
  | 'mount'
  | 'people'
  | 'claim'
  | 'unclaim'
  | 'sheep'
  | 'deer'
  | 'wolf'
  | 'fish'
  | 'target'
  | 'incite'
  | 'free'
  | 'capital'
  | 'annex'
  | 'blockade'
  | 'volc'
  | 'quake'
  | 'fire'
  | 'plague'
  | 'flood';

export type ToolCategory = 'rule' | 'terrain' | 'borders' | 'wildlife' | 'disasters';

export interface ToolDef {
  id: ToolId;
  category: ToolCategory;
  label: string;
  hint: string;
  continuous: boolean;
}

export interface FrozenStats {
  g: number;
  m: number;
  h: number;
}

export interface Kingdom {
  id: number;
  name: string;
  rgb: [number, number, number];
  col: string;
  mil: number;
  boats: number;
  ships: number;
  stance: Stance;
  hap: number;
  gold: number;
  emp?: boolean;
  over?: number | null;
  risk?: number;
  fz?: FrozenStats | null;
  lr?: number;
  rebel?: number;
  lossT?: number;
  focus?: number | null;
}

export interface City {
  id: number;
  k: number;
  x: number;
  y: number;
  pop: number;
  cap: boolean;
  name: string;
  cv?: number;
  blk?: number;
  orig?: number | null;
  occ?: number;
}

export interface Unit {
  t: UnitType;
  k: number;
  x: number;
  y: number;
  p: number[];
  pi: number;
  n: number;
  tx?: number;
  ty?: number;
  cid?: number;
  s?: number;
  sit?: number;
  done?: number;
}

export interface Animal {
  t: AnimalType;
  x: number;
  y: number;
  f?: number;
  dead?: number;
}

export interface Relation {
  s: RelationStatus;
  v: number;
  a: number;
  b: number;
  reb?: number;
  t0?: number;
}

export interface Alliance {
  id: number;
  name: string;
  m: number[];
}

export interface WorldEventFx {
  kind: 'meteor' | 'volcano' | 'quake' | 'fire' | 'plague' | 'flood' | 'bless' | 'found' | 'capture';
  gx: number;
  gy: number;
  radius: number;
  color?: string;
}

export interface SimSettings {
  speed: number;
  brush: number;
  autoColonize: boolean;
  autoDiplomacy: boolean;
  noWar: boolean;
  noRevolt: boolean;
}

export interface WorldSnapshot {
  tick: number;
  nid: number;
  cid: number;
  sel: number;
  K: Kingdom[];
  C: City[];
  R: Record<string, Relation>;
  U: Unit[];
  AN: Animal[];
  BL: Alliance[];
  LOG: string[];
  h: number[];
  f: number[];
  o: number[];
  c: number[];
}

export type GameScreen = 'TITLE' | 'PLAYING' | 'PAUSED';
export type ControlTab = 'tools' | 'sim' | 'kingdoms' | 'chronicle' | 'genie';

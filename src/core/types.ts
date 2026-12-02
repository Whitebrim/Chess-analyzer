export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Lang = 'ru' | 'en';
export type LangPref = 'auto' | Lang;
export type ThemePref = 'system' | 'light' | 'dark';
export type BoardTheme = 'blue' | 'green' | 'wood' | 'slate';
export type PieceStyle = 'cburnett' | 'neo';
export type EngineKind = 'full' | 'lite' | 'asm';
export type EnginePref = 'full' | 'lite';
export type PresetKey = 'fast' | 'normal' | 'deep';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export interface EngineLine {
  cp: number | null;
  mate: number | null;
  pv: string[];
}

export interface EvalRecord {
  d: number;
  f: number;
  lim: number;
  k: number;
  e?: EngineKind | '';
  term?: 'mate' | 'draw';
  lines: EngineLine[];
}

export type PackedEval = [number, number, number, [number | null, number | null, string][], string];

export interface OpeningInfo {
  eco: string;
  name: string;
  ru: string;
}

export interface HangingPiece {
  value: number;
  effectiveLoss: number;
  square: string | null;
  piece: PieceType | null;
  legalCaptureUci?: string | null;
}

export interface CheckInfo {
  double: boolean;
  discovered: boolean;
  checkers: string[];
}

export interface ForkTarget {
  square: string;
  type: PieceType;
}

export interface SkewerInfo {
  piece: PieceType;
  captured: PieceType;
  square: string;
}

export interface PinInfo {
  pinnedSq: string;
  pinnedPiece: PieceType;
  behindSq: string;
  behindPiece: PieceType;
}

export interface LineMaterialInfo {
  net: number;
  plies: number;
  settle: number;
  won: PieceType[];
  lost: PieceType[];
}

export interface TradeSummary {
  loss: number;
  sig: boolean;
  lostTypes: (PieceType | 'x')[];
  wonTypes: PieceType[];
}

export interface TacticalFacts {
  legal: number;
  isBest: boolean;
  isMate: boolean;
  chk: CheckInfo | null;
  inCheckBefore: boolean;
  attackedAfter: number;
  hangBefore: HangingPiece;
  hangAfter: HangingPiece;
  sacrifice: HangingPiece | null;
  threat: HangingPiece;
  threatBefore: HangingPiece;
  isRecapture: boolean;
  escape: boolean;
  resolves: boolean;
  fork: ForkTarget[] | null;
  pin: PinInfo | null;
  bestMate: number | null;
  replyMate: number | null;
  allowsMate: boolean;
  playedMates: boolean;
  bestMat: LineMaterialInfo;
  refMat: LineMaterialInfo;
  netLoss: number;
  playedGain: number;
  ownGain: number;
  refTrade: TradeSummary;
  bestTrade: TradeSummary;
}

export interface MoveReview {
  cls: MoveClassification;
  epl: number;
  wBest: number;
  wPlayed: number;
  wSecond: number | null;
  cpBest: number;
  cpPlayed: number;
  best: {
    uci: string | null;
    pv: string[];
    san: string | null;
    mate: number | null;
    cp: number | null;
  };
  second: {
    uci: string;
    san: string;
    cp: number | null;
    mate: number | null;
  } | null;
  reply: {
    pv: string[];
    mate: number | null;
    cp: number | null;
  };
  depth: number;
  opening: OpeningInfo | null;
  facts: TacticalFacts;
  sacrifice?: {
    square: string;
    piece: PieceType;
    captureUci: string | null;
  };
}

export interface MoveNode {
  id: number;
  parent: MoveNode | null;
  children: MoveNode[];
  fen: string;
  game: boolean;
  comment: string;
  clock: number | null;
  nags: number[];
  review: MoveReview | null;
  san: string;
  from: string;
  to: string;
  uci: string;
  color: Color | null;
  piece: PieceType | null;
  captured: PieceType | null;
  promotion: PieceType | null;
  flags: string;
  moveNo: number;
  ply: number;
  turn: Color;
  _book?: boolean;
}

export interface GameData {
  id: string;
  headers: Record<string, string>;
  root: MoveNode;
  sample: boolean;
}

export interface SavedGameRecord {
  v: number;
  id: string;
  savedAt: number;
  headers: Record<string, string>;
  pgn: string;
  glen: number;
  evals: Record<string, PackedEval>;
  acc: [number | null, number | null] | null;
}

export interface LibraryEntry {
  id: string;
  w: string;
  b: string;
  r: string;
  d: string;
  at: number;
  plies: number;
  acc: [number | null, number | null] | null;
  op: string;
}

export interface AccuracyResult {
  w: number | null;
  b: number | null;
  perMove: number[];
}

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface PhaseAccuracy {
  phase: GamePhase;
  w: number | null;
  b: number | null;
  movesW: number;
  movesB: number;
}

export interface GameRatingResult {
  w: number | null;
  b: number | null;
}

export interface KeyMoment {
  node: MoveNode;
  priority: number;
}

export interface Settings {
  preset: PresetKey;
  nick: string;
  arrows: boolean;
  lines: boolean;
  engine: EnginePref;
  lang: LangPref;
  theme: ThemePref;
  boardTheme: BoardTheme;
  pieceStyle: PieceStyle;
  sound: boolean;
}

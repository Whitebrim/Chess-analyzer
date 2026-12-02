import type { Lang, MoveNode, OpeningInfo } from './types';
import { bookKey, fnv1a, START_FEN } from './utils';

function b64bytes(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

function bsearch(arr: Uint32Array, x: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = arr[mid];
    if (v === x) return mid;
    if (v < x) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

const FAMILY_RU: Record<string, string> = {
  'Sicilian Defense': 'Сицилианская защита',
  'Ruy Lopez': 'Испанская партия',
  "Queen's Gambit Declined": 'Отказанный ферзевый гамбит',
  'French Defense': 'Французская защита',
  'Italian Game': 'Итальянская партия',
  'English Opening': 'Английское начало',
  "King's Gambit Accepted": 'Принятый королевский гамбит',
  "King's Indian Defense": 'Староиндийская защита',
  'Caro-Kann Defense': 'Защита Каро — Канн',
  'Nimzo-Indian Defense': 'Защита Нимцовича',
  "Queen's Pawn Game": 'Ферзевый дебют',
  'Semi-Slav Defense': 'Полуславянская защита',
  'Dutch Defense': 'Голландская защита',
  'Benoni Defense': 'Защита Бенони',
  "Queen's Gambit Accepted": 'Принятый ферзевый гамбит',
  'Grünfeld Defense': 'Защита Грюнфельда',
  "Queen's Indian Defense": 'Новоиндийская защита',
  'Alekhine Defense': 'Защита Алехина',
  'Scotch Game': 'Шотландская партия',
  "King's Gambit Declined": 'Отказанный королевский гамбит',
  'Indian Defense': 'Индийская защита',
  'Slav Defense': 'Славянская защита',
  "Petrov's Defense": 'Русская партия',
  'Four Knights Game': 'Партия четырёх коней',
  'Zukertort Opening': 'Дебют Цукерторта',
  'Scandinavian Defense': 'Скандинавская защита',
  'Philidor Defense': 'Защита Филидора',
  'Réti Opening': 'Дебют Рети',
  'Nimzowitsch Defense': 'Защита Нимцовича (1.e4 Кc6)',
  'Vienna Game': 'Венская партия',
  "Bishop's Opening": 'Дебют слона',
  'Modern Defense': 'Современная защита',
  "King's Pawn Game": 'Дебют королевской пешки',
  'Catalan Opening': 'Каталонское начало',
  'Pirc Defense': 'Защита Пирца',
  'Bird Opening': 'Дебют Берда',
  'Tarrasch Defense': 'Защита Тарраша',
  'Polish Opening': 'Дебют Сокольского',
  'Neo-Grünfeld Defense': 'Защита Нео-Грюнфельда',
  'Blackmar-Diemer Gambit': 'Гамбит Блекмара — Димера',
  'Blackmar-Diemer Gambit Accepted': 'Принятый гамбит Блекмара — Димера',
  'Blackmar-Diemer Gambit Declined': 'Отказанный гамбит Блекмара — Димера',
  'Bogo-Indian Defense': 'Защита Боголюбова',
  "King's Indian Attack": 'Староиндийская атака',
  'Hungarian Opening': 'Венгерское начало',
  'Grob Opening': 'Дебют Гроба',
  'Nimzo-Larsen Attack': 'Дебют Нимцовича — Ларсена',
  'Center Game': 'Центральный дебют',
  'Latvian Gambit': 'Латышский гамбит',
  'Latvian Gambit Accepted': 'Принятый латышский гамбит',
  'Ponziani Opening': 'Дебют Понциани',
  'Vienna Gambit': 'Венский гамбит',
  'Trompowsky Attack': 'Атака Тромповского',
  'Benko Gambit': 'Волжский гамбит',
  'Benko Gambit Accepted': 'Принятый волжский гамбит',
  'Benko Gambit Declined': 'Отказанный волжский гамбит',
  'Englund Gambit': 'Гамбит Энглунда',
  'Richter-Veresov Attack': 'Атака Рихтера — Вересова',
  'Owen Defense': 'Защита Оуэна',
  'English Defense': 'Английская защита',
  'Torre Attack': 'Атака Торре',
  'Three Knights Opening': 'Дебют трёх коней',
  'Danish Gambit': 'Датский гамбит',
  'Danish Gambit Accepted': 'Принятый датский гамбит',
  'London System': 'Лондонская система',
  'Colle System': 'Система Колле',
  "King's Pawn Opening": 'Дебют королевской пешки',
  "King's Knight Opening": 'Дебют королевского коня',
  "Queen's Gambit": 'Ферзевый гамбит',
  "King's Gambit": 'Королевский гамбит',
  'Elephant Gambit': 'Гамбит Элефант',
  'Rat Defense': 'Защита «Крыса»',
  'Mieses Opening': 'Дебют Мизеса',
  'Old Indian Defense': 'Староиндийская защита (старая система)',
  'Van Geet Opening': 'Дебют Ван Геета',
  'Semi-Slav Defense Accepted': 'Принятая полуславянская защита',
  'Center Game Accepted': 'Принятый центральный дебют',
  'Pterodactyl Defense': 'Защита «Птеродактиль»',
  'Saragossa Opening': 'Дебют Сарагосы',
};

export function ruOpeningName(name: string): string {
  if (!name) return '';
  const i = name.indexOf(':');
  const fam = i >= 0 ? name.slice(0, i) : name;
  const rest = i >= 0 ? name.slice(i + 1).trim() : '';
  let famRu = FAMILY_RU[fam];
  if (!famRu) {
    const j = fam.indexOf(',');
    if (j > 0 && FAMILY_RU[fam.slice(0, j)]) famRu = FAMILY_RU[fam.slice(0, j)] + fam.slice(j);
  }
  if (name === "King's Pawn Game: Wayward Queen Attack") return 'Атака Пархама';
  return (famRu || fam) + (rest ? ': ' + rest : '');
}

export function openingLabel(op: OpeningInfo | null, lang: Lang): string {
  if (!op) return '';
  return lang === 'ru' ? op.ru : op.name;
}

export interface RawOpeningsJson {
  book: string;
  nh: string;
  ni: string;
  eco: string;
  names: string[];
}

export class OpeningBook {
  private book: Uint32Array;
  private nh: Uint32Array;
  private ni: Uint16Array;
  private eco: string;
  private names: string[];

  constructor(data: RawOpeningsJson) {
    const u32 = (s: string) => {
      const b = b64bytes(s);
      return new Uint32Array(b.buffer, b.byteOffset, b.length >> 2);
    };
    const u16 = (s: string) => {
      const b = b64bytes(s);
      return new Uint16Array(b.buffer, b.byteOffset, b.length >> 1);
    };
    this.book = u32(data.book);
    this.nh = u32(data.nh);
    this.ni = u16(data.ni);
    this.eco = data.eco;
    this.names = data.names;
  }

  has(fen: string): boolean {
    return bsearch(this.book, fnv1a(bookKey(fen))) >= 0;
  }

  lookup(fen: string): OpeningInfo | null {
    const i = bsearch(this.nh, fnv1a(bookKey(fen)));
    if (i < 0) return null;
    const name = this.names[this.ni[i]];
    return { eco: this.eco.slice(i * 3, i * 3 + 3), name, ru: ruOpeningName(name) };
  }
}

export function inBook(node: MoveNode, book: OpeningBook | null): boolean {
  if (!book) return false;
  if (node._book !== undefined) return node._book;
  let r: boolean;
  if (!node.parent) {
    r = node.fen === START_FEN || bookKey(node.fen) === bookKey(START_FEN);
  } else {
    r = book.has(node.fen) && inBook(node.parent, book);
  }
  node._book = r;
  return r;
}

export function openingAt(node: MoveNode, book: OpeningBook | null): OpeningInfo | null {
  if (!book) return null;
  for (let n: MoveNode | null = node; n && n.parent; n = n.parent) {
    if (!inBook(n, book)) continue;
    const o = book.lookup(n.fen);
    if (o) return o;
  }
  return null;
}

export function gameOpening(root: MoveNode, book: OpeningBook | null): OpeningInfo | null {
  let best: OpeningInfo | null = null;
  let n = root;
  while (n.children.length && n.children[0].game) {
    n = n.children[0];
    if (!inBook(n, book)) break;
    const x = book && book.lookup(n.fen);
    if (x) best = x;
  }
  return best;
}

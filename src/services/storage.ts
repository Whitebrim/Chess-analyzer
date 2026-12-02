import type { LibraryEntry, SavedGameRecord, Settings } from '../core/types';
import { defaultEngine } from './engine';

const LS = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : (JSON.parse(v) as T);
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown): boolean {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
  del(k: string): void {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

export function loadSettings(): Settings {
  const saved = LS.get<Partial<Settings>>('cr.settings', {});
  const defaults: Settings = {
    preset: 'normal',
    nick: '',
    arrows: true,
    lines: false,
    engine: defaultEngine(),
    lang: 'auto',
    theme: 'system',
    boardTheme: 'blue',
    pieceStyle: 'cburnett',
    sound: true,
  };
  const merged: Settings = { ...defaults, ...saved };
  if (merged.engine !== 'full' && merged.engine !== 'lite') merged.engine = defaultEngine();
  if (!['auto', 'ru', 'en'].includes(merged.lang)) merged.lang = 'auto';
  if (!['system', 'light', 'dark'].includes(merged.theme)) merged.theme = 'system';
  if (!['blue', 'green', 'wood', 'slate'].includes(merged.boardTheme)) merged.boardTheme = 'blue';
  if (!['cburnett', 'neo'].includes(merged.pieceStyle)) merged.pieceStyle = 'cburnett';
  if (merged.nick === 'You') merged.nick = '';
  return merged;
}

export function saveSettings(s: Settings): void {
  LS.set('cr.settings', s);
}

class LocalLibrary {
  public kind: 'local' | 'memory' = 'memory';
  private mem = new Map<string, SavedGameRecord>();

  constructor() {
    this.kind = LS.set('cr.probe', 1) ? 'local' : 'memory';
  }

  getIndex(): LibraryEntry[] {
    if (this.kind === 'local') return LS.get<LibraryEntry[]>('cr.index', []);
    return [];
  }

  saveGame(rec: SavedGameRecord, entry: LibraryEntry, currentIndex: LibraryEntry[]): LibraryEntry[] {
    const idx = [entry, ...currentIndex.filter((e) => e.id !== rec.id)].slice(0, 200);
    if (this.kind === 'local') {
      if (!LS.set('cr.game.' + rec.id, rec)) {
        const err = new Error('quota_exceeded') as Error & { code?: string };
        err.code = 'quota_exceeded';
        throw err;
      }
      LS.set('cr.index', idx);
    } else {
      this.mem.set(rec.id, rec);
    }
    return idx;
  }

  loadGame(id: string): SavedGameRecord | null {
    if (this.kind === 'local') return LS.get<SavedGameRecord | null>('cr.game.' + id, null);
    return this.mem.get(id) || null;
  }

  removeGame(id: string, currentIndex: LibraryEntry[]): LibraryEntry[] {
    const idx = currentIndex.filter((e) => e.id !== id);
    if (this.kind === 'local') {
      LS.del('cr.game.' + id);
      LS.set('cr.index', idx);
    } else {
      this.mem.delete(id);
    }
    return idx;
  }

  getLastRec(): SavedGameRecord | null {
    return LS.get<SavedGameRecord | null>('cr.lastRec', null);
  }

  setLastRec(rec: SavedGameRecord | null): void {
    if (rec) LS.set('cr.lastRec', rec);
    else LS.del('cr.lastRec');
  }
}

export const libraryStorage = new LocalLibrary();

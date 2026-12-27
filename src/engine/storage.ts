import type { SavedHaiku } from '../types';

const STORAGE_KEY = 'nebula_haiku_archive_v1';

export function loadSavedHaikus(): SavedHaiku[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedHaiku =>
          item &&
          typeof item.id === 'string' &&
          Array.isArray(item.lines) &&
          item.lines.length === 3 &&
          typeof item.createdAt === 'number',
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function persistSavedHaikus(poems: SavedHaiku[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(poems));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveHaikuToArchive(poem: SavedHaiku): SavedHaiku[] {
  const existing = loadSavedHaikus().filter((p) => p.id !== poem.id);
  const updated = [poem, ...existing];
  persistSavedHaikus(updated);
  return updated;
}

export function deleteHaikuFromArchive(id: string): SavedHaiku[] {
  const updated = loadSavedHaikus().filter((p) => p.id !== id);
  persistSavedHaikus(updated);
  return updated;
}

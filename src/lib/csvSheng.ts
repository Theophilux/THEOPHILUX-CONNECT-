import type { GamePromptItem } from './types';

export interface ShengEntry {
  no: number;
  word: string;
  meaning: string;
}

export const CSV_SHENG_PATH = '/assets/aistudio/sheng_words_and_meanings_1000_a3993763.csv';

let cachedEntries: ShengEntry[] | null = null;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function loadCsvShengEntries(forceReload = false): Promise<ShengEntry[]> {
  if (cachedEntries && !forceReload) {
    return cachedEntries;
  }

  const res = await fetch(CSV_SHENG_PATH, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error('Could not load the Sheng words list right now.');
  }

  const rawText = await res.text();
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    throw new Error('No Sheng entries found.');
  }

  const entries: ShengEntry[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 3) continue;

    const no = Number(cols[0]) || i;
    const word = cols[1];
    const meaning = cols[2];
    if (!word || !meaning) continue;

    entries.push({ no, word, meaning });
  }

  if (entries.length === 0) {
    throw new Error('No valid Sheng entries found.');
  }

  cachedEntries = entries;
  return entries;
}

/**
 * Picks 3 distinct wrong English meanings for a Sheng word from the pool.
 */
export function buildShengDistractors(
  target: ShengEntry,
  allEntries: ShengEntry[]
): string[] {
  const usedMeanings = new Set<string>([target.meaning.trim().toLowerCase()]);
  const distractors: string[] = [];

  // Sample random indices first to avoid shuffling all 1,000 entries for every item
  const total = allEntries.length;
  const maxAttempts = Math.min(total * 2, 120);

  for (let attempt = 0; attempt < maxAttempts && distractors.length < 3; attempt += 1) {
    const candidate = allEntries[Math.floor(Math.random() * total)];
    const key = candidate.meaning.trim().toLowerCase();
    if (!usedMeanings.has(key)) {
      usedMeanings.add(key);
      distractors.push(candidate.meaning);
    }
  }

  if (distractors.length < 3) {
    for (const candidate of shuffle(allEntries)) {
      if (distractors.length >= 3) break;
      const key = candidate.meaning.trim().toLowerCase();
      if (!usedMeanings.has(key)) {
        usedMeanings.add(key);
        distractors.push(candidate.meaning);
      }
    }
  }

  return shuffle([target.meaning, ...distractors]);
}

export function csvEntriesToGamePrompts(
  entries: ShengEntry[],
  gameId: string
): GamePromptItem[] {
  return entries.map((entry) => ({
    id: `csv-sheng-${entry.no}`,
    game_id: gameId || 'sheng-csv',
    kind: 'sheng',
    prompt: entry.word,
    options: [entry.meaning], // Full 4 options are generated freshly per round via buildShengDistractors
    answer: entry.meaning,
  }));
}

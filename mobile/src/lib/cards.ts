import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Word } from './content';
import { getDb } from './db';

// The user's own cards (word + meaning + example + picture). They live only on the phone.

export interface Card {
  id: number;
  word: string;
  meaning: string;
  example: string;
  imageUri: string | null;
}

const toCard = (r: any): Card => ({ id: r.id, word: r.word, meaning: r.meaning, example: r.example, imageUri: r.image_uri });

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** All cards, newest first. `query` searches word, meaning and example (ignoring case and accents). */
export async function listCards(query = ''): Promise<Card[]> {
  const db = await getDb();
  const cards = (await db.getAllAsync<any>('SELECT * FROM custom_cards ORDER BY id DESC')).map(toCard);
  const q = norm(query.trim());
  if (!q) return cards;
  return cards.filter((c) => norm(c.word).includes(q) || norm(c.meaning).includes(q) || norm(c.example).includes(q));
}

export async function getCard(id: number): Promise<Card | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<any>('SELECT * FROM custom_cards WHERE id = ?', id);
  return r ? toCard(r) : null;
}

export async function saveCard(input: { id?: number; word: string; meaning: string; example: string; imageUri: string | null }): Promise<number> {
  const db = await getDb();
  const word = input.word.trim();
  const meaning = input.meaning.trim();
  const example = input.example.trim();
  if (input.id) {
    const old = await getCard(input.id);
    await db.runAsync('UPDATE custom_cards SET word = ?, meaning = ?, example = ?, image_uri = ? WHERE id = ?', word, meaning, example, input.imageUri, input.id);
    if (old?.imageUri && old.imageUri !== input.imageUri) deleteImageFile(old.imageUri);
    return input.id;
  }
  const r = await db.runAsync('INSERT INTO custom_cards (word, meaning, example, image_uri, created_at) VALUES (?,?,?,?,?)', word, meaning, example, input.imageUri, new Date().toISOString());
  return r.lastInsertRowId;
}

export async function deleteCard(id: number): Promise<void> {
  const db = await getDb();
  const old = await getCard(id);
  await db.runAsync('DELETE FROM custom_cards WHERE id = ?', id);
  if (old?.imageUri) deleteImageFile(old.imageUri);
}

export function deleteImageFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* already gone */
  }
}

/** Lets the user pick a picture and keeps a private copy inside the app (the gallery picture may move or vanish). */
export async function pickCardImage(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.7 });
  if (r.canceled || !r.assets[0]) return null;
  const dir = new Directory(Paths.document, 'cards');
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `card-${Date.now()}.jpg`);
  new File(r.assets[0].uri).copy(dest);
  return dest.uri;
}

/** Removes every card picture (used by "Delete account"). */
export function wipeCardImages(): void {
  try {
    const dir = new Directory(Paths.document, 'cards');
    if (dir.exists) dir.delete();
  } catch {
    /* nothing to delete */
  }
}

/** A custom card as a Word, so the flashcard game can play it. Negative ids never clash with course words. */
export function cardToWord(c: Card): Word {
  return {
    id: -c.id,
    level: '',
    rank: 0,
    lemma: c.word,
    article: null,
    pos: 'custom',
    definition: '',
    translation: c.meaning,
    definitionUi: '',
    sentences: c.example ? [{ level: '', text: c.example, translation: '' }] : [],
    imageUri: c.imageUri,
  };
}

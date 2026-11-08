// Overview of the prebuilt content.   npm run content:stats
import { loadWords } from '../../src/seed/seed-lib.js';
import { LEVELS } from './util.js';

const { files, byLang } = loadWords('src/seed/data');
console.log('Files:', files.join(', '));
for (const [lang, words] of byLang) {
  console.log(`\n== ${lang}: ${words.length} words`);
  console.log('per level:', Object.fromEntries(LEVELS.map((l) => [l, words.filter((w) => w.level === l).length])));
  const uis = new Set(words.flatMap((w) => Object.keys(w.tr)));
  for (const ui of uis) console.log(`  explanations in "${ui}": ${words.filter((w) => w.tr[ui]).length}/${words.length} words`);
}

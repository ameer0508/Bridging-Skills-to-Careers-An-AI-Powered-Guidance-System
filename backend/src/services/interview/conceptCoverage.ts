import { CONCEPT_SYNONYMS } from '../../seed/interviewQuestionBank.js';

/**
 * Which of a question's expected concepts an answer mentions (docs/SCORING.md section 6).
 *
 * The rule is lexical and transparent, not a judgement of correctness:
 *  1. Answer and concepts are lower-cased; punctuation becomes spaces; words are reduced to a
 *     simple stem (plural, -ing, -ed, -ment, -ation endings removed; "ise"/"ize" and
 *     "colour"/"color" treated alike).
 *  2. A concept's key words are its words without filler ("a", "the", "of", ...) and without a
 *     leading label such as "STAR:".
 *  3. The concept is covered when the answer contains all key words of the concept if it has one
 *     or two, at least half of them (rounded up) if it has more, or all words of any one synonym
 *     listed for it in CONCEPT_SYNONYMS. A synonym word of five or more letters also matches
 *     answer words that start with it ("validat" matches "validation"); "#number" matches any
 *     number.
 * An answer can mention a concept and still be wrong about it; coverage says only what was
 * mentioned. It does not change the score.
 */

export interface ConceptCoverage {
  covered: string[];
  missing: string[];
  total: number;
}

const FILLER = new Set(
  ('a an the of to in on for and or with vs versus by is are it its at as be do does not no your you what how when from into ' +
    'than that this such like eg e g per each every any only own').split(' ')
);

const SUFFIXES: Array<[string, string]> = [
  ['ations', ''],
  ['ation', ''],
  ['ments', ''],
  ['ment', ''],
  ['ings', ''],
  ['ing', ''],
  ['ies', 'y'],
  ['ied', 'y'],
  ['ed', ''],
  ['es', ''],
  ['s', ''],
  ['ly', '']
];

/** A crude, predictable stem: enough to match "indexes" with "index" and "caching" with "cache". */
export function stem(word: string): string {
  let w = word;
  if (/\d/.test(w) || /[+#%]/.test(w)) return w;
  if (w.length > 4 && w.endsWith('our')) w = `${w.slice(0, -3)}or`;
  for (const [suffix, replacement] of SUFFIXES) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      w = w.slice(0, -suffix.length) + replacement;
      break;
    }
  }
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w.replace(/iz/g, 'is').replace(/yz/g, 'ys');
}

const normalise = (text: string): string =>
  (text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9+#%]+/g, ' ')
    .trim();

const wordsOf = (text: string): string[] => normalise(text).split(' ').filter(Boolean);

/** The stems of a concept's key words, without filler words. */
function keyStems(phrase: string): string[] {
  return [...new Set(wordsOf(phrase).filter(w => !FILLER.has(w) && (w.length >= 2 || /\d/.test(w))).map(stem))];
}

interface AnswerIndex {
  stems: Set<string>;
  words: string[];
  hasNumber: boolean;
}

const has = (index: AnswerIndex, key: string): boolean => (key === '#number' ? index.hasNumber : index.stems.has(key));

/** Synonym words of five or more letters also match as a prefix of an answer word. */
const hasSynonymWord = (index: AnswerIndex, word: string): boolean => {
  if (word === '#number') return index.hasNumber;
  if (index.stems.has(stem(word))) return true;
  return word.length >= 5 && index.words.some(w => w.startsWith(word));
};

const synonymWords = (phrase: string): string[] =>
  phrase.trim().toLowerCase() === '#number'
    ? ['#number']
    : [...new Set(wordsOf(phrase).filter(w => !FILLER.has(w) && (w.length >= 2 || /\d/.test(w))))];

/** Synonyms listed for a concept (case-insensitive lookup). */
export const synonymsFor = (concept: string): string[] => CONCEPT_SYNONYMS[concept.trim().toLowerCase()] ?? [];

export function isConceptCovered(concept: string, index: AnswerIndex): boolean {
  // "STAR: result with a number" -> "result with a number"
  const label = concept.replace(/^[A-Z]{2,6}:\s+/, '');
  const keys = keyStems(label);
  if (keys.length > 0) {
    const needed = keys.length <= 2 ? keys.length : Math.ceil(keys.length / 2);
    if (keys.filter(k => has(index, k)).length >= needed) return true;
  }
  return synonymsFor(concept).some(synonym => {
    const words = synonymWords(synonym);
    return words.length > 0 && words.every(w => hasSynonymWord(index, w));
  });
}

export function indexAnswer(answer: string): AnswerIndex {
  const words = wordsOf(answer);
  return { stems: new Set(words.map(stem)), words, hasNumber: words.some(w => /\d/.test(w)) };
}

/** Covered and missing expected concepts for one answer, in the question's order. */
export function conceptCoverage(answer: string, expectedConcepts: string[] | undefined): ConceptCoverage {
  const concepts = [...new Set((expectedConcepts || []).map(c => c.trim()).filter(Boolean))];
  const index = indexAnswer(answer);
  const covered = concepts.filter(c => isConceptCovered(c, index));
  return { covered, missing: concepts.filter(c => !covered.includes(c)), total: concepts.length };
}

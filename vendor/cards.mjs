/* Общие карточки читалки и репетитора: когда слово вернётся (FSRS) и как проверяется вписанный ответ.
   Правится только здесь, в приложения попадает через tools/share.py. Сама библиотека ts-fsrs приходит аргументом. */
import { toShared, fromShared } from './words.mjs';

export const engine = lib => lib.fsrs(lib.generatorParameters({ enable_fuzz: true, learning_steps: ['10m'], relearning_steps: ['10m'] }));

/* запись словаря в том виде, как она лежит в Homewords и на сервере → что с ней станет при каждой оценке.
   Срок с разбросом (fuzz), поэтому план считается один раз на карточку: сколько обещано над кнопкой, столько и будет.
   Слово, которое раньше шло по шести шагам, продолжает с того же срока */
export function plan(lib, inst, word, now = Date.now()) {
  const card = fromShared(word).fsrs || lib.createEmptyCard(new Date(now)), all = inst.repeat(card, new Date(now));
  const R = lib.Rating, out = {};
  for (const [g, r] of [['again', R.Again], ['hard', R.Hard], ['good', R.Good], ['easy', R.Easy]]) {
    const { fsrs, box } = toShared({ word: word.word, fsrs: all[r].card });
    out[g] = { fsrs, box, due: fsrs.due, reps: (word.reps || 0) + 1 };
    fsrs.reps = out[g].reps;
  }
  return out;
}

export const normAns = x => String(x || '').toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim();

export function editDist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/* ok, almost или no. lemma: словарная форма; вписать её вместо формы из фразы почти верно, слово-то вспомнили */
export function judge(answer, want, lemma = '') {
  const a = normAns(answer), w = normAns(want), dist = editDist(a, w);
  if (a === w) return 'ok';
  return a && a === normAns(lemma) || (w.length > 3 && dist <= 1) || (w.length > 7 && dist <= 2) ? 'almost' : 'no';
}

/* слово во фразе: [до, само слово, после]. Берётся первая из форм, которая там есть */
export function findWord(text, ...forms) {
  for (const f of forms) {
    const w = String(f || '').trim(); if (!w) continue;
    const m = new RegExp(`(?<![\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")}(?![\\p{L}])`, 'iu').exec(text || '');
    if (m) return [text.slice(0, m.index), m[0], text.slice(m.index + m[0].length)];
  }
  return null;
}

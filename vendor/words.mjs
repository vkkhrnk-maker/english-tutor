/* Общий словарь читалки и репетитора: как слово выглядит на сервере и как объединяются две записи об одном слове.
   Правится только здесь, в приложения попадает через tools/share.py.

   Повторение в приложениях разное. Homewords ведёт слово по шести шагам (box), читалка по FSRS (fsrs).
   На сервере у слова есть и то и другое: кто повторил последним, тот и ставит срок (due), а второй считает своё из него. */
const MIN = 60e3, DAY = 864e5;
export const STEPS = [8 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];   // VINT в Homewords

export const wordKey = w => String(w || '').toLowerCase().replace(/’/g, "'").trim();
const time = x => x ? new Date(x).getTime() : 0;

const boxOf = fsrs => { const ms = (fsrs.stability || 0) * DAY; let k = 0; while (k + 1 < STEPS.length && ms >= STEPS[k + 1] * .75) k++; return k; };

/* слово читалки → запись на сервере. away: место в книге, которой на этом телефоне нет */
export function toShared(v) {
  const { away, fsrs, ...rest } = v, o = { ...rest, ...away };
  o.key = wordKey(v.word); o.form ||= v.word; o.createdAt ||= v.added || 0; o.box ||= 0;
  if (v.phrase) o.kind = 'phrase';
  if (fsrs?.reps) { o.fsrs = { ...fsrs, due: time(fsrs.due), last_review: time(fsrs.last_review) }; o.box = boxOf(fsrs); }   // карточка без повторений ничего не значит, её создаёт сам показ
  return o;
}

/* запись с сервера → слово читалки. hasPart говорит, есть ли на телефоне эта часть книги */
export function fromShared(o, hasPart = () => true) {
  const { fsrs, ...v } = o;
  v.word = String(o.word || o.form || ''); v.lemma ||= v.word; v.added ||= o.createdAt || 0; v.due ||= 0; v.reps ||= 0;
  for (const k of ['pos', 'translation_ru', 'meaning_en', 'example', 'note', 'sentence']) v[k] ||= '';
  if (o.kind === 'phrase') v.phrase = true;
  if (fsrs?.reps && Math.abs(time(fsrs.due) - v.due) < 1000) v.fsrs = { ...fsrs, due: new Date(fsrs.due), last_review: new Date(fsrs.last_review) };
  else if (v.reps) {   // последним слово повторили в Homewords
    const k = Math.min(o.box || 0, STEPS.length - 1), step = STEPS[k];
    v.fsrs = { due: new Date(v.due), stability: step / DAY, difficulty: fsrs?.difficulty || 5, elapsed_days: 0, scheduled_days: Math.round(step / DAY),
      learning_steps: 0, reps: v.reps, lapses: fsrs?.lapses || 0, state: k ? 2 : 1, last_review: new Date(v.due - step) };
  }
  if (v.partKey && !hasPart(v.partKey)) { v.away = { partKey: v.partKey, bookId: v.bookId }; delete v.partKey; delete v.bookId; }
  return v;
}

/* отпечаток записи: по нему видно, что слово менялось здесь. Время правки и порядок полей не считаются */
export const print = o => JSON.stringify(Object.keys(o).filter(k => k !== 'updatedAt' && o[k] !== undefined).sort().map(k => [k, o[k]]));

/* что отправить. seen: { id: { h: отпечаток, at: время правки } } после прошлого обмена, gone: { id: когда удалено } */
export function outgoing(words, seen, gone, now) {
  const send = [], here = new Set(), left = { ...gone };
  for (const v of words) {
    const o = toShared(v), was = seen[v.id], h = print(o); here.add(v.id);
    if (was?.h === h) continue;
    o.updatedAt = was || left[v.id] ? now : Math.max(v.updatedAt || 0, time(v.fsrs?.last_review), v.added || 0) || now;
    delete left[v.id]; send.push(o);
  }
  for (const id in seen) if (!here.has(id)) left[id] ||= now;
  return { send, gone: left };
}

/* одно слово, добавленное в обоих приложениях, становится одной карточкой. Остаётся более ранняя запись,
   повторение берётся у той, которую повторяли больше, место в книге и второй пример сохраняются */
export function unite(list) {
  const by = new Map(), drop = [];
  for (const o of list) { const k = wordKey(o.word || o.form); if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
  const words = list.filter(o => {
    const same = by.get(wordKey(o.word || o.form)); if (same.length < 2) return true;
    const [keep] = same.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (String(a.id) < String(b.id) ? -1 : 1));
    if (o !== keep) { drop.push(o.id); return false; }
    return true;
  }).map(o => {
    const same = by.get(wordKey(o.word || o.form)); if (same.length < 2) return o;
    const r = { ...o }, others = same.filter(x => x !== o), said = new Set(same.map(x => x.sentence).filter(Boolean));
    for (const x of others) for (const k in x) if (r[k] === undefined || r[k] === '' || r[k] === null) if (!['partKey', 'bookId', 'wordStart', 'wordEnd', 'sentStart', 'sentEnd', 'fsrs'].includes(k)) r[k] = x[k];
    const book = !r.partKey && others.find(x => x.partKey);   // голос чтеца привязан к своей фразе, поэтому переезжают вместе
    if (book) for (const k of ['partKey', 'bookId', 'wordStart', 'wordEnd', 'sentStart', 'sentEnd', 'sentence']) r[k] = book[k];
    const best = same.reduce((a, b) => (b.reps || 0) > (a.reps || 0) ? b : a);
    r.box = best.box || 0; r.reps = best.reps || 0; r.due = best.due || 0; if (best.fsrs) r.fsrs = best.fsrs; else delete r.fsrs;
    said.delete(r.sentence); for (const s of said) if (!r.example) r.example = s; else if (r.example !== s) r.also = [...new Set([...(r.also || []), s])];
    return r;
  });
  return { words, drop };
}

/* Глава книги по дороге из читалки в Homewords: «Урок по главе».
   Правится только здесь, в приложения попадает через tools/share.py.

   Текст едет в самой ссылке после знака #: эту часть адреса браузер не отправляет ни на один сервер.
   Homewords передаёт его ИИ, чтобы собрать урок, и после этого у себя не хранит. */
export const MAX_TEXT = 20000, MAX_WORDS = 10;   // знаков: примерно 25 минут книги. Слов: больше в короткий урок не помещается
const LINK_LIMIT = 120000;

const clean = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const sec = x => Number.isFinite(x) && x >= 0 ? Math.round(x) : 0;

/* приводит к одному виду и то, что собрала читалка, и то, что пришло по ссылке. Без текста главы нет: null */
export function chapterOf(x) {
  const text = String(x?.text ?? '').replace(/[^\S\n]+/g, ' ').trim().slice(0, MAX_TEXT);
  if (!text) return null;
  return {
    book: clean(x.book, 160), author: clean(x.author, 120), part: clean(x.part, 120), from: sec(x.from), to: sec(x.to), text,
    words: (Array.isArray(x.words) ? x.words : []).map(w => ({ en: clean(w?.en, 80), ru: clean(w?.ru, 160), sentence: clean(w?.sentence, 400) })).filter(w => w.en).slice(0, MAX_WORDS),
  };
}

/* текст длинной части берётся с конца: то, что вы прослушали последним. lines: [{ s, t }] */
export function tail(lines, max = MAX_TEXT) {
  let k = lines.length, n = 0;
  while (k > 0 && n + lines[k - 1].t.length + 1 <= max) n += lines[--k].t.length + 1;
  return lines.slice(k);
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const to64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/* первая буква говорит, сжат ли текст: старые телефоны сжимать не умеют */
export async function pack(chapter) {
  const bytes = new TextEncoder().encode(JSON.stringify(chapter));
  try { return 'z' + to64(await through(bytes, new CompressionStream('deflate-raw'))); } catch { return 't' + to64(bytes); }
}
export async function unpack(s) {
  if (typeof s !== 'string' || s.length > LINK_LIMIT || !/^[zt][\w-]+$/.test(s)) return null;
  try {
    const bytes = from64(s.slice(1));
    return chapterOf(JSON.parse(new TextDecoder().decode(s[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes)));
  } catch { return null; }
}

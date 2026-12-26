// Exact texts of the library: words, commas and paragraphs from Project Gutenberg, timings from the recognised transcripts in library/.
//   node tools/exact.mjs [magi wilde …] [--hear dir] [--book dir] [--write] [--log]
// --hear: a second recognition of the same recordings, dir/<book>-NN.json as [[word, start, end], …]; --book: downloaded texts, dir/<book>.txt
// The alignment itself is the one the app uses for your own books (src/tutor.html, "exact text").
// Every part also gets its new words with translations, w: [[time, how many words, dictionary form, translation, example], …], from tools/words.txt
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import texts from './texts.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), VERSION = 3, args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i < 0 ? '' : args.splice(i, 2)[1]; }, flag = n => { const i = args.indexOf(n); if (i >= 0) args.splice(i, 1); return i >= 0; };
const hearDir = opt('--hear'), bookDir = opt('--book'), write = flag('--write'), verbose = flag('--log');
const html = fs.readFileSync(path.join(ROOT, 'src/tutor.html'), 'utf8'), a = html.indexOf('const PROSE = 1'), z = html.indexOf('/* ---------- own books', a);
const { textBlocks, bookWords, matchBook, exactText, exactCompact } = new Function(html.match(/^const glued = .*$/m)[0] + html.slice(a, z) + ';return { textBlocks, bookWords, matchBook, exactText, exactCompact }')();

function page(txt, p) {
  const i = p.last ? txt.lastIndexOf(p.from) : txt.indexOf(p.from), j = p.to ? txt.indexOf(p.to, i + p.from.length) : txt.length;
  if (i < 0 || j < 0) throw new Error(`not in the book: ${JSON.stringify(i < 0 ? p.from : p.to)}`);
  let t = txt.slice(i, j);
  for (const [x, y] of p.swap || []) { if (x instanceof RegExp ? !x.test(t) : !t.includes(x)) throw new Error(`nothing to swap: ${x}`); t = t.replace(x, () => y); }
  return [p.before, t, p.after].filter(Boolean).join('\n\n');
}
// two recognitions of one recording miss different words: take the words one of them lost from the other
function join(one, two, book) {
  const x = matchBook(one, book, true), y = matchBook(two, book, true); if (!x || !y) return y ? two : one;
  const A = x.A.map(w => [w.w, w.s, w.e]), sure = (m, j) => m.at[j] >= 0 && m.A[m.at[j]].n === book[j].n, more = []; let left = 0;
  for (let j = 0; j < book.length; j++) {
    if (x.at[j] >= 0) { left = x.A[x.at[j]].e; continue; } if (!sure(y, j)) continue;
    const w = y.A[y.at[j]]; let k = j; while (++k < book.length && x.at[k] < 0); const right = k < book.length ? x.A[x.at[k]].s : Infinity;
    if (w.s > left - .25 && w.e < right + .25) { more.push([w.w, w.s, w.e]); left = w.e; }
  }
  return { heard: [...A, ...more].sort((p, q) => p[1] - q[1]), more: more.length };
}
// tools/words.txt: "in the text = dictionary form: translation // example" under "# book part"; every entry has to stand in the text of its part
const lists = {}; { let to; for (const l of fs.readFileSync(path.join(ROOT, 'tools/words.txt'), 'utf8').split('\n')) {
  const h = l.match(/^# (\w+) (\d+)$/), m = !h && to && l.match(/^(?:\((.+?)\) )?(.+?)(?: = (.+?))?: (.+?)(?: \/\/ (.+))?$/); if (h) to = lists[h[1] + h[2]] = []; else if (m) to.push({ near: m[1] || '', as: m[2], lemma: m[3] || m[2].toLowerCase(), ru: m[4], ex: m[5] || '' }); } }
function place(list, words, where) {
  const bits = t => t.split(/\s+/).filter(Boolean).map(x => x.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')), text = words.map(x => bits(x[0]).join('')); let kind = 1;
  const body = words.map(x => (kind = (x[3] & 7) || kind) < 4);
  return list.map(x => {
    const q = [...bits(x.near), ...bits(x.as)], at = text.findIndex((_, i) => body[i] && q.every((y, j) => text[i + j] === y)); if (at < 0) throw new Error(`${where}: "${x.as}" is not in the text`);
    return [words[at + bits(x.near).length][1], bits(x.as).length, x.lemma, x.ru, x.ex];
  }).sort((a, b) => a[0] - b[0]);
}
const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'library/library.json'), 'utf8'));
for (const id of args.length ? args : Object.keys(texts)) {
  const src = texts[id], file = bookDir && path.join(bookDir, id + '.txt'), raw = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : await (await fetch(src.url)).text();
  const txt = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^[\s\S]*?\*\*\* START OF.*\n/, '\n').replace(/\*\*\* END OF[\s\S]*$/, ''), entry = lib.books.find(b => b.id === id);
  src.parts.forEach((p, i) => {
    const nn = String(i + 1).padStart(2, '0'), out = path.join(ROOT, 'library', id, nn + '.json'), was = JSON.parse(fs.readFileSync(out, 'utf8')), book = bookWords(textBlocks(page(txt, p))), log = [];
    let heard = was.s.flatMap(s => s[2]), more = 0; const second = hearDir && path.join(hearDir, `${id}-${nn}.json`);
    if (second && fs.existsSync(second)) { const j = join(JSON.parse(fs.readFileSync(second, 'utf8')), heard, book); heard = j.heard || j; more = j.more || 0; }
    const r = exactText(heard, book, { whole: true, end: was.d, log: (...x) => log.push(x) }), n = k => log.filter(x => x[0] === k).reduce((s, x) => s + x[1].split(' ').length, 0);
    console.log(`${id} ${nn}: ${r.words.length} words, ${(r.share * 100).toFixed(1)}% heard right, ${r.fixed.length} corrected; from the other hearing ${more}, timing guessed ${n('fill') + n('squeeze')}, left out ${n('skip')}, reader's own ${n('said') + n('extra')}`);
    if (verbose) { for (const [k, t, s] of log) console.log(`  ${k.padEnd(8)}${s.toFixed(1).padStart(7)}  ${t}`); for (const [h, w, s] of r.fixed) console.log(`  heard   ${s.toFixed(1).padStart(7)}  ${h} → ${w}`); }
    const w = place(lists[id + (i + 1)] || [], r.words, `${id} ${nn}`);
    if (write) { fs.writeFileSync(out, JSON.stringify({ ...exactCompact(r.words, was.d), w })); const e = entry.parts[i]; e.tr = `library/${id}/${nn}.json?v=${VERSION}`; e.v = VERSION; }
  });
}
if (write) fs.writeFileSync(path.join(ROOT, 'library/library.json'), JSON.stringify(lib, null, 1) + '\n');

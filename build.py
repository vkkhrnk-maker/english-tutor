#!/usr/bin/env python3
"""Собирает index.html для GitHub Pages из src/tutor.html (страница в формате артефакта Claude).

Запуск: python3 build.py
Сначала проверяет, что все размеры, цвета, кегли, скругления и длительности взяты из токенов (правила в DESIGN.md).
Если что-то вписано числом, печатает строки и ничего не собирает.
Добавляет полноценный <head>, манифест, иконки и регистрацию service worker.
Версия кэша в sw.js обновляется автоматически, чтобы телефон подхватил новую сборку.
"""
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).parent


def off_tokens(text):
    """Всё, что записано мимо токенов: список (строка файла, что не так, где)."""
    start, end = text.index("<style>") + 7, text.index("</style>")
    css, scripts, found = text[start:end], text[end:], []
    line = lambda pos: text[:pos].count("\n") + 1
    # вырезанное заменяется пробелами, чтобы номера строк не съехали
    cut = lambda pattern, s: re.sub(pattern, lambda m: re.sub(r"[^\n]", " ", m[0]), s, flags=re.S)
    bare = lambda s: re.sub(r"var\((?:[^()]|\([^()]*\))*\)", "", s)

    # блок токенов сверху и до метки «конец токенов» пишется числами, ниже чисел быть не должно
    tokens_end = css.rindex("конец токенов")
    rules = cut(r".*", css[:tokens_end]) + cut(r"/\*.*?\*/", css[tokens_end:])
    rules = cut(r"@property[^{]*\{[^}]*\}", cut(r"@(?:media|supports)[^{]*\{", rules))
    for m in re.finditer(r"(?:^|[{;])\s*([-\w]+)\s*:\s*([^;{}]+)(?=[;}])", rules):
        name, value = m[1], m[2].strip()
        if name.endswith("backdrop-filter"):  # Safari не берёт сюда переменные, см. DESIGN.md
            continue
        wrong = []
        if any(float(n) for n in re.findall(r"(?<![\w#.])(-?\d*\.?\d+)px", value)):
            wrong.append("размер")
        if re.search(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(|\boklch\(", value) and "mask" not in name:  # в маске чёрный значит «видно»
            wrong.append("цвет")
        if name in ("line-height", "letter-spacing") and value not in ("0", "1") and re.search(r"\d", bare(value)):
            wrong.append("межстрочный или разрядка")
        if name == "font" and re.search(r"/\s*[\d.]", value):
            wrong.append("межстрочный")
        if name.startswith(("transition", "animation")):
            if any(float(n) for n in re.findall(r"(?<![\w.#-])(\d*\.?\d+)s\b", value)) or "cubic-bezier(" in value:
                wrong.append("длительность или кривая")
        if wrong:
            found.append((line(start + m.start(1)), ", ".join(wrong), f"{name}:{value}"))

    # в скриптах можно только то, что посчитано на ходу
    for i, row in enumerate(scripts.split("\n"), line(end)):
        for style in re.findall(r'style="([^"]*)"', row):
            if re.search(r"(?<![\w.${}-])\d*\.?\d+px", re.sub(r"\$\{(?:[^{}]|\{[^{}]*\})*\}px", "", style)):
                found.append((i, "размер в скрипте", style))
        for pattern, what in ((r"""['"`]#[0-9a-fA-F]{6}\b|\brgba?\(\d|\boklch\(\s*[\d.]+%?\s""", "цвет"), (r"cubic-bezier\(", "кривая"), (r"\}\], \d{2,}", "длительность")):
            if m := re.search(pattern, row):
                found.append((i, what + " в скрипте", row[max(0, m.start() - 40):m.end() + 20].strip()))

    # опечатка в имени токена молча даёт пустое значение
    known = set(re.findall(r"(--[\w-]+)\s*:", text)) | set(re.findall(r"""['"](--[\w-]+)['"]""", text))
    for m in re.finditer(r"var\((--[\w-]*\w)[),]", text):
        if m[1] not in known:
            found.append((line(m.start()), "нет такого токена", m[0]))
    return sorted(found)


src = (ROOT / "src" / "tutor.html").read_text(encoding="utf-8")
# Use the same sample for the first launch without a connection.
sample = json.loads((ROOT / 'src/alice.json').read_text(encoding='utf-8'))
src = src.replace('/* ALICE_SAMPLE */ []', json.dumps(sample, ensure_ascii=False).replace('<', r'\u003c'))
if missed := off_tokens(src):
    print(f"Мимо токенов: {len(missed)}. Сборка не сделана, правила в DESIGN.md")
    sys.exit("\n".join(f"  src/tutor.html:{n}  {what}: {where[:110]}" for n, what, where in missed))

# всё до первого <header> — title, meta, шрифты, стили — уходит в <head>
split = src.find("<header")
head_part, body_part = (src[:split], src[split:]) if split > 0 else ("", src)

HEAD = """<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="English Tutor">
<style>
:root{color-scheme:light}
</style>
"""

TAIL = """
<script>
// цвет системной строки следует теме, а в «Слушать» — книге
(() => {
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  const sync = () => {
    const css = getComputedStyle(document.documentElement), color = css.getPropertyValue('--bar').trim() || css.getPropertyValue('--bg').trim();
    if (color && color !== metas[0].content) metas.forEach(m => { m.removeAttribute('media'); m.content = color; });
  };
  new MutationObserver(sync).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme', 'style']});
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', sync);
  sync();
})();
// обновления: проверяем при запуске и при возврате в приложение; новая версия включается сама, если ничего не играет
if ('serviceWorker' in navigator) addEventListener('load', async () => {
  let reg;
  try { reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch { return; }
  const hadController = !!navigator.serviceWorker.controller;
  const playing = () => [...document.querySelectorAll('audio')].some(a => !a.paused);
  let pending = false;
  const apply = () => { if (playing()) { pending = true; return; } location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) apply(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  document.addEventListener('pause', () => { if (pending) apply(); }, true);
  reg.update().catch(() => {});
});
</script>
</body>
</html>
"""

html = HEAD + head_part.strip() + "\n</head>\n<body>\n" + body_part.strip() + "\n" + TAIL
html = html.replace("%BUILD%", hashlib.sha1(html.encode()).hexdigest()[:7])   # видна на снимке экрана, если память не отвечает
(ROOT / "index.html").write_text(html, encoding="utf-8")

sw_path = ROOT / "sw.js"
sw = sw_path.read_text(encoding="utf-8")
digest = hashlib.sha1(html.encode())
for asset in sorted((ROOT / "assets/home").iterdir()):
    if asset.is_file() and not asset.name.startswith("."):
        digest.update(asset.read_bytes())
version = digest.hexdigest()[:10]
sw_path.write_text(re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version}';", sw), encoding="utf-8")
print(f"index.html собран, версия кэша {version}")

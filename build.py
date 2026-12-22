#!/usr/bin/env python3
"""Собирает index.html для GitHub Pages из src/tutor.html (страница в формате артефакта Claude).

Запуск: python3 build.py
Добавляет полноценный <head>, манифест, иконки и регистрацию service worker.
Версия кэша в sw.js обновляется автоматически, чтобы телефон подхватил новую сборку.
"""
import hashlib
import pathlib
import re

ROOT = pathlib.Path(__file__).parent
src = (ROOT / "src" / "tutor.html").read_text(encoding="utf-8")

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
(ROOT / "index.html").write_text(html, encoding="utf-8")

sw_path = ROOT / "sw.js"
sw = sw_path.read_text(encoding="utf-8")
version = hashlib.sha1(html.encode()).hexdigest()[:10]
sw_path.write_text(re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version}';", sw), encoding="utf-8")
print(f"index.html собран, версия кэша {version}")

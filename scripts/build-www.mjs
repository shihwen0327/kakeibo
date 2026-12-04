// 把網頁版的檔案複製到 www/，給 Capacitor 打包進 iPhone App（App 裡的檔案都在手機上，不用連 GitHub Pages）
import {cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'www');
const FILES = ['index.html', 'style.css', 'manifest.webmanifest', 'icons', 'js', 'vendor'];   // sw.js 不放：App 裡不需要離線快取
rmSync(out, {recursive: true, force: true}); mkdirSync(out);
for (const f of FILES) { if (!existsSync(join(root, f))) throw new Error('找不到 ' + f); cpSync(join(root, f), join(out, f), {recursive: true}); }
// App 版才需要：Capacitor 的 JS（用來呼叫「檔案」「分享」等原生功能），網頁版的 index.html 不動
cpSync(join(root, 'node_modules/@capacitor/core/dist/capacitor.js'), join(out, 'vendor/capacitor.js'));
let html = readFileSync(join(out, 'index.html'), 'utf8');
const tag = '<script src="js/parse.js"></script>';
if (!html.includes(tag)) throw new Error('index.html 裡找不到 ' + tag);
html = html.replace(tag, '<script src="vendor/capacitor.js"></script>\n' + tag)
  .replace(/<script>if \('serviceWorker' in navigator[^<]*<\/script>\n?/, '');   // App 裡不用 service worker
writeFileSync(join(out, 'index.html'), html);
console.log('已複製到 www/：' + FILES.join('、'));

// 產生所有圖示與啟動畫面（需要 Playwright 的 Chromium）：node scripts/make-icons.js
//  - 網頁版（加到主畫面）：icons/apple-touch-icon.png（180）、icon-192.png、icon-512.png —— 滿版方形，iOS／Android 自己裁圓角
//  - iPhone 啟動畫面：icons/splash/*.png（各機型尺寸，黑底、中間圖示；index.html 的 apple-touch-startup-image）
//  - iPhone 原生 App（ios/ 存在時）：AppIcon 1024、Splash 2732
// 圖示設計：深灰底、綠色圓、深綠色 ¥。啟動畫面的圖示大小＝index.html #splash 的 SPLASH_PT（CSS px），兩邊對齊才能無縫接上開場動畫
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SPLASH_PT = 120;
// 綠色圓（直徑 d）＋ ¥，中心 (cx, cy)
const mark = (d, cx, cy) => { const s = d / .6;   // 原設計：圓半徑＝邊長 .3
  return `<circle cx="${cx}" cy="${cy}" r="${s * .3}" fill="#4cd964"/>
  <path d="M${cx - s * .088} ${cy - s * .098} L${cx} ${cy + s * .01} L${cx + s * .088} ${cy - s * .098}" fill="none" stroke="#0b3d12" stroke-width="${s * .03}"/>
  <path d="M${cx} ${cy + s * .005} V${cy + s * .165} M${cx - s * .085} ${cy + s * .04} H${cx + s * .085} M${cx - s * .085} ${cy + s * .09} H${cx + s * .085}" fill="none" stroke="#0b3d12" stroke-width="${s * .024}"/>`; };
const icon = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" fill="#1c1c1e"/>${mark(s * .6, s / 2, s / 2)}</svg>`;
const splash = (w, h, d) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#000"/>${mark(d, w / 2, h / 2)}</svg>`;
// iPhone 直向：CSS 寬、高、倍率（apple-touch-startup-image 要完全符合才會用）
const PHONES = [[440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2]];
(async () => {
  const b = await chromium.launch();
  const shot = async (svg, w, h, file) => { const pg = await b.newPage({viewport: {width: w, height: h}, deviceScaleFactor: 1});
    await pg.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`); fs.mkdirSync(path.dirname(file), {recursive: true});
    await pg.screenshot({path: file, type: 'png'}); await pg.close(); console.log('寫入', path.relative(ROOT, file)); };
  for (const [s, f] of [[180, 'apple-touch-icon.png'], [192, 'icon-192.png'], [512, 'icon-512.png']]) await shot(icon(s), s, s, path.join(ROOT, 'icons', f));
  const tags = [];
  for (const [w, h, r] of PHONES) { const f = `splash-${w * r}x${h * r}.png`; await shot(splash(w * r, h * r, SPLASH_PT * r), w * r, h * r, path.join(ROOT, 'icons', 'splash', f));
    tags.push(`<link rel="apple-touch-startup-image" href="icons/splash/${f}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)">`); }
  const A = path.join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets');
  if (fs.existsSync(A)) { await shot(icon(1024), 1024, 1024, path.join(A, 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
    for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await shot(splash(2732, 2732, SPLASH_PT * 3), 2732, 2732, path.join(A, 'Splash.imageset', f)); }
  await b.close();
  // index.html 的啟動畫面標籤（夾在 <!-- splash --> 之間，重跑會更新）
  const ip = path.join(ROOT, 'index.html'); let html = fs.readFileSync(ip, 'utf8');
  const block = `<!-- splash -->\n${tags.join('\n')}\n<!-- /splash -->`;
  html = /<!-- splash -->[\s\S]*<!-- \/splash -->/.test(html) ? html.replace(/<!-- splash -->[\s\S]*<!-- \/splash -->/, block) : html.replace('</head>', block + '\n</head>');
  fs.writeFileSync(ip, html); console.log('更新 index.html 的 apple-touch-startup-image（' + tags.length + ' 種 iPhone）');
})();

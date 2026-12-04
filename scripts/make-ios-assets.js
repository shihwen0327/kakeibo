// 產生 iPhone App 圖示（1024×1024 滿版、不透明，iOS 會自己裁圓角）和啟動畫面（2732×2732 黑底、中間圖示）
// 用法：node scripts/make-ios-assets.js（需要 Playwright 的 Chromium）
const {chromium} = require('playwright');
const path = require('path');
const A = path.join(__dirname, '..', 'ios', 'App', 'App', 'Assets.xcassets');
// 跟網頁版圖示同樣的設計：深灰底、綠色圓、深綠色 ¥
const mark = (s, cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${s * .3}" fill="#4cd964"/>
  <path d="M${cx - s * .088} ${cy - s * .098} L${cx} ${cy + s * .01} L${cx + s * .088} ${cy - s * .098}" fill="none" stroke="#0b3d12" stroke-width="${s * .03}" stroke-linecap="butt" stroke-linejoin="miter"/>
  <path d="M${cx} ${cy + s * .005} V${cy + s * .165} M${cx - s * .085} ${cy + s * .04} H${cx + s * .085} M${cx - s * .085} ${cy + s * .09} H${cx + s * .085}" fill="none" stroke="#0b3d12" stroke-width="${s * .024}"/>`;
const icon = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="#1c1c1e"/>${mark(s, s / 2, s / 2)}</svg>`;
const splash = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="#000"/>${mark(1024 * .55, s / 2, s / 2)}</svg>`;
(async () => {
  const b = await chromium.launch();
  const shot = async (svg, s, file) => { const pg = await b.newPage({viewport: {width: s, height: s}, deviceScaleFactor: 1});
    await pg.setContent(`<html><body style="margin:0;background:#000">${svg}</body></html>`);
    await pg.screenshot({path: file, omitBackground: false, type: 'png'}); await pg.close(); console.log('寫入', path.relative(process.cwd(), file)); };
  await shot(icon(1024), 1024, path.join(A, 'AppIcon.appiconset', 'AppIcon-512@2x.png'));
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await shot(splash(2732), 2732, path.join(A, 'Splash.imageset', f));
  await b.close();
})();

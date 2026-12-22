// Draws every app icon and splash image from design/icon.svg.
// Run: node design/make-icons.js   (needs Playwright with Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
const res = 'android/app/src/main/res/';
const LIGHT = '#eceefb', DARK = '#0b0f2a';
const uri = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');

// Android draws a 108dp canvas and shows the middle 72dp, so both layers are drawn on a wider view.
// The hills and sky run past the edge there, so nothing blank shows when a launcher moves the layers.
const group = id => svg.match(new RegExp(`<g id="${id}">[\\s\\S]*?</g>`))[0];
const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)[0];
const wide = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 1536 1536" width="1536" height="1536">${defs}${body}</svg>`;
const background = wide(`<rect x="-256" y="-256" width="1536" height="1536" fill="#2433c9"/><rect x="-256" width="1536" height="1280" fill="url(#sky)"/>
<path d="M-256 700C-170 720-80 690 0 640C150 560 300 580 470 650S800 610 1024 560C1110 540 1200 550 1280 580V1280H-256Z" fill="url(#gold)"/>
<path d="M-256 860C-170 870-80 850 0 800C170 690 350 690 540 760S850 760 1024 690C1110 660 1200 670 1280 700V1280H-256Z" fill="url(#green)"/>
<path d="M-256 930C-170 940-80 925 0 900C210 830 380 850 580 890S880 890 1024 850C1110 830 1200 840 1280 860V1280H-256Z" fill="#2330b4"/>`);
const foreground = wide(group('front'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const draw = async (file, w, h, html, clear) => {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden;display:grid;place-items:center}img{display:block}</style>${html}`);
    await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
    await page.screenshot({ path: path.join(root, file), omitBackground: !!clear, type: 'png' });
  };
  const full = (src, s) => `<img src="${uri(src)}" width="${s}" height="${s}">`;
  const shaped = (s, inner, radius) => `<img src="${uri(svg)}" width="${inner}" height="${inner}" style="border-radius:${radius}">`;
  const splash = (w, h, bg) => {
    const s = Math.round(Math.min(w, h) * 0.24);
    return `<style>body{background:${bg}}</style><img src="${uri(svg)}" width="${s}" height="${s}" style="border-radius:23%">`;
  };

  await draw('assets/icon-only.png', 1024, 1024, full(svg, 1024));
  await draw('assets/icon-background.png', 1024, 1024, full(background, 1024));
  await draw('assets/icon-foreground.png', 1024, 1024, full(foreground, 1024), true);
  await draw('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, full(svg, 1024));

  for (const [name, k] of Object.entries({ ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = `${res}mipmap-${name}/`, s = 48 * k, layer = 108 * k, inner = Math.round(s * 0.92);
    await draw(dir + 'ic_launcher.png', s, s, shaped(s, inner, '22%'), true);
    await draw(dir + 'ic_launcher_round.png', s, s, shaped(s, inner, '50%'), true);
    await draw(dir + 'ic_launcher_background.png', layer, layer, full(background, layer));
    await draw(dir + 'ic_launcher_foreground.png', layer, layer, full(foreground, layer), true);
  }

  // Splash images keep the size of the file they replace (width and height sit at bytes 16 to 23 of a PNG).
  const size = f => { const b = fs.readFileSync(path.join(root, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const ios = 'ios/App/App/Assets.xcassets/Splash.imageset/';
  const splashes = ['assets/splash.png', 'assets/splash-dark.png',
    ...fs.readdirSync(path.join(root, ios)).filter(f => f.endsWith('.png')).map(f => ios + f),
    ...fs.readdirSync(path.join(root, res)).filter(d => d.startsWith('drawable')).map(d => `${res}${d}/splash.png`).filter(f => fs.existsSync(path.join(root, f)))];
  for (const f of splashes) {
    const [w, h] = size(f);
    await draw(f, w, h, splash(w, h, /dark|night/.test(f) ? DARK : LIGHT));
  }

  for (const s of [48, 72, 96, 128, 192, 256, 512]) {
    await page.setContent('<canvas></canvas>');
    const data = await page.evaluate(async ([src, n]) => {
      const i = new Image(); i.src = src; await i.decode();
      const c = document.querySelector('canvas'); c.width = c.height = n;
      c.getContext('2d').drawImage(i, 0, 0, n, n);
      return c.toDataURL('image/webp', 0.95);
    }, [uri(svg), s]);
    fs.writeFileSync(path.join(root, `icons/icon-${s}.webp`), Buffer.from(data.split(',')[1], 'base64'));
  }
  await browser.close();
})();

/*
 * 用无头 Chrome 把极简线性 SVG 图标栅格化为透明 PNG。
 * 输出到 assets/icons/，供小程序页面与浏览器预览共用。
 * 用法：node scripts/build-icons.js
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'assets', 'icons');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const icons = {
  eye: [
    '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"/>',
    '<circle cx="12" cy="12" r="2.8"/>'
  ],
  'eye-slash': [
    '<path d="M3 3l18 18"/>',
    '<path d="M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16.4 16.4 0 0 1-2.2 3.1"/>',
    '<path d="M6.1 7.2C3.8 8.9 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.4 4.1-1"/>',
    '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'
  ],
  sliders: [
    '<path d="M4 7h9M18 7h2M4 17h2M10 17h10M4 12h3M12 12h8"/>',
    '<circle cx="15.5" cy="7" r="2.2"/>',
    '<circle cx="8" cy="17" r="2.2"/>',
    '<circle cx="9.5" cy="12" r="2.2"/>'
  ],
  'chevron-right': [
    '<path d="M9 5l7 7-7 7"/>'
  ],
  fish: [
    '<path d="M3 12c3.2-4.4 8.4-4.8 12.4-1.4l4.8-3.4v9.6l-4.8-3.4C11.4 16.8 6.2 16.4 3 12Z"/>',
    '<circle cx="8" cy="11.4" r="0.9" fill="#203170" stroke="none"/>'
  ],
  clock: [
    '<circle cx="12" cy="12" r="8.6"/>',
    '<path d="M12 7.2v5.2l3.4 2"/>'
  ],
  sparkle: [
    '<path d="M12 3.5l2.3 6.2 6.2 2.3-6.2 2.3L12 20.5l-2.3-6.2L3.5 12l6.2-2.3Z"/>',
    '<path d="M19 3.6v3M17.5 5.1h3"/>'
  ]
};

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    }).on('error', reject);
  });
}

async function waitForDebugger(port) {
  for (let i = 0; i < 80; i++) {
    try {
      const version = await getJson('http://127.0.0.1:' + port + '/json/version');
      if (version.webSocketDebuggerUrl) return;
    } catch (error) {
      // Chrome 还没有就绪。
    }
    await sleep(150);
  }
  throw new Error('Chrome 调试端口没有就绪');
}

function connect(webSocketDebuggerUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();
    socket.addEventListener('open', () => resolve({
      send(method, params) {
        return new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { resolve: res, reject: rej });
          socket.send(JSON.stringify({ id, method, params: params || {} }));
        });
      },
      close() { socket.close(); }
    }));
    socket.addEventListener('error', () => reject(new Error('无法连接 Chrome 调试端口')));
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const entry = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message));
        else entry.resolve(message.result);
      }
    });
  });
}

function iconHtml(parts) {
  return [
    '<!doctype html><html><head><meta charset="utf-8"><style>',
    'html,body{margin:0;width:96px;height:96px;background:transparent;overflow:hidden;}',
    'body{display:flex;align-items:center;justify-content:center;}',
    'svg{display:block;width:96px;height:96px;}',
    '</style></head><body>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="#203170" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">',
    parts.join(''),
    '</svg></body></html>'
  ].join('');
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const port = await getFreePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moyu-icons-chrome-'));
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profileDir,
    'about:blank'
  ], { stdio: 'ignore' });

  let client;
  try {
    await waitForDebugger(port);
    const pages = await getJson('http://127.0.0.1:' + port + '/json/list');
    const page = pages.find((item) => item.type === 'page');
    client = await connect(page.webSocketDebuggerUrl);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 96,
      height: 96,
      deviceScaleFactor: 1,
      mobile: false
    });
    await client.send('Emulation.setDefaultBackgroundColorOverride', {
      color: { r: 0, g: 0, b: 0, a: 0 }
    });

    for (const [name, parts] of Object.entries(icons)) {
      const html = iconHtml(parts);
      const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      await client.send('Page.navigate', { url: dataUrl });
      await sleep(220);
      const shot = await client.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true
      });
      fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(shot.data, 'base64'));
      process.stdout.write('icon ' + name + '.png\n');
    }
  } finally {
    if (client) client.close();
    chrome.kill();
    await sleep(300);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (error) {}
  }
})().catch((error) => {
  process.stderr.write(error.stack + '\n');
  process.exitCode = 1;
});

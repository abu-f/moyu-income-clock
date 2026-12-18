/*
 * 使用本机 Chrome 无头模式，以手机视口给浏览器预览截图。
 * 用法：
 *   node scripts/capture-preview.js preview/index.html?demo=1 docs/preview.png
 *   node scripts/capture-preview.js preview/index.html?demo=1 docs/preview.png --full
 * 可选环境变量：CHROME_PATH
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const fullPage = args.includes('--full');
const evalArg = args.find((arg) => arg.startsWith('--eval='));
const evalExpression = evalArg ? evalArg.slice('--eval='.length) : '';
const positional = args.filter((arg) => !arg.startsWith('--'));
const target = positional[0] || 'preview/index.html?demo=1';
const output = positional[1] || 'docs/preview.png';
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDebugger(port) {
  for (let i = 0; i < 80; i++) {
    try {
      const version = await getJson('http://127.0.0.1:' + port + '/json/version');
      if (version.webSocketDebuggerUrl) return;
    } catch (error) {
      // Chrome 还没准备好，继续轮询。
    }
    await sleep(150);
  }
  throw new Error('Chrome 调试端口没有就绪');
}

function createCdpClient(webSocketDebuggerUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();

    socket.addEventListener('open', () => {
      resolve({
        send(method, params) {
          return new Promise((res, rej) => {
            const id = nextId++;
            pending.set(id, { resolve: res, reject: rej });
            socket.send(JSON.stringify({ id, method, params: params || {} }));
          });
        },
        close() { socket.close(); }
      });
    });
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

function resolveTargetUrl(targetValue) {
  if (/^https?:\/\//i.test(targetValue) || /^file:/i.test(targetValue)) return targetValue;
  const hashIndex = targetValue.indexOf('#');
  const hash = hashIndex >= 0 ? targetValue.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? targetValue.slice(0, hashIndex) : targetValue;
  const queryIndex = withoutHash.indexOf('?');
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex) : '';
  const filePart = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  return pathToFileURL(path.resolve(root, filePart)).href + query + hash;
}

(async () => {
  const port = await getFreePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moyu-preview-chrome-'));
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
    if (!page) throw new Error('没有找到可用的 Chrome 页面');
    client = await createCdpClient(page.webSocketDebuggerUrl);

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true
    });
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    await client.send('Page.navigate', { url: resolveTargetUrl(target) });
    for (let i = 0; i < 60; i++) {
      const ready = await client.send('Runtime.evaluate', {
        expression: 'document.readyState',
        returnByValue: true
      });
      if (ready.result && ready.result.value === 'complete') break;
      await sleep(100);
    }
    await sleep(500);

    if (evalExpression) {
      await client.send('Runtime.evaluate', { expression: evalExpression, awaitPromise: true });
      await sleep(350);
    }

    let clip;
    if (fullPage) {
      const metrics = await client.send('Page.getLayoutMetrics');
      const size = metrics.cssContentSize || metrics.contentSize;
      clip = { x: 0, y: 0, width: 375, height: Math.ceil(size.height), scale: 1 };
    }

    const screenshot = await client.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: fullPage,
      ...(clip ? { clip } : {})
    });
    const outputPath = path.resolve(root, output);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, Buffer.from(screenshot.data, 'base64'));
    process.stdout.write('captured ' + output + '\n');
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

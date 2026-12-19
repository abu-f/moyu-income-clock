/*
 * 用无头 Chrome 对浏览器预览做一轮交互冒烟测试。
 * 依赖本机 Chrome，不依赖 Playwright/Puppeteer。
 */
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
      // 继续轮询。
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
    const events = [];

    socket.addEventListener('open', () => resolve({
      events,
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
      } else if (message.method) {
        events.push(message);
      }
    });
  });
}

(async () => {
  const port = await getFreePort();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moyu-smoke-chrome-'));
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
    await client.send('Log.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true
    });

    async function evaluate(expression) {
      const result = await client.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (result.exceptionDetails) {
        throw new Error('页面脚本错误：' + result.exceptionDetails.text);
      }
      return result.result.value;
    }

    async function waitFor(expression, timeout = 5000) {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        try {
          if (await evaluate(expression)) return;
        } catch (error) {
          // 导航过程中上下文可能被销毁，继续等待。
        }
        await sleep(100);
      }
      throw new Error('等待超时：' + expression);
    }

    async function navigate(relative) {
      const queryIndex = relative.indexOf('?');
      const pagePath = queryIndex >= 0 ? relative.slice(0, queryIndex) : relative;
      const query = queryIndex >= 0 ? relative.slice(queryIndex) : '';
      await client.send('Page.navigate', { url: pathToFileURL(path.join(root, pagePath)).href + query });
      await waitFor("location.pathname.endsWith(" + JSON.stringify('/' + pagePath) +
        ") && document.readyState === 'complete'");
      await sleep(200);
    }

    await navigate('preview/index.html?demo=1');
    assert.equal(await evaluate("document.getElementById('earnedTodayText').textContent"), '185.36');
    assert.equal(await evaluate("document.getElementById('dateMonthDayText').textContent"), '12月18日');
    assert.equal(await evaluate("document.getElementById('monthWorkDays').textContent"), '23');
    assert.equal(await evaluate("document.getElementById('remainingWorkDays').textContent"), '10');
    assert.equal(await evaluate("document.getElementById('monthEarnedText').textContent"), '¥6,599.45');
    assert.equal(await evaluate("document.getElementById('hourlyRateText').textContent"), '¥61.67');
    assert.equal(await evaluate("document.getElementById('holidayText').textContent"), '距离元旦还有 14 天');
    assert.equal(await evaluate("document.getElementById('todayProgressText').textContent"), '38%');
    assert.match(await evaluate("document.getElementById('statusDot').className"), /status-dot--working/);
    assert.equal(await evaluate("document.getElementById('privacyIcon').getAttribute('src')"), '../assets/icons/eye.png');
    assert.equal(await evaluate("document.getElementById('sampleBanner').hidden"), false);
    assert.equal(await evaluate("document.getElementById('slackCard').hidden"), false);
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '记一笔');
    assert.equal(await evaluate("document.getElementById('slackNote').textContent"), '只记今天 · 午休和下班后不算');
    assert.ok(await evaluate("document.querySelector('.tool-btn').getBoundingClientRect().width >= 44"));
    assert.ok(await evaluate("document.querySelector('.tool-btn').getBoundingClientRect().height >= 44"));

    await evaluate("document.getElementById('slackCard').click()");
    assert.equal(await evaluate("document.getElementById('slackSheetMask').hidden"), false);
    assert.equal(await evaluate("document.getElementById('slackSheetTitle').textContent"), '今日摸鱼');
    assert.match(await evaluate("document.getElementById('slackLimit').textContent"), /180 分钟/);
    assert.equal(await evaluate("document.getElementById('slackSummary').hidden"), true);
    assert.equal(await evaluate("document.getElementById('slackClear').hidden"), true);
    assert.ok(await evaluate("document.getElementById('slackSheetClose').getBoundingClientRect().width >= 44"));
    assert.ok(await evaluate("document.querySelector('.slack-quick-chip').getBoundingClientRect().height >= 44"));
    await evaluate("document.querySelector('.slack-quick-chip[data-add=\"15\"]').click()");
    assert.equal(await evaluate("document.getElementById('slackInput').value"), '15');
    assert.equal(await evaluate("document.getElementById('slackPreview').textContent"), '¥15.42');
    await evaluate("document.querySelector('.slack-quick-chip[data-add=\"15\"]').click()");
    assert.equal(await evaluate("document.getElementById('slackInput').value"), '30');
    assert.equal(await evaluate("document.getElementById('slackPreview').textContent"), '¥30.84');
    await evaluate("document.getElementById('slackSave').click()");
    assert.equal(await evaluate("document.getElementById('slackSheetMask').hidden"), true);
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '¥30.84');
    assert.equal(await evaluate("document.getElementById('slackNote').textContent"), '30分钟 · 已含在今日已赚中');
    assert.equal(await evaluate("document.getElementById('earnedTodayText').textContent"), '185.36');

    await evaluate("document.getElementById('slackCard').click()");
    assert.equal(await evaluate("document.getElementById('slackInput').value"), '30');
    assert.equal(await evaluate("document.getElementById('slackSummary').hidden"), false);
    assert.equal(await evaluate("document.getElementById('slackSummaryValue').textContent"), '30分钟 · ¥30.84');
    assert.equal(await evaluate("document.getElementById('slackSummaryNote').textContent"), '占今日已赚 16.6%');
    await evaluate("document.getElementById('slackInput').value = '9999'; document.getElementById('slackInput').dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('slackSave').click()");
    assert.equal(await evaluate("document.getElementById('slackInputError').hidden"), false);
    assert.match(await evaluate("document.getElementById('slackInputError').textContent"), /最多可记 180 分钟/);
    assert.equal(await evaluate("document.getElementById('slackSheetMask').hidden"), false);
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '¥30.84');
    await evaluate("document.getElementById('slackSheetClose').click()");
    assert.equal(await evaluate("document.getElementById('slackSheetMask').hidden"), true);

    await evaluate("document.querySelector('[data-tool=detail]').click()");
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row').length"), 5);
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row-label')[1].textContent"), '其中：带薪摸鱼');
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row-value')[1].textContent"), '30分钟 · ¥30.84');
    await evaluate("document.getElementById('sheetClose').click()");

    await evaluate("document.getElementById('privacyBtn').click()");
    assert.equal(await evaluate("document.getElementById('earnedTodayText').textContent"), '***');
    assert.equal(await evaluate("document.getElementById('hourlyRateText').textContent"), '¥***');
    assert.equal(await evaluate("document.getElementById('monthEarnedText').textContent"), '¥***');
    assert.equal(await evaluate("document.getElementById('careerEarnedText').textContent"), '¥***');
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '¥***');
    assert.equal(await evaluate("document.getElementById('privacyIcon').getAttribute('src')"), '../assets/icons/eye-slash.png');
    await evaluate("document.querySelector('[data-tool=detail]').click()");
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row-value')[1].textContent"), '30分钟 · ¥***');
    await evaluate("document.getElementById('sheetClose').click()");
    await evaluate("document.getElementById('privacyBtn').click()");
    assert.equal(await evaluate("document.getElementById('monthEarnedText').textContent"), '¥6,599.45');
    assert.equal(await evaluate("document.getElementById('privacyIcon').getAttribute('src')"), '../assets/icons/eye.png');
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '¥30.84');

    await evaluate("window.confirm = function () { return true; }; document.getElementById('slackCard').click(); document.getElementById('slackClear').click()");
    assert.equal(await evaluate("document.getElementById('slackSheetMask').hidden"), true);
    assert.equal(await evaluate("document.getElementById('slackValue').textContent"), '记一笔');
    assert.equal(await evaluate("document.getElementById('slackNote').textContent"), '只记今天 · 午休和下班后不算');

    await evaluate("document.querySelector('[data-tool=detail]').click()");
    assert.equal(await evaluate("document.getElementById('sheetMask').hidden"), false);
    assert.equal(await evaluate("document.getElementById('sheetTitle').textContent"), '今日收入明细');
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row').length"), 5);
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row-value')[1].textContent"), '未记录');
    await evaluate("document.getElementById('sheetClose').click()");
    assert.equal(await evaluate("document.getElementById('sheetMask').hidden"), true);

    await evaluate("document.querySelector('[data-tool=holidays]').click()");
    assert.equal(await evaluate("document.querySelectorAll('#sheetRows .sheet-row').length"), 8);
    assert.match(await evaluate("document.querySelector('#sheetRows .sheet-row-label').textContent"), /元旦/);
    await evaluate("document.getElementById('sheetMask').click()");
    assert.equal(await evaluate("document.getElementById('sheetMask').hidden"), true);

    await evaluate("document.querySelector('[data-tool=settings]').click()");
    await waitFor("location.pathname.endsWith('/preview/settings.html') && document.readyState === 'complete'");
    await sleep(200);
    assert.equal(await evaluate("document.getElementById('salaryInput').value"), '11348');
    assert.equal(await evaluate("document.querySelectorAll('.weekday-chip--active').length"), 5);
    assert.ok(await evaluate("document.querySelector('.weekday-chip').getBoundingClientRect().width >= 44"));
    assert.ok(await evaluate("document.querySelector('.weekday-chip').getBoundingClientRect().height >= 44"));
    assert.ok(await evaluate("document.getElementById('salaryWrap').getBoundingClientRect().height >= 44"));
    assert.ok(await evaluate("document.getElementById('resetBtn').getBoundingClientRect().height >= 44"));

    const hideTotalsBefore = await evaluate("document.getElementById('hideTotals').checked");
    await evaluate("document.querySelector('.switch-row[data-switch=\"hideTotals\"] .field-hint').click()");
    assert.equal(await evaluate("document.getElementById('hideTotals').checked"), !hideTotalsBefore);
    await evaluate("document.querySelector('.switch-row[data-switch=\"hideTotals\"] .field-hint').click()");
    assert.equal(await evaluate("document.getElementById('hideTotals').checked"), hideTotalsBefore);

    await evaluate("document.getElementById('salaryInput').value = '20000'; document.getElementById('salaryInput').dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('saveBtn').click()");
    await waitFor("location.pathname.endsWith('/preview/index.html') && document.readyState === 'complete'", 6000);
    await sleep(300);
    assert.equal(await evaluate("document.getElementById('hourlyRateText').textContent"), '¥108.70');
    assert.equal(await evaluate("JSON.parse(localStorage.getItem('moyu_preview_settings_v1')).monthlySalary"), 20000);
    assert.equal(await evaluate("document.getElementById('sampleBanner').hidden"), true);
    await evaluate("localStorage.removeItem('moyu_preview_settings_v1')");
    await evaluate("localStorage.removeItem('moyu_preview_configured_v1')");
    await evaluate("localStorage.removeItem('moyu_preview_slack_v1')");

    const exceptions = client.events.filter((event) => event.method === 'Runtime.exceptionThrown');
    assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
    const severeLogs = client.events.filter((event) => event.method === 'Log.entryAdded' && event.params.entry.level === 'error');
    assert.equal(severeLogs.length, 0, JSON.stringify(severeLogs));

    process.stdout.write('preview smoke test passed\n');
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

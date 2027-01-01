// A real Chrome or Edge for the tests, driven over its own protocol. It needs no packages.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const path = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((file) => file && existsSync(file));

const CODES = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };

export async function startBrowser() {
  if (!path) throw new Error('No Chrome or Edge found. Set CHROME to its path.');
  const profile = mkdtempSync(join(tmpdir(), 'war-krs-browser-'));
  const process = spawn(path, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
  const address = await new Promise((resolve, reject) => {
    let output = '';
    process.stderr.on('data', (data) => {
      output += data;
      const match = output.match(/ws:\/\/\S+/);
      if (match) resolve(match[0]);
    });
    process.on('exit', () => reject(new Error(`The browser stopped: ${output}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = ({ message, error }) => reject(new Error(`No connection to the browser: ${message} ${error?.cause ?? ''}`));
  });

  let last = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return listeners.get(message.sessionId)?.(message);
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  // Without this, a test would wait forever for an answer that never comes.
  let closed;
  socket.onclose = ({ code, reason }) => {
    closed = new Error(`The connection to the browser closed: ${code} ${reason}`);
    for (const { reject } of waiting.values()) reject(closed);
    waiting.clear();
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      if (closed) return reject(closed);
      last += 1;
      waiting.set(last, { resolve, reject });
      socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    });

  /** Opens a page and waits until it and its font are loaded. */
  async function open(url, { width = 1440, height = 900, touch = false, script = true, calm = true, scale = 1 } = {}) {
    // Its own window: a tab behind another tab is hidden, and a hidden page draws nothing and gets no clicks.
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const problems = [];
    let loaded;
    const load = new Promise((resolve) => (loaded = resolve));
    listeners.set(sessionId, ({ method, params }) => {
      if (method === 'Page.loadEventFired') loaded();
      if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(params.entry.text);
    });
    for (const domain of ['Page', 'Runtime', 'Log']) await call(`${domain}.enable`);
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
    if (touch) await call('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (calm) await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (!script) await call('Emulation.setScriptExecutionDisabled', { value: true });
    await call('Page.navigate', { url });
    await load;

    /** Runs a function in the page. Its arguments and its result are copied. */
    const run = async (work, ...values) => {
      const { result, exceptionDetails } = await call('Runtime.evaluate', {
        expression: `(${work})(...${JSON.stringify(values)})`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    if (script) await run('async () => { await document.fonts.ready; await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); }');
    // Promises and frames of the page never finish while its scripts are off, so ask from outside.
    else while ((await run('() => document.fonts.status')) !== 'loaded') await new Promise((done) => setTimeout(done, 20));

    const place = (selector) =>
      run((query) => {
        const element = document.querySelector(query);
        const box = element.getBoundingClientRect();
        // A bar that stays at the edge of the screen may cover it. A label covers its own input.
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        const covered = top?.closest('.contents, .controls') && !top.closest('.contents, .controls').contains(element);
        if (box.top < 0 || box.bottom > innerHeight || covered) element.scrollIntoView({ block: 'center', behavior: 'instant' });
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }, selector);
    const press = async (x, y) => {
      if (touch) {
        await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        return;
      }
      await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    };
    /** Waits until the page has scrolled and drawn what an event started. */
    const frames = () => run('() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
    return {
      run,
      frames,
      /** Clicks a link and waits until the next page is loaded. */
      follow: async (selector) => {
        const next = new Promise((resolve) => (loaded = resolve));
        const { x, y } = await place(selector);
        await press(x, y);
        await next;
      },
      problems,
      press,
      click: async (selector) => {
        const { x, y } = await place(selector);
        await press(x, y);
      },
      key: async (key, shift = false) => {
        const event = { key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), modifiers: shift ? 8 : 0, ...(key === 'Enter' && { text: '\r' }), ...(key === ' ' && { text: ' ' }) };
        await call('Input.dispatchKeyEvent', { type: event.text ? 'keyDown' : 'rawKeyDown', ...event });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      },
      /** The visible part, the whole page (true), or the page down to a height. */
      picture: async (whole = false) => {
        const size = await run('(height) => ({ width: innerWidth, height: height === true ? document.documentElement.scrollHeight : height })', whole);
        const { data } = await call('Page.captureScreenshot', { captureBeyondViewport: !!whole, ...(whole && { clip: { x: 0, y: 0, ...size, scale: 1 } }) });
        return Buffer.from(data, 'base64');
      },
      close: () => send('Target.closeTarget', { targetId }),
    };
  }

  const stop = async () => {
    const gone = new Promise((resolve) => process.on('exit', resolve));
    // Chrome sometimes takes this command and never ends. Then the test would wait forever.
    const limit = setTimeout(() => process.kill(), 5000);
    send('Browser.close').catch(() => {});
    await gone;
    clearTimeout(limit);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  return { open, stop };
}

const TYPES = { html: 'text/html; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' };

/** Serves files under /war-krs/, like GitHub Pages. read returns the content of a path, or undefined. */
export async function serve(read) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const name = pathname.replace(/^\/war-krs\//, '').replace(/(^|\/)$/, '$1index.html');
    const content = pathname.startsWith('/war-krs/') ? read(name) : undefined;
    response.writeHead(content === undefined ? 404 : 200, { 'Content-Type': TYPES[name.split('.').at(-1)] ?? 'text/plain' });
    response.end(content);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { root: `http://127.0.0.1:${server.address().port}/war-krs/`, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}

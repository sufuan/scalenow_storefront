import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const htmlPath = path.resolve(process.cwd(), 'public/scalenow-bd-storefront-v2.html');
const html = fs.readFileSync(htmlPath, 'utf8');

function extractScript(sourceHtml: string): string {
  const matches = [...sourceHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(matches.length, 1, 'Standalone HTML should contain exactly one inline <script> tag');
  return matches[0][1];
}

function bootHeadlessRuntime() {
  const code = extractScript(html);
  const noop = () => {};
  const makeEl = () => ({
    innerHTML: '',
    textContent: '',
    value: '',
    style: {},
    dataset: {},
    className: '',
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getBoundingClientRect: () => ({ width: 1280, height: 800, left: 0, right: 1280, top: 0, bottom: 800 }),
    showModal: noop,
    close: noop,
    focus: noop,
    setAttribute: noop,
    removeAttribute: noop,
    appendChild: (child: unknown) => child,
    open: false,
  });

  const elements = new Map<string, ReturnType<typeof makeEl>>();
  const getById = (id: string) => {
    if (!elements.has(id)) elements.set(id, makeEl());
    return elements.get(id)!;
  };

  const storage = new Map<string, string>();
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    Map,
    Set,
    URLSearchParams,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 1,
    clearTimeout: noop,
    requestAnimationFrame: noop,
    addEventListener: noop,
    removeEventListener: noop,
    scrollTo: noop,
    innerWidth: 1280,
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => storage.set(k, String(v)),
      removeItem: (k: string) => storage.delete(k),
    },
    location: { search: '', reload: noop },
    document: {
      getElementById: getById,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      addEventListener: noop,
      head: makeEl(),
      body: makeEl(),
      documentElement: makeEl(),
      visibilityState: 'visible',
    },
    window: {} as Record<string, unknown>,
  };

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const api = (sandbox.window as Record<string, any>).__scalenow;
  assert.ok(api, 'window.__scalenow test harness should be exposed');
  return api;
}

test('HTML is offline-capable with zero external asset or API links', () => {
  assert.equal(/<script[^>]+src\s*=/i.test(html), false, 'Must not load external scripts');
  assert.equal(/<link[^>]+href\s*=\s*["']https?:/i.test(html), false, 'Must not load external stylesheets or fonts');
  assert.equal(/@import\s+url\(\s*["']?https?:/i.test(html), false, 'Must not @import external CSS');
  assert.equal(/fetch\s*\(\s*["'`]https?:/i.test(html), false, 'Must not call external AI/network APIs');
});

test('HTML contains zero emojis (SVG icons and ✦ star only)', () => {
  const emojiRegex = /[\p{Extended_Pictographic}\u{1F300}-\u{1FAFF}]/u;
  const match = html.match(emojiRegex);
  assert.equal(match, null, `Found forbidden emoji in standalone HTML: ${match?.[0]}`);
});

test('WCAG contrast ratio and accessible fallback color calculation', () => {
  const api = bootHeadlessRuntime();
  assert.ok(api.contrastRatio('#000000', '#ffffff') > 20.9);
  assert.ok(api.contrastRatio('#ffffff', '#ffffff') === 1);
  assert.ok(api.contrastRatio('#f5e663', '#ffffff') < 4.5, 'Bright yellow on white must fail 4.5:1');

  const fixed = api.findAccessibleColor('#f5e663', '#ffffff', 4.5);
  assert.ok(api.contrastRatio(fixed, '#ffffff') >= 4.5, `Suggested color ${fixed} must meet >= 4.5:1`);
});

test('All 7 required AI commands execute, preview-revert cleanly, and handle multi-instruction input', () => {
  const api = bootHeadlessRuntime();
  api.state.screen = 'wizard';
  api.state.step = 5;

  // 1. "button সবুজ আর গোল করো" (from clean state so snapshot+revert is genuinely verified)
  assert.notEqual(api.state.styles['.store-btn']?.['border-radius'], '999px');
  api.runAiCommand('button সবুজ আর গোল করো');
  assert.equal(api.state.styles['.store-btn']?.['border-radius'], '999px');
  assert.ok(api.state.styles['.store-btn']?.background, 'Should apply green button background');
  api.endAiTrial(false); // decline -> revert
  assert.notEqual(api.state.styles['.store-btn']?.['border-radius'], '999px', 'Declining AI preview must revert styles');
  assert.equal(api.state.styles['.store-btn']?.background, undefined, 'Declining AI preview must revert button color');

  // 2. "হেডসেট icon দাও"
  api.runAiCommand('হেডসেট icon দাও');
  assert.ok(Object.values(api.state.icons).includes('headset'), 'Headset icon command should apply headset SVG icon');
  api.endAiTrial(true);

  // 3. "Product section উপরে আনো"
  const beforeIdx = api.state.sections.findIndex((s: any) => s.type === 'product');
  api.runAiCommand('Product section উপরে আনো');
  const afterIdx = api.state.sections.findIndex((s: any) => s.type === 'product');
  assert.ok(afterIdx < beforeIdx, `Product section should move up (before ${beforeIdx}, after ${afterIdx})`);
  api.endAiTrial(true);

  // 4. "offer section যোগ করো"
  api.runAiCommand('offer section যোগ করো');
  const offer = api.state.sections.find((s: any) => s.type === 'offer');
  assert.ok(offer && offer.visible === true, 'Offer section should be added and visible');
  api.endAiTrial(true);

  // 5. "গাঢ় রং দাও"
  const prevPrimary = api.state.customColors?.primary || api.state.palette;
  api.runAiCommand('গাঢ় রং দাও');
  const nextPrimary = api.state.customColors?.primary || api.state.palette;
  assert.notEqual(nextPrimary, prevPrimary, 'Dark color command should switch to a dark palette/color');
  api.endAiTrial(true);

  // 6. "Focus theme দাও"
  api.runAiCommand('Focus theme দাও');
  assert.equal(api.state.theme, 'focus', 'Focus theme command should switch to focus');
  api.endAiTrial(true);

  // 7. "headline বড় করো"
  api.runAiCommand('headline বড় করো');
  assert.ok(api.state.styles['.store-hero h1']?.['font-size'], 'Headline enlarge command should increase hero h1 font size');
  api.endAiTrial(true);

  // Multi-instruction bilingual test
  const multi = api.understandCommand('Switch to Noksha theme and make button blue and round');
  assert.equal(multi.blocked, false);
  assert.ok(multi.done.length >= 3, `Expected >=3 multi-instruction actions, got: ${JSON.stringify(multi.done)}`);
  assert.equal(api.state.theme, 'noksha');
});

test('AI enforces strict safety guardrails for price/stock/delivery and unknown inputs', () => {
  const api = bootHeadlessRuntime();
  const clone = (v: unknown) => JSON.parse(JSON.stringify(v));
  const initialPrices = clone(api.state.products.map((p: any) => p.price));
  const initialStocks = clone(api.state.products.map((p: any) => p.stock));
  const initialSetup = clone(api.state.setup);

  const blocked1 = api.understandCommand('দাম ৫০০ টাকা করে দাও');
  assert.equal(blocked1.blocked, true, 'Price changes must be blocked');
  assert.equal(blocked1.done.length, 0);

  const blocked2 = api.understandCommand('delivery charge 0 করো এবং stock 50 করো');
  assert.equal(blocked2.blocked, true, 'Delivery/stock changes must be blocked');

  api.runAiCommand('দাম ৫০০ টাকা করে দাও');
  assert.deepEqual(clone(api.state.products.map((p: any) => p.price)), initialPrices);
  assert.deepEqual(clone(api.state.products.map((p: any) => p.stock)), initialStocks);
  assert.deepEqual(clone(api.state.setup), initialSetup);

  const unknown = api.understandCommand('আকাশের তারা গুনে দাও');
  assert.equal(unknown.blocked, false);
  assert.equal(unknown.done.length, 0, 'Unrecognized command must not mutate anything');
});

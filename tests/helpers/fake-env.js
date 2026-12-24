// Lingkungan browser tiruan (tanpa library) buat ngetes script game di Node.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class FakeClassList {
  constructor() { this.set = new Set(); }
  add(...c) { c.forEach(x => this.set.add(x)); }
  remove(...c) { c.forEach(x => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c, force) {
    const on = force === undefined ? !this.set.has(c) : force;
    on ? this.set.add(c) : this.set.delete(c);
    return on;
  }
}

class FakeElement {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.children = [];
    this.options = [];
    this.classList = new FakeClassList();
    this.style = {};
    this.dataset = {};
    this.listeners = {};
    this.disabled = false;
    this.value = '';
    this._text = '';
    this.offsetWidth = 100;
    this.scrollLeft = 0;
    this.clientWidth = 100;
    this.scrollWidth = 100;
  }
  get className() { return [...this.classList.set].join(' '); }
  set className(v) {
    this.classList = new FakeClassList();
    String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c));
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get innerHTML() { return this._text; }
  set innerHTML(v) { this._text = String(v); this.children = []; this.options = []; }
  appendChild(el) { this.children.push(el); el.parentNode = this; return el; }
  add(option) { this.options.push(option); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn); }
  dispatch(type, ev = {}) {
    const e = { preventDefault() {}, stopPropagation() {}, target: this, ...ev };
    (this.listeners[type] || []).forEach(fn => fn(e));
    if (type === 'click' && typeof this.onclick === 'function') this.onclick(e);
  }
  click() { this.dispatch('click'); }
  focus() {}
  blur() {}
  scrollIntoView() {}
  scrollTo() {}
  getBoundingClientRect() { return { width: 480, height: 420, left: 0, top: 0 }; }
  getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); }
}

function createDocument() {
  const byId = new Map();
  const docListeners = {};
  const document = {
    byId,
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, new FakeElement('div', id));
      return byId.get(id);
    },
    createElement(tag) { return new FakeElement(tag); },
    querySelectorAll(sel) {
      // Dukungan terbatas: "#id tag" dan "#id .kelas"
      const m = sel.match(/^#([\w-]+)\s+(\.?[\w-]+)$/);
      if (!m) return [];
      const parent = byId.get(m[1]);
      if (!parent) return [];
      const want = m[2];
      return parent.children.filter(c => want.startsWith('.')
        ? c.classList.contains(want.slice(1))
        : c.tagName === want.toUpperCase());
    },
    querySelector() { return null; },
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
    dispatch(type, ev = {}) { (docListeners[type] || []).forEach(fn => fn({ preventDefault() {}, ...ev })); },
    hidden: false,
  };
  return document;
}

function createTimers() {
  let now = 0;
  let seq = 1;
  const queue = new Map();
  return {
    setTimeout(fn, ms = 0) { const id = seq++; queue.set(id, { fn, at: now + ms, every: 0 }); return id; },
    setInterval(fn, ms = 0) { const id = seq++; queue.set(id, { fn, at: now + ms, every: Math.max(1, ms) }); return id; },
    clearTimeout(id) { queue.delete(id); },
    clearInterval(id) { queue.delete(id); },
    pending() { return queue.size; },
    // Majukan jam tiruan, jalankan semua timer yang jatuh tempo berurutan
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of queue) if (t.at <= target && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        const [id, t] = next;
        now = t.at;
        if (t.every) t.at += t.every; else queue.delete(id);
        t.fn();
      }
      now = target;
    },
  };
}

function createStorage() {
  const data = new Map();
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
    clear: () => data.clear(),
  };
}

// Muat file-file script ke satu konteks, mirip urutan <script> di index.html
function loadScripts(files, opts = {}) {
  const document = createDocument();
  const timers = createTimers();
  const spoken = [];
  const windowListeners = {};
  const sandbox = {
    console,
    document,
    localStorage: opts.localStorage || createStorage(),
    navigator: { vibrate() { return true; } },
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
    setTimeout: timers.setTimeout,
    setInterval: timers.setInterval,
    clearTimeout: timers.clearTimeout,
    clearInterval: timers.clearInterval,
    Math: opts.Math || Math,
    Date,
    Promise,
    Option: function (text, value) { this.text = text; this.value = value; },
    SpeechSynthesisUtterance: function (text) { this.text = text; },
    speechSynthesis: {
      paused: false,
      speak(u) { spoken.push(u.text); if (opts.autoEndSpeech !== false && u.onend) timers.setTimeout(() => u.onend(), 10); },
      cancel() {},
      resume() {},
      getVoices: () => [],
    },
    AudioContext: opts.AudioContext,
    confirm: opts.confirm || (() => true),
    devicePixelRatio: 1,
    addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.dispatchWindow = (type, ev = {}) => (windowListeners[type] || []).forEach(fn => fn({ preventDefault() {}, ...ev }));
  if (!opts.AudioContext) delete sandbox.AudioContext;
  if (opts.noSpeech) { delete sandbox.speechSynthesis; delete sandbox.SpeechSynthesisUtterance; }
  const ctx = vm.createContext(sandbox);
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8');
    vm.runInContext(code, ctx, { filename: path.basename(f) });
  }
  return {
    ctx,
    document,
    timers,
    spoken,
    window: sandbox,
    // Baca/ubah variabel let/const tingkat atas di dalam script
    get: expr => vm.runInContext(expr, ctx),
    run: code => vm.runInContext(code, ctx),
  };
}

module.exports = { loadScripts, FakeElement, createStorage };

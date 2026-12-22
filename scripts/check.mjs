#!/usr/bin/env node
// Site check: Node standard library and a local Chromium, nothing to install. Read-only on the repository.
//   node scripts/check.mjs [--json] [--widths 320-620,768,1280] [--chrome /usr/bin/chromium] [--tmp DIR]
// Exit codes: 0 pass, 1 a check failed, 2 bad arguments, 3 the browser could not run.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
const MIN_FONT = 12;
const MIN_TARGET = 24;

function usage(message) {
  console.error(`${message}\nusage: check.mjs [--json] [--widths 320-620,768] [--chrome PATH] [--tmp DIR]`);
  process.exit(2);
}

let options;
try {
  const { values, tokens } = parseArgs({
    options: {
      json: { type: "boolean", default: false },
      widths: { type: "string", default: "320,340,360,375,390,414,420,421,440,480,520,521,560,561,600,768,900,901,1280" },
      chrome: { type: "string", default: "/usr/bin/chromium" },
      tmp: { type: "string", default: process.env.TMPDIR || path.join(os.homedir(), ".cache", "centralbanksy") },
    },
    tokens: true,
  });
  const names = tokens.map((t) => t.name);
  if (new Set(names).size !== names.length) throw new Error("an option was given twice");
  options = values;
} catch (error) {
  usage(error.message);
}
const widths = options.widths.split(",").flatMap((part) => {
  const match = /^(\d+)(?:-(\d+))?$/.exec(part);
  const from = Number(match?.[1]);
  const to = Number(match?.[2] ?? from);
  if (!match || from < 200 || to < from || to > 4000) usage(`bad width: ${part}`);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
});

const failures = [];
const fail = (check, detail) => failures.push({ check, ...detail });
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// ---------- files ----------
const pages = [
  { name: "home", url: "/", files: ["index.html", "style.css", "main.js"] },
  { name: "bingo", url: "/bingo/", files: ["bingo/index.html", "bingo/style.css", "bingo/main.js"] },
];
const fonts = fs.readdirSync(path.join(root, "assets/fonts")).filter((f) => f.endsWith(".woff2"));
for (const font of fonts) {
  const hash = createHash("sha256").update(fs.readFileSync(path.join(root, "assets/fonts", font))).digest("hex");
  // vercel.json serves these as immutable, so a changed file must get a new name.
  if (font.split(".").at(-2) !== hash.slice(0, 8)) fail("font-hash", { font, expected: hash.slice(0, 8) });
}
for (const { name, files } of pages) {
  const [html, css, js] = files.map(read);
  for (const [source, text] of [[files[0], html], [files[1], css]]) {
    const used = new Set([...text.matchAll(/assets\/fonts\/([^"')]+)/g)].map((m) => m[1]));
    for (const font of fonts) if (!used.has(font)) fail("font-unused", { source, font });
    for (const font of used) if (!fonts.includes(font)) fail("font-missing", { source, font });
  }
  // Every character the page can show must be inside every subset.
  const shown = new Set((html + js).replace(/&larr;/g, "\u2190"));
  for (const [, list] of css.matchAll(/unicode-range:\s*([^;]+);/g)) {
    const ranges = list.split(",").map((r) => r.trim().slice(2).split("-").map((n) => parseInt(n, 16)));
    const outside = [...shown].filter((c) => !ranges.some(([a, b = a]) => c.codePointAt(0) >= a && c.codePointAt(0) <= b));
    if (outside.length) fail("font-coverage", { page: name, outside });
  }
}
const pool = [...read("bingo/main.js").matchAll(/^    "(.*)",$/gm)].map((m) => m[1]);
if (pool.length < 24) fail("bingo-pool", { found: pool.length });

// ---------- browser ----------
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer((req, res) => {
  let file = path.join(root, path.normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname)));
  if (file.endsWith(path.sep)) file = path.join(file, "index.html");
  fs.readFile(file, (error, body) => {
    res.writeHead(error ? 404 : 200, { "content-type": `${types[path.extname(file)] ?? "text/plain"}; charset=utf-8` });
    res.end(error ? "not found" : body);
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Runs in the page: text that is too small, cut off or split inside a word, and small stand-alone links.
function inspect({ minFont, minTarget }) {
  const problems = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || !el.checkVisibility() || el.closest("script")) continue;
    const text = node.data.trim().replaceAll("\u00AD", "");
    const scale = el instanceof SVGElement ? el.getScreenCTM().a : 1;
    const size = parseFloat(getComputedStyle(el).fontSize) * scale;
    if (size < minFont) problems.push({ check: "small-text", text, size });
    const cell = el.closest(".cell");
    if (!cell) continue;
    range.selectNodeContents(node);
    const box = cell.getBoundingClientRect();
    const cut = [...range.getClientRects()].some(
      (r) => r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom
    );
    if (cut || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) problems.push({ check: "clipped", text });
    for (const word of node.data.matchAll(/[^\s\u00AD-]+/g)) {
      const lines = new Set();
      for (let i = word.index; i < word.index + word[0].length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        lines.add([...range.getClientRects()].at(-1).top); // the last one: a hyphen drawn before the letter comes first
      }
      if (lines.size > 1) problems.push({ check: "word-split", text, word: word[0] });
    }
  }
  for (const el of document.querySelectorAll("header a, nav a, button")) {
    const { height } = el.getBoundingClientRect();
    if (el.checkVisibility() && height < minTarget) problems.push({ check: "small-target", text: el.textContent.trim(), height });
  }
  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (overflow > 0) problems.push({ check: "horizontal-scroll", overflow });
  return problems;
}

function escapeFromMenu() {
  const toggle = document.querySelector(".nav-toggle");
  toggle.click();
  document.querySelector("#nav-menu a").focus();
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return document.activeElement === toggle && toggle.checkVisibility() && toggle.getAttribute("aria-expanded") === "false";
}

let chrome;
let profile;
let browserError;
let closing = false;
try {
  fs.mkdirSync(options.tmp, { recursive: true });
  profile = fs.mkdtempSync(path.join(options.tmp, "check-"));
  chrome = spawn(options.chrome, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--disable-background-networking",
    "--disable-component-update", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const endpoint = await new Promise((resolve, reject) => {
    let log = "";
    setTimeout(() => reject(new Error("Chromium did not start in 30s")), 30000).unref();
    chrome.once("error", reject);
    chrome.once("exit", (code) => reject(new Error(`Chromium exited early (${code})`)));
    chrome.stderr.on("data", (chunk) => {
      log += chunk;
      const match = /DevTools listening on (\S+)/.exec(log);
      if (match) resolve(match[1]);
    });
  });

  const ws = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map();
  const requests = new Set();
  let onLoad;
  let lastId = 0;
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === "Network.requestWillBeSent") requests.add(message.params.request.url);
    else if (message.method === "Page.loadEventFired") onLoad?.();
  };
  let sessionId;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject });
    ws.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });
  const run = async (fn, arg = null) => {
    const reply = await send("Runtime.evaluate", {
      expression: `(${fn})(${JSON.stringify(arg)})`, awaitPromise: true, returnByValue: true,
    });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? "page error");
    return reply.result.value;
  };
  const open = async (url) => {
    const loaded = new Promise((resolve) => { onLoad = resolve; });
    await send("Page.navigate", { url: origin + url });
    await loaded;
    await run(() => document.fonts.ready.then(() => true));
  };
  const resize = async (width) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width <= 480 });
    // On a busy machine the first frames after a wide-to-phone switch still use the old styles. A page that
    // really is too wide never settles, so stop waiting after 2s and let the measurement report it.
    await run((expected) => new Promise((done) => {
      const giveUp = performance.now() + 2000;
      const settle = () => (innerWidth === expected || performance.now() > giveUp
        ? requestAnimationFrame(() => requestAnimationFrame(() => done(true)))
        : requestAnimationFrame(settle));
      settle();
    }), width);
  };
  const measure = async (page) => {
    for (const width of widths) {
      await resize(width);
      for (const problem of await run(inspect, { minFont: MIN_FONT, minTarget: MIN_TARGET })) {
        fail(problem.check, { page, width, ...problem });
      }
    }
  };

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

  await open("/");
  await measure("home");
  await resize(390);
  if (!(await run(escapeFromMenu))) fail("menu-escape-focus", { page: "home" });

  await open("/bingo/");
  // Lay out every prompt, 24 to a card, instead of waiting for the shuffle to produce them.
  for (let start = 0; start < pool.length; start += 24) {
    const phrases = Array.from({ length: 24 }, (_, i) => pool[(start + i) % pool.length]);
    phrases.splice(12, 0, null);
    await run((card) => localStorage.setItem("shiny-flakes-bingo-v1", card), JSON.stringify({ phrases }));
    await open("/bingo/");
    const shown = await run(() => [...document.querySelectorAll(".cell")].map((c) => c.getAttribute("aria-label")));
    if (!phrases.every((p, i) => p === null || p === shown[i])) fail("bingo-restore", { start });
    await measure("bingo");
  }
  await run((card) => localStorage.setItem("shiny-flakes-bingo-v1", card), JSON.stringify({ phrases: Array(25).fill(null) }));
  await open("/bingo/");
  const blank = await run(() => [...document.querySelectorAll(".cell-label")].filter((l) => !l.textContent).length);
  if (blank) fail("bingo-damaged-card", { blank });

  for (const url of requests) if (!url.startsWith(origin) && !url.startsWith("data:") && url !== "about:blank") fail("external-request", { url });
  // A clean shutdown: a killed browser's helpers can write to the profile after it is removed.
  send("Browser.close").catch(() => {});
  closing = true;
} catch (error) {
  browserError = error.message;
} finally {
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const exited = new Promise((resolve) => chrome.once("exit", resolve));
    if (!closing) chrome.kill("SIGTERM");
    const timer = setTimeout(() => chrome.kill("SIGKILL"), 5000);
    await exited;
    clearTimeout(timer);
  }
  server.close();
  if (profile) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

const ok = !browserError && failures.length === 0;
if (options.json) console.log(JSON.stringify({ ok, widths, prompts: pool.length, failures, error: browserError ?? null }));
else {
  for (const f of failures) console.log(`FAIL ${JSON.stringify(f)}`);
  if (ok) console.log(`ok: 2 pages, ${widths.length} widths, ${pool.length} prompts`);
}
if (browserError) console.error(`browser: ${browserError}`);
process.exitCode = browserError ? 3 : ok ? 0 : 1;

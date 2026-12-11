#!/usr/bin/env node
// Claude Code status line: context use, 5h/7d rate limits and prompt-cache warmth.
// Reads the status-line JSON on stdin; prints one line.
"use strict";
const fs = require("fs");

const CACHE_TTL_MIN = Number(process.env.STATUSLINE_CACHE_TTL_MIN) || 60;
const TAIL_BYTES = 512 * 1024;
const GLYPHS = ["○", "◔", "◑", "◕", "●"];

const color = (code, s) => (process.env.NO_COLOR ? s : `\x1b[${code}m${s}\x1b[0m`);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function gauge(label, pct) {
  if (pct === null) return color("2", `${label} ${GLYPHS[0]} --`);
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const code = p >= 90 ? "31" : p >= 70 ? "33" : "32";
  return color(code, `${label} ${GLYPHS[Math.round(p / 25)]} ${p}%`);
}

// Last assistant entry carrying usage, read from the tail of the transcript.
function lastAssistant(file) {
  if (!file) return null;
  let text;
  try {
    const fd = fs.openSync(file, "r");
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, TAIL_BYTES);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      text = buf.toString("utf8");
    } finally { fs.closeSync(fd); }
  } catch { return null; }
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    let e;
    try { e = JSON.parse(lines[i]); } catch { continue; } // also skips a cut-off first line
    if (e && e.type === "assistant" && e.message && e.message.usage && !e.isSidechain) return e;
  }
  return null;
}

function windowSize(input) {
  const cw = input.context_window || {};
  if (num(cw.context_window_size)) return cw.context_window_size;
  const id = String((input.model && (input.model.id || input.model.display_name)) || "");
  return /\b1m\b/i.test(id) ? 1e6 : 200e3;
}

function render(input, now = Date.now()) {
  input = input || {};
  const last = lastAssistant(input.transcript_path);

  let ctx = num(input.context_window && input.context_window.used_percentage);
  if (ctx === null && last) {
    const u = last.message.usage;
    const used = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    ctx = (used / windowSize(input)) * 100;
  }
  const rl = input.rate_limits || {};
  const pct = (k) => num(rl[k] && rl[k].used_percentage);

  let cache = color("2", "cache cold");
  const t = last && Date.parse(last.timestamp);
  if (t) {
    const left = Math.floor(CACHE_TTL_MIN - (now - t) / 60e3);
    if (left > 0) cache = color("36", `cache warm ${left}m`);
  }
  return [gauge("ctx", ctx), gauge("5h", pct("five_hour")), gauge("7d", pct("seven_day")), cache].join(" · ");
}

module.exports = { render };

if (require.main === module) {
  let data = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (c) => (data += c));
  process.stdin.on("end", () => {
    let input = {};
    try { input = JSON.parse(data || "{}"); } catch {}
    process.stdout.write(render(input) + "\n");
  });
}

#!/usr/bin/env node
// UserPromptSubmit hook. A prompt starting with "::m" is not sent; instead a
// child `claude -p` rewrites the draft into a stronger prompt, which is shown
// (as the block reason) and saved to <cwd>/.claude/master-prompt/last.md.
// Any other prompt passes through untouched.
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const TRIGGER = /^\s*::m(?:\s+|$)/;
const INSTRUCTIONS = `Rewrite the DRAFT below into a stronger prompt for a coding agent.
Keep the author's intent and scope; do not invent requirements.
Make it specific: name the goal, relevant context, constraints, and how to verify the result (tests, checks).
Reply with the rewritten prompt only: no preamble, no commentary.`;

function main(raw) {
  if (process.env.MASTER_PROMPT_CHILD) return ""; // the child claude's own hook
  let input;
  try { input = JSON.parse(raw || "{}"); } catch { return ""; }
  const prompt = typeof input.prompt === "string" ? input.prompt : "";
  if (!TRIGGER.test(prompt)) return "";

  const block = (reason) => JSON.stringify({ decision: "block", reason }) + "\n";
  const draft = prompt.replace(TRIGGER, "").trim();
  if (!draft) return block("Master prompt failed: nothing after ::m");

  const cwd = input.cwd && fs.existsSync(input.cwd) ? input.cwd : process.cwd();
  const args = ["-p"];
  if (process.env.MASTER_PROMPT_MODEL) args.push("--model", process.env.MASTER_PROMPT_MODEL);
  let out;
  try {
    out = execFileSync(process.env.MASTER_PROMPT_CLAUDE || "claude", args, {
      input: `${INSTRUCTIONS}\n\nDRAFT:\n${draft}\n`,
      cwd,
      env: { ...process.env, MASTER_PROMPT_CHILD: "1" },
      timeout: (Number(process.env.MASTER_PROMPT_TIMEOUT_S) || 180) * 1000,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 16 * 1024 * 1024,
    }).toString().trim();
  } catch (e) {
    const detail = (e.stderr && e.stderr.toString().trim()) || e.message;
    return block(`Master prompt failed: ${detail}`);
  }
  if (!out) return block("Master prompt failed: empty reply");

  const file = path.join(cwd, ".claude", "master-prompt", "last.md");
  let saved = "";
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, out + "\n");
    saved = ` (saved to ${file})`;
  } catch {}
  return block(`Stronger prompt${saved}. Review it and send it as your next message:\n\n${out}`);
}

let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (data += c));
process.stdin.on("end", () => process.stdout.write(main(data)));

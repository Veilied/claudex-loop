const assert = require("assert"); const fs = require("fs"); const os=require("os"); const path=require("path");
const { execFileSync } = require("child_process");
process.env.NO_COLOR = "1";
const sl = require("../statusline.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),"pb-"));
const tr = path.join(tmp,"t.jsonl");
const now = Date.parse("2026-12-11T06:00:00Z");
fs.writeFileSync(tr, [
 {type:"user",timestamp:"2026-12-11T05:39:00Z"},
 {type:"assistant",timestamp:"2026-12-11T05:40:00Z",message:{usage:{input_tokens:1000,cache_creation_input_tokens:9000,cache_read_input_tokens:90000,output_tokens:50}}},
].map(JSON.stringify).join("\n"));
// 1. Native fields win
let out = sl.render({transcript_path:tr, context_window:{used_percentage:42}, rate_limits:{five_hour:{used_percentage:73},seven_day:{used_percentage:95}}}, now);
console.log(out);
assert(out.includes("ctx ◑ 42%")); assert(out.includes("5h ◕ 73%")); assert(out.includes("7d ● 95%")); assert(out.includes("cache warm 40m"));
// 2. Fallback: context from transcript usage (100k/200k), limits unknown
out = sl.render({transcript_path:tr, model:{id:"claude-opus-5-5"}}, now); console.log(out);
assert(out.includes("ctx ◑ 50%")); assert(out.includes("5h ○ --"));
// 3. Cold after an hour, cold with no transcript
assert(sl.render({transcript_path:tr}, now+3600e3).includes("cache cold"));
assert(sl.render({}, now).includes("cache cold"));
// 4. CLI over stdin
console.log(execFileSync("node",["statusline.js"],{input:JSON.stringify({context_window:{used_percentage:10}}),env:{...process.env}}).toString().trim());
// 5. Master prompt hook with a stub claude
const stub = path.join(tmp,"claude"); fs.writeFileSync(stub,'#!/bin/sh\ncat > "$HOME/stdin.txt"\necho "STRONGER: add tests and verify"\n'); fs.chmodSync(stub,0o755);
const env = {...process.env, HOME:tmp, MASTER_PROMPT_CLAUDE:stub};
const run = (o)=>execFileSync("node",["master-prompt.js"],{input:JSON.stringify(o),env}).toString();
assert.strictEqual(run({prompt:"fix the bug"}), "");                         // passthrough, no call
assert(!fs.existsSync(path.join(tmp,"stdin.txt")));
const r = JSON.parse(run({prompt:"::m fix the parser bug", cwd:tmp}));
console.log(r.reason);
assert.strictEqual(r.decision,"block"); assert(r.reason.includes("STRONGER: add tests and verify"));
assert(fs.readFileSync(path.join(tmp,"stdin.txt"),"utf8").includes("DRAFT:\nfix the parser bug"));
assert.strictEqual(fs.readFileSync(path.join(tmp,".claude/master-prompt/last.md"),"utf8").trim(),"STRONGER: add tests and verify");
assert.strictEqual(execFileSync("node",["master-prompt.js"],{input:JSON.stringify({prompt:"::m x"}),env:{...env,MASTER_PROMPT_CHILD:"1"}}).toString(),""); // no recursion
const bad = JSON.parse(execFileSync("node",["master-prompt.js"],{input:JSON.stringify({prompt:"::m x"}),env:{...env,MASTER_PROMPT_CLAUDE:"/nonexistent"}}).toString());
assert(bad.reason.startsWith("Master prompt failed"));
console.log("ALL TESTS PASSED");

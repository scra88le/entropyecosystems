// Runs after Claude edits or writes a file.
// - Lints the edited file if it is source code.
// - Runs the Vitest tests related to the edited file if it is a model or a test.
// On failure it exits with code 2, which sends the error output back to Claude
// so it fixes the problem before moving on.

import { execSync } from "node:child_process";
import { relative } from "node:path";

let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

let filePath;
try {
  filePath = JSON.parse(input)?.tool_input?.file_path;
} catch {
  process.exit(0);
}
if (!filePath) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const rel = relative(root, filePath);

// Only check files inside src/.
if (rel.startsWith("..") || !rel.startsWith("src/")) process.exit(0);

const run = (cmd) => {
  try {
    execSync(cmd, { cwd: root, stdio: "pipe", encoding: "utf8" });
    return null;
  } catch (err) {
    return `${cmd}\n${err.stdout || ""}${err.stderr || ""}`;
  }
};

const failures = [];

if (/\.(ts|js|mjs|svelte|astro)$/.test(rel)) {
  const lint = run(`npx eslint --no-warn-ignored "${rel}"`);
  if (lint) failures.push(lint);
}

if (rel.startsWith("src/models/") && /\.ts$/.test(rel)) {
  const tests = run(`npx vitest related --run "${rel}"`);
  if (tests) failures.push(tests);
}

if (failures.length) {
  process.stderr.write(
    `Checks failed after editing ${rel}. Fix these before continuing:\n\n` +
      failures.join("\n\n").slice(0, 8000)
  );
  process.exit(2);
}
process.exit(0);

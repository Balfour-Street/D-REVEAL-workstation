import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import process from "node:process";

function run(args) {
  const npmCli = process.env.npm_execpath;
  const command = npmCli ? process.execPath : process.platform === "win32" ? "npm.cmd" : "npm";
  const commandArgs = npmCli ? [npmCli, ...args] : args;
  const result = spawnSync(command, commandArgs, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit"
  });

  if (result.error) {
    throw result.error;
  }

  process.exitCode = result.status ?? 1;
  return result.status === 0;
}

if (!existsSync(new URL("../node_modules", import.meta.url))) {
  console.log("D-REVEAL Workstation · installing dependencies for the first run…");
  if (!run(["ci"])) {
    process.exit(process.exitCode ?? 1);
  }
}

console.log("D-REVEAL Workstation · starting on http://127.0.0.1:4317");
run(["run", "dev"]);

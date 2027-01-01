import { spawnSync } from "node:child_process";

// Run the installed CLI directly. npx can log the entire SQL command, including customer data.
export function d1(...args: string[]) {
  const { status, stdout, error } = spawnSync("node_modules/.bin/wrangler", ["d1", ...args], {
    encoding: "utf8",
    env: { ...process.env, CI: "1" },
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 2 ** 28,
  });
  if (error || status !== 0) {
    console.error(error?.message || stdout || "Wrangler failed");
    process.exit(1);
  }
  return stdout;
}

export function ask<Row>(command: string, isReal = false): Row[] {
  const mode = isReal ? "--remote" : "--local";
  const result = d1("execute", "DB", mode, "--json", "--command", command);
  return JSON.parse(result)[0].results;
}

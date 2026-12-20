import { main } from "./main.js";

const result = await main(process.env, {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
});
if (result.code !== 0) process.exit(result.code);
process.on("SIGTERM", () => result.server?.close());

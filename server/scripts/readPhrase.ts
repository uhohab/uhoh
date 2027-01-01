import { createInterface } from "node:readline/promises";

// Asks for the words of a key. Readline puts a terminal in raw mode. Without an output stream even pasted words stay
// hidden.
export async function readPhrase(prompt: string, output: NodeJS.WritableStream = process.stdout) {
  output.write(`${prompt}: `);
  const terminal = createInterface({
    input: process.stdin,
    terminal: Boolean(process.stdin.isTTY),
  });
  try {
    return await terminal.question("");
  } finally {
    terminal.close();
    output.write("\n");
  }
}

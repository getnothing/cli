import { createInterface } from 'node:readline/promises';

export interface Context {
  cwd: string;
  out(text: string): void;
  err(text: string): void;
  /** True when prompts may be shown. */
  interactive: boolean;
  ask(question: string, fallback: string): Promise<string>;
}

export function createContext(cwd: string): Context {
  return {
    cwd,
    out: (text) => process.stdout.write(`${text}\n`),
    err: (text) => process.stderr.write(`${text}\n`),
    interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    async ask(question, fallback) {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        const answer = (await rl.question(`${question} (${fallback}) `)).trim();
        return answer === '' ? fallback : answer;
      } finally {
        rl.close();
      }
    },
  };
}

const useColor = !process.env['NO_COLOR'] && Boolean(process.stdout.isTTY);
const paint = (code: number) => (text: string) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : text);
export const bold = paint(1);
export const dim = paint(2);
export const red = paint(31);
export const green = paint(32);
export const yellow = paint(33);

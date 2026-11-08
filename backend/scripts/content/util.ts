import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

/** `--key value` and `--flag` parser */
export function parseArgs(argv: string[]): { _: string[]; [k: string]: string | boolean | string[] } {
  const out: any = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) out[k!] = v;
      else if (argv[i + 1] && !argv[i + 1]!.startsWith('--')) out[k!] = argv[++i];
      else out[k!] = true;
    } else out._.push(a);
  }
  return out;
}

/** true when the file is executed directly (not imported by a test) */
export function isMain(metaUrl: string): boolean {
  return !!process.argv[1] && fileURLToPath(metaUrl) === resolve(process.argv[1]);
}

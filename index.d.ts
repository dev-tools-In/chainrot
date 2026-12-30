export interface Finding {
  file: string;
  /** 1-based */
  line: number;
  /** 1-based */
  column: number;
  /** Host and path. Query strings and possible keys are removed. */
  url: string;
  rule: 'etherscan-v1' | 'retired-testnet' | 'retired-rpc' | 'deprecated-rpc' | 'live-check';
  level: 'error' | 'warning';
  message: string;
  fix: string;
  source: string | null;
  /** Why an error was lowered to a warning. */
  note?: string;
}

export interface ScanOptions {
  /** Files or folders to skip, relative to the root. */
  ignore?: string | string[];
}

export interface Report {
  findings: Finding[];
  /** Number of files read. */
  files: number;
  /** Files over 1 MB, and files or folders that could not be read. */
  skipped: string[];
}

/** Check a folder, offline. */
export function scan(root?: string, options?: ScanOptions): Report;

/** Check the text of one file. Throws a TypeError if `text` is not a string. */
export function scanText(text: string, file: string, kind?: 'js' | 'json' | 'hash'): Finding[];

/** Send one request to each public RPC URL found in a folder. */
export function checkLive(
  root?: string,
  options?: ScanOptions & { fetch?: typeof fetch; timeout?: number },
): Promise<{ findings: Finding[]; tested: number; failed: number }>;

/** Date when the built-in list was last tested, as YYYY-MM-DD. */
export const checkedOn: string;

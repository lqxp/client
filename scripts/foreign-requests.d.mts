/** Types for the foreign-request guard (plain ESM shared with the E2E scripts). */
import type { Browser, BrowserContext } from "playwright";
import type { createServer } from "node:http";

export interface ForeignRequest {
  who: string;
  kind: string;
  url: string;
}

export function requestHost(url: string): string | null;
export function hostsOf(urls: string[]): string[];
export function guardForeignRequests(
  context: BrowserContext,
  allowedHosts: string[],
  who: string,
  foreign?: ForeignRequest[]
): Promise<{ foreign: ForeignRequest[]; watched: { requests: number; websockets: number } }>;
export function describeForeign(foreign: ForeignRequest[]): string;
export const PROBE_PATHS: readonly string[];
export function probeGuard(
  browser: Browser,
  create: typeof createServer
): Promise<{ caughtPaths: string[]; reached: string[]; dirty: ForeignRequest[]; clean: ForeignRequest[] }>;

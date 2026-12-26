/** Types for the axe-core audit helpers (plain ESM shared with the E2E scripts). */
import type { Page } from "playwright";

export interface A11yViolation {
  screen: string;
  scheme: string;
  size: string;
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string; summary: string }[];
}

export interface SmallTarget {
  screen: string;
  control: string;
  name: string;
  size: string;
}

export interface A11yReport {
  violations: A11yViolation[];
  smallTargets: SmallTarget[];
  audits: number;
  requests: string[];
  /** Hosts of the server under test whose /v2/ API the app may poll during an audit (default: the page's host). */
  serverHosts?: string[];
}

export const AXE_VERSION: string;
export const BLOCKING: Set<string>;
export function auditScreen(page: Page, screen: string, report: A11yReport, shots?: string): Promise<void>;
/** Waits until nothing with an end moves any more, and the frames that follow a new window size. */
export function still(page: Page): Promise<void>;
export const WCAG_TARGET_PX: number;
export function auditState(page: Page, screen: string, report: A11yReport): Promise<void>;
export function touchTargetsBelow(page: Page): Promise<Omit<SmallTarget, "screen">[]>;
export function summarize(violations: A11yViolation[]): string[];

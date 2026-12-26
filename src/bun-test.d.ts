// Minimal ambient declarations so `vue-tsc` accepts `bun:test` imports in
// test files without adding a dependency. The real runtime is provided by bun.
declare module "bun:test" {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function test(
    name: string,
    fn: () => void | Promise<void>,
    timeout?: number,
  ): void;
  export function beforeEach(fn: () => void | Promise<void>, timeout?: number): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export function beforeAll(fn: () => void | Promise<void>, timeout?: number): void;
  export function afterAll(fn: () => void | Promise<void>, timeout?: number): void;
  export function expect(actual: unknown): Matchers;
  export namespace expect {
    function objectContaining(expected: object): unknown;
  }
  export const mock: { module(specifier: string, factory: () => unknown): void };
  export interface Matchers {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toMatchObject(expected: unknown): void;
    toContain(expected: unknown): void;
    toContainEqual(expected: unknown): void;
    toHaveLength(expected: number): void;
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeLessThan(expected: number): void;
    toBeLessThanOrEqual(expected: number): void;
    toBeCloseTo(expected: number, digits?: number): void;
    toBeDefined(): void;
    toBeUndefined(): void;
    toBeNull(): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toMatch(expected: RegExp | string): void;
    toThrow(...args: unknown[]): void;
    not: Matchers;
    rejects: { toThrow(...args: unknown[]): void };
    resolves: Matchers;
  }
}

declare module "bun" {
  interface PluginBuilder {
    onResolve(options: { filter: RegExp }, callback: () => { path: string; namespace: string }): void;
    onLoad(
      options: { filter: RegExp; namespace?: string },
      callback: (args: { path: string }) => Promise<{ contents: string; loader: string }> | { contents: string; loader: string },
    ): void;
  }
  export function plugin(options: { name: string; setup(build: PluginBuilder): void }): void;
}

declare namespace Bun {
  function sleep(ms: number): Promise<void>;
  function hash(input: string): number | bigint;
  function file(path: string): { text(): Promise<string> };
  interface BuildOutput {
    success: boolean;
    outputs: Array<{ text(): Promise<string> }>;
    logs: unknown[];
  }
  function build(options: { entrypoints: string[]; target: "browser"; format: "esm"; minify: boolean }): Promise<BuildOutput>;
  interface Server {
    readonly port: number;
    stop(closeActiveConnections?: boolean): Promise<void>;
  }
  function serve(options: { port: number; hostname: string; fetch(request: Request): Response | Promise<Response> }): Server;
}

// Bun ships Cloudflare's HTMLRewriter (lol-html) as a global.
declare class HTMLRewriter {
  on(
    selector: string,
    handlers: {
      element?(element: { tagName: string; attributes: Iterable<[string, string]> }): void;
      text?(chunk: { text: string }): void;
    },
  ): HTMLRewriter;
  transform(response: Response): Response;
}

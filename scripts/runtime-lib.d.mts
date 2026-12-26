/**
 * Types for the runtime-config generator, which is plain ESM JavaScript shared
 * with the build scripts and has no types of its own.
 */
export function buildRuntimePayload(): Promise<Record<string, unknown>>;

export function buildRuntimeJson(): Promise<string>;

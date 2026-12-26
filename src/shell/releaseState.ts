/** The release status of this page, checked at start. */
import { ref } from "vue";
import type { ReleaseLogStatus } from "@/qxp2/protocol";
import { fetchReleaseInfo, releaseStatus, type ReleaseInfo, type ReleaseStatus } from "./release";

/** `null` while checking. */
export const release = ref<ReleaseStatus | null>(null);

export const RUNNING_VERSION: string = __APP_VERSION__;

/** What the server published at start (`.well-known/qxchat-web.json`). */
let served: ReleaseInfo | null = null;

/** First check, before anything starts: provenance document and minimum version. */
export async function checkRelease(): Promise<ReleaseStatus> {
  served = await fetchReleaseInfo();
  const status = releaseStatus(served, RUNNING_VERSION, "unknown");
  release.value = status;
  return status;
}

/**
 * Second check, once the worker runs: the core looks the served release up
 * in the public transparency log and compares it with the minimum version
 * of the signed configuration. A failure (offline) leaves "unknown".
 */
export async function checkReleaseLog(check: (version: string, manifestSha256: string) => Promise<ReleaseLogStatus>): Promise<void> {
  const servedRelease = served;
  if (!servedRelease || servedRelease.source !== "release" || !servedRelease.manifestSha256 || release.value?.kind === "belowMinimum") return;
  let log: ReleaseLogStatus;
  try {
    log = await check(servedRelease.version, servedRelease.manifestSha256);
  } catch {
    return;
  }
  release.value = log === "belowMinimum" ? { kind: "belowMinimum", running: RUNNING_VERSION, minimum: null } : releaseStatus(servedRelease, RUNNING_VERSION, log);
}

import type { Qxp2RuntimeConfig } from "@/config/runtimeSchema";
import type { ClientConfig } from "./protocol";

/** Invitation links open this route; the secret stays in the fragment. */
export function inviteBase(location: Pick<Location, "origin" | "pathname"> = window.location): string {
  return `${location.origin}${location.pathname}#/join?invite=`;
}

/** Configuration object of the Rust client (`ClientConfig`). */
export function clientConfig(config: Qxp2RuntimeConfig, base = inviteBase()): ClientConfig {
  return {
    guichetUrl: config.guichetUrl,
    posteRpcUrl: config.posteRpcUrl,
    posteFeedUrl: config.posteFeedUrl,
    vitrineUrl: config.vitrineUrl,
    guichetStatic: config.guichetStatic,
    posteStatic: config.posteStatic,
    checkpointKey: config.checkpointKey,
    logKey: config.logKey,
    issuer: config.issuer,
    origin: config.origin,
    feedId: config.feedId,
    inviteBase: base,
    witnesses: [...(config.witnesses ?? [])],
    witnessThreshold: config.witnessThreshold ?? 0,
    ...(config.decoyLabels === undefined ? {} : { decoyLabels: config.decoyLabels }),
    ...(config.gapAlarmMs === undefined ? {} : { gapAlarmMs: config.gapAlarmMs }),
    ...(config.maxWatchLabels === undefined ? {} : { maxWatchLabels: config.maxWatchLabels })
  };
}

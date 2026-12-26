/**
 * How each channel health reads on screen: a header chip always, and a
 * banner whenever posts are held back. A split view is the only state where
 * the server is caught lying; the user acknowledges it to read again.
 */
import type { ChannelHealth } from "@/qxp2/protocol";
import { error, info, verifiedUser, warning, type SymbolPaths } from "@/ui/icons/symbols";

export type HealthTone = "ok" | "info" | "warning" | "error";

export interface HealthBanner {
  tone: Exclude<HealthTone, "ok">;
  icon: SymbolPaths;
  /** `alert` interrupts a screen reader; a state that resolves itself only waits for a pause. */
  role: "alert" | "status";
  title: string;
  /** Text under "Learn more". */
  help: string;
  /** The only state the user resolves: read the channel again. */
  readAgain: boolean;
}

export interface HealthChip {
  tone: HealthTone;
  icon: SymbolPaths;
  label: string;
}

export function healthChip(health: ChannelHealth): HealthChip {
  switch (health) {
    case "ok":
      return { tone: "ok", icon: verifiedUser, label: "shell.channel.health.ok.chip" };
    case "awaitingWitnesses":
      return { tone: "info", icon: info, label: "shell.channel.health.awaitingWitnesses.chip" };
    case "withheld":
      return { tone: "warning", icon: warning, label: "shell.channel.health.withheld.chip" };
    case "notWitnessed":
      return { tone: "error", icon: error, label: "shell.channel.health.notWitnessed.chip" };
    case "splitView":
      return { tone: "error", icon: error, label: "shell.channel.health.splitView.chip" };
    case "stale":
      return { tone: "warning", icon: warning, label: "shell.channel.health.stale.chip" };
  }
}

export function healthBanner(health: ChannelHealth): HealthBanner | null {
  const { tone, icon } = healthChip(health);
  if (tone === "ok") return null;
  return {
    tone,
    icon,
    role: tone === "error" ? "alert" : "status",
    title: `shell.channel.health.${health}.title`,
    help: `shell.channel.health.${health}.help`,
    readAgain: health === "splitView"
  };
}

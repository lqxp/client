/**
 * What v1 shows. What is false here keeps its code and is only left out
 * of the interface. `VITE_QXP_FULL_SCOPE=1` builds with everything, so the
 * browser E2E of the hidden features still runs against their code.
 */
const full = import.meta.env?.VITE_QXP_FULL_SCOPE === "1";

export const v1Scope = {
  /** Account badges (all but the cryptographic trust states): marks, choices, pages, and the web admin page, which only grants them. */
  accountBadges: full,
  /** Duress code, decoy vault, dead-man message. */
  destructiveDuress: full,
  /** Public Kêr discovery. */
  kerDirectory: full,
};

export function v1SettingVisible(id: string): boolean {
  if (id === "PR10" || id === "PR11") return v1Scope.accountBadges;
  if (id === "SE50" || id === "SE51" || id === "SE52" || id === "SE57") return v1Scope.destructiveDuress;
  if (id === "CT09" || id === "CT10") return v1Scope.kerDirectory;
  return true;
}

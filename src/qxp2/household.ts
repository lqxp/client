/**
 * Per-conversation certificates of the account's devices, for a future
 * certificate view. The device list itself comes from the core
 * (`householdDevices`, `features/devices/`).
 */

import type { ConversationId } from "./protocol";

/** `unknown`: a certificate this household did not issue (the `device-cert-unknown` alarm). */
export type CertificateStatus = "valid" | "expiring" | "expired" | "unknown";

export interface DeviceCertificate {
  conversation: ConversationId;
  status: CertificateStatus;
  /** Day number (days since 1970-01-01, UTC) after which the certificate is refused. */
  expiresDay: number;
}

export interface HouseholdDevice {
  /** Opaque device id from the core. */
  id: string;
  /** `authority`: holds the contact keys and certifies the other devices. */
  role: "authority" | "ordinary";
  /** This browser. */
  current: boolean;
  certificates: DeviceCertificate[];
}

/** From the state that needs the user's eye to the one that needs nothing. */
const SEVERITY: readonly CertificateStatus[] = ["unknown", "expired", "expiring", "valid"];

/** The status a device's row shows: the most urgent of its certificates (`null`: none yet). */
export function deviceStatus(device: HouseholdDevice): CertificateStatus | null {
  let worst: CertificateStatus | null = null;
  for (const cert of device.certificates) {
    if (worst === null || SEVERITY.indexOf(cert.status) < SEVERITY.indexOf(worst)) worst = cert.status;
  }
  return worst;
}

/** The earliest expiry among a device's certificates, as a date (`null`: none). */
export function earliestExpiry(device: HouseholdDevice): Date | null {
  if (!device.certificates.length) return null;
  const day = Math.min(...device.certificates.map((c) => c.expiresDay));
  return new Date(day * 86_400_000);
}

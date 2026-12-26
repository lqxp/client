/**
 * Server admin, as the admin API of lqxp returns
 * it: totals and settings only. Nothing shown names a user: no
 * account, login, label, address or per-connection value, and no user
 * list; the operator types a login only to grant or revoke
 * a badge. Counts below 5 in a minute come as "<5".
 *
 * Account badges are granted and revoked only from this
 * section (`store/admin.ts`): the worker signs each request with the
 * operator key (`base64 admin.key`, memory only) and sends it to the
 * admin listener. The other tabs still
 * read nothing from the server: `loadAdmin` answers null and the screens
 * use the fixture below.
 */
export type Small = number | "<5";
export type RegistrationMode = "open" | "invite" | "closed";
export type ReportState = "open" | "assigned" | "resolved";

export interface AdminOverview {
  version: string;
  uptimeDays: number;
  accounts: number;
  connections: { feed: number; requests: number; calls: number };
  depositsLastMinute: Small;
  refusedLastHour: number;
  dbBytes: number;
  objects: number;
  registration: RegistrationMode;
  invitesOutstanding: number;
  /** One sample per hour of the last 24 (the API's per-minute ring, summed). */
  connectionsSeries: readonly number[];
  health: { feed: boolean; witnesses: { cosigned: number; total: number }; authRefusals: number; maintenance: boolean };
}

export interface AdminBadge {
  id: string;
  family: "trust" | "expression";
  paid: boolean;
  /** admin, staff, system: built in, cannot be removed. */
  reserved: boolean;
}

export interface AdminReport {
  id: number;
  /** Hours since it came in. */
  ageHours: number;
  category: string;
  state: ReportState;
  /** Assigned to the operator key in use. */
  mine: boolean;
}

export interface AdminAuditEntry {
  seq: number;
  /** Hour of the day (the log keeps hours, never exact times). */
  hour: string;
  /** Short operator key id; "you" for the key in use. */
  key: string;
  action: "registration" | "invites" | "revokeInvites" | "badgeAdd" | "badgeRemove" | "report" | "maintenance";
  /** Public parameters of the request: a mode, a count, a badge id, a report number. */
  detail: string;
}

export interface AdminView {
  overview: AdminOverview;
  badges: readonly AdminBadge[];
  reports: readonly AdminReport[];
  audit: readonly AdminAuditEntry[];
  /** The audit chain checked against the head published in the witnessed log. */
  auditChained: boolean;
}

export type AdminAction =
  | { kind: "registration"; mode: RegistrationMode }
  | { kind: "invites"; count: number }
  | { kind: "revokeInvites" }
  | { kind: "report"; id: number; to: "assign" | "resolve" | "reopen" };

export function loadAdmin(): Promise<AdminView | null> {
  return Promise.resolve(null);
}

export function adminAction(action: AdminAction): Promise<void> {
  return Promise.reject(new Error(`unsupported: ${action.kind}`));
}

/** Words that must never reach an admin screen; the fixture test checks them. */
export const FORBIDDEN_FIELDS = ["login", "account_id", "accountId", "ip", "address", "label", "session", "token", "user"] as const;


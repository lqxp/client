/** Fixture of the admin API (screenshots, tests). Totals only, as the real API. */
import type { AdminView } from "./admin";

export const ADMIN_FIXTURE: AdminView = {
  overview: {
    version: "0.9.2",
    uptimeDays: 14,
    accounts: 1204,
    connections: { feed: 68, requests: 12, calls: 7 },
    depositsLastMinute: 312,
    refusedLastHour: 0,
    dbBytes: 2_400_000_000,
    objects: 18214,
    registration: "invite",
    invitesOutstanding: 17,
    connectionsSeries: [31, 28, 22, 19, 17, 18, 25, 39, 51, 55, 58, 62, 60, 63, 66, 69, 72, 77, 80, 75, 68, 60, 57, 87],
    health: { feed: true, witnesses: { cosigned: 2, total: 2 }, authRefusals: 2, maintenance: false },
  },
  badges: [
    { id: "staff", family: "trust", paid: false, reserved: true },
    { id: "system", family: "trust", paid: false, reserved: true },
    { id: "mod", family: "trust", paid: false, reserved: false },
    { id: "contributor", family: "expression", paid: false, reserved: false },
    { id: "vip", family: "expression", paid: true, reserved: false },
  ],
  reports: [
    { id: 41, ageHours: 0, category: "spam", state: "open", mine: false },
    { id: 40, ageHours: 2, category: "abuse", state: "assigned", mine: true },
    { id: 39, ageHours: 26, category: "impersonation", state: "open", mine: false },
  ],
  audit: [
    { seq: 12, hour: "14:00", key: "you", action: "report", detail: "#40" },
    { seq: 11, hour: "11:00", key: "9c1e", action: "invites", detail: "20" },
    { seq: 10, hour: "09:00", key: "you", action: "registration", detail: "invite" },
    { seq: 9, hour: "Fri", key: "9c1e", action: "badgeAdd", detail: "contributor" },
  ],
  auditChained: true,
};

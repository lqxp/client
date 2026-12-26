import { v1SettingVisible } from "@/config/v1Scope";

/**
 * The settings tree, launch rows the web client can show
 * (rows a browser cannot honour, like Tor or app icons, are left out). Each row names what
 * shows it: a block of the section page, a read-only fact (`info`), or `soon` when the
 * client does not do it yet: such a row stays in the tree, hidden from pages and search.
 */
export type RowHow = "soon" | "info" | (typeof BLOCKS)[number];

/** Blocks a section page can hold, in the order they appear. */
export const BLOCKS = [
  "account", "accounts", "ap", "backup", "badges", "dev", "devices", "facts", "invite", "kt", "logout", "privacy", "profile", "safety", "vault",
] as const;

export interface SettingsRow {
  readonly id: string;
  readonly how: RowHow;
}

export const SECTION_IDS = [
  "profile", "appearance", "notifications", "privacy", "devices", "backups", "calls", "chats", "contacts", "ker", "network", "accessibility", "input", "about", "developer",
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

const r = (id: string, how: RowHow = "soon"): SettingsRow => ({ id, how });

export const SETTINGS_TREE: Readonly<Record<SectionId, readonly SettingsRow[]>> = {
  profile: [
    r("PR01", "profile"), r("PR02"), r("PR03", "profile"), r("PR04", "profile"), r("PR05", "profile"),
    r("PR06", "profile"), r("PR07"), r("PR08"), r("PR09", "profile"), r("PR10"), r("PR11", "badges"), r("PR12", "invite"),
  ],
  appearance: [
    r("AP01", "ap"), r("AP02", "ap"), r("AP03", "ap"), r("AP05", "ap"), r("AP06", "ap"), r("AP08", "ap"),
    r("AP10", "ap"), r("AP11", "ap"), r("AP13", "ap"), r("AP15", "ap"), r("AP16"), r("AP17"), r("AP18"),
    r("AP20", "ap"), r("AP22", "ap"), r("AP23", "info"), r("AP30", "ap"), r("AP31"), r("AP32"), r("AP34"),
    r("AP35"),
  ],
  notifications: [
    r("NO01", "privacy"), r("NO02", "privacy"), r("NO03", "privacy"), r("NO05"), r("NO06"), r("NO07"),
    r("NO08"), r("NO09"), r("NO10"), r("NO11"), r("NO13"), r("NO15"), r("NO16"), r("NO20"), r("NO21"),
    r("NO22"), r("NO23"), r("NO24"), r("NO25"), r("NO26"),
  ],
  privacy: [
    r("SE01"), r("SE02"), r("SE03"), r("SE10"), r("SE11", "invite"), r("SE12"), r("SE13"),
    r("SE14"), r("SE15"), r("SE16"), r("SE20", "privacy"), r("SE21", "info"), r("SE22", "privacy"), r("SE23"),
    r("SE24", "info"), r("SE30", "vault"), r("SE32", "vault"), r("SE33", "vault"),
    r("SE36", "vault"), r("SE37"), r("SE38"), r("SE40", "info"), r("SE43"), r("SE44"), r("SE46"), r("SE50"), r("SE51"), r("SE52"),
    r("SE53"), r("SE54"), r("SE58"), r("SE59", "info"), r("SE60", "safety"), r("SE61", "safety"), r("SE62"),
    r("SE63"), r("SE64", "info"), r("SE65"), r("SE70"), r("SE71"), r("SE72"),
    r("PR15", "account"), r("SE73", "account"), r("SE74", "logout"), r("SE75", "facts"), r("SE80", "privacy"), r("SE81"),
    r("SE82", "facts"), r("SE83", "kt"), r("SE84", "kt"), r("SE85"), r("SE86"), r("SE88", "info"),
  ],
  devices: [
    r("DV01", "devices"), r("DV02"), r("DV03"), r("DV04"), r("DV05"), r("DV06"), r("DV07"), r("DV08"),
    r("DV09"), r("DV10"), r("DV11"), r("DV12", "accounts"), r("DV13"), r("DV14"),
  ],
  backups: [
    r("BK01", "backup"), r("BK02", "backup"), r("BK03"), r("BK05"), r("BK06", "info"), r("BK07"), r("BK08"),
    r("BK09", "vault"),
  ],
  calls: [
    r("CL01"), r("CL02"), r("CL03"), r("CL04"), r("CL05"), r("CL06"), r("CL10"), r("CL11"), r("CL12"),
    r("CL13"), r("CL15"), r("CL16"), r("CL21"), r("CL22"), r("CL23", "privacy"), r("CL24"), r("CL25"),
    r("CL26"), r("CL30"), r("CL31"), r("CL34"), r("CL50", "info"), r("CL52"), r("CL53"),
  ],
  chats: [
    r("CM01", "privacy"), r("CM02"), r("CM03", "info"), r("CM04"), r("CM05"), r("CM06"), r("CM07"), r("CM08"),
    r("CM09"), r("CM10"), r("CM11"), r("CM12", "info"), r("CM13", "info"), r("CM14"), r("CM17"),
    r("CM20", "privacy"), r("CM22"), r("CM23"), r("CM24"), r("CM25"), r("CM26"),
    r("CM27", "privacy"), r("CM29"), r("CM30"), r("CM40"), r("CM41"), r("CM42"),
  ],
  contacts: [
    r("CT01"), r("CT02"), r("CT03"), r("CT05", "invite"), r("CT06"), r("CT07"), r("CT09"), r("CT10"),
    r("CT12"), r("CT14"),
  ],
  ker: [
    r("KR01"), r("KR02", "info"), r("KR03"), r("KR04"), r("KR08"), r("KR11"),
  ],
  network: [
    r("NW01"), r("NW07", "info"), r("NW08", "info"), r("NW09"), r("NW10"), r("NW12", "facts"),
    r("NW13", "accounts"), r("NW19"), r("NW20", "info"),
  ],
  accessibility: [
    r("AC01", "ap"), r("AC02", "ap"), r("AC04"), r("AC05"), r("AC06"), r("AC07", "info"), r("AC08"),
    r("AC13", "info"), r("AC14", "info"), r("AC15"),
  ],
  input: [
    r("IN01"), r("IN02"), r("IN03"), r("IN04"), r("IN05"), r("IN06", "info"), r("IN07", "info"),
    r("IN09"), r("IN10"), r("IN11"),
  ],
  about: [
    r("AB01", "facts"), r("AB02", "facts"), r("AB03"), r("AB04"), r("AB05"), r("AB06"), r("AB07"), r("AB08"),
    r("AB09"), r("AB10", "dev"), r("AB11"), r("AB12"), r("AB13"), r("AB14", "info"), r("AB15"),
  ],
  developer: [
    r("DE02"), r("DE03"), r("DE04"), r("DE05", "kt"), r("DE06"), r("DE07"), r("DE09"), r("DE13", "facts"),
    r("DE14"), r("DE17"),
  ],
};

/** The rows a section shows and the search finds: never one the client does not do yet. */
export function shownRows(section: SectionId): readonly SettingsRow[] {
  return SETTINGS_TREE[section].filter((r) => r.how !== "soon" && v1SettingVisible(r.id));
}

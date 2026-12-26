// Release integrity as the page sees it. Run: bun test src/shell/release.test.ts
import { describe, expect, test } from "bun:test";
import { compareVersions, decodeReleaseInfo, releaseStatus, type ReleaseInfo } from "./release";

const SHA = "a".repeat(64);
const RELEASE: ReleaseInfo = { version: "2.1.0", source: "release", manifestSha256: SHA, minVersion: null };

describe("versions", () => {
  test("semantic order like qxp-web, pre-releases before the release, build metadata ignored", () => {
    expect(compareVersions("2.0.0", "2.0.0")).toBe(0);
    expect(compareVersions("2.0.1", "2.0.0")).toBe(1);
    expect(compareVersions("1.99.99", "2.0.0")).toBe(-1);
    expect(compareVersions("2.0.0-rc.1", "2.0.0")).toBe(-1);
    expect(compareVersions("2.0.0-rc.2", "2.0.0-rc.10")).toBe(-1);
    expect(compareVersions("2.0.0-alpha", "2.0.0-1")).toBe(1);
    expect(compareVersions("v2.0.0+abc", "2.0.0")).toBe(0);
    for (const bad of ["", "2", "2.0", "02.0.0", "2.0.0.0", "x.y.z", "2.0.0-", "development"]) expect(compareVersions(bad, "2.0.0")).toBeNull();
  });
});

describe("provenance document", () => {
  test("the qxp-web shapes decode; hostile ones are refused", () => {
    expect(decodeReleaseInfo({ version: "2.1.0", manifestSha256: SHA, archiveSha256: SHA, source: "release" })).toEqual(RELEASE);
    expect(decodeReleaseInfo({ version: "development", manifestSha256: null, archiveSha256: null, source: "development" })?.source).toBe("development");
    expect(decodeReleaseInfo({ version: "0123abcd", manifestSha256: SHA, source: "build", minVersion: "2.0.0" })?.minVersion).toBe("2.0.0");
    for (const bad of [
      null,
      [],
      { version: "2.1.0", source: "signed" },
      { version: "2.1.0", source: "release" },
      { version: "not-a-version", manifestSha256: SHA, source: "release" },
      { version: "2.1.0", manifestSha256: "xyz", source: "release" },
      { version: "2.1.0", manifestSha256: SHA, source: "release", minVersion: "soon" },
      { version: "9".repeat(100), source: "development" }
    ]) {
      expect(decodeReleaseInfo(bad)).toBeNull();
    }
  });
});

describe("status", () => {
  test("below the minimum is refused, whatever the source", () => {
    expect(releaseStatus({ ...RELEASE, minVersion: "2.2.0" }, "2.1.0", "unknown")).toEqual({ kind: "belowMinimum", running: "2.1.0", minimum: "2.2.0" });
    expect(releaseStatus({ ...RELEASE, source: "build", minVersion: "1.0.0" }, "garbage", "unknown").kind).toBe("belowMinimum");
    expect(releaseStatus({ ...RELEASE, minVersion: "2.1.0" }, "2.1.0", "unknown").kind).toBe("ok");
  });

  test("unsigned, unlogged, newer and ok", () => {
    expect(releaseStatus(null, "2.1.0", "unknown")).toEqual({ kind: "unsigned", info: null });
    expect(releaseStatus({ ...RELEASE, source: "development" }, "2.1.0", "logged").kind).toBe("unsigned");
    expect(releaseStatus(RELEASE, "2.1.0", "notLogged")).toEqual({ kind: "unlogged", info: RELEASE });
    expect(releaseStatus(RELEASE, "2.0.0", "unknown")).toEqual({ kind: "ok", info: RELEASE, log: "unknown", newer: true });
    expect(releaseStatus(RELEASE, "2.1.0", "logged")).toEqual({ kind: "ok", info: RELEASE, log: "logged", newer: false });
  });
});

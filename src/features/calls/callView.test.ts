import { describe, expect, test } from "bun:test";
import { callTrust, cornerAfterKey, formatCallDuration, leavesMissedMark, nearestCorner, nextSpeaking, rms, seated, seats, SPEAKING_OFF, SPEAKING_ON, wantsLarge, worstTrust } from "./callView";

describe("call view", () => {
  test("duration reads as m:ss, then h:mm:ss", () => {
    expect(formatCallDuration(-5)).toBe("0:00");
    expect(formatCallDuration(7_900)).toBe("0:07");
    expect(formatCallDuration(754_000)).toBe("12:34");
    expect(formatCallDuration(3_723_000)).toBe("1:02:03");
  });

  test("speaking needs the higher threshold to start and falls under the lower one to stop", () => {
    const between = (SPEAKING_ON + SPEAKING_OFF) / 2;
    expect(nextSpeaking(false, between)).toBe(false);
    expect(nextSpeaking(false, SPEAKING_ON)).toBe(true);
    expect(nextSpeaking(true, between)).toBe(true);
    expect(nextSpeaking(true, SPEAKING_OFF / 2)).toBe(false);
  });

  // The caller's ring timeout sends a cancel: it can reach us before our own ring timer ends the
  // call, so an unanswered ring ends either way (as `call_log::is_missed` in the core counts it).
  test("a ring nobody answered leaves a missed mark, whether our timer or the caller's cancel ended it", () => {
    expect(leavesMissedMark("incoming", { reason: "missed" })).toBe(true);
    expect(leavesMissedMark("incoming", { reason: "cancelled" })).toBe(true);
    expect(leavesMissedMark("incoming", { reason: "declined" })).toBe(false);
    expect(leavesMissedMark("incoming", { reason: "answeredElsewhere" })).toBe(false);
    expect(leavesMissedMark("outgoing", { reason: "cancelled" })).toBe(false);
    expect(leavesMissedMark("active", { reason: "hungUp" })).toBe(false);
  });

  test("rms of silence, a square wave and nothing", () => {
    expect(rms(new Float32Array(128))).toBe(0);
    expect(rms(Float32Array.from({ length: 128 }, (_, i) => (i % 2 ? 0.5 : -0.5)))).toBeCloseTo(0.5);
    expect(rms(new Float32Array(0))).toBe(0);
  });

  test("nobody's place crosses another's, on any screen and at any text size", () => {
    for (const [w, h] of [[370, 620], [300, 440], [1400, 700], [800, 560], [640, 330]] as const) {
      for (const text of [1, 2]) {
        for (let n = 1; n <= 48; n++) {
          const all = seats(w, h, n, text);
          expect(all.length).toBeGreaterThan(0);
          expect(all.length).toBeLessThanOrEqual(n);
          all.forEach((a, i) => {
            expect(a.d).toBeGreaterThanOrEqual(n > 1 ? 40 : 64);
            for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.d + b.d) / 2 - 1);
          });
        }
      }
    }
  });

  test("six people: the large one, one at each side and three under on a computer; above two rows on a phone", () => {
    const pc = seats(1400, 700, 6);
    expect(pc.map((s) => Math.round(s.y)).filter((y, i, all) => all.indexOf(y) === i)).toHaveLength(2);
    expect(pc[0]!.d).toBeGreaterThan(pc[1]!.d);
    const phone = seats(370, 620, 6);
    expect(phone.map((s) => Math.round(s.y)).filter((y, i, all) => all.indexOf(y) === i)).toHaveLength(3);
    // The shorter row first: two, then three.
    expect(phone.filter((s) => Math.round(s.y) === Math.round(phone[1]!.y))).toHaveLength(2);
  });

  test("who speaks changes seats with the large one, the others stay", () => {
    expect(seated(["a", "b", "c"], ["a", "b", "c"], "c")).toEqual(["c", "b", "a"]);
    expect(seated(["c", "b", "a"], ["a", "b", "d"], null)).toEqual(["b", "a", "d"]);
    expect(seated([], ["a", "b"], "gone")).toEqual(["a", "b"]);
  });

  test("the self view goes to the nearest corner, or where an arrow key points", () => {
    expect(nearestCorner(10, 10, 800, 600)).toBe("topStart");
    expect(nearestCorner(700, 500, 800, 600)).toBe("bottomEnd");
    expect(cornerAfterKey("bottomEnd", "ArrowUp", false)).toBe("topEnd");
    expect(cornerAfterKey("bottomEnd", "ArrowLeft", false)).toBe("bottomStart");
    // Right to left, the left arrow points to the inline end.
    expect(cornerAfterKey("bottomStart", "ArrowLeft", true)).toBe("bottomEnd");
    expect(cornerAfterKey("bottomEnd", "Enter", false)).toBeNull();
  });

  test("a call member has one of three verification states", () => {
    // A changed key wins over everything, a refused announcement too.
    expect(callTrust({ verified: true, keyChanged: true }, true, false)).toBe("changed");
    expect(callTrust({ verified: true, keyChanged: false }, true, true)).toBe("changed");
    // Verified by the user, and the call's keys bound to that member.
    expect(callTrust({ verified: true, keyChanged: false }, true, false)).toBe("verified");
    // Verified contact whose call announcement is not checked yet: not shown as verified.
    expect(callTrust({ verified: true, keyChanged: false }, false, false)).toBe("auto");
    expect(callTrust({ verified: false, keyChanged: false }, true, false)).toBe("auto");
    // A group member is no contact: never more than automatic.
    expect(callTrust(null, true, false)).toBe("auto");
  });

  test("the header shows the weakest state of the call", () => {
    expect(worstTrust(["verified", "verified"])).toBe("verified");
    expect(worstTrust(["verified", "auto"])).toBe("auto");
    expect(worstTrust(["auto", "changed", "verified"])).toBe("changed");
    // Nobody else yet: nothing is claimed.
    expect(worstTrust([])).toBe("auto");
  });

  test("the large place goes to the one kept there, then to who speaks, and stays through a silence", () => {
    const people = [{ id: "a", speaking: false }, { id: "b", speaking: true }, { id: "c", speaking: false }];
    expect(wantsLarge(people, "a")).toBe("a");
    expect(wantsLarge(people, null)).toBe("b");
    expect(wantsLarge(people, "gone")).toBe("b");
    const quiet = people.map((p) => ({ ...p, speaking: false }));
    expect(wantsLarge(quiet, null)).toBeNull();
    expect(seated(["c", "b", "a"], ["a", "b", "c"], wantsLarge(quiet, null))[0]).toBe("c");
    expect(wantsLarge([], null)).toBeNull();
  });
});

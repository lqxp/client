import { describe, expect, test } from "bun:test";
import { callCodecs, slotsFor } from "./media";

describe("call media", () => {
  test("a 1:1 call has one audio slot and two video slots (camera and screen)", () => {
    expect(slotsFor(1)).toEqual({ audio: 1, video: 2 });
    expect(slotsFor(0)).toEqual({ audio: 1, video: 2 });
  });

  test("a group call has slots for each other member, capped for the relay's offer limit", () => {
    expect(slotsFor(2)).toEqual({ audio: 2, video: 4 });
    expect(slotsFor(3)).toEqual({ audio: 3, video: 6 });
    expect(slotsFor(40)).toEqual({ audio: 5, video: 6 });
  });

  test("video lines offer VP9 profile 0 and its retransmission (a lost packet is sent again, not a whole keyframe)", () => {
    const caps = [
      { mimeType: "video/VP8", clockRate: 90000 },
      { mimeType: "video/rtx", clockRate: 90000 },
      { mimeType: "video/VP9", clockRate: 90000, sdpFmtpLine: "profile-id=0" },
      { mimeType: "video/VP9", clockRate: 90000, sdpFmtpLine: "profile-id=2" },
      { mimeType: "video/H264", clockRate: 90000, sdpFmtpLine: "profile-level-id=42e01f" },
      { mimeType: "video/red", clockRate: 90000 },
      { mimeType: "video/ulpfec", clockRate: 90000 }
    ];
    expect(callCodecs("video", caps).map((c) => `${c.mimeType} ${c.sdpFmtpLine ?? ""}`.trim())).toEqual(["video/VP9 profile-id=0", "video/rtx"]);
    expect(callCodecs("audio", [{ mimeType: "audio/opus", clockRate: 48000, channels: 2 }, { mimeType: "audio/red", clockRate: 48000 }, { mimeType: "audio/PCMU", clockRate: 8000 }]).map((c) => c.mimeType)).toEqual(["audio/opus"]);
  });
});

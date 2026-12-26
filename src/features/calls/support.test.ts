import { describe, expect, test } from "bun:test";
import { callSupport } from "./support";

class Sender {
  transform = null;
}

describe("call support", () => {
  test("no WebRTC, no encoded transform, both", () => {
    expect(callSupport({})).toBe("noWebrtc");
    expect(callSupport({ RTCPeerConnection: class {}, RTCRtpSender: class {} })).toBe("noTransform");
    expect(callSupport({ RTCPeerConnection: class {}, RTCRtpSender: Sender, RTCRtpScriptTransform: class {} })).toBe("noTransform");
    Object.defineProperty(Sender.prototype, "transform", { value: null });
    expect(callSupport({ RTCPeerConnection: class {}, RTCRtpSender: Sender, RTCRtpScriptTransform: class {} })).toBe("ok");
  });
});

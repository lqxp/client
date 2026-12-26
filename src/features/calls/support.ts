/**
 * Whether this browser can take part in an end-to-end encrypted call:
 * WebRTC at all (Tor Browser turns it off) and the standard encoded
 * transform that lets the worker encrypt each frame (Chrome 141, Firefox
 * 117, Safari 15.4). Without it the call is refused: media would reach
 * the relay protected only hop by hop.
 */

export type CallSupport = "ok" | "noWebrtc" | "noTransform";

export function callSupport(scope: object = globalThis): CallSupport {
  const pc: unknown = Reflect.get(scope, "RTCPeerConnection");
  if (typeof pc !== "function") return "noWebrtc";
  const transform: unknown = Reflect.get(scope, "RTCRtpScriptTransform");
  const sender: unknown = Reflect.get(scope, "RTCRtpSender");
  const senderProto: unknown = typeof sender === "function" ? Reflect.get(sender, "prototype") : undefined;
  if (typeof transform !== "function" || typeof senderProto !== "object" || senderProto === null || !("transform" in senderProto)) return "noTransform";
  return "ok";
}

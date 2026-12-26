/**
 * A QR code read from the camera (when the browser grants it) or from a
 * picture chosen by the user. Frames never leave the page. The camera stops
 * once a code is read, on stop(), and when the component goes.
 */
import { onBeforeUnmount, ref } from "vue";
import { decodeQr } from "@/ui/qr";

export function useQrCamera(scanned: (text: string) => void) {
  const video = ref<HTMLVideoElement | null>(null);
  const scanning = ref(false);
  const problem = ref<"" | "camera" | "noCode">("");
  let stream: MediaStream | null = null;
  let ask = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function pixelsOf(source: CanvasImageSource, width: number, height: number): ImageData | null {
    if (!width || !height) return null;
    const scale = Math.min(1, 1024 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  }

  function found(text: string): void {
    stop();
    scanned(text);
  }

  function tick(): void {
    const element = video.value;
    if (!scanning.value || !element) return;
    const image = pixelsOf(element, element.videoWidth, element.videoHeight);
    const text = image ? decodeQr(image.data, image.width, image.height) : null;
    if (text) found(text);
    else timer = setTimeout(tick, 200);
  }

  async function startCamera(): Promise<void> {
    problem.value = "";
    const asked = ++ask;
    let granted: MediaStream;
    try {
      granted = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    } catch {
      if (asked === ask) problem.value = "camera";
      return;
    }
    // Stopped, or asked again, while the browser was asking.
    if (asked !== ask) {
      for (const track of granted.getTracks()) track.stop();
      return;
    }
    stream = granted;
    scanning.value = true;
    const element = video.value;
    if (!element) return;
    element.srcObject = stream;
    // Rejects when stop() runs before the first frame; tick() then has nothing to read.
    await element.play().catch(() => undefined);
    tick();
  }

  function stop(): void {
    ask++;
    scanning.value = false;
    if (timer) clearTimeout(timer);
    timer = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    if (video.value) video.value.srcObject = null;
  }

  async function onPicture(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    problem.value = "";
    try {
      const bitmap = await createImageBitmap(file);
      const image = pixelsOf(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
      const text = image ? decodeQr(image.data, image.width, image.height) : null;
      if (text) found(text);
      else problem.value = "noCode";
    } catch {
      problem.value = "noCode";
    }
  }

  onBeforeUnmount(stop);

  return { video, scanning, problem, startCamera, stop, onPicture };
}

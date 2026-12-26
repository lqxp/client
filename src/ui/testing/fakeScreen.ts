/** A stand-in for a shared screen (screenshot harness only): a drawn desktop with an editor window, as a live canvas stream. */
export function fakeScreen(): MediaStream {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const g = canvas.getContext("2d");
  let tick = 0;
  const draw = (): void => {
    if (!g) return;
    g.fillStyle = "#1d3b4a";
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = "#f6f3ee";
    g.fillRect(90, 70, 1100, 580);
    g.fillStyle = "#e3ddd2";
    g.fillRect(90, 70, 1100, 44);
    for (const [i, c] of ["#c2543b", "#d8a23a", "#5a8f6a"].entries()) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(120 + i * 28, 92, 8, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#ece6db";
    g.fillRect(90, 114, 240, 536);
    g.fillStyle = "#2a2a2a";
    g.font = "22px sans-serif";
    for (let i = 0; i < 14; i++) {
      g.fillStyle = i % 4 === 0 ? "#1f5a73" : "#3a3a3a";
      g.fillRect(370, 150 + i * 34, 120 + ((i * 97) % 520), 14);
    }
    g.fillStyle = "#c2543b";
    g.fillRect(370, 150 + 6 * 34 - 4, 6, 22);
    g.fillStyle = "#1f5a73";
    for (let i = 0; i < 8; i++) g.fillRect(120, 150 + i * 36, 60 + ((i * 41) % 120), 12);
    g.fillStyle = tick++ % 2 ? "#f6f3ee" : "#fbf9f5";
    g.fillRect(1160, 640, 4, 4);
  };
  draw();
  const stream = canvas.captureStream(5);
  setInterval(draw, 200);
  return stream;
}

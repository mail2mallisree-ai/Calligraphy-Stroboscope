const canvas = document.querySelector("#studio-canvas");
const context = canvas.getContext("2d");
const gameFrame = document.querySelector(".game-frame");
const welcomeScreen = document.querySelector("#welcome-screen");
const studioHud = document.querySelector("#studio-hud");
const startButton = document.querySelector("#start-button");
const backButton = document.querySelector("#back-button");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const gears = [
  { x: 0.3, y: 0.59, radius: 0.105, teeth: 12, speed: 0.2, phase: 0.45, label: "01" },
  { x: 0.57, y: 0.47, radius: 0.12, teeth: 14, speed: -0.15, phase: 2.3, label: "02" },
  { x: 0.83, y: 0.62, radius: 0.09, teeth: 11, speed: 0.24, phase: 4.2, label: "03" }
];
const shutters = [
  { x: 0.16, y: 0.36, radius: 0.075, speed: 0.32, phase: 0.4, label: "A" },
  { x: 0.76, y: 0.31, radius: 0.09, speed: -0.23, phase: 2.1, label: "B" }
];
const platforms = [
  { x: 0.06, y: 0.68, width: 0.2 },
  { x: 0.38, y: 0.55, width: 0.2 },
  { x: 0.7, y: 0.69, width: 0.24 },
  { x: 0.56, y: 0.24, width: 0.2 },
  { x: 0.05, y: 0.86, width: 0.9 }
];

let width = 0;
let height = 0;
let pixelRatio = 1;
let animationFrame = 0;
let lastFrameTime = 0;
let elapsed = 0;

function resizeCanvas() {
  const bounds = gameFrame.getBoundingClientRect();
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  renderScene();
}

function drawGear(cx, cy, radius, teeth, angle, label) {
  const step = (Math.PI * 2) / teeth;
  const innerRadius = radius * 0.79;
  const toothTip = radius;
  const safeAngle = angle + Math.PI * 1.5;
  const localGapAngle = Math.PI * 1.5;
  const safeHalfWidth = 0.28;

  context.save();
  context.translate(cx, cy);
  context.rotate(angle);
  context.beginPath();

  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const centerAngle = tooth * step;
    const distanceFromGap = Math.abs(Math.atan2(
      Math.sin(centerAngle - localGapAngle),
      Math.cos(centerAngle - localGapAngle)
    ));
    if (distanceFromGap < safeHalfWidth * 2) continue;

    const points = [
      [centerAngle, innerRadius],
      [centerAngle + step * 0.14, innerRadius],
      [centerAngle + step * 0.2, toothTip * 0.91],
      [centerAngle + step * 0.26, toothTip],
      [centerAngle + step * 0.65, toothTip],
      [centerAngle + step * 0.71, toothTip * 0.91],
      [centerAngle + step * 0.77, innerRadius],
      [centerAngle + step, innerRadius]
    ];

    for (const [pointAngle, pointRadius] of points) {
      const x = Math.cos(pointAngle) * pointRadius;
      const y = Math.sin(pointAngle) * pointRadius;
      if (pointAngle === 0 && tooth === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }

  context.closePath();
  context.fillStyle = "#a76d4b";
  context.strokeStyle = "#734b37";
  context.lineWidth = Math.max(1, radius * 0.055);
  context.fill();
  context.stroke();

  context.beginPath();
  context.arc(0, 0, radius * 0.65, 0, Math.PI * 2);
  context.fillStyle = "#d9b78a";
  context.fill();
  context.strokeStyle = "rgba(91, 58, 38, 0.58)";
  context.lineWidth = Math.max(1, radius * 0.018);
  context.stroke();

  context.beginPath();
  context.arc(0, 0, radius * 0.49, 0, Math.PI * 2);
  context.strokeStyle = "rgba(91, 58, 38, 0.38)";
  context.lineWidth = Math.max(1, radius * 0.012);
  context.stroke();

  for (let spoke = 0; spoke < 6; spoke += 1) {
    const spokeAngle = (Math.PI * 2 * spoke) / 6;
    context.beginPath();
    context.moveTo(Math.cos(spokeAngle) * radius * 0.17, Math.sin(spokeAngle) * radius * 0.17);
    context.lineTo(Math.cos(spokeAngle) * radius * 0.45, Math.sin(spokeAngle) * radius * 0.45);
    context.stroke();
  }

  context.beginPath();
  context.arc(0, 0, radius * 0.13, 0, Math.PI * 2);
  context.fillStyle = "#684533";
  context.fill();

  context.restore();

  const gapCenter = safeAngle;
  context.beginPath();
  context.arc(cx, cy, radius * 1.13, gapCenter - safeHalfWidth, gapCenter + safeHalfWidth);
  context.strokeStyle = "#788b69";
  context.lineWidth = Math.max(3, radius * 0.12);
  context.lineCap = "round";
  context.stroke();

  context.fillStyle = "#74593e";
  context.font = `600 ${Math.max(8, radius * 0.19)}px Arial`;
  context.textAlign = "center";
  context.fillText(label, cx, cy + radius * 0.07);
}

function drawShutter(cx, cy, radius, angle, label) {
  const opening = Math.PI / 3;
  const vaneCount = 3;
  const vaneSpan = ((Math.PI * 2) - opening) / vaneCount;

  context.save();
  context.translate(cx, cy);

  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = "rgba(102, 75, 53, 0.12)";
  context.fill();
  context.strokeStyle = "rgba(102, 75, 53, 0.62)";
  context.lineWidth = Math.max(1, radius * 0.055);
  context.stroke();

  context.rotate(angle);
  for (let vane = 0; vane < vaneCount; vane += 1) {
    const start = opening / 2 + vane * vaneSpan;
    context.beginPath();
    context.arc(0, 0, radius * 0.9, start, start + vaneSpan);
    context.arc(0, 0, radius * 0.32, start + vaneSpan, start, true);
    context.closePath();
    context.fillStyle = vane % 2 === 0 ? "rgba(139, 88, 59, 0.78)" : "rgba(171, 120, 76, 0.78)";
    context.fill();
    context.strokeStyle = "rgba(91, 58, 38, 0.58)";
    context.lineWidth = Math.max(1, radius * 0.025);
    context.stroke();
  }

  context.beginPath();
  context.arc(0, 0, radius * 0.23, 0, Math.PI * 2);
  context.fillStyle = "#72503a";
  context.fill();
  context.beginPath();
  context.arc(0, 0, radius * 0.1, 0, Math.PI * 2);
  context.fillStyle = "#e9d6ad";
  context.fill();
  context.restore();

  context.beginPath();
  context.arc(cx, cy, radius * 1.13, angle - opening / 2, angle + opening / 2);
  context.strokeStyle = "#788b69";
  context.lineWidth = Math.max(3, radius * 0.13);
  context.lineCap = "round";
  context.stroke();

  context.fillStyle = "#74593e";
  context.font = `600 ${Math.max(8, radius * 0.2)}px Arial`;
  context.textAlign = "center";
  context.fillText(label, cx, cy + radius * 0.07);
}

function drawPlatform(x, y, platformWidth) {
  const platformHeight = Math.max(7, Math.min(width, height) * 0.018);
  context.fillStyle = "rgba(111, 77, 52, 0.12)";
  context.fillRect(x, y + platformHeight, platformWidth, platformHeight * 1.2);
  context.fillStyle = "#9c704e";
  context.fillRect(x, y, platformWidth, platformHeight);
  context.fillStyle = "#d1ad7c";
  context.fillRect(x, y + platformHeight * 0.22, platformWidth, platformHeight * 0.45);
  context.strokeStyle = "rgba(92, 63, 42, 0.58)";
  context.lineWidth = 1;
  context.strokeRect(x, y, platformWidth, platformHeight);

  const plankWidth = Math.max(16, platformWidth * 0.12);
  for (let mark = x + plankWidth; mark < x + platformWidth; mark += plankWidth) {
    context.beginPath();
    context.moveTo(mark, y + platformHeight * 0.24);
    context.lineTo(mark, y + platformHeight * 0.72);
    context.strokeStyle = "rgba(92, 63, 42, 0.27)";
    context.stroke();
  }

  if (platformWidth > width * 0.25) {
    for (const supportX of [x + platformWidth * 0.2, x + platformWidth * 0.8]) {
      context.beginPath();
      context.moveTo(supportX, y + platformHeight);
      context.lineTo(supportX, y + platformHeight * 3);
      context.strokeStyle = "rgba(92, 63, 42, 0.42)";
      context.lineWidth = 2;
      context.stroke();
    }
  }
}

function drawBackdrop() {
  context.save();
  context.strokeStyle = "rgba(111, 78, 49, 0.15)";
  context.lineWidth = 1;
  context.setLineDash([3, 8]);

  for (const x of [width * 0.16, width * 0.5, width * 0.84]) {
    context.beginPath();
    context.moveTo(x, height * 0.09);
    context.lineTo(x, height * 0.83);
    context.stroke();
  }

  context.setLineDash([]);
  for (const [x, y] of [[0.08, 0.12], [0.91, 0.14], [0.42, 0.33], [0.9, 0.47], [0.14, 0.52]]) {
    context.beginPath();
    context.arc(width * x, height * y, 2, 0, Math.PI * 2);
    context.fillStyle = "rgba(122, 85, 52, 0.35)";
    context.fill();
  }
  context.restore();
}

function renderScene() {
  if (!width || !height) return;

  context.clearRect(0, 0, width, height);
  drawBackdrop();

  for (const platform of platforms) {
    drawPlatform(width * platform.x, height * platform.y, width * platform.width);
  }

  const unit = Math.min(width, height);
  for (const gear of gears) {
    const radius = unit * gear.radius;
    drawGear(width * gear.x, height * gear.y, radius, gear.teeth, elapsed * gear.speed + gear.phase, gear.label);
  }

  for (const shutter of shutters) {
    const radius = unit * shutter.radius;
    drawShutter(width * shutter.x, height * shutter.y, radius, elapsed * shutter.speed + shutter.phase, shutter.label);
  }
}

function animate(timestamp) {
  if (lastFrameTime) {
    const delta = Math.min((timestamp - lastFrameTime) / 1000, 0.05);
    elapsed += reducedMotion.matches ? 0 : delta;
  }
  lastFrameTime = timestamp;
  renderScene();
  animationFrame = window.requestAnimationFrame(animate);
}

function enterStudio() {
  welcomeScreen.hidden = true;
  studioHud.hidden = false;
  backButton.focus();
}

function returnToIntroduction() {
  studioHud.hidden = true;
  welcomeScreen.hidden = false;
  startButton.focus();
}

startButton.addEventListener("click", enterStudio);
backButton.addEventListener("click", returnToIntroduction);
window.addEventListener("resize", resizeCanvas);
reducedMotion.addEventListener("change", renderScene);

if ("ResizeObserver" in window) {
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(gameFrame);
} else {
  window.addEventListener("resize", resizeCanvas);
}

resizeCanvas();
animationFrame = window.requestAnimationFrame(animate);

const canvas = document.querySelector("#studio-canvas");
const context = canvas.getContext("2d");
const welcomeScreen = document.querySelector("#welcome-screen");
const practiceScreen = document.querySelector("#practice-screen");
const startButton = document.querySelector("#start-button");
const clearButton = document.querySelector("#clear-button");
const backButton = document.querySelector("#back-button");
const gameFrame = document.querySelector(".game-frame");

let drawing = false;
let previousPoint = null;
let resizeObserver;

function resizeCanvas() {
  const bounds = gameFrame.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.lineCap = "round";
  context.lineJoin = "round";

  if (!practiceScreen.hidden) {
    drawDecorativeInk(bounds.width, bounds.height);
  }
}

function drawDecorativeInk(width, height) {
  context.clearRect(0, 0, width, height);
  context.save();
  context.globalAlpha = 0.2;
  context.strokeStyle = "#573626";
  context.lineCap = "round";
  context.lineJoin = "round";

  context.beginPath();
  context.lineWidth = Math.max(2, width * 0.003);
  context.moveTo(width * 0.14, height * 0.74);
  context.bezierCurveTo(width * 0.22, height * 0.78, width * 0.22, height * 0.21, width * 0.31, height * 0.27);
  context.bezierCurveTo(width * 0.4, height * 0.33, width * 0.28, height * 0.74, width * 0.38, height * 0.7);
  context.stroke();

  context.beginPath();
  context.lineWidth = Math.max(1.5, width * 0.002);
  context.moveTo(width * 0.69, height * 0.29);
  context.bezierCurveTo(width * 0.78, height * 0.18, width * 0.83, height * 0.27, width * 0.72, height * 0.42);
  context.bezierCurveTo(width * 0.65, height * 0.52, width * 0.81, height * 0.5, width * 0.86, height * 0.43);
  context.stroke();
  context.restore();
}

function pointFromEvent(event) {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function startDrawing(event) {
  if (welcomeScreen.hidden === false) return;

  drawing = true;
  previousPoint = pointFromEvent(event);
  canvas.setPointerCapture(event.pointerId);
  context.beginPath();
  context.moveTo(previousPoint.x, previousPoint.y);
  context.strokeStyle = "#39281f";
  context.lineWidth = Math.max(1.5, Math.min(5, event.pressure * 5 || 2.6));
}

function continueDrawing(event) {
  if (!drawing) return;

  const point = pointFromEvent(event);
  const midpoint = {
    x: (previousPoint.x + point.x) / 2,
    y: (previousPoint.y + point.y) / 2
  };
  context.quadraticCurveTo(previousPoint.x, previousPoint.y, midpoint.x, midpoint.y);
  context.lineWidth = Math.max(1.5, Math.min(5, event.pressure * 5 || 2.6));
  context.stroke();
  previousPoint = point;
}

function stopDrawing(event) {
  if (!drawing) return;

  drawing = false;
  previousPoint = null;
  context.closePath();

  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
}

function beginPractice() {
  welcomeScreen.hidden = true;
  practiceScreen.hidden = false;
  resizeCanvas();
}

function returnToIntroduction() {
  practiceScreen.hidden = true;
  welcomeScreen.hidden = false;
  drawDecorativeInk(gameFrame.clientWidth, gameFrame.clientHeight);
}

function clearPaper() {
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
}

startButton.addEventListener("click", beginPractice);
backButton.addEventListener("click", returnToIntroduction);
clearButton.addEventListener("click", clearPaper);
canvas.addEventListener("pointerdown", startDrawing);
canvas.addEventListener("pointermove", continueDrawing);
canvas.addEventListener("pointerup", stopDrawing);
canvas.addEventListener("pointercancel", stopDrawing);

if ("ResizeObserver" in window) {
  resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(gameFrame);
} else {
  window.addEventListener("resize", resizeCanvas);
}

resizeCanvas();

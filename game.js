const canvas = document.querySelector("#studio-canvas");
const context = canvas.getContext("2d");
const gameFrame = document.querySelector(".game-frame");
const welcomeScreen = document.querySelector("#welcome-screen");
const studioHud = document.querySelector("#studio-hud");
const startButton = document.querySelector("#start-button");
const backButton = document.querySelector("#back-button");
const aimButton = document.querySelector("#aim-button");
const flashButton = document.querySelector("#flash-button");
const strobeStatus = document.querySelector("#strobe-status");
const frictionToggle = document.querySelector("#friction-toggle");
const frictionModeLabel = document.querySelector("#friction-mode");
const tutorialStepLabel = document.querySelector("#tutorial-step");
const tutorialInstruction = document.querySelector("#tutorial-instruction");
const levelComplete = document.querySelector("#level-complete");
const replayLevelButton = document.querySelector("#replay-level");
const startLevelTwoButton = document.querySelector("#start-level-2");
const levelIndexLabel = document.querySelector("#level-index");
const levelTitle = document.querySelector("#level-title");
const hazardLegend = document.querySelector("#hazard-legend");
const controlHint = document.querySelector("#control-hint");
const completeTitle = document.querySelector("#complete-title");
const completeEyebrow = document.querySelector("#complete-eyebrow");
const completeMessage = document.querySelector("#complete-message");
const gearStatusBadge = document.querySelector("#gear-status");
const nextLevelButton = document.querySelector("#next-level");
const replayLabel = document.querySelector("#replay-label");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const levelDefinitions = {
  1: {
    title: "The training room",
    spawnX: 0.09,
    gears: [
      { x: 0.3, y: 0.59, radius: 0.105, teeth: 12, speed: 1.45, phase: 0.45, label: "01", shutterIndex: 0 },
      { x: 0.57, y: 0.47, radius: 0.12, teeth: 14, speed: -1.8, phase: 2.3, label: "02", shutterIndex: 1 }
    ],
    shutters: [
      { x: 0.43, y: 0.3, radius: 0.075, speed: 0.55, phase: 0.4, label: "A" },
      { x: 0.76, y: 0.31, radius: 0.09, speed: -0.7, phase: 2.1, label: "B" }
    ],
    platforms: [
      { x: 0.06, y: 0.68, width: 0.2 },
      { x: 0.38, y: 0.55, width: 0.2 },
      { x: 0.7, y: 0.69, width: 0.24 },
      { x: 0.56, y: 0.34, width: 0.2 },
      { x: 0.02, y: 0.86, width: 0.96 }
    ],
    spills: []
  },
  2: {
    title: "The split-lane room",
    spawnX: 0.08,
    gears: [
      { x: 0.27, y: 0.49, radius: 0.095, teeth: 12, speed: 2, phase: 0.5, label: "01", shutterIndex: 0, requiredFriction: "high", timingTolerance: 0.16 },
      { x: 0.73, y: 0.49, radius: 0.095, teeth: 12, speed: -0.9, phase: 2.2, label: "02", shutterIndex: 1, requiredFriction: "zero", timingTolerance: 0.16 }
    ],
    shutters: [
      { x: 0.12, y: 0.24, radius: 0.075, speed: 0.8, phase: 0.4, label: "A" },
      { x: 0.88, y: 0.24, radius: 0.075, speed: -0.9, phase: 2.1, label: "B" }
    ],
    platforms: [
      { x: 0.04, y: 0.65, width: 0.38 },
      { x: 0.58, y: 0.65, width: 0.38 },
      { x: 0.02, y: 0.87, width: 0.43 },
      { x: 0.55, y: 0.87, width: 0.43 }
    ],
    spills: [
      { xStart: 0.12, xEnd: 0.38, y: 0.65, width: 0.1, period: 5.2, activeFraction: 0.58, phase: 0.4 },
      { xStart: 0.62, xEnd: 0.88, y: 0.65, width: 0.1, period: 5.2, activeFraction: 0.58, phase: 3.0 }
    ]
  }
};

let gears = [];
let shutters = [];
let platforms = [];
let inkSpills = [];

let width = 0;
let height = 0;
let pixelRatio = 1;
let lastFrameTime = 0;
let elapsed = 0;
let gameTime = 0;
let machineElapsed = 0;
let hazardMessageUntil = 0;
let hazardSplash = null;
let frictionMode = "high";
let activeLevel = 1;
let tutorialPhase = "align-first";
let levelTwoPhase = "freeze-gears";
const boardedGears = new Set();
const heldKeys = new Set();
const pointerControl = { active: false, x: 0 };
const strobe = {
  aiming: false,
  gearIndex: 0,
  shutterAngle: 0,
  lastAlignment: "",
  feedback: null,
  flashStartedAt: -Infinity
};
const player = {
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  velocityX: 0,
  velocityY: 0,
  grounded: false,
  platformIndex: -1,
  facing: 1,
  initialized: false
};

function resizeCanvas() {
  const bounds = gameFrame.getBoundingClientRect();
  const previousWidth = width;
  const previousHeight = height;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  if (player.initialized) {
    const horizontalRatio = previousWidth ? player.x / previousWidth : 0.09;
    player.width = Math.max(20, Math.min(32, Math.min(width, height) * 0.044));
    player.height = Math.max(30, Math.min(48, Math.min(width, height) * 0.076));
    player.x = Math.min(width - player.width, horizontalRatio * width);

    if (player.grounded && player.platformIndex >= 0) {
      const platform = getCollisionPlatforms().find((item) => item.index === player.platformIndex);
      if (!platform) {
        resetPlayer();
        renderScene();
        return;
      }
      player.y = platform.y - player.height;
    } else if (previousHeight) {
      player.y = (player.y / previousHeight) * height;
    }
  }

  renderScene();
}

function getPlatformBounds() {
  const platformHeight = Math.max(7, Math.min(width, height) * 0.018);
  return platforms.map((platform, index) => ({
    x: width * platform.x,
    y: height * platform.y,
    width: width * platform.width,
    height: platformHeight,
    index
  }));
}

function getActiveGearIndex() {
  if (activeLevel === 2) {
    if (gears[strobe.gearIndex] && !gears[strobe.gearIndex].frozen) {
      return strobe.gearIndex;
    }
    const nextGear = gears.findIndex((gear) => !gear.frozen);
    return nextGear === -1 ? gears.length - 1 : nextGear;
  }
  return tutorialPhase === "align-first" || tutorialPhase === "board-first" ? 0 : 1;
}

function getGearBoardingSurface(index) {
  const gear = gears[index];
  if (!gear || !gear.frozen) return null;

  const center = getGearCenter(gear);
  const radius = Math.min(width, height) * gear.radius;
  const gapAngle = getGearAngle(gear) + Math.PI * 1.5;
  const radialDistance = radius * 0.82;
  const surfaceWidth = Math.max(player.width * 1.5, radius * 0.72);
  const surfaceX = center.x + Math.cos(gapAngle) * radialDistance - surfaceWidth / 2;
  const surfaceY = center.y + Math.sin(gapAngle) * radialDistance;
  const platformHeight = Math.max(7, Math.min(width, height) * 0.018);

  return {
    x: Math.max(0, Math.min(width - surfaceWidth, surfaceX)),
    y: surfaceY,
    width: surfaceWidth,
    height: platformHeight,
    index: platforms.length + index,
    gearIndex: index
  };
}

function getCollisionPlatforms() {
  const collisionPlatforms = getPlatformBounds();
  for (let index = 0; index < gears.length; index += 1) {
    const gearIsAvailable = activeLevel === 2
      ? gears[index].frozen
      : index <= getActiveGearIndex();
    if (gearIsAvailable) {
      const surface = getGearBoardingSurface(index);
      if (surface) collisionPlatforms.push(surface);
    }
  }
  return collisionPlatforms;
}

function loadLevel(level) {
  const definition = levelDefinitions[level];
  if (!definition) throw new RangeError(`Unknown level: ${level}`);

  activeLevel = level;
  gears = definition.gears.map((gear) => ({ ...gear }));
  shutters = definition.shutters.map((shutter) => ({ ...shutter }));
  platforms = definition.platforms.map((platform) => ({ ...platform }));
  inkSpills = definition.spills.map((spill) => ({ ...spill }));

  levelIndexLabel.textContent = level === 1 ? "LEVEL 1 · NO SPILL HAZARDS" : "LEVEL 2 · DUAL TARGETS";
  levelTitle.textContent = definition.title;
  hazardLegend.hidden = level !== 2;
  controlHint.textContent = level === 1
    ? "ARROWS move / fine-tune aim · A D move · SPACE jump / flash · E friction · F aim · R restart · 1–2 select gear"
    : "ARROWS move / fine-tune aim · A D move · SPACE jump / flash · E switch friction · F aim · R restart · 1–2 select gear";
  updateGearStatusBadge();
}

function resetPlayer() {
  const unit = Math.min(width, height);
  player.width = Math.max(20, Math.min(32, unit * 0.044));
  player.height = Math.max(30, Math.min(48, unit * 0.076));
  player.x = width * levelDefinitions[activeLevel].spawnX;
  const floor = getPlatformBounds()
    .filter((platform) => player.x + player.width > platform.x && player.x < platform.x + platform.width)
    .sort((first, second) => second.y - first.y)[0] || getPlatformBounds()[platforms.length - 1];
  player.y = floor.y - player.height;
  player.velocityX = 0;
  player.velocityY = 0;
  player.grounded = true;
  player.platformIndex = floor.index;
  player.facing = 1;
  player.initialized = true;
}

function resetTutorial() {
  for (const gear of gears) {
    gear.frozen = false;
    delete gear.freezeUntil;
    delete gear.frozenAngle;
  }

  tutorialPhase = "align-first";
  levelTwoPhase = "freeze-gears";
  machineElapsed = 0;
  gameTime = 0;
  hazardMessageUntil = 0;
  hazardSplash = null;
  strobe.aiming = false;
  strobe.gearIndex = 0;
  strobe.feedback = null;
  strobe.lastAlignment = "";
  strobe.flashStartedAt = -Infinity;
  heldKeys.clear();
  pointerControl.active = false;
  boardedGears.clear();
  levelComplete.hidden = true;
  frictionMode = "high";
  frictionModeLabel.textContent = "HIGH FRICTION";
  frictionToggle.setAttribute("aria-pressed", "false");
  frictionToggle.setAttribute("aria-label", "Room friction: High. Press E to switch.");
  aimButton.setAttribute("aria-pressed", "false");
  aimButton.disabled = false;
  flashButton.disabled = true;
  selectAimTarget(0);
  resetPlayer();
  updateTutorialPanel();
  setStrobeStatus(
    activeLevel === 1 ? "Aim the shutter at Gear 01." : "Use High friction to line up Gear 01.",
    "aim"
  );
}

function updateTutorialPanel() {
  if (activeLevel === 2) {
    const frozenCount = gears.filter((gear) => gear.frozen).length;
    const boardedCount = boardedGears.size;
    let instruction;
    let step;

    if (levelTwoPhase === "complete") {
      step = "LEVEL 2 COMPLETE";
      instruction = "Both gears are frozen and both lanes are safely boarded.";
    } else if (frozenCount < gears.length) {
      const activeGear = gears[getActiveGearIndex()];
      step = `FREEZE ${frozenCount + 1} OF 2`;
      instruction = activeGear.requiredFriction === "high"
        ? `Split lanes are live. Switch to HIGH friction, align shutter ${shutters[activeGear.shutterIndex].label}, then freeze Gear ${activeGear.label} at its green gap.`
        : `Switch to ZERO friction for Gear ${activeGear.label}. Aim shutter ${shutters[activeGear.shutterIndex].label} and wait for its tight green-gap timing.`;
      if (frozenCount > 0) {
        instruction += " Watch the moving ink spill before you cross lanes.";
      }
    } else {
      step = `BOARD ${boardedCount} OF 2`;
      instruction = "Both gears are frozen. Cross the split lanes, avoid active ink spills, and land on each green boarding gap.";
    }

    tutorialStepLabel.textContent = step;
    tutorialInstruction.textContent = instruction;
    return;
  }

  const steps = {
    "align-first": {
      label: "STEP 1 OF 4",
      instruction: "Only Gear 01 is moving. Press F, point its shutter at the gear, then flash when the green gap faces the shutter."
    },
    "board-first": {
      label: "STEP 2 OF 4",
      instruction: "Gear 01 is safely frozen. Jump from the timber and land on its green boarding gap."
    },
    "align-second": {
      label: "STEP 3 OF 4",
      instruction: "Good landing. Gear 02 is now awake. Aim shutter B and flash when its green gap points back."
    },
    "board-second": {
      label: "STEP 4 OF 4",
      instruction: "Gear 02 is frozen. Jump onto its green boarding gap to complete the lesson."
    },
    complete: {
      label: "LEVEL COMPLETE",
      instruction: "Both gears are frozen at safe boarding gaps."
    }
  };
  const step = steps[tutorialPhase];
  tutorialStepLabel.textContent = step.label;
  tutorialInstruction.textContent = step.instruction;
}

function setTutorialPhase(phase) {
  tutorialPhase = phase;
  if (phase === "align-second") {
    gears[1].phase = 2.3 - machineElapsed * gears[1].speed;
  }
  updateTutorialPanel();

  const canAim = phase === "align-first" || phase === "align-second";
  aimButton.disabled = !canAim;

  if (!canAim && strobe.aiming) {
    setAimMode(false);
  }

  if (canAim) {
    selectAimTarget(getActiveGearIndex());
    setStrobeStatus(
      phase === "align-first" ? "Aim the shutter at Gear 01." : "Aim shutter B at Gear 02.",
      "aim"
    );
  } else if (phase === "board-first") {
    setStrobeStatus("Gear 01 is frozen. Jump onto the green boarding gap.", "success");
  } else if (phase === "board-second") {
    setStrobeStatus("Gear 02 is frozen. Land on its green gap to finish Level 1.", "success");
  } else if (phase === "complete") {
    levelComplete.hidden = false;
    replayLevelButton.focus();
  }
}

function completeCurrentLevel() {
  if (activeLevel === 1) {
    setTutorialPhase("complete");
    completeEyebrow.innerHTML = '<span class="eyebrow-rule" aria-hidden="true"></span> Lesson complete';
    completeTitle.innerHTML = "A steady hand.<br><em>A safe passage.</em>";
    completeMessage.textContent = "You aligned both shutters and boarded each frozen gear. Level 1 is complete.";
  } else {
    levelTwoPhase = "complete";
    updateTutorialPanel();
    aimButton.disabled = true;
    setStrobeStatus("Both split lanes are clear. Level 2 complete!", "success");
    completeEyebrow.innerHTML = '<span class="eyebrow-rule" aria-hidden="true"></span> Challenge complete';
    completeTitle.innerHTML = "Two lanes.<br><em>One steady rhythm.</em>";
    completeMessage.textContent = "You switched friction, timed both shutters, avoided the cycling spills, and boarded both safe gaps. Level 2 is complete.";
  }
  levelComplete.hidden = false;
  if (activeLevel === 1) {
    nextLevelButton.hidden = false;
    replayLabel.textContent = "Play again";
    nextLevelButton.focus();
  } else {
    nextLevelButton.hidden = true;
    replayLabel.textContent = "Play again";
    replayLevelButton.focus();
  }
}

function updateGearStatusBadge() {
  if (!gearStatusBadge) return;
  const frozenCount = gears.filter((gear) => gear.frozen).length;
  const totalCount = gears.length;
  gearStatusBadge.textContent = `GEARS ${frozenCount}/${totalCount} FROZEN`;
  gearStatusBadge.classList.toggle("all-frozen", totalCount > 0 && frozenCount === totalCount);
}

function jumpPlayer() {
  if (!player.grounded) return;

  player.velocityY = -Math.min(width, height) * 1.12;
  player.grounded = false;
  player.platformIndex = -1;
}

function toggleFrictionMode() {
  frictionMode = frictionMode === "high" ? "zero" : "high";
  const isZeroFriction = frictionMode === "zero";
  frictionModeLabel.textContent = isZeroFriction ? "ZERO FRICTION" : "HIGH FRICTION";
  frictionToggle.setAttribute("aria-pressed", String(isZeroFriction));
  frictionToggle.setAttribute(
    "aria-label",
    `Room friction: ${isZeroFriction ? "Zero" : "High"}. Press E to switch.`
  );
}

function getMachineSpeed() {
  return frictionMode === "high" ? 0.48 : 1.55;
}

function selectAimTarget(index) {
  if (activeLevel === 2) {
    if (!gears[index] || gears[index].frozen) {
      index = gears.findIndex((gear) => !gear.frozen);
    }
    if (index < 0) return;
  } else {
    index = Math.max(0, Math.min(getActiveGearIndex(), index));
  }
  strobe.gearIndex = index;
  const gearCenter = getGearCenter(gears[index]);
  const shutterCenter = getShutterCenter(shutters[gears[index].shutterIndex]);
  strobe.shutterAngle = Math.atan2(
    gearCenter.y - shutterCenter.y,
    gearCenter.x - shutterCenter.x
  );
  strobe.lastAlignment = "";
}

function getGearAngle(gear) {
  return gear.frozen ? gear.frozenAngle : machineElapsed * gear.speed + gear.phase;
}

function getGearCenter(gear) {
  return { x: width * gear.x, y: height * gear.y };
}

function getShutterCenter(shutter) {
  return { x: width * shutter.x, y: height * shutter.y };
}

function angleDistance(first, second) {
  return Math.abs(Math.atan2(Math.sin(first - second), Math.cos(first - second)));
}

function getStrobeAlignment() {
  const gear = gears[strobe.gearIndex];
  const shutter = shutters[gear.shutterIndex];
  const gearCenter = getGearCenter(gear);
  const shutterCenter = getShutterCenter(shutter);
  const aimAngle = Math.atan2(gearCenter.y - shutterCenter.y, gearCenter.x - shutterCenter.x);
  const gapAngle = getGearAngle(gear) + Math.PI * 1.5;
  const gapToShutterAngle = Math.atan2(
    shutterCenter.y - gearCenter.y,
    shutterCenter.x - gearCenter.x
  );

  return {
    aimAligned: angleDistance(strobe.shutterAngle, aimAngle) < 0.2,
    gapAligned: angleDistance(gapAngle, gapToShutterAngle) < (gear.timingTolerance || 0.22),
    frictionAligned: !gear.requiredFriction || gear.requiredFriction === frictionMode
  };
}

function setStrobeStatus(message, state) {
  strobeStatus.textContent = message;
  strobeStatus.dataset.state = state;
}

function setAimMode(enabled) {
  const canAim = activeLevel === 1
    ? tutorialPhase === "align-first" || tutorialPhase === "align-second"
    : levelTwoPhase === "freeze-gears" && gears.some((gear) => !gear.frozen);
  if (enabled && !canAim) return;

  strobe.aiming = enabled;
  strobe.lastAlignment = "";
  pointerControl.active = false;
  aimButton.setAttribute("aria-pressed", String(enabled));
  aimButton.disabled = !canAim;
  flashButton.disabled = !enabled || !canAim;

  if (enabled) {
    selectAimTarget(getActiveGearIndex());
    strobe.shutterAngle += Math.PI / 4;
    setStrobeStatus(
      tutorialPhase === "align-first"
        ? `Aim shutter ${shutters[gears[getActiveGearIndex()].shutterIndex].label} at Gear ${gears[getActiveGearIndex()].label}, then wait for its green gap.`
        : activeLevel === 2
          ? `Aim shutter ${shutters[getActiveGearIndex()].shutterIndex === 0 ? "A" : "B"} at Gear ${gears[getActiveGearIndex()].label}.`
          : "Aim shutter B at Gear 02, then wait for its green gap.",
      "aim"
    );
  } else {
    setStrobeStatus("Aim the shutter at the moving gear.", "aim");
  }
}

function aimAtPointer(point) {
  let targetIndex = getActiveGearIndex();
  if (activeLevel === 2) {
    let nearestDistance = Infinity;
    gears.forEach((gear, index) => {
      if (gear.frozen) return;
      const center = getGearCenter(gear);
      const distance = Math.hypot(center.x - point.x, center.y - point.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        targetIndex = index;
      }
    });
    selectAimTarget(targetIndex);
  }
  const gear = gears[targetIndex];
  strobe.gearIndex = targetIndex;
  const shutterCenter = getShutterCenter(shutters[gear.shutterIndex]);
  strobe.shutterAngle = Math.atan2(point.y - shutterCenter.y, point.x - shutterCenter.x);
}

function fireStrobe() {
  const canFlash = activeLevel === 1
    ? tutorialPhase === "align-first" || tutorialPhase === "align-second"
    : levelTwoPhase === "freeze-gears" && gears.some((gear) => !gear.frozen);
  if (!strobe.aiming || !canFlash) return;

  const activeGearIndex = getActiveGearIndex();
  strobe.gearIndex = activeGearIndex;
  const gear = gears[activeGearIndex];
  const alignment = getStrobeAlignment();
  const successful = alignment.aimAligned && alignment.gapAligned && alignment.frictionAligned;
  const now = performance.now();
  strobe.flashStartedAt = now;
  strobe.lastAlignment = "";

  if (successful) {
    const frozenAngle = getGearAngle(gear);
    gear.frozenAngle = frozenAngle;
    gear.frozen = true;
    gear.freezeUntil = Infinity;
    updateGearStatusBadge();
    strobe.feedback = {
      type: "success",
      text: `GEAR ${gear.label} FROZEN`,
      gearIndex: activeGearIndex,
      startedAt: now
    };
    setAimMode(false);
    if (activeLevel === 1) {
      setTutorialPhase(tutorialPhase === "align-first" ? "board-first" : "board-second");
    } else {
      if (gears.every((target) => target.frozen)) {
        levelTwoPhase = "board-gears";
        setStrobeStatus("Both gears frozen. Board each green gap and avoid the cycling ink spills.", "success");
      } else {
        const nextGear = gears[getActiveGearIndex()];
        setStrobeStatus(
          `Gear ${gear.label} frozen. Switch to ${nextGear.requiredFriction === "high" ? "High" : "Zero"} friction for Gear ${nextGear.label}.`,
          "success"
        );
      }
      updateTutorialPanel();
    }
    return;
  }

  const message = !alignment.aimAligned
    ? "Missed — point the shutter aperture at the gear."
    : !alignment.frictionAligned
      ? `Wrong friction mode — switch to ${gear.requiredFriction === "high" ? "High" : "Zero"} friction and try again.`
      : "Too early or late — wait for the green gap to line up.";
  strobe.feedback = {
    type: "miss",
    text: !alignment.aimAligned ? "AIM MISSED" : !alignment.frictionAligned ? "FRICTION MISMATCH" : "TIMING MISSED",
    gearIndex: activeGearIndex,
    startedAt: now
  };
  setStrobeStatus(message, "miss");
}

function updateStrobeStatus() {
  if (!strobe.aiming) return;
  if (gameTime < hazardMessageUntil) return;
  if (
    activeLevel === 1 &&
    (tutorialPhase === "board-first" || tutorialPhase === "board-second" || tutorialPhase === "complete")
  ) return;
  if (activeLevel === 2 && levelTwoPhase !== "freeze-gears") return;
  if (strobe.feedback && performance.now() - strobe.feedback.startedAt < 1800) return;

  const alignment = getStrobeAlignment();
  const gear = gears[strobe.gearIndex];
  const state = gear.frozen
    ? "frozen"
    : !alignment.aimAligned ? "aim"
      : !alignment.frictionAligned ? "friction"
        : alignment.gapAligned ? "ready" : "wait";
  if (state === strobe.lastAlignment) return;
  strobe.lastAlignment = state;

  if (state === "frozen") {
    setStrobeStatus(`Gear ${gear.label} is held still. Aim at another gear or wait for it to turn again.`, "success");
  } else if (state === "ready") {
    setStrobeStatus(`Aligned with gear ${gear.label} — flash now!`, "ready");
  } else if (state === "wait") {
    setStrobeStatus(`Shutter aligned with gear ${gear.label} — wait for its green gap.`, "wait");
  } else if (state === "friction") {
    setStrobeStatus(`Switch to ${gear.requiredFriction === "high" ? "High" : "Zero"} friction before flashing.`, "miss");
  } else {
    setStrobeStatus(`Aim shutter ${gears[strobe.gearIndex].shutterIndex === 0 ? "A" : "B"} at gear ${gear.label}.`, "aim");
  }
}

function updateGearFreezes() {
  for (const gear of gears) {
    if (gear.frozen && gameTime >= gear.freezeUntil) {
      gear.phase = gear.frozenAngle - machineElapsed * gear.speed;
      gear.frozen = false;
    }
  }
}

function updatePlayer(delta) {
  if (!player.initialized || tutorialPhase === "complete" || levelTwoPhase === "complete") return;

  const aimDirection = Number(heldKeys.has("arrowright")) - Number(heldKeys.has("arrowleft"));
  if (strobe.aiming && aimDirection) {
    strobe.shutterAngle += aimDirection * delta * 1.8;
  }

  const leftPressed = heldKeys.has("a") || (!strobe.aiming && heldKeys.has("arrowleft"));
  const rightPressed = heldKeys.has("d") || (!strobe.aiming && heldKeys.has("arrowright"));
  let direction = Number(rightPressed) - Number(leftPressed);

  if (direction === 0 && pointerControl.active && !strobe.aiming) {
    const target = pointerControl.x - (player.x + player.width / 2);
    if (Math.abs(target) > player.width * 0.35) {
      direction = Math.sign(target);
    }
  }

  const unit = Math.min(width, height);
  const friction = frictionMode === "high"
    ? { acceleration: 7.5, drag: 10 }
    : { acceleration: 2.4, drag: 0.42 };
  const maxSpeed = unit * 0.68;

  if (direction) {
    player.velocityX += direction * unit * friction.acceleration * delta;
    player.velocityX = Math.max(-maxSpeed, Math.min(maxSpeed, player.velocityX));
    player.facing = direction;
  } else {
    player.velocityX *= Math.exp(-friction.drag * delta);
    if (Math.abs(player.velocityX) < unit * 0.01) player.velocityX = 0;
  }

  const nextX = player.x + player.velocityX * delta;
  player.x = Math.max(0, Math.min(width - player.width, nextX));
  if (player.x === 0 || player.x === width - player.width) {
    player.velocityX = 0;
  }

  const previousBottom = player.y + player.height;
  player.velocityY += unit * 2.2 * delta;
  player.y += player.velocityY * delta;
  player.grounded = false;
  player.platformIndex = -1;

  if (player.velocityY >= 0) {
    const nextBottom = player.y + player.height;
    const landing = getCollisionPlatforms()
      .sort((a, b) => a.y - b.y)
      .find((platform) =>
        previousBottom <= platform.y + 1 &&
        nextBottom >= platform.y &&
        player.x + player.width > platform.x &&
        player.x < platform.x + platform.width
      );

    if (landing) {
      player.y = landing.y - player.height;
      player.velocityY = 0;
      player.grounded = true;
      player.platformIndex = landing.index;

      if (typeof landing.gearIndex === "number") {
        if (activeLevel === 1 && landing.gearIndex === 0 && tutorialPhase === "board-first") {
          setTutorialPhase("align-second");
        } else if (activeLevel === 1 && landing.gearIndex === 1 && tutorialPhase === "board-second") {
          completeCurrentLevel();
        } else if (activeLevel === 2) {
          boardedGears.add(landing.gearIndex);
          updateTutorialPanel();
          setStrobeStatus(
            `Gear ${gears[landing.gearIndex].label} boarded. ${boardedGears.size} of ${gears.length} safe gaps reached.`,
            "success"
          );
          if (gears.every((gear) => gear.frozen) && boardedGears.size === gears.length) {
            completeCurrentLevel();
          }
        }
      }
    }
  }

  if (checkInkSpillCollision()) return;

  if (player.y > height + player.height) {
    resetPlayer();
  }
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

function getInkSpillState(spill) {
  const activeDuration = spill.period * spill.activeFraction;
  const warningDuration = Math.min(spill.period - activeDuration, spill.warningDuration || 1.15);
  const cycleTime = (gameTime + spill.phase) % spill.period;
  const active = cycleTime < activeDuration;
  const timeUntilActive = active ? 0 : spill.period - cycleTime;
  const warning = !active && timeUntilActive <= warningDuration;
  const phase = active ? "active" : warning ? "warning" : "idle";
  const progress = active ? cycleTime / activeDuration : 0;
  const warningProgress = warning ? 1 - timeUntilActive / warningDuration : 0;
  const sweep = (1 - Math.cos(progress * Math.PI * 2)) / 2;

  return {
    phase,
    active,
    warning,
    progress,
    warningProgress,
    timeUntilActive,
    x: width * (spill.xStart + (spill.xEnd - spill.xStart) * sweep),
    y: height * spill.y,
    width: width * spill.width,
    height: Math.max(12, Math.min(width, height) * 0.035),
    trackLeft: width * (spill.xStart - spill.width * 0.5),
    trackRight: width * (spill.xEnd + spill.width * 0.5)
  };
}

function drawInkSpill(spill) {
  const state = getInkSpillState(spill);
  const pulse = reducedMotion.matches ? 0.5 : (Math.sin(elapsed * 9) + 1) / 2;
  const wobble = reducedMotion.matches ? 0 : Math.sin(elapsed * 6 + spill.phase) * 0.08;

  context.save();

  // Route track indicator showing the lane this spill blocks
  context.beginPath();
  context.moveTo(state.trackLeft, state.y + 1);
  context.lineTo(state.trackRight, state.y + 1);
  context.strokeStyle = state.active
    ? "rgba(132, 72, 67, 0.55)"
    : state.warning
      ? `rgba(178, 72, 52, ${0.35 + pulse * 0.45})`
      : "rgba(112, 70, 61, 0.18)";
  context.lineWidth = state.active || state.warning ? 3 : 2;
  context.setLineDash([6, 5]);
  context.stroke();
  context.setLineDash([]);

  if (state.warning) {
    // Warning zone halo before spill activates
    const warnAlpha = 0.18 + state.warningProgress * 0.28 + pulse * 0.14;
    context.beginPath();
    context.ellipse(
      state.x,
      state.y + state.height * 0.26,
      state.width * (0.58 + state.warningProgress * 0.12),
      state.height * (0.5 + state.warningProgress * 0.22),
      0,
      0,
      Math.PI * 2
    );
    context.fillStyle = `rgba(176, 68, 48, ${warnAlpha})`;
    context.fill();
    context.strokeStyle = `rgba(176, 68, 48, ${0.45 + pulse * 0.45})`;
    context.lineWidth = 2;
    context.setLineDash([4, 4]);
    context.stroke();
    context.setLineDash([]);

    // Countdown ring above the incoming spill
    const warnY = state.y - state.height * 1.15;
    context.beginPath();
    context.arc(state.x, warnY, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - state.warningProgress));
    context.strokeStyle = "rgba(176, 68, 48, 0.9)";
    context.lineWidth = 2.5;
    context.stroke();

    context.fillStyle = "rgba(142, 48, 34, 0.95)";
    context.font = "700 10px Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("!", state.x, warnY + 0.5);
  }

  // Main ink pool (animated wobble when active)
  context.beginPath();
  context.ellipse(
    state.x,
    state.y + state.height * 0.3,
    state.width * (0.62 + wobble * 0.5),
    state.height * (0.62 - wobble * 0.35),
    0,
    0,
    Math.PI * 2
  );
  context.fillStyle = state.active
    ? "rgba(62, 30, 34, 0.92)"
    : state.warning
      ? "rgba(122, 48, 42, 0.45)"
      : "rgba(88, 52, 48, 0.2)";
  context.fill();
  context.strokeStyle = state.active
    ? "rgba(142, 68, 62, 0.9)"
    : state.warning
      ? "rgba(176, 68, 48, 0.72)"
      : "rgba(112, 70, 61, 0.28)";
  context.lineWidth = state.active ? 2 : 1;
  context.stroke();

  if (state.active) {
    // Rising ink sheen highlight
    context.beginPath();
    context.ellipse(
      state.x - state.width * 0.1,
      state.y + state.height * 0.16,
      state.width * 0.22,
      state.height * 0.14,
      -0.2,
      Math.PI,
      Math.PI * 1.8
    );
    context.strokeStyle = "rgba(223, 171, 139, 0.8)";
    context.lineWidth = 1.5;
    context.stroke();

    // Animated falling ink droplets
    const dripCycle = reducedMotion.matches ? 0.35 : (elapsed * 1.4 + spill.phase) % 1;
    for (const [offset, delay] of [[-0.38, 0], [0.34, 0.45], [0.02, 0.2]]) {
      const localDrip = (dripCycle + delay) % 1;
      const dropY = state.y + state.height * (0.65 + localDrip * 1.4);
      const dropAlpha = (1 - localDrip) * 0.85;
      context.beginPath();
      context.ellipse(
        state.x + state.width * offset,
        dropY,
        state.width * 0.065,
        state.height * (0.18 + localDrip * 0.12),
        offset * 0.5,
        0,
        Math.PI * 2
      );
      context.fillStyle = `rgba(62, 30, 34, ${dropAlpha})`;
      context.fill();
    }
  }
  context.restore();
}

function drawHazardSplash() {
  if (!hazardSplash) return;
  const age = (performance.now() - hazardSplash.startedAt) / 550;
  if (age >= 1) {
    hazardSplash = null;
    return;
  }

  context.save();
  context.globalAlpha = 1 - age;
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI * 2 * i) / 6 + 0.3;
    const distance = 10 + age * 46;
    const x = hazardSplash.x + Math.cos(angle) * distance;
    const y = hazardSplash.y + Math.sin(angle) * distance - age * 8;
    const radius = Math.max(2, (1 - age) * 7);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = "#462628";
    context.fill();
  }
  context.restore();
}

function checkInkSpillCollision() {
  if (activeLevel !== 2 || tutorialPhase === "complete" || levelTwoPhase === "complete") return false;

  for (const spill of inkSpills) {
    const state = getInkSpillState(spill);
    const playerBottom = player.y + player.height;
    const overlapsLane = player.x + player.width > state.x - state.width * 0.58 &&
      player.x < state.x + state.width * 0.58;
    const nearPlatform = playerBottom >= state.y - player.height * 0.3 &&
      player.y <= state.y + state.height;
    if (state.phase === "active" && overlapsLane && nearPlatform) {
      hazardSplash = {
        x: player.x + player.width / 2,
        y: player.y + player.height * 0.65,
        startedAt: performance.now()
      };
      resetPlayer();
      hazardMessageUntil = gameTime + 2.1;
      setStrobeStatus("Ink spill! Hazard hit — returned to the start. Wait for the warning to clear.", "miss");
      completeEyebrow.innerHTML = '<span class="eyebrow-rule" aria-hidden="true"></span> Hazard hit';
      completeTitle.innerHTML = "Spilled ink.<br><em>Try again.</em>";
      completeMessage.textContent = "You stepped into an active ink spill. Press R or click Try again to restart.";
      nextLevelButton.hidden = true;
      replayLabel.textContent = "Try again";
      levelComplete.hidden = false;
      replayLevelButton.focus();
      return true;
    }
  }
  return false;
}

function drawTutorialBoardingSurface(platform) {
  const platformHeight = platform.height;
  context.save();
  context.fillStyle = "rgba(102, 125, 83, 0.18)";
  context.fillRect(platform.x - 4, platform.y - 3, platform.width + 8, platformHeight + 9);
  context.fillStyle = "#879675";
  context.fillRect(platform.x, platform.y, platform.width, platformHeight);
  context.fillStyle = "#dce0c7";
  context.fillRect(platform.x, platform.y + 1, platform.width, Math.max(2, platformHeight * 0.38));
  context.strokeStyle = "#526746";
  context.lineWidth = 1;
  context.strokeRect(platform.x, platform.y, platform.width, platformHeight);
  context.restore();
}

function drawPlayer() {
  if (!player.initialized) return;

  const { x, y, width: playerWidth, height: playerHeight } = player;
  const walkCycle = player.grounded && player.velocityX !== 0 && !reducedMotion.matches
    ? Math.sin(elapsed * 12)
    : 0;
  const direction = player.facing;

  context.save();
  context.translate(x + playerWidth / 2, y);
  context.scale(direction, 1);

  context.beginPath();
  context.ellipse(0, playerHeight * 0.98, playerWidth * 0.43, playerHeight * 0.09, 0, 0, Math.PI * 2);
  context.fillStyle = "rgba(73, 48, 34, 0.22)";
  context.fill();

  context.strokeStyle = "#493327";
  context.lineWidth = Math.max(2, playerWidth * 0.085);
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(-playerWidth * 0.12, playerHeight * 0.78);
  context.lineTo(-playerWidth * 0.18 + walkCycle * playerWidth * 0.12, playerHeight * 0.94);
  context.moveTo(playerWidth * 0.12, playerHeight * 0.78);
  context.lineTo(playerWidth * 0.18 - walkCycle * playerWidth * 0.12, playerHeight * 0.94);
  context.stroke();

  context.beginPath();
  context.moveTo(-playerWidth * 0.36, playerHeight * 0.43);
  context.lineTo(-playerWidth * 0.55, playerHeight * 0.66);
  context.stroke();

  context.beginPath();
  context.moveTo(-playerWidth * 0.2, playerHeight * 0.33);
  context.quadraticCurveTo(-playerWidth * 0.49, playerHeight * 0.54, -playerWidth * 0.23, playerHeight * 0.82);
  context.quadraticCurveTo(0, playerHeight * 0.9, playerWidth * 0.25, playerHeight * 0.82);
  context.lineTo(playerWidth * 0.35, playerHeight * 0.46);
  context.closePath();
  context.fillStyle = "#954b36";
  context.fill();
  context.strokeStyle = "#573728";
  context.lineWidth = Math.max(1, playerWidth * 0.045);
  context.stroke();

  context.beginPath();
  context.moveTo(playerWidth * 0.26, playerHeight * 0.41);
  context.lineTo(playerWidth * 0.5, playerHeight * 0.29);
  context.strokeStyle = "#573728";
  context.lineWidth = Math.max(1, playerWidth * 0.07);
  context.stroke();

  context.beginPath();
  context.arc(0, playerHeight * 0.25, playerWidth * 0.19, 0, Math.PI * 2);
  context.fillStyle = "#e7c89b";
  context.fill();
  context.strokeStyle = "#573728";
  context.lineWidth = Math.max(1, playerWidth * 0.045);
  context.stroke();

  context.beginPath();
  context.arc(-playerWidth * 0.025, playerHeight * 0.19, playerWidth * 0.19, Math.PI, Math.PI * 2);
  context.lineTo(playerWidth * 0.16, playerHeight * 0.23);
  context.quadraticCurveTo(0, playerHeight * 0.17, -playerWidth * 0.19, playerHeight * 0.27);
  context.fillStyle = "#423026";
  context.fill();

  context.beginPath();
  context.arc(playerWidth * 0.065, playerHeight * 0.27, Math.max(1, playerWidth * 0.025), 0, Math.PI * 2);
  context.fillStyle = "#39281f";
  context.fill();

  context.beginPath();
  context.arc(playerWidth * 0.17, playerHeight * 0.62, playerWidth * 0.075, 0, Math.PI * 2);
  context.fillStyle = "#d4ad71";
  context.fill();
  context.restore();
}

function drawGearTarget(gear, index) {
  if ((!strobe.aiming || index !== strobe.gearIndex) && !gear.frozen) return;

  const center = getGearCenter(gear);
  const radius = Math.min(width, height) * gear.radius;
  const alignment = index === strobe.gearIndex ? getStrobeAlignment() : null;

  context.beginPath();
  context.arc(center.x, center.y, radius * 1.36, 0, Math.PI * 2);
  context.setLineDash(gear.frozen ? [] : [4, 4]);
  context.strokeStyle = gear.frozen
    ? "#637b57"
    : alignment && alignment.aimAligned && alignment.gapAligned
      ? "#637b57"
      : "#a8754d";
  context.lineWidth = Math.max(2, radius * 0.045);
  context.stroke();
  context.setLineDash([]);

  if (gear.frozen) {
    context.fillStyle = "#526949";
    context.font = "600 9px Arial";
    context.textAlign = "center";
    context.fillText("FROZEN", center.x, center.y + radius * 1.62);
  }
}

function drawAimGuide() {
  if (!strobe.aiming) return;

  const gear = gears[strobe.gearIndex];
  const shutter = shutters[gear.shutterIndex];
  const gearCenter = getGearCenter(gear);
  const shutterCenter = getShutterCenter(shutter);
  const distance = Math.hypot(gearCenter.x - shutterCenter.x, gearCenter.y - shutterCenter.y);
  const endX = shutterCenter.x + Math.cos(strobe.shutterAngle) * distance;
  const endY = shutterCenter.y + Math.sin(strobe.shutterAngle) * distance;
  const alignment = getStrobeAlignment();

  context.save();
  context.beginPath();
  context.moveTo(shutterCenter.x, shutterCenter.y);
  context.lineTo(endX, endY);
  context.setLineDash([6, 5]);
  context.strokeStyle = alignment.aimAligned
    ? alignment.gapAligned ? "rgba(91, 119, 76, 0.9)" : "rgba(171, 126, 67, 0.8)"
    : "rgba(152, 75, 53, 0.68)";
  context.lineWidth = Math.max(1.5, Math.min(width, height) * 0.003);
  context.stroke();
  context.setLineDash([]);

  context.beginPath();
  context.arc(endX, endY, Math.max(3, Math.min(width, height) * 0.009), 0, Math.PI * 2);
  context.fillStyle = alignment.aimAligned ? "#637b57" : "#a04e34";
  context.fill();
  context.restore();
}

function drawStrobeEffects() {
  const now = performance.now();
  const flashProgress = (now - strobe.flashStartedAt) / 140;

  if (flashProgress >= 0 && flashProgress < 1) {
    context.fillStyle = `rgba(255, 250, 231, ${(1 - flashProgress) * 0.62})`;
    context.fillRect(0, 0, width, height);
  }

  if (!strobe.feedback || now - strobe.feedback.startedAt > 1800) return;

  const gear = gears[strobe.feedback.gearIndex];
  const center = getGearCenter(gear);
  const radius = Math.min(width, height) * gear.radius;
  context.font = "600 10px Arial";
  const labelWidth = context.measureText(strobe.feedback.text).width + 18;
  const labelX = Math.max(labelWidth / 2 + 8, Math.min(width - labelWidth / 2 - 8, center.x));
  const labelY = Math.max(28, center.y - radius * 1.58);

  context.save();
  context.beginPath();
  context.arc(center.x, center.y, radius * 1.48, 0, Math.PI * 2);
  context.strokeStyle = strobe.feedback.type === "success" ? "#637b57" : "#a04e34";
  context.lineWidth = 3;
  context.stroke();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = strobe.feedback.type === "success" ? "rgba(74, 99, 62, 0.94)" : "rgba(142, 65, 46, 0.94)";
  context.fillRect(labelX - labelWidth / 2, labelY - 10, labelWidth, 20);
  context.fillStyle = "#fff4dc";
  context.fillText(strobe.feedback.text, labelX, labelY);
  context.restore();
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
  for (const spill of inkSpills) {
    drawInkSpill(spill);
  }

  const unit = Math.min(width, height);
  const lastVisibleGear = activeLevel === 2 ? gears.length - 1 : getActiveGearIndex();
  for (const [index, gear] of gears.entries()) {
    if (index > lastVisibleGear) continue;
    const radius = unit * gear.radius;
    drawGear(width * gear.x, height * gear.y, radius, gear.teeth, getGearAngle(gear), gear.label);
    drawGearTarget(gear, index);
    const boardingSurface = getGearBoardingSurface(index);
    if (boardingSurface) drawTutorialBoardingSurface(boardingSurface);
  }

  for (const [index, shutter] of shutters.entries()) {
    if (index > gears[lastVisibleGear].shutterIndex) continue;
    const radius = unit * shutter.radius;
    const aimedAtShutter = strobe.aiming && gears[strobe.gearIndex].shutterIndex === index;
    const angle = aimedAtShutter
      ? strobe.shutterAngle
      : reducedMotion.matches ? shutter.phase : machineElapsed * shutter.speed + shutter.phase;
    drawShutter(width * shutter.x, height * shutter.y, radius, angle, shutter.label);
  }

  drawAimGuide();
  if (!studioHud.hidden) {
    drawPlayer();
  }
  drawHazardSplash();
  drawStrobeEffects();
}

function animate(timestamp) {
  if (lastFrameTime) {
    const delta = Math.min((timestamp - lastFrameTime) / 1000, 0.05);
    gameTime += delta;
    if (!reducedMotion.matches) elapsed += delta;
    if (!reducedMotion.matches) machineElapsed += delta * getMachineSpeed();
    updateGearFreezes();
    if (!studioHud.hidden) {
      updatePlayer(delta);
      updateStrobeStatus();
    }
  }
  lastFrameTime = timestamp;
  renderScene();
  window.requestAnimationFrame(animate);
}

function enterStudio(level = 1) {
  loadLevel(level);
  welcomeScreen.hidden = true;
  studioHud.hidden = false;
  resetTutorial();
  gameFrame.focus();
}

function returnToIntroduction() {
  setAimMode(false);
  studioHud.hidden = true;
  levelComplete.hidden = true;
  welcomeScreen.hidden = false;
  heldKeys.clear();
  pointerControl.active = false;
  startButton.focus();
}

function handleKeyDown(event) {
  if (studioHud.hidden) return;
  if (tutorialPhase === "complete" || levelTwoPhase === "complete") {
    if (event.key === "Escape") returnToIntroduction();
    return;
  }

  const key = event.key.toLowerCase();
  if (event.target instanceof HTMLButtonElement && key !== "e") return;
  const movementKeys = ["arrowleft", "arrowright", "a", "d"];
  const jumpKeys = [" ", "arrowup", "w"];
  const targetKeys = ["1", "2"];
  if (movementKeys.includes(key) || jumpKeys.includes(key) || targetKeys.includes(key) || key === "e" || key === "f" || key === "escape") {
    event.preventDefault();
  }

  if (key === "r" && !event.repeat) {
    enterStudio(activeLevel);
    return;
  } else if (key === "e" && !event.repeat) {
    toggleFrictionMode();
  } else if (key === "f" && !event.repeat) {
    setAimMode(!strobe.aiming);
  } else if (key === "escape" && strobe.aiming) {
    setAimMode(false);
  } else if (strobe.aiming && targetKeys.includes(key) && !event.repeat) {
    selectAimTarget(Number(key) - 1);
  } else if (movementKeys.includes(key)) {
    heldKeys.add(key);
  } else if (jumpKeys.includes(key) && !event.repeat) {
    if (strobe.aiming) {
      fireStrobe();
    } else {
      jumpPlayer();
    }
  }
}

function handleKeyUp(event) {
  heldKeys.delete(event.key.toLowerCase());
}

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function handlePointerDown(event) {
  if (studioHud.hidden || event.button !== 0) return;

  event.preventDefault();
  const point = pointerPosition(event);
  if (strobe.aiming) {
    aimAtPointer(point);
    if (event.pointerType !== "touch") {
      fireStrobe();
    } else {
      pointerControl.active = true;
      canvas.setPointerCapture(event.pointerId);
    }
    return;
  }

  pointerControl.active = true;
  pointerControl.x = point.x;

  if (event.pointerType === "touch" || point.y < player.y - player.height * 0.2) {
    jumpPlayer();
  }

  canvas.setPointerCapture(event.pointerId);
}

function handlePointerMove(event) {
  if (strobe.aiming) {
    aimAtPointer(pointerPosition(event));
    return;
  }

  if (!pointerControl.active) return;
  pointerControl.x = pointerPosition(event).x;
}

function handlePointerEnd(event) {
  pointerControl.active = false;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
}

startButton.addEventListener("click", () => enterStudio(1));
startLevelTwoButton.addEventListener("click", () => enterStudio(2));
replayLevelButton.addEventListener("click", () => {
  enterStudio(activeLevel);
});
nextLevelButton.addEventListener("click", () => {
  enterStudio(2);
});
backButton.addEventListener("click", returnToIntroduction);
frictionToggle.addEventListener("click", toggleFrictionMode);
aimButton.addEventListener("click", () => setAimMode(!strobe.aiming));
flashButton.addEventListener("click", fireStrobe);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", () => heldKeys.clear());
canvas.addEventListener("pointerdown", handlePointerDown);
canvas.addEventListener("pointermove", handlePointerMove);
canvas.addEventListener("pointerup", handlePointerEnd);
canvas.addEventListener("pointercancel", handlePointerEnd);
reducedMotion.addEventListener("change", renderScene);

if ("ResizeObserver" in window) {
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(gameFrame);
} else {
  window.addEventListener("resize", resizeCanvas);
}

loadLevel(1);
resizeCanvas();
window.requestAnimationFrame(animate);

(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");
  const gameStatus = document.querySelector("#game-status");
  const gameShell = document.querySelector(".game-shell");
  const mainMenu = document.querySelector("#main-menu");
  const instructionsPanel = document.querySelector("#instructions-panel");
  const levelsPanel = document.querySelector("#levels-panel");
  const selectedLevelLabel = document.querySelector("#selected-level-label");
  const menuReturn = document.querySelector("#menu-return");
  const levels = [
    { name: "Tutorial", minTurns: 1, maxTurns: 1, strokeWindowDeg: 70, perfectDeg: 25, freezeMs: 15000, gearSpeedFactor: 0.22 },
    { name: "Split Circuit", minTurns: 1, maxTurns: 2, strokeWindowDeg: 24, perfectDeg: 9, freezeMs: 6000 },
    { name: "Master's hand", minTurns: 1, maxTurns: 3, strokeWindowDeg: 18, perfectDeg: 7, freezeMs: 4500 },
  ];
  const TUTORIAL_PHASE = {
    AIM: "aim",
    FLASH: "flash",
    CROSS: "cross",
    SPILLS: "spills",
    COMPLETE: "complete",
  };
  const GAME_PHASE = {
    AIMING: "aiming",
    FROZEN: "frozen",
    SOLVED: "solved",
  };
  const FREEZE_LOCK_ANIM_MS = 220;
  const PLAYER_W = 16;
  const PLAYER_H = 28;
  const PLAYER_SPEED = 215;
  const PLAYER_JUMP_VY = -390;
  const PLAYER_GRAVITY = 940;
  const STUDIO_PLATFORMS = [
    { id: "floor", x: 94, y: 546, w: 812, h: 16, kind: "floor" },
    { id: "left_step", x: 94, y: 492, w: 52, h: 10, kind: "shelf" },
    { id: "center_bench", x: 316, y: 512, w: 120, h: 10, kind: "shelf" },
    { id: "right_step", x: 642, y: 504, w: 94, h: 10, kind: "shelf" },
    { id: "left_dock", x: 706, y: 444, w: 46, h: 10, kind: "dock" },
    { id: "right_dock", x: 862, y: 444, w: 44, h: 10, kind: "dock" },
    { id: "top_catwalk", x: 279, y: 206, w: 432, h: 8, kind: "catwalk" },
  ];
  const SPLIT_LANE_PLATFORMS = [
    { id: "upper_lane", x: 706, y: 264, w: 200, h: 10, kind: "catwalk" },
    { id: "upper_branch", x: 642, y: 338, w: 92, h: 8, kind: "shelf" },
    { id: "middle_branch", x: 682, y: 386, w: 98, h: 8, kind: "shelf" },
    { id: "lower_lane_bridge", x: 752, y: 444, w: 110, h: 10, kind: "dock" },
  ];
  const INK_SPILLS = [
    { id: "left_spill", x: 362, y: 542, radiusX: 31, radiusY: 7, cycleMs: 7600, activeMs: 4300, phaseMs: 0 },
    { id: "center_spill", x: 615, y: 542, radiusX: 34, radiusY: 8, cycleMs: 8100, activeMs: 4600, phaseMs: 2700 },
    { id: "right_spill", x: 742, y: 542, radiusX: 29, radiusY: 7, cycleMs: 7200, activeMs: 4000, phaseMs: 4700 },
  ];
  const STUDIO_OBSTACLES = [
    { id: "scroll_stand", label: "SCROLL STAND", x: 244, y: 522, w: 22, h: 24 },
    { id: "inkstone", label: "INKSTONE", x: 492, y: 522, w: 34, h: 24 },
    { id: "brush_pot", label: "BRUSH POT", x: 816, y: 524, w: 24, h: 22 },
  ];

  function getStudioPlatforms() {
    return selectedLevel === 1
      ? [...STUDIO_PLATFORMS, ...SPLIT_LANE_PLATFORMS]
      : STUDIO_PLATFORMS;
  }
  const WIDTH = 1000;
  const HEIGHT = 720;
  const GRID_SIZE = 5;
  const TILE_SIZE = 76;
  const TILE_GAP = 10;
  const GRID_X = 285;
  const GRID_Y = 220;
  const FLASH_DURATION = 320;
  const RIG_ORIGIN = { x: 190, y: 430 };
  const TARGET_GEAR = { x: 820, y: 430 };
  const UPPER_TARGET_GEAR = { x: 820, y: 250 };
  const GEAR_MODULE = 5.2;
  const GEAR_ARENA = { left: 94, right: 906, top: 172, bottom: 562 };
  const GRID_OBSTACLE = {
    left: GRID_X - 6,
    right: GRID_X + GRID_SIZE * TILE_SIZE + (GRID_SIZE - 1) * TILE_GAP + 6,
    top: GRID_Y - 6,
    bottom: GRID_Y + 3 * TILE_SIZE + 2 * TILE_GAP + 6,
  };
  const EMITTER_OBSTACLE = { x: RIG_ORIGIN.x, y: RIG_ORIGIN.y, radius: 44 };
  const MAX_ANGULAR_SPEED = 24;
  const MAX_AIM_ANGLE = (42 * Math.PI) / 180;
  const AIM_STEP = (2 * Math.PI) / 180;
  const TARGET_TOLERANCE = (4 * Math.PI) / 180;
  const COLORS = {
    ink: "#d8c8a4",
    inkLight: "#f2e4c4",
    muted: "#87939a",
    gold: "#f0bf68",
    cyan: "#91e5dc",
    coral: "#ff7e67",
    tile: "#202d36",
    tileHover: "#293943",
  };
  const NORTH = 0;
  const EAST = 1;
  const SOUTH = 2;
  const WEST = 3;
  const opposite = (direction) => (direction + 2) % 4;
  const step = [
    { row: -1, column: 0 },
    { row: 0, column: 1 },
    { row: 1, column: 0 },
    { row: 0, column: -1 },
  ];

  const route = [
    { row: 2, column: 0, exits: [WEST, NORTH] },
    { row: 1, column: 0, exits: [SOUTH, EAST] },
    { row: 1, column: 1, exits: [WEST, NORTH] },
    { row: 0, column: 1, exits: [SOUTH, EAST] },
    { row: 0, column: 2, exits: [WEST, EAST] },
    { row: 0, column: 3, exits: [WEST, SOUTH] },
    { row: 1, column: 3, exits: [NORTH, EAST] },
    { row: 1, column: 4, exits: [WEST, SOUTH] },
    { row: 2, column: 4, exits: [NORTH, EAST] },
  ];

  let tiles = [];
  let moves = 0;
  let won = false;
  let lastPointer = { x: -1, y: -1 };
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let selectedLevel = 0;
  let gameActive = false;
  let selectedCell = { row: 2, column: 0 };
  let flashUntil = 0;
  let gearLitUntil = 0;
  let aimAngle = 0;
  let rigDragging = false;
  let gears = [];
  let sparks = [];
  let gearRipples = [];
  let meshContacts = [];
  let wallFlashes = { left: 0, right: 0, top: 0, bottom: 0, grid: 0, emitter: 0 };
  let lastFrameTime = 0;
  let inkSpillEpoch = 0;
  let tutorialPhase = TUTORIAL_PHASE.COMPLETE;
  let tutorialSpillStartedAt = 0;
  let showFullBounds = false;
  let gearsPaused = false;
  let hoveredGear = null;
  let draggedGear = null;
  let dragOffset = { x: 0, y: 0 };
  let dragLastPoint = { x: 0, y: 0 };
  let dragMoved = 0;
  let lastBeamHit = null;
  let strobeHits = 0;
  let strobeMisses = 0;
  let strobeStreak = 0;
  let strobeBestStreak = 0;
  let strobeCooldownUntil = 0;
  let strobeFeedback = null;
  let capturedStroke = null;
  let screenShake = 0;
  let frameGlow = { color: "cyan", strength: 0 };
  let gamePhase = GAME_PHASE.AIMING;
  const HIGH_FRICTION_SPEED_FACTOR = 0.52;
  const HIGH_FRICTION_JUMP_FACTOR = 0.84;
  const HIGH_FRICTION_GEAR_FACTOR = 0.58;
  const ZERO_FRICTION_SPEED_FACTOR = 1.28;
  const ZERO_FRICTION_JUMP_FACTOR = 1.06;
  const ZERO_FRICTION_GEAR_FACTOR = 1.32;
  const FRICTION_PILL = { x: 704, y: 141, w: 184, h: 26 };
  let roomFriction = "high";
  let freezeState = null;
  let freezeCount = 0;
  let safeCrossings = 0;
  let crossedTargetIds = new Set();
  const keysHeld = new Set();
  let player = null;

  function resetPlayer() {
    player = {
      x: 126,
      y: 546 - PLAYER_H,
      vx: 0,
      vy: 0,
      w: PLAYER_W,
      h: PLAYER_H,
      facing: 1,
      grounded: true,
      crouching: false,
      runPhase: 0,
      squash: 0,
      hurtFlash: 0,
      deflectCooldown: 0,
      stepDustTimer: 0,
      dropThroughUntil: 0,
      scarf: Array.from({ length: 5 }, (_, i) => ({ x: 126 - i * 4, y: 546 - PLAYER_H + 10 })),
      lastDeflectLabel: "",
    };
  }

  function getInkSpillState(spill, time) {
    let cycleTime;
    if (selectedLevel === 0) {
      if (tutorialPhase !== TUTORIAL_PHASE.SPILLS && tutorialPhase !== TUTORIAL_PHASE.COMPLETE) {
        return { visible: false, active: false };
      }
      const spillIndex = INK_SPILLS.indexOf(spill);
      if (tutorialPhase === TUTORIAL_PHASE.SPILLS) {
        const tutorialElapsed = Math.max(0, time - tutorialSpillStartedAt);
        const visibleCount = Math.min(INK_SPILLS.length, 1 + Math.floor(tutorialElapsed / 7000));
        if (spillIndex >= visibleCount) {
          return { visible: false, active: false };
        }
        const spillElapsed = Math.max(0, tutorialElapsed - spillIndex * 7000);
        cycleTime = (spillElapsed + spill.cycleMs - 1800) % spill.cycleMs;
      } else {
        cycleTime = (time - tutorialSpillStartedAt + spill.phaseMs) % spill.cycleMs;
      }
    } else {
      cycleTime = (time - inkSpillEpoch + spill.phaseMs) % spill.cycleMs;
    }
    return { visible: true, active: cycleTime >= 0 && cycleTime < spill.activeMs };
  }

  function resolveInkSpillCollisions(previousX, halfW, time) {
    if (selectedLevel === 1) {
      context.save();
      context.font = "700 8px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.letterSpacing = "1px";
      context.fillStyle = "rgba(162, 236, 255, 0.78)";
      context.fillText("UPPER LANE · TARGET B", 806, 303);
      context.fillStyle = "rgba(240, 191, 104, 0.78)";
      context.fillText("LOWER LANE · TARGET A", 806, 485);
      context.letterSpacing = "0px";
      context.restore();
    }

    INK_SPILLS.forEach((spill) => {
      if (!getInkSpillState(spill, time).active) {
        return;
      }
      const left = spill.x - spill.radiusX;
      const right = spill.x + spill.radiusX;
      const top = spill.y - spill.radiusY;
      const bottom = spill.y + spill.radiusY;
      if (
        player.y + player.h <= top
        || player.y >= bottom
        || player.x + halfW <= left
        || player.x - halfW >= right
      ) {
        return;
      }

      const leftStop = left - halfW;
      const rightStop = right + halfW;
      if (previousX + halfW <= left) {
        player.x = leftStop;
      } else if (previousX - halfW >= right) {
        player.x = rightStop;
      } else {
        player.x = Math.abs(player.x - leftStop) <= Math.abs(player.x - rightStop)
          ? leftStop
          : rightStop;
      }
      player.vx = 0;
    });
  }

  function updateTutorial(time) {
    if (selectedLevel !== 0) {
      return;
    }
    if (tutorialPhase === TUTORIAL_PHASE.AIM && getStrobeAlignmentState().aimedAtTarget) {
      tutorialPhase = TUTORIAL_PHASE.FLASH;
      gameStatus.textContent = "Good aim. Wait for FLASH NOW, then press Space to freeze the Target Gear.";
    } else if (
      tutorialPhase === TUTORIAL_PHASE.SPILLS
      && time - tutorialSpillStartedAt >= INK_SPILLS.length * 7000
    ) {
      tutorialPhase = TUTORIAL_PHASE.COMPLETE;
      gameStatus.textContent = "Tutorial complete. Finish the ink route and time your crossings around the cycling spills.";
    }
  }

  function updatePlayer(dt, time) {
    if (!player) {
      return;
    }

    player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.1);
    player.deflectCooldown = Math.max(0, player.deflectCooldown - dt);
    player.squash *= Math.pow(0.001, dt);

    // During automatic safe-gap crossing, smoothly glide the ink figure across with the orb
    if (crossingState.active) {
      const t = crossingState.progress;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const cx = crossingState.startX + (crossingState.endX - crossingState.startX) * ease;
      const cy = crossingState.startY + (crossingState.endY - crossingState.startY) * ease;
      player.x = cx;
      player.y = cy - player.h / 2 - 2;
      player.vx = crossingState.endX >= crossingState.startX ? PLAYER_SPEED : -PLAYER_SPEED;
      player.vy = 0;
      player.facing = crossingState.endX >= crossingState.startX ? 1 : -1;
      player.grounded = false;
      player.runPhase += dt * 16;
      updatePlayerScarf(dt, time);
      return;
    }

    const leftPressed = keysHeld.has("a");
    const rightPressed = keysHeld.has("d");
    const upPressed = keysHeld.has("w");
    const downPressed = keysHeld.has("s");

    player.crouching = downPressed && player.grounded;
    if (downPressed && player.grounded) {
      // Allow dropping cleanly through elevated shelves/docks (never through the main floor)
      const footY = player.y + player.h;
      const onThinPlatform = getStudioPlatforms().some(
        (p) =>
          p.kind !== "floor"
          && player.x + player.w / 2 > p.x
          && player.x - player.w / 2 < p.x + p.w
          && Math.abs(footY - p.y) <= 4,
      );
      if (onThinPlatform) {
        player.dropThroughUntil = time + 220;
        player.grounded = false;
        player.y += 4;
      }
    }

    const moveInput = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
    const isHighFriction = roomFriction === "high";
    const isZeroFriction = roomFriction === "zero";
    const frictionSpeed = isHighFriction
      ? HIGH_FRICTION_SPEED_FACTOR
      : isZeroFriction
        ? ZERO_FRICTION_SPEED_FACTOR
        : 1;
    const targetVx = moveInput * PLAYER_SPEED * (player.crouching ? 0.55 : 1) * frictionSpeed;
    const accel = isHighFriction
      ? moveInput === 0 ? 32 : 12
      : isZeroFriction
        ? moveInput === 0 ? 0.42 : 4.2
        : player.grounded ? 16 : 9;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);
    if (Math.abs(player.vx) < (isHighFriction ? 4 : isZeroFriction ? 0.8 : 2) && moveInput === 0) {
      player.vx = 0;
    }
    if (moveInput !== 0) {
      player.facing = moveInput;
    }

    if (upPressed && player.grounded) {
      const jumpFactor = isHighFriction
        ? HIGH_FRICTION_JUMP_FACTOR
        : isZeroFriction
          ? ZERO_FRICTION_JUMP_FACTOR
          : 1;
      player.vy = PLAYER_JUMP_VY * jumpFactor;
      player.grounded = false;
      player.squash = isHighFriction ? 0.16 : isZeroFriction ? 0.28 : 0.24;
      spawnSparks(
        player.x,
        player.y + player.h,
        0,
        -1,
        4,
        isHighFriction ? "#f0a054" : isZeroFriction ? "#b8f4ff" : COLORS.inkLight,
      );
    }

    // 1) Horizontal motion + solid obstacle & arena-wall collision
    const prevX = player.x;
    player.x += player.vx * dt;
    const halfW = player.w / 2;

    if (player.x - halfW < GEAR_ARENA.left) {
      player.x = GEAR_ARENA.left + halfW;
      player.vx = Math.max(0, player.vx);
    }
    if (player.x + halfW > GEAR_ARENA.right) {
      player.x = GEAR_ARENA.right - halfW;
      player.vx = Math.min(0, player.vx);
    }

    STUDIO_OBSTACLES.forEach((obs) => {
      if (player.y + player.h <= obs.y + 2 || player.y >= obs.y + obs.h - 2) {
        return;
      }
      if (player.x + halfW > obs.x && player.x - halfW < obs.x + obs.w) {
        if (prevX <= obs.x) {
          player.x = obs.x - halfW;
        } else {
          player.x = obs.x + obs.w + halfW;
        }
        player.vx = 0;
      }
    });
    resolveInkSpillCollisions(prevX, halfW, time);

    // 2) Vertical motion (gravity) + platform & obstacle top landing
    const prevBottom = player.y + player.h;
    const wasGrounded = player.grounded;
    player.vy = Math.min(720, player.vy + PLAYER_GRAVITY * dt);
    player.y += player.vy * dt;
    player.grounded = false;

    if (player.y < GEAR_ARENA.top) {
      player.y = GEAR_ARENA.top;
      if (player.vy < 0) {
        player.vy = 0;
      }
    }

    // Solid landing & side safety on studio obstacles
    STUDIO_OBSTACLES.forEach((obs) => {
      if (player.x + halfW <= obs.x + 1 || player.x - halfW >= obs.x + obs.w - 1) {
        return;
      }
      if (player.vy >= 0 && prevBottom <= obs.y + 8 && player.y + player.h >= obs.y) {
        player.y = obs.y - player.h;
        if (!wasGrounded && player.vy > 140) {
          player.squash = -0.22;
        }
        player.vy = 0;
        player.grounded = true;
      }
    });

    // Studio platforms (floor is always solid; shelves/docks/catwalk are one-way top landings)
    const allowDrop = time < player.dropThroughUntil;
    getStudioPlatforms().forEach((plat) => {
      if (player.x + halfW <= plat.x + 1 || player.x - halfW >= plat.x + plat.w - 1) {
        return;
      }
      if (plat.kind !== "floor" && allowDrop) {
        return;
      }
      if (player.vy >= 0 && prevBottom <= plat.y + 10 && player.y + player.h >= plat.y) {
        player.y = plat.y - player.h;
        if (!wasGrounded && player.vy > 150) {
          player.squash = -0.24;
          spawnSparks(player.x, plat.y, 0, -1, 3, "rgba(216, 200, 164, 0.7)");
        }
        player.vy = 0;
        player.grounded = true;
      }
    });
    resolveInkSpillCollisions(prevX, halfW, time);

    // Keep player safely inside arena bottom floor
    if (player.y + player.h > GEAR_ARENA.bottom) {
      player.y = GEAR_ARENA.bottom - player.h;
      player.vy = 0;
      player.grounded = true;
    }

    // 3) Soft circular collision with Flash Emitter housing
    const pcx = player.x;
    const pcy = player.y + player.h * 0.55;
    const edx = pcx - EMITTER_OBSTACLE.x;
    const edy = pcy - EMITTER_OBSTACLE.y;
    const eDist = Math.hypot(edx, edy);
    const minEmDist = 36 + halfW;
    if (eDist < minEmDist) {
      const nx = eDist > 0.001 ? edx / eDist : 0;
      const ny = eDist > 0.001 ? edy / eDist : -1;
      player.x += nx * (minEmDist - eDist);
      player.y += ny * (minEmDist - eDist) * 0.65;
      if (ny < -0.55 && player.vy >= 0) {
        player.vy = 0;
        player.grounded = true;
      } else {
        player.vx += nx * 40;
      }
    }

    // 4) Safe Gear Collision Detection (spinning gears deflect safely; frozen Target Gear safe gap is walkable!)
    gears.forEach((gear) => {
      const gx = player.x;
      const gy = player.y + player.h * 0.52;
      const dx = gx - gear.x;
      const dy = gy - gear.y;
      const dist = Math.hypot(dx, dy);
      const minDist = gear.outerRadius + 9;
      if (dist >= minDist) {
        return;
      }

      // Allow walking cleanly straight through the aligned frozen Target Gear safe boarding gap!
      if (gear.role === "target" && gear.frozen && canSafelyCross(gear).ok && Math.abs(dy) <= 18) {
        if (Math.abs(player.vx) > 25 && Math.random() < 0.25) {
          spawnSparks(player.x, player.y + player.h, 0, -1, 1, "#c9ffff");
        }
        return;
      }

      const nx = dist > 0.001 ? dx / dist : -1;
      const ny = dist > 0.001 ? dy / dist : 0;
      const push = minDist - dist;
      player.x += nx * push;
      player.y += ny * push * 0.55;

      if (gear.frozen || gear.frozenByTrain) {
        // Gentle non-harmful bump against a frozen gear rim outside the safe gap
        if (player.vx * nx < 0) {
          player.vx = 0;
        }
      } else {
        // Safe knockback deflect away from spinning gear teeth
        player.vx = nx * 210;
        player.vy = Math.min(player.vy, -135);
        player.grounded = false;
        player.hurtFlash = 0.7;
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.7);
        if (player.deflectCooldown <= 0) {
          player.deflectCooldown = 0.45;
          spawnSparks(gear.x + nx * gear.outerRadius, gear.y + ny * gear.outerRadius, nx, ny, 7, COLORS.coral);
          spawnRipple(player.x, player.y + player.h / 2, 12, COLORS.coral);
          gameStatus.textContent = gear.role === "target"
            ? `Deflected safely from spinning ${gear.label}. Freeze it at the safe gap to cross.`
            : `Deflected safely from spinning ${gear.label}.`;
        }
      }
    });

    // Final arena horizontal clamp after gear pushback
    player.x = Math.max(GEAR_ARENA.left + halfW, Math.min(GEAR_ARENA.right - halfW, player.x));

    // Running animation & subtle ink-dust trail
    if (Math.abs(player.vx) > 20 && player.grounded) {
      player.runPhase += dt * Math.abs(player.vx) * 0.085;
      player.stepDustTimer -= dt;
      if (player.stepDustTimer <= 0) {
        player.stepDustTimer = isHighFriction ? 0.085 : isZeroFriction ? 0.055 : 0.14;
        if (isZeroFriction) {
          sparks.push({
            x: player.x - player.facing * 5,
            y: player.y + player.h - 1,
            vx: -player.vx * 0.18 + (Math.random() - 0.5) * 20,
            vy: -12 - Math.random() * 20,
            life: 0.26,
            maxLife: 0.26,
            color: "rgba(186, 244, 255, 0.9)",
            size: 2.2,
            shape: "frost",
          });
        } else {
          spawnSparks(
            player.x - player.facing * 4,
            player.y + player.h,
            -player.facing,
            isHighFriction ? -0.55 : -0.35,
            isHighFriction ? 2 : 1,
            isHighFriction ? "rgba(240, 160, 84, 0.85)" : "rgba(216, 200, 164, 0.55)",
          );
        }
      }
    } else if (player.grounded) {
      player.runPhase *= 0.85;
    }

    updatePlayerScarf(dt, time);
  }

  function updatePlayerScarf(dt, time) {
    if (!player || !player.scarf.length) {
      return;
    }
    const anchorX = player.x - player.facing * 2;
    const anchorY = player.y + (player.crouching ? 13 : 10);
    player.scarf[0].x = anchorX;
    player.scarf[0].y = anchorY;
    for (let i = 1; i < player.scarf.length; i += 1) {
      const prev = player.scarf[i - 1];
      const curr = player.scarf[i];
      const targetX = prev.x - player.facing * 4.2 - player.vx * 0.012;
      const sway = Math.sin(time * 0.008 + i * 0.9) * 1.1;
      const targetY = prev.y + 0.6 + sway - player.vy * 0.004;
      const follow = Math.min(1, dt * 18);
      curr.x += (targetX - curr.x) * follow;
      curr.y += (targetY - curr.y) * follow;
    }
  }
  let crossingState = {
    active: false,
    progress: 0,
    duration: 0.68,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    side: "left",
    trail: [],
    blockedFlash: 0,
    blockedReason: "",
    targetId: "",
  };

  function getBoardingEndpoints(target) {
    return {
      left: { x: GRID_OBSTACLE.right + 8, y: target.y },
      right: { x: target.x + target.outerRadius + 24, y: target.y },
    };
  }

  function canSafelyCross(target = getCurrentTargetGear()) {
    if (
      !target
      || !freezeState
      || !freezeState.active
      || freezeState.gearId !== target.id
      || !target.frozen
    ) {
      return { ok: false, reason: "Freeze gear at safe gap first" };
    }
    if (freezeState.lockProgress < 0.96) {
      return { ok: false, reason: "Gear still locking into position" };
    }
    const diff = Math.abs(normalizeAngle(target.angle - freezeState.safeAngle));
    if (diff > 0.12) {
      return { ok: false, reason: "Safe gap not aligned with dock" };
    }
    if (crossingState.active) {
      return { ok: false, reason: "Crossing in progress" };
    }
    return { ok: true, reason: "Safe boarding gap locked open" };
  }

  function attemptCrossing(target = getCurrentTargetGear()) {
    const now = performance.now();
    if (!target) {
      return;
    }
    if (crossedTargetIds.has(target.id)) {
      gameStatus.textContent = `${target.label} lane already crossed.`;
      return;
    }
    crossingState.targetId = target.id;
    const check = canSafelyCross(target);
    const docks = getBoardingEndpoints(target);
    const origin = crossingState.side === "left" ? docks.left : docks.right;
    const destination = crossingState.side === "left" ? docks.right : docks.left;

    if (!check.ok) {
      crossingState.blockedFlash = 1;
      crossingState.blockedReason = check.reason;
      screenShake = 5.5;
      frameGlow = { color: "coral", strength: 0.75 };
      spawnRipple(origin.x, origin.y, 16, COLORS.coral);
      spawnSparks(
        origin.x,
        origin.y,
        crossingState.side === "left" ? -1 : 1,
        0,
        9,
        COLORS.coral,
      );
      strobeFeedback = {
        correct: false,
        perfect: false,
        title: "CROSSING BLOCKED",
        detail: check.reason,
        x: target.x,
        y: target.y - target.outerRadius - 28,
        duration: 1400,
        until: now + 1400,
      };
      gameStatus.textContent = `Crossing blocked. ${check.reason}.`;
      return;
    }

    // Keep the gear safely frozen until the crossing finishes
    if (freezeState && freezeState.gearId === target.id && freezeState.lockUntil < now + 950) {
      freezeState.lockUntil = now + 950;
    }
    crossingState.active = true;
    crossingState.progress = 0;
    crossingState.startX = origin.x;
    crossingState.startY = origin.y;
    crossingState.endX = destination.x;
    crossingState.endY = destination.y;
    crossingState.trail = [];
    spawnRipple(origin.x, origin.y, 12, "#e2ffff");
    gameStatus.textContent = "Crossing through the frozen safe boarding gap...";
  }

  function freezeGearTrain(target, safeAngle, now) {
    const duration = levels[selectedLevel].freezeMs;
    const angleDelta = normalizeAngle(safeAngle - target.angle);
    gamePhase = won ? GAME_PHASE.SOLVED : GAME_PHASE.FROZEN;
    freezeCount += 1;
    freezeState = {
      active: true,
      gearId: target.id,
      startAngle: target.angle,
      angleDelta,
      safeAngle,
      startTime: now,
      duration,
      lockUntil: now + duration,
      minReleaseAt: now + 420,
      lockProgress: 0,
    };

    target.frozen = true;
    target.frozenByTrain = false;
    target.preFreezeSpeed = target.angularVelocity || target.baseSpeed;
    target.angularVelocity = 0;
    target.vx = 0;
    target.vy = 0;
    target.ghosts = [];

    // Lock all directly meshed gears in the train so the boarding gap stays stable
    const visited = new Set([target.id]);
    const queue = [target];
    while (queue.length > 0) {
      const current = queue.shift();
      current.meshedIds.forEach((neighborId) => {
        if (visited.has(neighborId)) {
          return;
        }
        const neighbor = gears.find((g) => g.id === neighborId);
        if (!neighbor) {
          return;
        }
        visited.add(neighborId);
        neighbor.frozenByTrain = true;
        neighbor.preFreezeSpeed = neighbor.angularVelocity || neighbor.baseSpeed;
        neighbor.angularVelocity = 0;
        neighbor.vx = 0;
        neighbor.vy = 0;
        queue.push(neighbor);
      });
    }

    // Burst frost crystal particles radially around the frozen Target Gear
    for (let i = 0; i < 18; i += 1) {
      if (sparks.length > 160) {
        sparks.shift();
      }
      const a = (i * Math.PI * 2) / 18 + (Math.random() - 0.5) * 0.2;
      const spd = 65 + Math.random() * 145;
      sparks.push({
        x: target.x + Math.cos(a) * (target.innerRadius + 4),
        y: target.y + Math.sin(a) * (target.innerRadius + 4),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.48 + Math.random() * 0.36,
        maxLife: 0.84,
        color: i % 2 === 0 ? "#d9ffff" : COLORS.cyan,
        size: 3 + Math.random() * 2.5,
        shape: "frost",
      });
    }
    spawnRipple(target.x, target.y, target.outerRadius * 0.55, "#d8ffff");
    spawnRipple(target.x, target.y, target.outerRadius * 0.9, COLORS.cyan);
  }

  function unfreezeGears(now, announce = true) {
    if (!freezeState || !freezeState.active) {
      return;
    }
    freezeState = null;
    gears.forEach((gear) => {
      if (gear.frozen || gear.frozenByTrain) {
        const restore = gear.preFreezeSpeed || gear.baseSpeed;
        gear.frozen = false;
        gear.frozenByTrain = false;
        gear.angularVelocity = restore * 0.35;
        gear.thawSpinup = 1;
        if (gear.role === "target") {
          spawnRipple(gear.x, gear.y, gear.outerRadius * 0.75, COLORS.gold);
        }
      }
    });
    gamePhase = won ? GAME_PHASE.SOLVED : GAME_PHASE.AIMING;
    if (announce) {
      frameGlow = { color: "cyan", strength: 0.45 };
      gameStatus.textContent = "Boarding window closed. Target gear thawed and spinning again.";
    }
  }

  function normalizeAngle(angle) {
    return ((((angle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  }

  function getTargetGears() {
    return gears.filter((gear) => gear.role === "target");
  }

  function getTargetGear() {
    return getTargetGears()[0] || null;
  }

  function getRequiredTargetGear() {
    const targets = getTargetGears();
    return selectedLevel === 1
      ? targets.find((target) => !crossedTargetIds.has(target.id)) || null
      : targets[0] || null;
  }

  function getCurrentTargetGear() {
    if (freezeState && freezeState.active) {
      const frozenTarget = gears.find((gear) => gear.id === freezeState.gearId);
      if (frozenTarget) {
        return frozenTarget;
      }
    }
    return getRequiredTargetGear();
  }

  function haveAllTargetGapsBeenCrossed() {
    return selectedLevel !== 1
      || getTargetGears().every((target) => crossedTargetIds.has(target.id));
  }

  function getStrobeAlignmentState(targetOverride = null) {
    const hit = castBeamHit();
    const target = targetOverride
      || (hit.gear && hit.gear.role === "target" ? hit.gear : getCurrentTargetGear() || getTargetGear());
    if (!target) {
      return {
        hit,
        target: null,
        gateAngle: Math.PI,
        signedDiff: 0,
        signedDeg: 0,
        absDeg: 180,
        timingSign: 0,
        windowDeg: levels[selectedLevel].strokeWindowDeg,
        perfectDeg: levels[selectedLevel].perfectDeg,
        aimedAtTarget: false,
        inWindow: false,
        isPerfect: false,
        readyToFlash: false,
      };
    }

    const gateAngle = Math.atan2(hit.muzzle.y - target.y, hit.muzzle.x - target.x);
    const signedDiff = normalizeAngle(target.angle - gateAngle);
    const signedDeg = (signedDiff * 180) / Math.PI;
    const absDeg = Math.abs(signedDeg);
    const dir = Math.sign(target.angularVelocity) || 1;
    const timingSign = signedDiff * dir;
    const speedGraceDeg = (Math.abs(target.angularVelocity) * 0.016 * 180) / Math.PI;
    const windowDeg = levels[selectedLevel].strokeWindowDeg + speedGraceDeg;
    const perfectDeg = levels[selectedLevel].perfectDeg + speedGraceDeg * 0.5;
    const aimedAtTarget = Boolean(hit.gear && hit.gear.id === target.id && hit.gear.role === "target");
    const inWindow = absDeg <= windowDeg;
    const isPerfect = absDeg <= perfectDeg;

    return {
      hit,
      target,
      gateAngle,
      signedDiff,
      signedDeg,
      absDeg,
      timingSign,
      windowDeg,
      perfectDeg,
      aimedAtTarget,
      inWindow,
      isPerfect,
      readyToFlash: aimedAtTarget && inWindow,
    };
  }

  function makeGear({
    id,
    label,
    x,
    y,
    teeth,
    spokes,
    angularVelocity,
    angle = 0,
    role = "idler",
    accent = "gold",
  }) {
    const pitchRadius = (teeth * GEAR_MODULE) / 2;
    const outerRadius = pitchRadius + GEAR_MODULE;
    const innerRadius = pitchRadius - GEAR_MODULE * 1.25;
    const hubRadius = Math.max(7, innerRadius * 0.34);
    return {
      id,
      label,
      x,
      y,
      vx: 0,
      vy: 0,
      teeth,
      spokes,
      pitchRadius,
      outerRadius,
      innerRadius,
      collisionRadius: outerRadius,
      hubRadius,
      angle,
      angularVelocity,
      baseSpeed: angularVelocity,
      role,
      accent,
      litUntil: 0,
      collisionFlash: 0,
      meshFlash: 0,
      boostFlash: 0,
      frozen: false,
      frozenByTrain: false,
      preFreezeSpeed: angularVelocity,
      thawSpinup: 0,
      ghosts: [],
      collidingIds: new Set(),
      meshedIds: new Set(),
    };
  }

  function meshedAngle(parent, childTeeth, theta) {
    return theta + Math.PI + Math.PI / childTeeth - (parent.angle - theta) * (parent.teeth / childTeeth);
  }

  function resetGears() {
    sparks = [];
    gearRipples = [];
    meshContacts = [];
    wallFlashes = { left: 0, right: 0, top: 0, bottom: 0, grid: 0, emitter: 0 };
    hoveredGear = null;
    draggedGear = null;
    lastBeamHit = null;
    strobeHits = 0;
    strobeMisses = 0;
    strobeStreak = 0;
    strobeCooldownUntil = 0;
    strobeFeedback = null;
    capturedStroke = null;
    screenShake = 0;
    frameGlow = { color: "cyan", strength: 0 };
    gamePhase = GAME_PHASE.AIMING;
    freezeState = null;
    freezeCount = 0;
    safeCrossings = 0;
    crossedTargetIds = new Set();
    crossingState = {
      active: false,
      progress: 0,
      duration: 0.68,
      startX: 0,
      startY: 0,
      endX: 0,
      endY: 0,
      side: "left",
      trail: [],
      blockedFlash: 0,
      blockedReason: "",
      targetId: "",
    };

    const target = makeGear({
      id: "target",
      label: selectedLevel === 1 ? "TARGET A · LOWER" : "TARGET GEAR",
      x: TARGET_GEAR.x,
      y: TARGET_GEAR.y,
      teeth: 12,
      spokes: 6,
      angularVelocity: 5.2,
      angle: Math.PI - 1.75,
      role: "target",
      accent: "cyan",
    });

    const tRelay = (-120 * Math.PI) / 180;
    const relayPitch = (10 * GEAR_MODULE) / 2;
    const relayDist = target.pitchRadius + relayPitch;
    const relay = makeGear({
      id: "relay",
      label: "RELAY",
      x: target.x + Math.cos(tRelay) * relayDist,
      y: target.y + Math.sin(tRelay) * relayDist,
      teeth: 10,
      spokes: 5,
      angularVelocity: -(target.angularVelocity * target.teeth) / 10,
      angle: meshedAngle(target, 10, tRelay),
      role: "relay",
      accent: "gold",
    });

    const tDrive = (-42 * Math.PI) / 180;
    const drivePitch = (16 * GEAR_MODULE) / 2;
    const driveDist = relay.pitchRadius + drivePitch;
    const drive = makeGear({
      id: "drive",
      label: "DRIVE",
      x: relay.x + Math.cos(tDrive) * driveDist,
      y: relay.y + Math.sin(tDrive) * driveDist,
      teeth: 16,
      spokes: 4,
      angularVelocity: -(relay.angularVelocity * relay.teeth) / 16,
      angle: meshedAngle(relay, 16, tDrive),
      role: "driver",
      accent: "gold",
    });

    const tPinion = (-126 * Math.PI) / 180;
    const pinionPitch = (8 * GEAR_MODULE) / 2;
    const pinionDist = drive.pitchRadius + pinionPitch;
    const pinion = makeGear({
      id: "pinion",
      label: "PINION",
      x: drive.x + Math.cos(tPinion) * pinionDist,
      y: drive.y + Math.sin(tPinion) * pinionDist,
      teeth: 8,
      spokes: 4,
      angularVelocity: -(drive.angularVelocity * drive.teeth) / 8,
      angle: meshedAngle(drive, 8, tPinion),
      role: "pinion",
      accent: "cyan",
    });

    const tSpur = (126 * Math.PI) / 180;
    const spurPitch = (8 * GEAR_MODULE) / 2;
    const spurDist = target.pitchRadius + spurPitch;
    const spur = makeGear({
      id: "spur",
      label: "SPUR",
      x: target.x + Math.cos(tSpur) * spurDist,
      y: target.y + Math.sin(tSpur) * spurDist,
      teeth: 8,
      spokes: 3,
      angularVelocity: -(target.angularVelocity * target.teeth) / 8,
      angle: meshedAngle(target, 8, tSpur),
      role: "pinion",
      accent: "gold",
    });

    const flywheel = makeGear({
      id: "flywheel",
      label: "FLYWHEEL",
      x: 166,
      y: 248,
      teeth: 12,
      spokes: 6,
      angularVelocity: 6.4,
      angle: 0.25,
      role: "driver",
      accent: "gold",
    });

    const tEsc = (30 * Math.PI) / 180;
    const escPitch = (8 * GEAR_MODULE) / 2;
    const escDist = flywheel.pitchRadius + escPitch;
    const escapement = makeGear({
      id: "escapement",
      label: "TURBO",
      x: flywheel.x + Math.cos(tEsc) * escDist,
      y: flywheel.y + Math.sin(tEsc) * escDist,
      teeth: 8,
      spokes: 4,
      angularVelocity: -(flywheel.angularVelocity * flywheel.teeth) / 8,
      angle: meshedAngle(flywheel, 8, tEsc),
      role: "pinion",
      accent: "cyan",
    });

    gears = [target, relay, drive, pinion, spur, flywheel, escapement];
    if (selectedLevel === 1) {
      gears.push(makeGear({
        id: "target-upper",
        label: "TARGET B · UPPER",
        x: UPPER_TARGET_GEAR.x,
        y: UPPER_TARGET_GEAR.y,
        teeth: 12,
        spokes: 6,
        angularVelocity: -4.4,
        angle: Math.PI + 0.6,
        role: "target",
        accent: "gold",
      }));
    }
    const gearSpeedFactor = levels[selectedLevel].gearSpeedFactor || 1;
    gears.forEach((gear) => {
      gear.angularVelocity *= gearSpeedFactor;
      gear.baseSpeed *= gearSpeedFactor;
      gear.preFreezeSpeed *= gearSpeedFactor;
    });
  }

  function spawnSparks(x, y, nx, ny, count, color) {
    for (let i = 0; i < count; i += 1) {
      if (sparks.length > 140) {
        sparks.shift();
      }
      const spread = (Math.random() - 0.5) * 1.9;
      const baseAngle = Math.atan2(ny, nx) + spread;
      const speed = 70 + Math.random() * 190;
      sparks.push({
        x,
        y,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        life: 0.22 + Math.random() * 0.28,
        maxLife: 0.5,
        color,
        size: 1.5 + Math.random() * 1.8,
      });
    }
  }

  function spawnRipple(x, y, radius, color) {
    gearRipples.push({
      x,
      y,
      radius,
      life: 0.42,
      maxLife: 0.42,
      color,
    });
  }

  function clampAngular(omega) {
    return Math.max(-MAX_ANGULAR_SPEED, Math.min(MAX_ANGULAR_SPEED, omega));
  }

  function updateGearPhysics(dt, time) {
    Object.keys(wallFlashes).forEach((key) => {
      wallFlashes[key] = Math.max(0, wallFlashes[key] - dt * 3.5);
    });

    if (freezeState && freezeState.active) {
      const elapsedLock = time - freezeState.startTime;
      const t = Math.max(0, Math.min(1, elapsedLock / FREEZE_LOCK_ANIM_MS));
      freezeState.lockProgress = 1 - Math.pow(1 - t, 3);
      if (time >= freezeState.lockUntil && !crossingState.active) {
        unfreezeGears(time, true);
      }
    }

    // Update crossing marker & safe-gap trail animation
    crossingState.blockedFlash = Math.max(0, crossingState.blockedFlash - dt * 2.8);
    if (crossingState.active) {
      crossingState.progress = Math.min(1, crossingState.progress + dt / crossingState.duration);
      const ease = crossingState.progress < 0.5
        ? 4 * crossingState.progress * crossingState.progress * crossingState.progress
        : 1 - Math.pow(-2 * crossingState.progress + 2, 3) / 2;
      const cx = crossingState.startX + (crossingState.endX - crossingState.startX) * ease;
      const cy = crossingState.startY + (crossingState.endY - crossingState.startY) * ease;
      crossingState.trail.unshift({ x: cx, y: cy, life: 0.34 });
      if (crossingState.trail.length > 18) {
        crossingState.trail.pop();
      }
      if (crossingState.progress >= 1) {
        crossingState.active = false;
        crossingState.side = crossingState.side === "left" ? "right" : "left";
        safeCrossings += 1;
        const crossedTarget = gears.find((gear) => gear.id === crossingState.targetId);
        if (player) {
          player.x = cx;
          player.y = (crossedTarget ? crossedTarget.y : 444) - player.h;
          player.vx = 0;
          player.vy = 0;
          player.grounded = true;
        }
        spawnRipple(cx, cy, 24, "#b8fff0");
        spawnSparks(cx, cy, crossingState.side === "right" ? 1 : -1, 0, 14, COLORS.gold);
        frameGlow = { color: "cyan", strength: 0.9 };
        strobeFeedback = {
          correct: true,
          perfect: true,
          title: "SAFE CROSSING!",
          detail: `Crossed safely ×${safeCrossings}`,
          x: cx,
          y: cy - 42,
          duration: 1600,
          until: time + 1600,
        };
        gameStatus.textContent = `Safe crossing complete! Total crossings: ${safeCrossings}.`;
        if (selectedLevel === 1 && crossedTarget) {
          crossedTargetIds.add(crossedTarget.id);
          unfreezeGears(time, false);
          const nextTarget = getRequiredTargetGear();
          if (nextTarget) {
            gameStatus.textContent = `${crossedTarget.label} crossed. Now freeze and cross ${nextTarget.label}.`;
          } else if (hasWon() && haveAllTargetGapsBeenCrossed()) {
            won = true;
            gamePhase = GAME_PHASE.SOLVED;
            gameStatus.textContent = "Both target gaps crossed and the ink route is complete. Split Circuit cleared!";
          } else {
            gameStatus.textContent = "Both target gaps crossed. Connect the ink route to complete Split Circuit.";
          }
        }
        if (selectedLevel === 0 && tutorialPhase === TUTORIAL_PHASE.CROSS) {
          tutorialPhase = TUTORIAL_PHASE.SPILLS;
          tutorialSpillStartedAt = time;
          gameStatus.textContent = "Nice crossing. One blot will cycle first; wait for its dark stain to fade before walking through.";
        }
        crossingState.targetId = "";
      }
    }
    crossingState.trail.forEach((pt) => {
      pt.life -= dt;
    });
    crossingState.trail = crossingState.trail.filter((pt) => pt.life > 0);

    gears.forEach((gear) => {
      gear.collisionFlash = Math.max(0, gear.collisionFlash - dt * 3.2);
      gear.meshFlash = Math.max(0, gear.meshFlash - dt * 3.2);
      gear.boostFlash = Math.max(0, gear.boostFlash - dt * 2.5);
      gear.collidingIds.clear();
      gear.meshedIds.clear();

      if (gear.frozen && freezeState && freezeState.active) {
        gear.angle = freezeState.startAngle + freezeState.angleDelta * freezeState.lockProgress;
        gear.angularVelocity = 0;
        gear.vx = 0;
        gear.vy = 0;
      } else if (gear.frozenByTrain && freezeState && freezeState.active) {
        gear.angularVelocity = 0;
        gear.vx = 0;
        gear.vy = 0;
      } else if (!gearsPaused) {
        const gearFactor = roomFriction === "high"
          ? HIGH_FRICTION_GEAR_FACTOR
          : roomFriction === "zero"
            ? ZERO_FRICTION_GEAR_FACTOR
            : 1;
        const targetSpin = gear.baseSpeed * gearFactor;
        if (gear.thawSpinup > 0) {
          gear.thawSpinup = Math.max(0, gear.thawSpinup - dt * 1.4);
          gear.angularVelocity += (targetSpin - gear.angularVelocity) * Math.min(1, dt * 4.2);
        }
        gear.angle += gear.angularVelocity * dt;
        const speedDiff = targetSpin - gear.angularVelocity;
        if (roomFriction !== "normal" || Math.abs(gear.angularVelocity) > Math.abs(targetSpin)) {
          const dampRate = roomFriction === "high" ? 1.85 : roomFriction === "zero" ? 0.18 : 0.45;
          gear.angularVelocity += speedDiff * Math.min(1, dt * dampRate);
        }
      }

      if (gear !== draggedGear && !gear.frozen && !gear.frozenByTrain) {
        gear.x += gear.vx * dt;
        gear.y += gear.vy * dt;
        const damping = Math.pow(roomFriction === "high" ? 0.008 : roomFriction === "zero" ? 0.72 : 0.06, dt);
        gear.vx *= damping;
        gear.vy *= damping;
        if (Math.abs(gear.vx) < 2) {
          gear.vx = 0;
        }
        if (Math.abs(gear.vy) < 2) {
          gear.vy = 0;
        }
      }

      if (time < gear.litUntil) {
        if (gear.ghosts.length === 0 || Math.abs(gear.angle - gear.ghosts[0].angle) > 0.11) {
          gear.ghosts.unshift({ angle: gear.angle, life: 0.24 });
          if (gear.ghosts.length > 4) {
            gear.ghosts.pop();
          }
        }
      }
      gear.ghosts.forEach((g) => {
        g.life -= dt;
      });
      gear.ghosts = gear.ghosts.filter((g) => g.life > 0);
    });

    meshContacts = [];

    // Resolve gear-to-wall, gear-to-grid, and gear-to-emitter collision boundaries
    gears.forEach((gear) => {
      const r = gear.outerRadius;
      if (gear.x - r < GEAR_ARENA.left) {
        gear.x = GEAR_ARENA.left + r;
        if (Math.abs(gear.vx) > 25) {
          spawnSparks(GEAR_ARENA.left, gear.y, 1, 0, 5, COLORS.coral);
        }
        gear.vx = Math.abs(gear.vx) * 0.55;
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.75);
        wallFlashes.left = 1;
      }
      if (gear.x + r > GEAR_ARENA.right) {
        gear.x = GEAR_ARENA.right - r;
        if (Math.abs(gear.vx) > 25) {
          spawnSparks(GEAR_ARENA.right, gear.y, -1, 0, 5, COLORS.coral);
        }
        gear.vx = -Math.abs(gear.vx) * 0.55;
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.75);
        wallFlashes.right = 1;
      }
      if (gear.y - r < GEAR_ARENA.top) {
        gear.y = GEAR_ARENA.top + r;
        if (Math.abs(gear.vy) > 25) {
          spawnSparks(gear.x, GEAR_ARENA.top, 0, 1, 5, COLORS.coral);
        }
        gear.vy = Math.abs(gear.vy) * 0.55;
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.75);
        wallFlashes.top = 1;
      }
      if (gear.y + r > GEAR_ARENA.bottom) {
        gear.y = GEAR_ARENA.bottom - r;
        if (Math.abs(gear.vy) > 25) {
          spawnSparks(gear.x, GEAR_ARENA.bottom, 0, -1, 5, COLORS.coral);
        }
        gear.vy = -Math.abs(gear.vy) * 0.55;
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.75);
        wallFlashes.bottom = 1;
      }

      // Grid rectangle obstacle collision
      const closestX = Math.max(GRID_OBSTACLE.left, Math.min(gear.x, GRID_OBSTACLE.right));
      const closestY = Math.max(GRID_OBSTACLE.top, Math.min(gear.y, GRID_OBSTACLE.bottom));
      const gdx = gear.x - closestX;
      const gdy = gear.y - closestY;
      const gDist = Math.hypot(gdx, gdy);
      if (gDist < r) {
        let nx = 0;
        let ny = 0;
        let overlap = r - gDist;
        if (gDist > 0.001) {
          nx = gdx / gDist;
          ny = gdy / gDist;
        } else {
          const toLeft = gear.x - GRID_OBSTACLE.left;
          const toRight = GRID_OBSTACLE.right - gear.x;
          const toTop = gear.y - GRID_OBSTACLE.top;
          const toBottom = GRID_OBSTACLE.bottom - gear.y;
          const minSide = Math.min(toLeft, toRight, toTop, toBottom);
          if (minSide === toLeft) {
            nx = -1;
            overlap = r + toLeft;
          } else if (minSide === toRight) {
            nx = 1;
            overlap = r + toRight;
          } else if (minSide === toTop) {
            ny = -1;
            overlap = r + toTop;
          } else {
            ny = 1;
            overlap = r + toBottom;
          }
        }
        gear.x += nx * overlap;
        gear.y += ny * overlap;
        const vn = gear.vx * nx + gear.vy * ny;
        if (vn < 0) {
          gear.vx -= 1.55 * vn * nx;
          gear.vy -= 1.55 * vn * ny;
          if (-vn > 30) {
            spawnSparks(closestX, closestY, nx, ny, 5, COLORS.gold);
          }
        }
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.85);
        wallFlashes.grid = 1;
      }

      // Flash emitter circular obstacle collision
      const edx = gear.x - EMITTER_OBSTACLE.x;
      const edy = gear.y - EMITTER_OBSTACLE.y;
      const eDist = Math.hypot(edx, edy);
      const minEDist = r + EMITTER_OBSTACLE.radius;
      if (eDist < minEDist) {
        const nx = eDist > 0.001 ? edx / eDist : 0;
        const ny = eDist > 0.001 ? edy / eDist : -1;
        gear.x += nx * (minEDist - eDist);
        gear.y += ny * (minEDist - eDist);
        const vn = gear.vx * nx + gear.vy * ny;
        if (vn < 0) {
          gear.vx -= 1.5 * vn * nx;
          gear.vy -= 1.5 * vn * ny;
          if (-vn > 25) {
            spawnSparks(
              EMITTER_OBSTACLE.x + nx * EMITTER_OBSTACLE.radius,
              EMITTER_OBSTACLE.y + ny * EMITTER_OBSTACLE.radius,
              nx,
              ny,
              5,
              COLORS.cyan,
            );
          }
        }
        gear.collisionFlash = Math.max(gear.collisionFlash, 0.85);
        wallFlashes.emitter = 1;
      }
    });

    // Resolve gear-to-gear pitch-circle collision & outer-tooth meshing boundaries
    for (let i = 0; i < gears.length; i += 1) {
      for (let j = i + 1; j < gears.length; j += 1) {
        const a = gears[i];
        const b = gears[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const pitchSum = a.pitchRadius + b.pitchRadius;
        const outerSum = a.outerRadius + b.outerRadius;
        const nx = dist > 0.001 ? dx / dist : 1;
        const ny = dist > 0.001 ? dy / dist : 0;

        if (dist < pitchSum) {
          // Solid core collision! Push gears apart so pitch boundaries never penetrate
          const overlap = pitchSum - dist;
          const aShare = a === draggedGear ? 0 : b === draggedGear ? 1 : 0.5;
          const bShare = 1 - aShare;
          a.x -= nx * overlap * aShare;
          a.y -= ny * overlap * aShare;
          b.x += nx * overlap * bShare;
          b.y += ny * overlap * bShare;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const impulse = -0.82 * vn;
            if (a !== draggedGear) {
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
            }
            if (b !== draggedGear) {
              b.vx += impulse * nx;
              b.vy += impulse * ny;
            }
          }

          a.collisionFlash = 1;
          b.collisionFlash = 1;
          a.collidingIds.add(b.id);
          b.collidingIds.add(a.id);

          const contactX = a.x + nx * a.pitchRadius;
          const contactY = a.y + ny * a.pitchRadius;
          meshContacts.push({ x: contactX, y: contactY, nx, ny, colliding: true, a, b });

          if (overlap > 1.2 || -vn > 28) {
            spawnSparks(contactX, contactY, -ny, nx, 4, COLORS.coral);
          }
        }

        if (dist <= outerSum + 1) {
          // Tooth-sweep mesh / engagement zone!
          a.meshedIds.add(b.id);
          b.meshedIds.add(a.id);
          a.meshFlash = Math.max(a.meshFlash, 0.65);
          b.meshFlash = Math.max(b.meshFlash, 0.65);

          const contactX = a.x + nx * (a.pitchRadius * (dist / pitchSum));
          const contactY = a.y + ny * (a.pitchRadius * (dist / pitchSum));
          if (dist >= pitchSum) {
            meshContacts.push({ x: contactX, y: contactY, nx, ny, colliding: false, a, b });
          }

          // Transfer fast tangential spin across meshed teeth
          if (!gearsPaused && !a.frozen && !b.frozen && !a.frozenByTrain && !b.frozenByTrain) {
            const relSpeedA = Math.abs(a.angularVelocity);
            const relSpeedB = Math.abs(b.angularVelocity);
            const targetBFromA = -(a.angularVelocity * a.teeth) / b.teeth;
            const targetAFromB = -(b.angularVelocity * b.teeth) / a.teeth;
            const couple = Math.min(1, dt * 11);
            if (a.boostFlash > b.boostFlash + 0.05 || (a === draggedGear && b !== draggedGear)) {
              b.angularVelocity = clampAngular(b.angularVelocity + (targetBFromA - b.angularVelocity) * couple);
            } else if (b.boostFlash > a.boostFlash + 0.05 || (b === draggedGear && a !== draggedGear)) {
              a.angularVelocity = clampAngular(a.angularVelocity + (targetAFromB - a.angularVelocity) * couple);
            } else {
              const blendA = relSpeedA >= relSpeedB ? 0.2 : 0.7;
              const blendB = 1 - blendA;
              a.angularVelocity = clampAngular(a.angularVelocity + (targetAFromB - a.angularVelocity) * couple * blendA);
              b.angularVelocity = clampAngular(b.angularVelocity + (targetBFromA - b.angularVelocity) * couple * blendB);
            }

            if (Math.random() < 0.09 && Math.max(relSpeedA, relSpeedB) > 9.5) {
              spawnSparks(contactX, contactY, -ny, nx, 1, COLORS.gold);
            }
          }
        }
      }
    }

    // Update particles & ripples
    sparks.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);
      p.life -= dt;
    });
    sparks = sparks.filter((p) => p.life > 0);

    gearRipples.forEach((rp) => {
      rp.radius += 120 * dt;
      rp.life -= dt;
    });
    gearRipples = gearRipples.filter((rp) => rp.life > 0);
  }

  function findGearAt(point, padding = 6) {
    let found = null;
    let bestDist = Infinity;
    gears.forEach((gear) => {
      const dist = Math.hypot(point.x - gear.x, point.y - gear.y);
      if (dist <= gear.outerRadius + padding && dist < bestDist) {
        bestDist = dist;
        found = gear;
      }
    });
    return found;
  }

  function castBeamHit() {
    const muzzle = {
      x: RIG_ORIGIN.x + Math.cos(aimAngle) * 78,
      y: RIG_ORIGIN.y + Math.sin(aimAngle) * 78,
    };
    const dx = Math.cos(aimAngle);
    const dy = Math.sin(aimAngle);
    let bestT = 720;
    let hitGear = null;

    gears.forEach((gear) => {
      const fx = muzzle.x - gear.x;
      const fy = muzzle.y - gear.y;
      const r = gear.outerRadius;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - r * r;
      const discriminant = b * b - 4 * c;
      if (discriminant < 0) {
        return;
      }
      const sqrtD = Math.sqrt(discriminant);
      const t1 = (-b - sqrtD) / 2;
      const t2 = (-b + sqrtD) / 2;
      const hitT = t1 > 0 ? t1 : t2 > 0 ? t2 : -1;
      if (hitT > 0 && hitT < bestT) {
        bestT = hitT;
        hitGear = gear;
      }
    });

    return {
      muzzle,
      endpoint: { x: muzzle.x + dx * bestT, y: muzzle.y + dy * bestT },
      distance: bestT,
      gear: hitGear,
    };
  }

  function rotate(direction, turns) {
    return (direction + turns + 4) % 4;
  }

  function resetPuzzle() {
    tiles = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null),
    );
    route.forEach(({ row, column, exits }) => {
      const { minTurns, maxTurns } = levels[selectedLevel];
      const turns = Math.floor(Math.random() * (maxTurns - minTurns + 1)) + minTurns;
      tiles[row][column] = {
        exits: exits.map((direction) => rotate(direction, turns)),
        target: exits,
      };
    });
    moves = 0;
    won = false;
    selectedCell = { row: 2, column: 0 };
    flashUntil = 0;
    gearLitUntil = 0;
    aimAngle = 0;
    if (selectedLevel === 0) {
      aimAngle = -AIM_STEP * 4;
      tutorialPhase = TUTORIAL_PHASE.AIM;
    } else {
      tutorialPhase = TUTORIAL_PHASE.COMPLETE;
    }
    tutorialSpillStartedAt = 0;
    rigDragging = false;
    lastFrameTime = 0;
    inkSpillEpoch = performance.now();
    keysHeld.clear();
    resetGears();
    resetPlayer();
    gameStatus.textContent = selectedLevel === 0
      ? "Level I tutorial: use Q/E or drag the emitter to aim at the Target Gear."
      : selectedLevel === 1
        ? "Split Circuit: freeze and cross both target gears. Use F to switch friction and time your route around the ink spills."
        : "Puzzle ready. Use WASD to move and avoid active ink spills, F (or click the friction pill) to toggle High/Zero friction, Q/E to aim, Space to flash, and C to cross when frozen.";
  }

  function getTileCenter(row, column) {
    return {
      x: GRID_X + column * (TILE_SIZE + TILE_GAP) + TILE_SIZE / 2,
      y: GRID_Y + row * (TILE_SIZE + TILE_GAP) + TILE_SIZE / 2,
    };
  }

  function getOpenings(row, column) {
    const tile = tiles[row] && tiles[row][column];
    return tile ? tile.exits : [];
  }

  function hasWon() {
    let row = 2;
    let column = 0;
    let enteringFrom = WEST;
    const visited = new Set();

    while (true) {
      const key = `${row},${column}`;
      const tile = tiles[row] && tiles[row][column];
      if (!tile || visited.has(key) || !tile.exits.includes(enteringFrom)) {
        return false;
      }
      visited.add(key);

      const leaving = tile.exits.find((direction) => direction !== enteringFrom);
      if (leaving === undefined) {
        return false;
      }
      if (row === 2 && column === 4 && leaving === EAST) {
        return true;
      }

      const next = step[leaving];
      const nextRow = row + next.row;
      const nextColumn = column + next.column;
      if (nextRow < 0 || nextRow >= GRID_SIZE || nextColumn < 0 || nextColumn >= GRID_SIZE) {
        return false;
      }
      if (!getOpenings(nextRow, nextColumn).includes(opposite(leaving))) {
        return false;
      }
      row = nextRow;
      column = nextColumn;
      enteringFrom = opposite(leaving);
    }
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    scale = Math.min(bounds.width / WIDTH, bounds.height / HEIGHT);
    offsetX = (bounds.width - WIDTH * scale) / 2;
    offsetY = (bounds.height - HEIGHT * scale) / 2;
  }

  function roundedRect(x, y, width, height, radius, fill, stroke) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.stroke();
    }
  }

  function drawBackground(time) {
    const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, "#101820");
    gradient.addColorStop(0.55, "#18232b");
    gradient.addColorStop(1, "#101820");
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const glowX = 500 + Math.cos(time * 0.00022) * 270;
    const glowY = 330 + Math.sin(time * 0.00025) * 160;
    const glow = context.createRadialGradient(glowX, glowY, 20, glowX, glowY, 430);
    glow.addColorStop(0, "rgba(87, 151, 145, 0.10)");
    glow.addColorStop(1, "rgba(87, 151, 145, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.strokeStyle = "rgba(225, 210, 178, 0.035)";
    context.lineWidth = 1;
    for (let x = 26; x < WIDTH; x += 44) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, HEIGHT);
      context.stroke();
    }
    for (let y = 20; y < HEIGHT; y += 44) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(WIDTH, y);
      context.stroke();
    }
  }

  function drawFrame() {
    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.28)";
    context.shadowBlur = 36;
    roundedRect(78, 42, 844, 636, 28, "rgba(24, 35, 44, 0.92)");
    context.restore();

    if (roomFriction === "high") {
      context.save();
      const resinGrad = context.createLinearGradient(0, 380, 0, 678);
      resinGrad.addColorStop(0, "rgba(240, 155, 72, 0)");
      resinGrad.addColorStop(1, "rgba(240, 155, 72, 0.11)");
      roundedRect(79, 43, 842, 634, 27, resinGrad);
      context.strokeStyle = "rgba(240, 160, 84, 0.48)";
      context.lineWidth = 2;
      roundedRect(79, 43, 842, 634, 27, null, context.strokeStyle);
      context.restore();
    } else if (roomFriction === "zero") {
      context.save();
      const iceGrad = context.createLinearGradient(0, 380, 0, 678);
      iceGrad.addColorStop(0, "rgba(130, 224, 255, 0)");
      iceGrad.addColorStop(1, "rgba(130, 224, 255, 0.12)");
      roundedRect(79, 43, 842, 634, 27, iceGrad);
      context.strokeStyle = "rgba(155, 232, 255, 0.56)";
      context.lineWidth = 2;
      roundedRect(79, 43, 842, 634, 27, null, context.strokeStyle);
      context.restore();
    }

    if (frameGlow.strength > 0.02) {
      context.save();
      const rgb = frameGlow.color === "cyan"
        ? "145, 229, 220"
        : frameGlow.color === "amber"
          ? "240, 160, 84"
          : frameGlow.color === "ice"
            ? "162, 236, 255"
            : "255, 126, 103";
      context.shadowColor = `rgba(${rgb}, ${frameGlow.strength * 0.65})`;
      context.shadowBlur = 24 * frameGlow.strength;
      context.strokeStyle = `rgba(${rgb}, ${0.22 + frameGlow.strength * 0.62})`;
      context.lineWidth = 2.5;
      roundedRect(79, 43, 842, 634, 27, null, context.strokeStyle);
      context.restore();
    }

    context.strokeStyle = "rgba(233, 217, 184, 0.12)";
    context.lineWidth = 1;
    roundedRect(78.5, 42.5, 843, 635, 28, null, context.strokeStyle);
    context.fillStyle = "rgba(233, 217, 184, 0.08)";
    context.fillRect(112, 134, 776, 1);
  }

  function drawHeader(time) {
    context.textAlign = "left";
    context.fillStyle = COLORS.gold;
    context.font = "600 11px 'Segoe UI', sans-serif";
    context.letterSpacing = "3px";
    context.fillText("A LIGHT-ROUTING PUZZLE", 122, 82);
    context.letterSpacing = "0px";

    context.fillStyle = COLORS.inkLight;
    context.font = "600 32px Georgia, serif";
    context.fillText("Calligraphy Stroboscope", 120, 119);

    context.fillStyle = COLORS.muted;
    context.font = "13px 'Segoe UI', sans-serif";
    context.fillText("Align the emitter with the ink stroke on the Target Gear, then flash on the mark.", 121, 159);

    // Compact live Strobe Sync & Freeze State pill in the open center-right header slot
    const isFrozenPhase = gamePhase === GAME_PHASE.FROZEN && freezeState && freezeState.active;
    const freezeRemainSec = isFrozenPhase ? Math.max(0, (freezeState.lockUntil - time) / 1000) : 0;
    const pillFill = isFrozenPhase
      ? "rgba(58, 138, 152, 0.36)"
      : frameGlow.strength > 0.1
        ? frameGlow.color === "cyan"
          ? "rgba(70, 145, 138, 0.28)"
          : "rgba(180, 74, 62, 0.28)"
        : "rgba(20, 30, 38, 0.72)";
    const pillBorder = isFrozenPhase
      ? "rgba(195, 252, 255, 0.85)"
      : frameGlow.strength > 0.1
        ? frameGlow.color === "cyan"
          ? "rgba(145, 229, 220, 0.78)"
          : "rgba(255, 126, 103, 0.78)"
        : "rgba(216, 200, 164, 0.2)";
    roundedRect(524, 73, 198, 43, 12, pillFill, pillBorder);
    context.textAlign = "center";
    context.fillStyle = isFrozenPhase ? "#d8ffff" : COLORS.muted;
    context.font = "600 8.5px 'Segoe UI', sans-serif";
    context.letterSpacing = "1.6px";
    context.fillText(isFrozenPhase ? "BOARDING GAP OPEN" : "STROBE SYNC", 623, 89);
    context.letterSpacing = "0px";
    context.font = "600 11.5px 'Segoe UI', sans-serif";
    context.fillStyle = isFrozenPhase
      ? "#ebffff"
      : frameGlow.strength > 0.1 && frameGlow.color === "coral"
        ? COLORS.coral
        : COLORS.cyan;
    context.fillText(
      isFrozenPhase
        ? `FROZEN ${freezeRemainSec.toFixed(1)}s  ·  LOCKED ×${freezeCount}`
        : `HIT ${String(strobeHits).padStart(2, "0")}  ·  STREAK ${strobeStreak}  ·  MISS ${strobeMisses}`,
      623,
      106,
    );
    context.textAlign = "left";

    const flashing = time < flashUntil;
    const avgRpm = gears.length
      ? Math.round(
        (gears.reduce((sum, g) => sum + Math.abs(g.angularVelocity), 0) / gears.length) * (60 / (Math.PI * 2)),
      )
      : 0;
    const pulse = isFrozenPhase || flashing ? 1 : 0.45 + (Math.sin(time * 0.004) + 1) * 0.2;
    context.globalAlpha = pulse;
    context.fillStyle = isFrozenPhase ? "#e2ffff" : gearsPaused ? COLORS.gold : COLORS.cyan;
    context.beginPath();
    context.arc(853, 84, 4, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = isFrozenPhase ? "#d8ffff" : COLORS.muted;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.textAlign = "right";
    context.letterSpacing = "2px";
    context.fillText(
      isFrozenPhase ? "GEAR FROZEN" : flashing ? "FLASHING" : gearsPaused ? "GEARS PAUSED" : "STROBE READY",
      878,
      88,
    );
    context.letterSpacing = "1.5px";
    context.fillStyle = isFrozenPhase ? COLORS.cyan : showFullBounds ? COLORS.cyan : COLORS.gold;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText(
      isFrozenPhase ? `SAFE GAP · ${freezeRemainSec.toFixed(1)}s` : `${avgRpm} RPM · ${gears.length} GEARS`,
      878,
      108,
    );
    context.letterSpacing = "0px";
    context.textAlign = "left";

    // Clickable room-friction indicator for the High <-> Zero toggle
    const fp = FRICTION_PILL;
    const isHigh = roomFriction === "high";
    const isZero = roomFriction === "zero";
    const fpPulse = isHigh
      ? 0.72 + Math.sin(time * 0.007) * 0.28
      : isZero
        ? 0.78 + Math.sin(time * 0.009) * 0.22
        : 1;
    roundedRect(
      fp.x,
      fp.y,
      fp.w,
      fp.h,
      13,
      isHigh
        ? "rgba(128, 72, 28, 0.44)"
        : isZero
          ? "rgba(38, 102, 134, 0.44)"
          : "rgba(24, 36, 44, 0.76)",
      isHigh
        ? `rgba(240, 160, 84, ${0.72 * fpPulse + 0.2})`
        : isZero
          ? `rgba(162, 236, 255, ${0.74 * fpPulse + 0.22})`
          : "rgba(216, 200, 164, 0.22)",
    );
    context.save();
    context.globalAlpha = fpPulse;
    context.fillStyle = isHigh ? "#f0a054" : isZero ? "#a8eeff" : COLORS.cyan;
    if (isZero) {
      context.translate(fp.x + 15, fp.y + fp.h / 2);
      context.rotate(Math.PI / 4);
      context.fillRect(-3.2, -3.2, 6.4, 6.4);
    } else {
      context.beginPath();
      context.arc(fp.x + 15, fp.y + fp.h / 2, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    context.fillStyle = isHigh ? "#ffd8aa" : isZero ? "#e2faff" : COLORS.muted;
    context.font = "700 9px 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.letterSpacing = "1.1px";
    context.fillText(
      isHigh ? "HIGH FRICTION · F" : "ZERO FRICTION · F",
      fp.x + fp.w / 2 + 5,
      fp.y + 16.5,
    );
    context.letterSpacing = "0px";
    context.textAlign = "left";
  }

  function drawTutorialPrompt(time) {
    if (selectedLevel === 1) {
      const target = getCurrentTargetGear();
      const crossedCount = crossedTargetIds.size;
      let label;
      let instruction;
      if (!target) {
        label = "SPLIT CIRCUIT · BOTH GAPS CROSSED";
        instruction = "Finish the ink route to complete the level.";
      } else if (freezeState && freezeState.active && freezeState.gearId === target.id) {
        label = `SPLIT CIRCUIT · ${target.label} FROZEN`;
        instruction = "Wait for GAP OPEN, then press C or click CROSS to cross this lane.";
      } else {
        label = `SPLIT CIRCUIT · SAFE GAPS ${crossedCount} / 2`;
        instruction = `Aim at ${target.label}, freeze/cross both gaps. F toggles friction; avoid active spills.`;
      }

      roundedRect(244, 166, 512, 36, 10, "rgba(12, 21, 28, 0.9)", "rgba(145, 229, 220, 0.52)");
      context.textAlign = "center";
      context.fillStyle = COLORS.cyan;
      context.font = "700 8px 'Segoe UI', sans-serif";
      context.letterSpacing = "1.1px";
      context.fillText(label, 500, 179);
      context.fillStyle = COLORS.inkLight;
      context.font = "10px 'Segoe UI', sans-serif";
      context.letterSpacing = "0px";
      context.fillText(instruction, 500, 194);
      context.textAlign = "left";
      return;
    }
    if (selectedLevel !== 0) {
      return;
    }

    let label;
    let instruction;
    if (tutorialPhase === TUTORIAL_PHASE.AIM) {
      label = "LESSON 1 / 4 · AIM";
      instruction = "Use Q/E or drag the emitter until its beam reaches TARGET GEAR.";
    } else if (tutorialPhase === TUTORIAL_PHASE.FLASH) {
      label = "LESSON 2 / 4 · FLASH";
      instruction = "Watch the timing bar. Press SPACE when it reads FLASH NOW.";
    } else if (tutorialPhase === TUTORIAL_PHASE.CROSS) {
      label = "LESSON 3 / 4 · FREEZE & BOARD";
      instruction = "Wait for GAP OPEN, then press C or click CROSS to cross safely.";
    } else if (tutorialPhase === TUTORIAL_PHASE.SPILLS) {
      const spillCount = Math.min(INK_SPILLS.length, 1 + Math.floor((time - tutorialSpillStartedAt) / 7000));
      label = `LESSON 4 / 4 · INK SPILLS ${spillCount} / 3`;
      instruction = "Bright ink blocks the floor. Wait for the stain to fade before crossing.";
    } else {
      label = "TUTORIAL COMPLETE";
      instruction = "Finish the ink route and time your crossings around all three cycling spills.";
    }

    roundedRect(244, 166, 512, 36, 10, "rgba(12, 21, 28, 0.9)", "rgba(145, 229, 220, 0.52)");
    context.textAlign = "center";
    context.fillStyle = COLORS.cyan;
    context.font = "700 8px 'Segoe UI', sans-serif";
    context.letterSpacing = "1.1px";
    context.fillText(label, 500, 179);
    context.fillStyle = COLORS.inkLight;
    context.font = "10px 'Segoe UI', sans-serif";
    context.letterSpacing = "0px";
    context.fillText(instruction, 500, 194);
    context.textAlign = "left";
  }

  function drawAimGuide() {
    const state = getStrobeAlignmentState();
    const { hit } = state;
    context.save();
    context.beginPath();
    context.rect(78, 42, 844, 636);
    context.clip();
    const guide = context.createLinearGradient(hit.muzzle.x, hit.muzzle.y, hit.endpoint.x, hit.endpoint.y);
    if (state.readyToFlash) {
      guide.addColorStop(0, "rgba(182, 255, 240, 0.72)");
      guide.addColorStop(1, "rgba(145, 229, 220, 0.45)");
    } else if (state.aimedAtTarget) {
      guide.addColorStop(0, "rgba(240, 191, 104, 0.52)");
      guide.addColorStop(1, "rgba(240, 191, 104, 0.2)");
    } else if (hit.gear) {
      guide.addColorStop(0, "rgba(255, 126, 103, 0.45)");
      guide.addColorStop(1, "rgba(255, 126, 103, 0.16)");
    } else {
      guide.addColorStop(0, "rgba(240, 191, 104, 0.3)");
      guide.addColorStop(1, "rgba(240, 191, 104, 0.02)");
    }
    context.strokeStyle = guide;
    context.lineWidth = state.readyToFlash ? 3 : 2;
    context.setLineDash(state.readyToFlash ? [8, 5] : [5, 9]);
    context.beginPath();
    context.moveTo(hit.muzzle.x, hit.muzzle.y);
    context.lineTo(hit.endpoint.x, hit.endpoint.y);
    context.stroke();

    if (hit.gear) {
      context.setLineDash([]);
      const markerColor = state.readyToFlash
        ? "rgba(182, 255, 240, 0.96)"
        : state.aimedAtTarget
          ? "rgba(240, 191, 104, 0.85)"
          : "rgba(255, 126, 103, 0.82)";
      context.strokeStyle = markerColor;
      context.fillStyle = markerColor;
      context.lineWidth = state.readyToFlash ? 2.2 : 1.5;
      context.beginPath();
      context.arc(hit.endpoint.x, hit.endpoint.y, state.readyToFlash ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(hit.endpoint.x, hit.endpoint.y, state.readyToFlash ? 12 : 9, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawStroboscopeRig(time) {
    const { x, y } = RIG_ORIGIN;
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";

    context.strokeStyle = "rgba(211, 174, 112, 0.48)";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x, y + 22);
    context.lineTo(x, y + 87);
    context.moveTo(x, y + 61);
    context.lineTo(x - 25, y + 95);
    context.moveTo(x, y + 61);
    context.lineTo(x + 25, y + 95);
    context.moveTo(x - 33, y + 97);
    context.lineTo(x + 33, y + 97);
    context.stroke();

    context.fillStyle = "#26343a";
    context.strokeStyle = "rgba(226, 190, 126, 0.66)";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 31, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.save();
    context.translate(x, y);
    context.rotate(time * (time < flashUntil ? 0.012 : 0.0007));
    context.strokeStyle = "rgba(232, 198, 139, 0.58)";
    context.lineWidth = 2;
    for (let blade = 0; blade < 8; blade += 1) {
      const angle = (blade * Math.PI) / 4;
      context.beginPath();
      context.moveTo(Math.cos(angle) * 13, Math.sin(angle) * 13);
      context.lineTo(Math.cos(angle) * 27, Math.sin(angle) * 27);
      context.stroke();
    }
    context.beginPath();
    context.arc(0, 0, 19, 0, Math.PI * 2);
    context.stroke();
    context.restore();

    context.save();
    context.translate(x, y);
    context.rotate(aimAngle);
    context.fillStyle = "#334149";
    context.strokeStyle = "rgba(216, 200, 164, 0.8)";
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(0, -13, 69, 26, 7);
    context.fill();
    context.stroke();
    context.fillStyle = "#52636a";
    context.fillRect(17, -8, 34, 16);
    context.fillStyle = "#bb9b64";
    context.fillRect(56, -10, 11, 20);
    const state = getStrobeAlignmentState();
    context.shadowColor = state.readyToFlash ? "#b8fff0" : state.aimedAtTarget ? COLORS.gold : COLORS.cyan;
    context.shadowBlur = state.readyToFlash ? 22 : 12;
    context.fillStyle = state.readyToFlash ? "#e8fff9" : state.aimedAtTarget ? "#f8e2b2" : "#d8f6e8";
    context.beginPath();
    context.arc(70, 0, state.readyToFlash ? 9.5 : 8, 0, Math.PI * 2);
    context.fill();
    // Strobe cooldown arc around emitter lens
    const cdRemain = strobeCooldownUntil - time;
    if (cdRemain > 0) {
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(240, 191, 104, 0.78)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(70, 0, 12, -Math.PI / 2, -Math.PI / 2 + (cdRemain / FLASH_DURATION) * Math.PI * 2);
      context.stroke();
    }
    context.restore();

    // Live Ink-Stroke Phase Timing Bar above the Flash Emitter
    const barX = x - 64;
    const barY = y - 102;
    const barW = 128;
    const barH = 10;
    const halfWinFrac = Math.min(0.45, state.windowDeg / 180);
    roundedRect(barX, barY, barW, barH, 5, "rgba(15, 24, 31, 0.85)", "rgba(216, 200, 164, 0.28)");
    // Sweet-spot window inside the bar
    context.fillStyle = state.readyToFlash
      ? "rgba(145, 229, 220, 0.55)"
      : state.aimedAtTarget
        ? "rgba(240, 191, 104, 0.28)"
        : "rgba(255, 126, 103, 0.22)";
    const winW = barW * (halfWinFrac * 2);
    roundedRect(barX + barW / 2 - winW / 2, barY + 1, winW, barH - 2, 4, context.fillStyle);
    // Center tick
    context.strokeStyle = "rgba(242, 228, 196, 0.8)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(barX + barW / 2, barY - 2);
    context.lineTo(barX + barW / 2, barY + barH + 2);
    context.stroke();
    // Moving ink-stroke marker mapped from signedDeg in [-180, 180]
    const norm = Math.max(-1, Math.min(1, state.signedDeg / 180));
    const dotX = barX + barW / 2 + norm * (barW / 2 - 4);
    context.fillStyle = state.readyToFlash ? "#e9fff9" : state.inWindow ? COLORS.cyan : COLORS.gold;
    context.shadowColor = state.readyToFlash ? COLORS.cyan : "transparent";
    context.shadowBlur = state.readyToFlash ? 10 : 0;
    context.beginPath();
    context.arc(dotX, barY + barH / 2, state.readyToFlash ? 5 : 4, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;

    context.fillStyle = state.readyToFlash ? COLORS.cyan : state.aimedAtTarget ? COLORS.gold : COLORS.coral;
    context.font = "600 8.5px 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.letterSpacing = "1.2px";
    context.fillText(
      state.readyToFlash
        ? "FLASH NOW"
        : state.aimedAtTarget
          ? "TRACKING STROKE"
          : "AIM AT TARGET",
      x,
      barY - 6,
    );
    context.letterSpacing = "0px";

    context.fillStyle = COLORS.gold;
    context.font = "600 9px 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.letterSpacing = "1px";
    context.fillText("FLASH EMITTER", x, y - 67);
    context.letterSpacing = "0px";
    context.fillStyle = COLORS.muted;
    context.font = "10px 'Segoe UI', sans-serif";
    const degrees = Math.round((aimAngle * 180) / Math.PI);
    context.fillText(`AIM ${degrees > 0 ? "+" : ""}${degrees}°`, x, y + 119);
    context.restore();
  }

  function isGapTooth(gear, toothIndex) {
    if (toothIndex === 0) {
      return true;
    }
    if (gear.role === "target" && toothIndex === Math.floor(gear.teeth / 2)) {
      return true;
    }
    return false;
  }

  function drawGearPath(gear, angleOverride = gear.angle) {
    const stepAngle = (Math.PI * 2) / gear.teeth;
    const gapRoot = Math.max(gear.hubRadius + 5, gear.innerRadius - 5.5);
    context.beginPath();
    for (let tooth = 0; tooth < gear.teeth; tooth += 1) {
      const base = angleOverride + tooth * stepAngle;
      const pts = isGapTooth(gear, tooth)
        ? [
          [-0.36, gear.innerRadius],
          [-0.28, gapRoot],
          [0.28, gapRoot],
          [0.36, gear.innerRadius],
        ]
        : [
          [-0.30, gear.innerRadius],
          [-0.21, gear.innerRadius],
          [-0.12, gear.outerRadius],
          [0.12, gear.outerRadius],
          [0.21, gear.innerRadius],
          [0.30, gear.innerRadius],
        ];
      pts.forEach(([fraction, radius], index) => {
        const a = base + fraction * stepAngle;
        const px = gear.x + Math.cos(a) * radius;
        const py = gear.y + Math.sin(a) * radius;
        if (tooth === 0 && index === 0) {
          context.moveTo(px, py);
        } else {
          context.lineTo(px, py);
        }
      });
    }
    context.closePath();
  }

  function drawArenaBoundaries() {
    context.save();
    // Outer arena boundary walls (subtle always, coral flash on collision)
    const wallColor = (flash) =>
      flash > 0.02
        ? `rgba(255, 126, 103, ${0.28 + flash * 0.65})`
        : showFullBounds
          ? "rgba(240, 191, 104, 0.35)"
          : "rgba(233, 217, 184, 0.08)";

    context.lineWidth = showFullBounds ? 1.5 : 1;
    context.setLineDash(showFullBounds ? [6, 5] : []);

    // Top
    context.strokeStyle = wallColor(wallFlashes.top);
    context.beginPath();
    context.moveTo(GEAR_ARENA.left, GEAR_ARENA.top);
    context.lineTo(GEAR_ARENA.right, GEAR_ARENA.top);
    context.stroke();
    // Bottom
    context.strokeStyle = wallColor(wallFlashes.bottom);
    context.beginPath();
    context.moveTo(GEAR_ARENA.left, GEAR_ARENA.bottom);
    context.lineTo(GEAR_ARENA.right, GEAR_ARENA.bottom);
    context.stroke();
    // Left
    context.strokeStyle = wallColor(wallFlashes.left);
    context.beginPath();
    context.moveTo(GEAR_ARENA.left, GEAR_ARENA.top);
    context.lineTo(GEAR_ARENA.left, GEAR_ARENA.bottom);
    context.stroke();
    // Right
    context.strokeStyle = wallColor(wallFlashes.right);
    context.beginPath();
    context.moveTo(GEAR_ARENA.right, GEAR_ARENA.top);
    context.lineTo(GEAR_ARENA.right, GEAR_ARENA.bottom);
    context.stroke();

    // Puzzle grid collision obstacle boundary
    if (showFullBounds || wallFlashes.grid > 0.02) {
      context.strokeStyle =
        wallFlashes.grid > 0.02
          ? `rgba(240, 191, 104, ${0.35 + wallFlashes.grid * 0.6})`
          : "rgba(145, 229, 220, 0.25)";
      context.lineWidth = wallFlashes.grid > 0.02 ? 2 : 1;
      context.setLineDash([5, 5]);
      context.strokeRect(
        GRID_OBSTACLE.left,
        GRID_OBSTACLE.top,
        GRID_OBSTACLE.right - GRID_OBSTACLE.left,
        GRID_OBSTACLE.bottom - GRID_OBSTACLE.top,
      );
    }

    // Emitter collision circle boundary
    if (showFullBounds || wallFlashes.emitter > 0.02) {
      context.strokeStyle =
        wallFlashes.emitter > 0.02
          ? `rgba(145, 229, 220, ${0.4 + wallFlashes.emitter * 0.6})`
          : "rgba(240, 191, 104, 0.3)";
      context.lineWidth = wallFlashes.emitter > 0.02 ? 2 : 1;
      context.setLineDash([4, 4]);
      context.beginPath();
      context.arc(EMITTER_OBSTACLE.x, EMITTER_OBSTACLE.y, EMITTER_OBSTACLE.radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawGear(gear, time) {
    const lit = time < gear.litUntil;
    const isFrozen = Boolean(gear.frozen || gear.frozenByTrain);
    const isHovered = hoveredGear === gear;
    const isDragged = draggedGear === gear;
    const isColliding = gear.collisionFlash > 0.08;
    const isMeshed = gear.meshedIds.size > 0;
    const speed = Math.abs(gear.angularVelocity);

    context.save();

    // Subtle thaw vibration warning on the final 1.2s of freeze
    if (gear.frozen && freezeState && freezeState.active) {
      const remainMs = freezeState.lockUntil - time;
      if (remainMs > 0 && remainMs < 1200) {
        const shiver = ((1200 - remainMs) / 1200) * 1.4;
        context.translate(Math.sin(time * 0.055) * shiver, Math.cos(time * 0.068) * shiver * 0.5);
      }
    }

    // 1) Stroboscopic afterimage ghosts when illuminated by the flash emitter
    gear.ghosts.forEach((ghost) => {
      const alpha = (ghost.life / 0.24) * 0.32;
      context.save();
      context.globalAlpha = alpha;
      drawGearPath(gear, ghost.angle);
      context.strokeStyle = COLORS.cyan;
      context.lineWidth = 1.5;
      context.stroke();
      context.restore();
    });

    // 2) Fast-spin motion blur streaks along the tooth track
    if (speed > 2.2 && !gearsPaused) {
      const intensity = Math.min(1, (speed - 2.2) / 14);
      const streakRadius = (gear.outerRadius + gear.innerRadius) / 2;
      const arcSpan = 0.25 + intensity * 0.55;
      const dir = Math.sign(gear.angularVelocity) || 1;
      context.save();
      context.lineWidth = (gear.outerRadius - gear.innerRadius) * (0.45 + intensity * 0.3);
      context.lineCap = "round";
      for (let k = 0; k < 3; k += 1) {
        const start = gear.angle + (k * Math.PI * 2) / 3;
        context.strokeStyle = lit
          ? `rgba(145, 229, 220, ${0.12 + intensity * 0.14})`
          : isColliding
            ? `rgba(255, 126, 103, ${0.12 + intensity * 0.14})`
            : gear.accent === "cyan"
              ? `rgba(145, 229, 220, ${0.07 + intensity * 0.1})`
              : `rgba(240, 191, 104, ${0.07 + intensity * 0.1})`;
        context.beginPath();
        context.arc(gear.x, gear.y, streakRadius, start, start + arcSpan * dir, dir < 0);
        context.stroke();
      }
      context.restore();
    }

    // 3) Outer collision / tooth-sweep boundary ring (always crisp & visually clear)
    context.save();
    let boundaryColor =
      gear.accent === "cyan" ? "rgba(145, 229, 220, 0.34)" : "rgba(240, 191, 104, 0.3)";
    let boundaryWidth = 1.2;
    if (isColliding) {
      boundaryColor = `rgba(255, 126, 103, ${0.65 + gear.collisionFlash * 0.35})`;
      boundaryWidth = 2.4;
    } else if (isDragged) {
      boundaryColor = "rgba(145, 229, 220, 0.92)";
      boundaryWidth = 2.2;
    } else if (isHovered || lit) {
      boundaryColor = lit ? "rgba(145, 229, 220, 0.85)" : "rgba(240, 191, 104, 0.82)";
      boundaryWidth = 1.9;
    } else if (isMeshed && showFullBounds) {
      boundaryColor = "rgba(145, 229, 220, 0.55)";
    }
    context.strokeStyle = boundaryColor;
    context.lineWidth = boundaryWidth;
    context.setLineDash(isColliding ? [] : [5, 4]);
    context.beginPath();
    context.arc(gear.x, gear.y, gear.outerRadius + 1.5, 0, Math.PI * 2);
    context.stroke();

    // Inner solid pitch-circle collision core boundary
    context.setLineDash([]);
    context.strokeStyle = isColliding
      ? "rgba(255, 126, 103, 0.65)"
      : showFullBounds || isHovered || isDragged
        ? "rgba(145, 229, 220, 0.48)"
        : "rgba(216, 200, 164, 0.14)";
    context.lineWidth = showFullBounds || isColliding ? 1.4 : 1;
    context.beginPath();
    context.arc(gear.x, gear.y, gear.pitchRadius, 0, Math.PI * 2);
    context.stroke();
    context.restore();

    // 4) Main gear body with crisp metallic radial gradient
    const bodyGrad = context.createRadialGradient(
      gear.x - gear.innerRadius * 0.25,
      gear.y - gear.innerRadius * 0.25,
      gear.hubRadius * 0.5,
      gear.x,
      gear.y,
      gear.outerRadius,
    );
    if (isFrozen) {
      bodyGrad.addColorStop(0, "#a9f2f7");
      bodyGrad.addColorStop(0.55, "#3d8696");
      bodyGrad.addColorStop(1, "#1e4b59");
    } else if (lit) {
      bodyGrad.addColorStop(0, "#75cec3");
      bodyGrad.addColorStop(0.6, "#36716c");
      bodyGrad.addColorStop(1, "#214b49");
    } else if (isColliding) {
      bodyGrad.addColorStop(0, "#7c4743");
      bodyGrad.addColorStop(0.7, "#422b30");
      bodyGrad.addColorStop(1, "#291d22");
    } else if (gear.accent === "cyan") {
      bodyGrad.addColorStop(0, "#3b565e");
      bodyGrad.addColorStop(0.7, "#24373f");
      bodyGrad.addColorStop(1, "#1b2830");
    } else {
      bodyGrad.addColorStop(0, "#4e473c");
      bodyGrad.addColorStop(0.7, "#2b353c");
      bodyGrad.addColorStop(1, "#1e272e");
    }

    context.save();
    context.shadowColor = isFrozen
      ? "rgba(182, 248, 255, 0.85)"
      : lit
        ? "rgba(145, 229, 220, 0.72)"
        : isColliding
          ? "rgba(255, 126, 103, 0.58)"
          : isHovered || isDragged
            ? "rgba(240, 191, 104, 0.42)"
            : "rgba(0, 0, 0, 0.35)";
    context.shadowBlur = isFrozen ? 26 : lit ? 22 : isColliding || isHovered || isDragged ? 16 : 8;
    drawGearPath(gear);
    context.fillStyle = bodyGrad;
    context.fill();
    context.lineWidth = isFrozen || lit || isHovered || isDragged ? 2.2 : 1.5;
    context.strokeStyle = isFrozen
      ? "#d9ffff"
      : lit
        ? COLORS.cyan
        : isColliding
          ? COLORS.coral
          : isHovered || isDragged
            ? "#ffe09a"
            : gear.accent === "cyan"
              ? "rgba(145, 229, 220, 0.85)"
              : "rgba(232, 198, 139, 0.85)";
    context.stroke();
    context.restore();

    // 5) Cutout windows / spokes for instant visual clarity of fast rotation
    const windowInner = gear.hubRadius + 3;
    const windowOuter = gear.innerRadius - 3.5;
    if (windowOuter > windowInner + 2) {
      context.save();
      context.strokeStyle = lit
        ? "rgba(218, 255, 245, 0.9)"
        : gear.accent === "cyan"
          ? "rgba(145, 229, 220, 0.65)"
          : "rgba(240, 191, 104, 0.68)";
      context.lineWidth = 1.6;
      context.beginPath();
      context.arc(gear.x, gear.y, windowOuter + 1.5, 0, Math.PI * 2);
      context.stroke();

      const spokePhase = gear.role === "target" ? Math.PI / gear.spokes : 0;
      for (let s = 0; s < gear.spokes; s += 1) {
        const a0 = gear.angle + spokePhase + (s * Math.PI * 2) / gear.spokes + 0.19;
        const a1 = gear.angle + spokePhase + ((s + 1) * Math.PI * 2) / gear.spokes - 0.19;
        if (a1 > a0) {
          context.beginPath();
          context.arc(gear.x, gear.y, windowOuter, a0, a1);
          context.arc(gear.x, gear.y, windowInner, a1, a0, true);
          context.closePath();
          context.fillStyle = "rgba(16, 24, 32, 0.68)";
          context.fill();
          context.strokeStyle = lit
            ? "rgba(145, 229, 220, 0.45)"
            : "rgba(216, 200, 164, 0.25)";
          context.lineWidth = 1;
          context.stroke();
        }
      }
      context.restore();
    }

    // 6) Center axle hub & directional timing marker dot
    context.beginPath();
    context.arc(gear.x, gear.y, gear.hubRadius, 0, Math.PI * 2);
    context.fillStyle = lit
      ? "#c7faec"
      : isColliding
        ? COLORS.coral
        : gear.accent === "cyan"
          ? "#88d7ce"
          : "#d6b06d";
    context.fill();
    context.strokeStyle = "#162129";
    context.lineWidth = 1.8;
    context.stroke();

    context.beginPath();
    context.arc(gear.x, gear.y, Math.max(2.5, gear.hubRadius * 0.36), 0, Math.PI * 2);
    context.fillStyle = "#152028";
    context.fill();

    // Highlight carved safe boarding gap on every gear so crossing bays stand out clearly
    const gapIndices = gear.role === "target" ? [0, Math.floor(gear.teeth / 2)] : [0];
    const gapHalfArc = ((Math.PI * 2) / gear.teeth) * 0.42;
    const isTarget = gear.role === "target";
    const gapGlowActive = isTarget && (isFrozen || time < gear.litUntil);
    context.save();
    gapIndices.forEach((toothIdx) => {
      const centerAngle = gear.angle + toothIdx * ((Math.PI * 2) / gear.teeth);
      const aStart = centerAngle - gapHalfArc;
      const aEnd = centerAngle + gapHalfArc;
      const isPrimary = toothIdx === 0;
      const fillAlpha = isTarget
        ? gapGlowActive
          ? isPrimary ? 0.42 : 0.28
          : isPrimary ? 0.24 : 0.12
        : 0.16;
      const strokeColor = isTarget
        ? gapGlowActive
          ? "#c7ffff"
          : isPrimary ? "rgba(145, 229, 220, 0.9)" : "rgba(145, 229, 220, 0.5)"
        : "rgba(145, 229, 220, 0.45)";

      // Glowing open safe bay wedge right through the missing tooth slot
      context.beginPath();
      context.arc(gear.x, gear.y, gear.outerRadius + 2.5, aStart, aEnd);
      context.arc(gear.x, gear.y, Math.max(gear.hubRadius + 4, gear.innerRadius - 5), aEnd, aStart, true);
      context.closePath();
      context.fillStyle = `rgba(110, 240, 225, ${fillAlpha})`;
      context.fill();
      context.strokeStyle = strokeColor;
      context.lineWidth = isTarget && isPrimary ? 1.8 : 1.2;
      context.stroke();

      // Side guardrail tick caps framing the safe gap edges
      [aStart, aEnd].forEach((edgeAngle) => {
        const r0 = Math.max(gear.hubRadius + 5, gear.innerRadius - 4);
        const r1 = gear.outerRadius + (isTarget && isPrimary ? 5 : 2.5);
        context.beginPath();
        context.moveTo(gear.x + Math.cos(edgeAngle) * r0, gear.y + Math.sin(edgeAngle) * r0);
        context.lineTo(gear.x + Math.cos(edgeAngle) * r1, gear.y + Math.sin(edgeAngle) * r1);
        context.strokeStyle = isTarget && isPrimary ? "#d6ffff" : "rgba(145, 229, 220, 0.65)";
        context.lineWidth = isTarget && isPrimary ? 2.2 : 1.4;
        context.stroke();
      });

      // Outer green-cyan safe arc marker over primary boarding gap
      if (isTarget && isPrimary) {
        context.beginPath();
        context.arc(gear.x, gear.y, gear.outerRadius + 5.5, aStart + 0.04, aEnd - 0.04);
        context.strokeStyle = isFrozen ? "#e8ffff" : "#80ffe8";
        context.lineWidth = isFrozen ? 3 : 2.2;
        context.shadowColor = COLORS.cyan;
        context.shadowBlur = isFrozen ? 12 : 8;
        context.stroke();
        context.shadowBlur = 0;
      }
    });
    context.restore();

    // High-contrast timing index dot on tooth #0 so speed & direction pop
    const dotRadius = (gear.outerRadius + gear.innerRadius) / 2 - 1;
    const dotX = gear.x + Math.cos(gear.angle) * dotRadius;
    const dotY = gear.y + Math.sin(gear.angle) * dotRadius;
    context.beginPath();
    context.arc(dotX, dotY, 2.7, 0, Math.PI * 2);
    context.fillStyle = lit ? "#ffffff" : gear.angularVelocity >= 0 ? COLORS.cyan : COLORS.gold;
    context.fill();

    // Signature calligraphy ink-stroke blade & fixed alignment gate on Target Gear
    if (gear.role === "target") {
      const alignState = getStrobeAlignmentState(gear);
      const gateR = gear.outerRadius + 9;
      const winRad = (alignState.windowDeg * Math.PI) / 180;

      // Subtle sweet-spot arc hugging the emitter-facing side of the Target Gear
      context.save();
      context.strokeStyle = alignState.readyToFlash
        ? "rgba(182, 255, 240, 0.98)"
        : alignState.aimedAtTarget
          ? "rgba(240, 191, 104, 0.68)"
          : "rgba(216, 200, 164, 0.34)";
      context.lineWidth = alignState.readyToFlash ? 5 : 3;
      context.lineCap = "round";
      context.shadowColor = alignState.readyToFlash ? COLORS.cyan : "transparent";
      context.shadowBlur = alignState.readyToFlash ? 14 : 0;
      context.beginPath();
      context.arc(gear.x, gear.y, gateR, alignState.gateAngle - winRad, alignState.gateAngle + winRad);
      context.stroke();

      // Exact center gate notch tick pointing toward the emitter
      const gx0 = gear.x + Math.cos(alignState.gateAngle) * (gear.outerRadius + 3);
      const gy0 = gear.y + Math.sin(alignState.gateAngle) * (gear.outerRadius + 3);
      const gx1 = gear.x + Math.cos(alignState.gateAngle) * (gear.outerRadius + 15);
      const gy1 = gear.y + Math.sin(alignState.gateAngle) * (gear.outerRadius + 15);
      context.lineWidth = alignState.readyToFlash ? 2.6 : 1.8;
      context.beginPath();
      context.moveTo(gx0, gy0);
      context.lineTo(gx1, gy1);
      context.stroke();
      context.restore();

      // Bold rotating calligraphy ink-stroke painted across the Target Gear
      context.save();
      context.translate(gear.x, gear.y);
      context.rotate(gear.angle);
      context.lineCap = "round";
      context.shadowColor = alignState.readyToFlash ? "#d4fff4" : COLORS.cyan;
      context.shadowBlur = alignState.readyToFlash ? 18 : 8;
      context.strokeStyle = alignState.readyToFlash ? "#effffb" : COLORS.inkLight;
      context.lineWidth = 6.5;
      context.beginPath();
      context.moveTo(gear.hubRadius - 2, 0);
      context.quadraticCurveTo(gear.innerRadius * 0.65, -2.5, gear.outerRadius + 2, 0);
      context.stroke();
      // Tapered ink brush tip chevron on tooth #0
      context.fillStyle = alignState.readyToFlash ? "#b6fff0" : COLORS.gold;
      context.beginPath();
      context.moveTo(gear.outerRadius + 6, 0);
      context.lineTo(gear.outerRadius - 5, -4.5);
      context.lineTo(gear.outerRadius - 5, 4.5);
      context.closePath();
      context.fill();
      context.restore();

      // Safe Boarding Gap Bridge, Frost Lock Clamps & Freeze Countdown Ring
      if (gear.frozen && freezeState && freezeState.active) {
        const remainFrac = Math.max(0, (freezeState.lockUntil - time) / freezeState.duration);
        const warning = remainFrac < 0.22;
        const ringColor = warning ? COLORS.gold : "#c9ffff";

        // 1) Animated circular freeze countdown ring around the outer boundary
        context.save();
        context.strokeStyle = "rgba(182, 248, 255, 0.2)";
        context.lineWidth = 4;
        context.beginPath();
        context.arc(gear.x, gear.y, gear.outerRadius + 9, 0, Math.PI * 2);
        context.stroke();

        context.strokeStyle = ringColor;
        context.shadowColor = ringColor;
        context.shadowBlur = 12;
        context.lineWidth = 4;
        context.lineCap = "round";
        context.beginPath();
        context.arc(
          gear.x,
          gear.y,
          gear.outerRadius + 9,
          -Math.PI / 2,
          -Math.PI / 2 + remainFrac * Math.PI * 2,
        );
        context.stroke();
        context.restore();

        // 2) 6 sliding diamond frost lock-clamps gripping the frozen gear
        const clampDist = gear.outerRadius + 15 - freezeState.lockProgress * 12;
        context.save();
        context.translate(gear.x, gear.y);
        context.fillStyle = "#e6ffff";
        context.strokeStyle = "#317b8a";
        context.lineWidth = 1.2;
        context.shadowColor = "#9bf2ff";
        context.shadowBlur = 10;
        for (let c = 0; c < 6; c += 1) {
          const ca = freezeState.safeAngle + (c * Math.PI) / 3;
          context.save();
          context.rotate(ca);
          context.beginPath();
          context.moveTo(clampDist + 5, 0);
          context.lineTo(clampDist, -4);
          context.lineTo(clampDist - 4, 0);
          context.lineTo(clampDist, 4);
          context.closePath();
          context.fill();
          context.stroke();
          context.restore();
        }
        context.restore();

        // 3) Crisp Safe Boarding Gap corridor spanning BOTH sides through the aligned frozen gear
        const docks = getBoardingEndpoints(gear);
        const bridgeStartX = docks.left.x;
        const bridgeEndX = gear.x - gear.outerRadius - 1;
        const exitStartX = gear.x + gear.outerRadius + 1;
        const exitEndX = docks.right.x;
        const bridgeY = gear.y;
        const crossDir = crossingState.side === "left" ? 1 : -1;
        const travel = ((time * 0.045) % 14) * crossDir;

        context.save();
        // Left entry lane
        if (bridgeEndX > bridgeStartX + 4) {
          context.fillStyle = "rgba(110, 240, 225, 0.2)";
          context.strokeStyle = warning ? "rgba(240, 191, 104, 0.85)" : "rgba(200, 252, 255, 0.88)";
          context.lineWidth = 1.6;
          roundedRect(bridgeStartX, bridgeY - 12, bridgeEndX - bridgeStartX, 24, 6, context.fillStyle, context.strokeStyle);
        }
        // Central pass-through guide straight across the frozen open boarding gaps
        context.fillStyle = "rgba(110, 240, 225, 0.16)";
        context.strokeStyle = warning ? "rgba(240, 191, 104, 0.65)" : "rgba(182, 255, 248, 0.68)";
        context.setLineDash([4, 4]);
        context.lineWidth = 1.3;
        roundedRect(
          bridgeEndX - 1,
          bridgeY - 11,
          exitStartX - bridgeEndX + 2,
          22,
          4,
          context.fillStyle,
          context.strokeStyle,
        );
        context.setLineDash([]);
        // Right exit lane to landing dock
        if (exitEndX > exitStartX + 4) {
          context.fillStyle = "rgba(110, 240, 225, 0.2)";
          context.strokeStyle = warning ? "rgba(240, 191, 104, 0.85)" : "rgba(200, 252, 255, 0.88)";
          context.lineWidth = 1.6;
          roundedRect(exitStartX, bridgeY - 12, exitEndX - exitStartX, 24, 6, context.fillStyle, context.strokeStyle);
        }

        // Animated boarding chevrons flowing in the player's next crossing direction
        context.strokeStyle = "#e8ffff";
        context.lineWidth = 1.8;
        context.lineCap = "round";
        context.lineJoin = "round";
        for (let cx = bridgeStartX + 10; cx < exitEndX - 10; cx += 14) {
          const px = cx + (travel % 14);
          if (px > bridgeStartX + 6 && px < exitEndX - 6) {
            context.beginPath();
            context.moveTo(px - 3 * crossDir, bridgeY - 4.5);
            context.lineTo(px + 2.5 * crossDir, bridgeY);
            context.lineTo(px - 3 * crossDir, bridgeY + 4.5);
            context.stroke();
          }
        }

        // Crisp safe gap label badge
        roundedRect(gear.x - 42, bridgeY + gear.outerRadius + 15, 84, 16, 6, "rgba(15, 48, 54, 0.94)", "rgba(185, 252, 255, 0.85)");
        context.textAlign = "center";
        context.fillStyle = "#e4ffff";
        context.font = "700 8px 'Segoe UI', sans-serif";
        context.letterSpacing = "0.9px";
        context.fillText("CROSS · C", gear.x, bridgeY + gear.outerRadius + 26);
        context.letterSpacing = "0px";
        context.restore();
      }

      // Captured stroboscopic imprint (cyan on correct alignment, coral + error wedge on miss)
      if (capturedStroke && time < capturedStroke.until) {
        const capFade = (capturedStroke.until - time) / capturedStroke.duration;
        const isHit = capturedStroke.correct;
        context.save();
        context.globalAlpha = capFade;

        if (!isHit) {
          // Angular error wedge showing how early or late the player flashed
          const startA = capturedStroke.gateAngle;
          const endA = capturedStroke.angle;
          const ccw = normalizeAngle(endA - startA) < 0;
          context.fillStyle = "rgba(255, 126, 103, 0.28)";
          context.strokeStyle = "rgba(255, 126, 103, 0.85)";
          context.lineWidth = 1.5;
          context.beginPath();
          context.moveTo(gear.x, gear.y);
          context.arc(gear.x, gear.y, gear.outerRadius + 6, startA, endA, ccw);
          context.closePath();
          context.fill();
          context.stroke();
        }

        // Frozen ink-stroke line at exact capture instant
        context.translate(gear.x, gear.y);
        context.rotate(capturedStroke.angle);
        context.lineCap = "round";
        context.strokeStyle = isHit ? "#9ef8ea" : COLORS.coral;
        context.shadowColor = isHit ? COLORS.cyan : COLORS.coral;
        context.shadowBlur = 16;
        context.lineWidth = isHit ? 5 : 4;
        context.beginPath();
        context.moveTo(gear.hubRadius - 2, 0);
        context.lineTo(gear.outerRadius + 10, 0);
        context.stroke();
        context.restore();
      }
    }

    // 7) Optional telemetry overlay (full bounds mode) or Target Gear label
    if (gear.role === "target" && !showFullBounds && !isHovered) {
      context.fillStyle = lit ? COLORS.cyan : COLORS.muted;
      context.font = "600 9px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.letterSpacing = "1px";
      context.fillText(
        selectedLevel === 1 ? gear.label : lit ? "TARGET LIT" : "TARGET",
        gear.x,
        gear.y - gear.outerRadius - 8,
      );
      context.letterSpacing = "0px";
    }

    if (showFullBounds) {
      const rpm = Math.round(Math.abs(gear.angularVelocity) * (60 / (Math.PI * 2)));
      const dirArrow = gear.angularVelocity >= 0 ? "↻" : "↺";
      // Tangent velocity indicator arrow
      const velLen = Math.min(28, 8 + speed * 1.4);
      const tAngle = gear.angle + (gear.angularVelocity >= 0 ? Math.PI / 2 : -Math.PI / 2);
      const vx1 = gear.x + Math.cos(gear.angle) * (gear.outerRadius + 5);
      const vy1 = gear.y + Math.sin(gear.angle) * (gear.outerRadius + 5);
      const vx2 = vx1 + Math.cos(tAngle) * velLen;
      const vy2 = vy1 + Math.sin(tAngle) * velLen;
      context.strokeStyle = isColliding ? COLORS.coral : COLORS.cyan;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(vx1, vy1);
      context.lineTo(vx2, vy2);
      context.stroke();

      context.fillStyle = isColliding ? COLORS.coral : COLORS.inkLight;
      context.font = "600 9px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.fillText(`${dirArrow} ${rpm} RPM`, gear.x, gear.y + gear.outerRadius + 14);
      context.fillStyle = "rgba(145, 229, 220, 0.72)";
      context.font = "9px 'Segoe UI', sans-serif";
      context.fillText(`R:${Math.round(gear.outerRadius)}`, gear.x, gear.y - gear.outerRadius - 6);
    }

    context.restore();
  }

  function drawGearEffects() {
    // Contact markers between meshing / colliding gears
    meshContacts.forEach((c) => {
      context.save();
      context.fillStyle = c.colliding ? COLORS.coral : "rgba(145, 229, 220, 0.9)";
      context.strokeStyle = c.colliding ? "rgba(255, 126, 103, 0.65)" : "rgba(240, 191, 104, 0.45)";
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(c.x, c.y, c.colliding ? 4 : 2.8, 0, Math.PI * 2);
      context.fill();

      if (c.colliding || showFullBounds) {
        const tx = -c.ny * 10;
        const ty = c.nx * 10;
        context.beginPath();
        context.moveTo(c.x - tx, c.y - ty);
        context.lineTo(c.x + tx, c.y + ty);
        context.stroke();
      }
      if (c.colliding) {
        context.beginPath();
        context.arc(c.x, c.y, 10, 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    });

    // Click / boost ripples
    gearRipples.forEach((rp) => {
      const fade = rp.life / rp.maxLife;
      context.save();
      context.strokeStyle = rp.color;
      context.globalAlpha = fade * 0.7;
      context.lineWidth = 2.5 * fade;
      context.beginPath();
      context.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    });

    // Collision, boost & frost crystal sparks
    sparks.forEach((p) => {
      const fade = p.life / p.maxLife;
      context.save();
      context.globalAlpha = fade;
      context.fillStyle = p.color;
      if (p.shape === "frost") {
        const s = p.size * (0.55 + fade * 0.55);
        context.translate(p.x, p.y);
        context.rotate(Math.PI / 4);
        context.fillRect(-s / 2, -s / 2, s, s);
      } else {
        context.beginPath();
        context.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    });

    // Draw boarding pads for every target, then the active crossing marker.
    const targets = getTargetGears();
    targets.forEach((target) => {
      const docks = getBoardingEndpoints(target);
      const safeNow = canSafelyCross(target).ok;
      const blocked = crossingState.targetId === target.id && crossingState.blockedFlash > 0.05;
      const crossed = crossedTargetIds.has(target.id);
      [docks.left, docks.right].forEach((dock, idx) => {
        const isCurrent = (idx === 0 && crossingState.side === "left")
          || (idx === 1 && crossingState.side === "right");
        context.save();
        context.beginPath();
        context.arc(dock.x, dock.y, 11, 0, Math.PI * 2);
        context.fillStyle = crossed
          ? "rgba(42, 116, 116, 0.75)"
          : safeNow
            ? "rgba(42, 116, 116, 0.75)"
            : blocked && isCurrent
              ? "rgba(130, 48, 42, 0.78)"
              : "rgba(24, 35, 44, 0.85)";
        context.fill();
        context.lineWidth = isCurrent ? 2 : 1.4;
        context.strokeStyle = crossed || safeNow
          ? "#c9ffff"
          : blocked && isCurrent
            ? COLORS.coral
            : isCurrent
              ? "rgba(240, 191, 104, 0.78)"
              : "rgba(145, 229, 220, 0.35)";
        context.stroke();
        context.restore();
      });
    });

    const target = gears.find((gear) => gear.id === crossingState.targetId)
      || getCurrentTargetGear()
      || getTargetGear();
    if (target) {
      const docks = getBoardingEndpoints(target);
      const safeNow = canSafelyCross(target).ok;
      const blocked = crossingState.targetId === target.id && crossingState.blockedFlash > 0.05;
      crossingState.trail.forEach((pt) => {
        const alpha = pt.life / 0.34;
        context.save();
        context.globalAlpha = alpha * 0.65;
        context.fillStyle = "#b8fff0";
        context.beginPath();
        context.arc(pt.x, pt.y, 5.5 * alpha + 1.5, 0, Math.PI * 2);
        context.fill();
        context.restore();
      });

      let markerX = crossingState.side === "left" ? docks.left.x : docks.right.x;
      let markerY = crossingState.side === "left" ? docks.left.y : docks.right.y;
      if (crossingState.active) {
        const t = crossingState.progress;
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        markerX = crossingState.startX + (crossingState.endX - crossingState.startX) * ease;
        markerY = crossingState.startY + (crossingState.endY - crossingState.startY) * ease;
      } else if (blocked) {
        const dir = crossingState.side === "left" ? 1 : -1;
        markerX += Math.sin(crossingState.blockedFlash * Math.PI * 3) * 5 * dir;
      }

      context.save();
      context.shadowColor = blocked ? COLORS.coral : safeNow || crossingState.active ? "#d4ffff" : COLORS.gold;
      context.shadowBlur = safeNow || crossingState.active ? 16 : 9;
      context.fillStyle = blocked ? COLORS.coral : safeNow || crossingState.active ? "#e8ffff" : COLORS.gold;
      context.beginPath();
      context.arc(markerX, markerY, crossingState.active ? 6.5 : 5.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "#122028";
      context.lineWidth = 1.6;
      context.stroke();
      context.restore();

      if (blocked) {
        const gx = target.x + (crossingState.side === "left" ? -target.outerRadius - 4 : target.outerRadius + 4);
        context.save();
        context.strokeStyle = `rgba(255, 126, 103, ${0.4 + crossingState.blockedFlash * 0.6})`;
        context.lineWidth = 3;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(gx - 6, target.y - 6);
        context.lineTo(gx + 6, target.y + 6);
        context.moveTo(gx + 6, target.y - 6);
        context.lineTo(gx - 6, target.y + 6);
        context.stroke();
        context.restore();
      }
    }

    // Crisp hover tooltip pill for the hovered gear
    if (hoveredGear && !draggedGear) {
      const g = hoveredGear;
      const rpm = Math.round(Math.abs(g.angularVelocity) * (60 / (Math.PI * 2)));
      const dir = g.angularVelocity >= 0 ? "CW" : "CCW";
      const state = g.frozen
        ? "FROZEN · SAFE GAP"
        : g.frozenByTrain
          ? "LOCKED BY TRAIN"
          : g.collisionFlash > 0.1
            ? "COLLIDING"
            : g.meshedIds.size > 0
              ? `MESH×${g.meshedIds.size}`
              : "FREE";
      const line1 = `${g.label} · ${g.teeth}T`;
      const line2 = g.frozen || g.frozenByTrain ? state : `${rpm} RPM ${dir} · ${state}`;
      const boxW = 128;
      const boxH = 34;
      let bx = g.x - boxW / 2;
      bx = Math.max(96, Math.min(904 - boxW, bx));
      let by = g.y - g.outerRadius - boxH - 12;
      if (by < 146) {
        by = g.y + g.outerRadius + 12;
      }

      context.save();
      roundedRect(bx, by, boxW, boxH, 8, "rgba(14, 22, 29, 0.92)", "rgba(145, 229, 220, 0.45)");
      context.textAlign = "center";
      context.fillStyle = COLORS.inkLight;
      context.font = "600 9.5px 'Segoe UI', sans-serif";
      context.fillText(line1, bx + boxW / 2, by + 13);
      context.fillStyle = state === "COLLIDING" ? COLORS.coral : COLORS.cyan;
      context.font = "9px 'Segoe UI', sans-serif";
      context.fillText(line2, bx + boxW / 2, by + 26);
      context.textAlign = "left";
      context.restore();
    }
  }

  function drawStudioEnvironment(time) {
    const isHigh = roomFriction === "high";
    const isZero = roomFriction === "zero";
    // Ink-wash shelves, floor, boarding docks & top catwalk
    getStudioPlatforms().forEach((p) => {
      context.save();
      if (p.kind === "floor") {
        const floorGrad = context.createLinearGradient(0, p.y, 0, p.y + p.h);
        if (isHigh) {
          floorGrad.addColorStop(0, "rgba(116, 72, 34, 0.96)");
          floorGrad.addColorStop(1, "rgba(42, 28, 18, 0.98)");
        } else if (isZero) {
          floorGrad.addColorStop(0, "rgba(74, 152, 186, 0.95)");
          floorGrad.addColorStop(1, "rgba(24, 56, 76, 0.98)");
        } else {
          floorGrad.addColorStop(0, "rgba(44, 58, 66, 0.94)");
          floorGrad.addColorStop(1, "rgba(20, 29, 36, 0.96)");
        }
        context.fillStyle = floorGrad;
        context.fillRect(p.x, p.y, p.w, p.h);
        context.fillStyle = isHigh
          ? "rgba(240, 160, 84, 0.85)"
          : isZero
            ? "rgba(210, 248, 255, 0.94)"
            : "rgba(211, 174, 112, 0.48)";
        context.fillRect(p.x, p.y, p.w, 2);

        // Diagonal traction hash marks for HIGH friction OR shimmering ice sheen for ZERO friction
        if (isHigh) {
          context.save();
          context.beginPath();
          context.rect(p.x, p.y, p.w, p.h);
          context.clip();
          context.strokeStyle = "rgba(240, 168, 92, 0.34)";
          context.lineWidth = 2;
          for (let hx = p.x - 16; hx < p.x + p.w + 16; hx += 16) {
            context.beginPath();
            context.moveTo(hx, p.y + p.h);
            context.lineTo(hx + 10, p.y + 2);
            context.stroke();
          }
          context.restore();
        } else if (isZero) {
          context.save();
          context.beginPath();
          context.rect(p.x, p.y, p.w, p.h);
          context.clip();
          const glideOffset = (time * 0.14) % 140;
          context.fillStyle = "rgba(220, 250, 255, 0.28)";
          for (let sx = p.x - 140 + glideOffset; sx < p.x + p.w + 140; sx += 140) {
            context.beginPath();
            context.moveTo(sx, p.y + p.h);
            context.lineTo(sx + 48, p.y);
            context.lineTo(sx + 74, p.y);
            context.lineTo(sx + 26, p.y + p.h);
            context.closePath();
            context.fill();
          }
          context.restore();
        }
      } else if (p.kind === "dock") {
        const safe = canSafelyCross().ok;
        roundedRect(
          p.x,
          p.y,
          p.w,
          p.h,
          4,
          safe
            ? "rgba(56, 134, 132, 0.85)"
            : isHigh
              ? "rgba(96, 62, 32, 0.92)"
              : isZero
                ? "rgba(58, 126, 158, 0.92)"
                : "rgba(44, 58, 66, 0.9)",
          safe
            ? "#b8fff0"
            : isHigh
              ? "rgba(240, 160, 84, 0.78)"
              : isZero
                ? "rgba(182, 244, 255, 0.88)"
                : "rgba(211, 174, 112, 0.62)",
        );
      } else {
        roundedRect(
          p.x,
          p.y,
          p.w,
          p.h,
          4,
          isHigh
            ? "rgba(92, 58, 30, 0.92)"
            : isZero
              ? "rgba(54, 120, 152, 0.92)"
              : "rgba(36, 49, 57, 0.92)",
          isHigh
            ? "rgba(240, 160, 84, 0.7)"
            : isZero
              ? "rgba(182, 244, 255, 0.84)"
              : "rgba(211, 174, 112, 0.36)",
        );
        context.fillStyle = isHigh
          ? "rgba(240, 178, 106, 0.75)"
          : isZero
            ? "rgba(222, 250, 255, 0.9)"
            : "rgba(232, 210, 168, 0.38)";
        context.fillRect(p.x + 3, p.y + 1, p.w - 6, 1.5);
        if (isHigh) {
          context.save();
          context.beginPath();
          context.rect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
          context.clip();
          context.strokeStyle = "rgba(240, 160, 84, 0.32)";
          context.lineWidth = 1.5;
          for (let hx = p.x; hx < p.x + p.w + 10; hx += 12) {
            context.beginPath();
            context.moveTo(hx, p.y + p.h);
            context.lineTo(hx + 6, p.y + 1);
            context.stroke();
          }
          context.restore();
        } else if (isZero) {
          context.save();
          context.beginPath();
          context.rect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
          context.clip();
          const gx = (time * 0.08) % (p.w + 40);
          context.fillStyle = "rgba(225, 252, 255, 0.35)";
          context.fillRect(p.x - 20 + gx, p.y, 16, p.h);
          context.restore();
        }
      }

      if (showFullBounds) {
        context.strokeStyle = "rgba(145, 229, 220, 0.55)";
        context.lineWidth = 1;
        context.setLineDash([4, 3]);
        context.strokeRect(p.x, p.y, p.w, p.h);
      }
      context.restore();
    });

    INK_SPILLS.forEach((spill) => {
      const spillState = getInkSpillState(spill, time);
      if (!spillState.visible) {
        return;
      }
      const active = spillState.active;
      const pulse = 0.5 + (Math.sin(time * 0.008 + spill.phaseMs) + 1) * 0.25;
      context.save();
      context.globalAlpha = active ? 0.82 + pulse * 0.16 : 0.09;
      context.fillStyle = active ? "rgba(12, 17, 24, 0.96)" : "rgba(27, 31, 35, 0.65)";
      context.strokeStyle = active ? `rgba(198, 83, 77, ${0.42 + pulse * 0.4})` : "rgba(54, 60, 62, 0.4)";
      context.lineWidth = active ? 1.5 : 1;
      context.shadowColor = active ? "rgba(168, 48, 48, 0.65)" : "transparent";
      context.shadowBlur = active ? 8 + pulse * 5 : 0;
      context.beginPath();
      context.ellipse(spill.x, spill.y, spill.radiusX, spill.radiusY, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.ellipse(
        spill.x - spill.radiusX * 0.2,
        spill.y - 1,
        spill.radiusX * 0.46,
        spill.radiusY * 0.42,
        -0.12,
        Math.PI,
        Math.PI * 2,
      );
      context.stroke();

      if (active) {
        context.fillStyle = "rgba(225, 106, 92, 0.8)";
        context.beginPath();
        context.ellipse(
          spill.x + spill.radiusX * 0.28,
          spill.y - spill.radiusY * 0.35,
          2.2 + pulse,
          1.1 + pulse * 0.35,
          -0.25,
          0,
          Math.PI * 2,
        );
        context.fill();
        context.globalAlpha *= 0.6 + pulse * 0.2;
        context.beginPath();
        context.arc(spill.x, spill.y, spill.radiusX + 4 + pulse * 5, 0, Math.PI * 2);
        context.strokeStyle = "rgba(255, 126, 103, 0.42)";
        context.setLineDash([3, 5]);
        context.stroke();
      }
      context.restore();
    });

    // Solid studio obstacles (inkstone, scroll stand, brush pot)
    STUDIO_OBSTACLES.forEach((obs) => {
      context.save();
      const grad = context.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.h);
      grad.addColorStop(0, "#464038");
      grad.addColorStop(1, "#232a30");
      roundedRect(obs.x, obs.y, obs.w, obs.h, 5, grad, "rgba(211, 174, 112, 0.5)");
      if (obs.id === "inkstone") {
        // Glossy ink pool recessed into top of inkstone
        roundedRect(obs.x + 5, obs.y + 3, obs.w - 10, 6, 3, "rgba(16, 28, 34, 0.95)", "rgba(145, 229, 220, 0.38)");
      } else if (obs.id === "scroll_stand") {
        // Gold-capped vertical scroll rod
        context.fillStyle = "#c9a86d";
        context.fillRect(obs.x + obs.w / 2 - 2, obs.y - 6, 4, 8);
      } else if (obs.id === "brush_pot") {
        // Angled brush handle peeking out of pot
        context.strokeStyle = "#d8c191";
        context.lineWidth = 2.5;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(obs.x + 9, obs.y + 2);
        context.lineTo(obs.x + 15, obs.y - 8);
        context.stroke();
      }
      if (showFullBounds) {
        context.strokeStyle = "rgba(255, 126, 103, 0.65)";
        context.lineWidth = 1.2;
        context.setLineDash([3, 3]);
        context.strokeRect(obs.x, obs.y, obs.w, obs.h);
      }
      context.restore();
    });
  }

  function drawPlayer(time) {
    if (!player) {
      return;
    }
    const isHurt = player.hurtFlash > 0.05;
    const bob = player.grounded && Math.abs(player.vx) < 12 ? Math.sin(time * 0.005) * 1.1 : 0;
    const stretchY = 1 + player.squash;
    const stretchX = 1 - player.squash * 0.55;
    const crouchScale = player.crouching ? 0.78 : 1;

    context.save();

    // Flowing calligraphy ink scarf ribbon behind the figure
    if (player.scarf.length > 1) {
      context.save();
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = isHurt ? COLORS.coral : COLORS.cyan;
      context.globalAlpha = 0.85;
      context.lineWidth = 3.2;
      context.shadowColor = isHurt ? COLORS.coral : COLORS.cyan;
      context.shadowBlur = 7;
      context.beginPath();
      context.moveTo(player.scarf[0].x, player.scarf[0].y);
      for (let i = 1; i < player.scarf.length; i += 1) {
        context.lineTo(player.scarf[i].x, player.scarf[i].y);
      }
      context.stroke();
      context.restore();
    }

    // Soft contact shadow on surface
    if (player.grounded) {
      context.fillStyle = "rgba(8, 13, 18, 0.45)";
      context.beginPath();
      context.ellipse(player.x, player.y + player.h, 8, 2.5, 0, 0, Math.PI * 2);
      context.fill();
    }

    // Defensive halo when safely deflected from spinning gear teeth
    if (isHurt) {
      context.save();
      context.strokeStyle = `rgba(255, 126, 103, ${player.hurtFlash})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y + player.h * 0.5, 17, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }

    // Character body pivot at feet (pronounced ice-skate lean while sliding in zero friction)
    context.translate(player.x, player.y + player.h);
    context.scale(stretchX, stretchY * crouchScale);
    if (Math.abs(player.vx) > 25) {
      const leanScale = roomFriction === "zero" ? 0.001 : 0.0006;
      const maxLean = roomFriction === "zero" ? 0.24 : 0.14;
      context.rotate(Math.max(-maxLean, Math.min(maxLean, player.vx * leanScale)));
    }

    // Animated ink-brush stepping feet (tucked glide pose when sliding on zero-friction ice)
    const isGliding = roomFriction === "zero" && player.grounded && Math.abs(player.vx) > 20;
    const swing = isGliding
      ? player.facing * 3.2
      : player.grounded && Math.abs(player.vx) > 15
        ? Math.sin(player.runPhase) * 4.2
        : 0;
    context.strokeStyle = isHurt ? COLORS.coral : COLORS.inkLight;
    context.lineWidth = 2.6;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-3.5, -5);
    context.lineTo(-3.5 + swing, -1);
    context.moveTo(3.5, -5);
    context.lineTo(3.5 - swing, -1);
    context.stroke();

    // Tapered living ink-drop cloak/body
    context.beginPath();
    context.moveTo(-7.5, -4);
    context.quadraticCurveTo(-8.5, -14 + bob, -4.5, -19 + bob);
    context.lineTo(4.5, -19 + bob);
    context.quadraticCurveTo(8.5, -14 + bob, 7.5, -4);
    context.closePath();
    const cloakGrad = context.createLinearGradient(0, -19, 0, -4);
    cloakGrad.addColorStop(0, isHurt ? "#6c3633" : "#1c2832");
    cloakGrad.addColorStop(1, isHurt ? "#462223" : "#0e151b");
    context.fillStyle = cloakGrad;
    context.fill();
    context.strokeStyle = isHurt ? COLORS.coral : COLORS.gold;
    context.lineWidth = 1.4;
    context.stroke();

    // Round ink-drop head with gentle floating rim highlight
    context.beginPath();
    context.arc(0, -22.5 + bob, 6.5, 0, Math.PI * 2);
    context.fillStyle = isHurt ? "#5e2d2b" : "#131c24";
    context.fill();
    context.strokeStyle = isHurt ? COLORS.coral : COLORS.inkLight;
    context.lineWidth = 1.5;
    context.stroke();

    // Tiny calligraphy brush-tip tuft on top of head
    context.beginPath();
    context.moveTo(0, -28.5 + bob);
    context.quadraticCurveTo(-player.facing * 4, -32.5 + bob, -player.facing * 5.5, -30.5 + bob);
    context.strokeStyle = isHurt ? COLORS.coral : COLORS.gold;
    context.lineWidth = 2;
    context.stroke();

    // Expressive glowing eyes facing movement direction
    const blinking = Math.sin(time * 0.0022) > 0.985;
    const eyeShift = player.facing * 2.2;
    context.fillStyle = isHurt ? "#ffd2c7" : "#d8fff8";
    if (blinking) {
      context.fillRect(eyeShift - 2.6, -23 + bob, 2.2, 1);
      context.fillRect(eyeShift + 0.6, -23 + bob, 2.2, 1);
    } else {
      context.beginPath();
      context.arc(eyeShift - 1.8, -22.8 + bob, 1.3, 0, Math.PI * 2);
      context.arc(eyeShift + 1.8, -22.8 + bob, 1.3, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    // Sliding frost speedlines trailing behind the ink figure in zero-friction mode
    if (roomFriction === "zero" && Math.abs(player.vx) > 22) {
      const trailDir = player.vx >= 0 ? -1 : 1;
      context.save();
      context.strokeStyle = "rgba(176, 244, 255, 0.72)";
      context.lineWidth = 1.6;
      context.lineCap = "round";
      [10, 18, 24].forEach((offY, idx) => {
        const len = 12 + (idx === 1 ? 8 : 0) + Math.min(14, Math.abs(player.vx) * 0.05);
        context.beginPath();
        context.moveTo(player.x + trailDir * 9, player.y + offY);
        context.lineTo(player.x + trailDir * (9 + len), player.y + offY);
        context.stroke();
      });
      context.restore();
    }

    // Floating room-friction motion indicator near the player
    if (roomFriction === "high" && Math.abs(player.vx) > 12) {
      context.save();
      context.fillStyle = "rgba(240, 168, 92, 0.92)";
      context.font = "700 8px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.letterSpacing = "0.8px";
      context.fillText("HIGH DRAG", player.x, player.y - 11);
      context.letterSpacing = "0px";
      context.restore();
    } else if (roomFriction === "zero" && Math.abs(player.vx) > 18) {
      context.save();
      context.fillStyle = "rgba(178, 244, 255, 0.96)";
      context.font = "700 8px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.letterSpacing = "0.8px";
      context.fillText("SLIDING", player.x, player.y - 11);
      context.letterSpacing = "0px";
      context.restore();
    }

    // Full telemetry AABB box when BOUNDS overlay is active
    if (showFullBounds) {
      const isHigh = roomFriction === "high";
      const isZero = roomFriction === "zero";
      context.save();
      context.strokeStyle = isHurt ? COLORS.coral : isHigh ? "#f0a054" : isZero ? "#a8eeff" : "#b8fff0";
      context.lineWidth = 1.2;
      context.setLineDash([3, 3]);
      context.strokeRect(player.x - player.w / 2, player.y, player.w, player.h);
      context.setLineDash([]);
      context.fillStyle = isHigh ? "#ffd8aa" : isZero ? "#e0fbff" : "#d8ffff";
      context.font = "600 8px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.fillText(
        isHigh ? "INK FIGURE · 0.52×" : isZero ? "INK FIGURE · 1.28×" : "INK FIGURE",
        player.x,
        player.y - 21,
      );
      context.restore();
    }
  }

  function drawAllGears(time) {
    drawArenaBoundaries();
    drawStudioEnvironment(time);
    gears.forEach((gear) => drawGear(gear, time));
    drawPlayer(time);
    drawGearEffects();
  }

  function drawTile(row, column) {
    const x = GRID_X + column * (TILE_SIZE + TILE_GAP);
    const y = GRID_Y + row * (TILE_SIZE + TILE_GAP);
    const tile = tiles[row][column];
    const hovering = lastPointer.x >= x && lastPointer.x <= x + TILE_SIZE
      && lastPointer.y >= y && lastPointer.y <= y + TILE_SIZE;

    roundedRect(
      x,
      y + 3,
      TILE_SIZE,
      TILE_SIZE,
      13,
      tile ? (hovering ? COLORS.tileHover : COLORS.tile) : "rgba(32, 45, 54, 0.37)",
      tile ? "rgba(238, 221, 188, 0.12)" : "rgba(238, 221, 188, 0.035)",
    );
    if (selectedCell.row === row && selectedCell.column === column) {
      context.save();
      context.strokeStyle = COLORS.gold;
      context.lineWidth = 2;
      context.shadowColor = "rgba(240, 191, 104, 0.35)";
      context.shadowBlur = 12;
      roundedRect(x + 2, y + 5, TILE_SIZE - 4, TILE_SIZE - 4, 11, null, context.strokeStyle);
      context.restore();
    }
    if (!tile) {
      context.strokeStyle = "rgba(216, 200, 164, 0.13)";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x + 25, y + 48);
      context.quadraticCurveTo(x + 37, y + 17, x + 53, y + 31);
      context.stroke();
      return;
    }

    const center = getTileCenter(row, column);
    const active = won || tile.exits.every((direction) => tile.target.includes(direction));
    const inkColor = active ? COLORS.cyan : COLORS.ink;
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = inkColor;
    context.lineWidth = 9;
    context.shadowColor = active ? "rgba(145, 229, 220, 0.72)" : "rgba(240, 191, 104, 0.18)";
    context.shadowBlur = active ? 16 : 5;

    tile.exits.forEach((direction) => {
      const vector = step[direction];
      context.beginPath();
      context.moveTo(center.x - vector.column * 21, center.y - vector.row * 21);
      context.quadraticCurveTo(
        center.x + vector.column * 2 + (direction === NORTH || direction === SOUTH ? 4 : 0),
        center.y + vector.row * 2 + (direction === EAST || direction === WEST ? -4 : 0),
        center.x + vector.column * 27,
        center.y + vector.row * 27,
      );
      context.stroke();
    });

    context.fillStyle = COLORS.inkLight;
    context.shadowBlur = active ? 18 : 7;
    context.beginPath();
    context.arc(center.x, center.y, 5, 0, Math.PI * 2);
    context.fill();
    context.restore();

    if (hovering) {
      context.fillStyle = "rgba(240, 191, 104, 0.82)";
      context.font = "600 9px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.fillText("↻", x + TILE_SIZE - 12, y + 15);
      context.textAlign = "left";
    }
  }

  function drawEndpoints(time) {
    const start = getTileCenter(2, 0);
    const end = getTileCenter(2, 4);
    const pulse = 0.75 + Math.sin(time * 0.005) * 0.18;

    context.save();
    context.lineWidth = 2;
    context.strokeStyle = `rgba(145, 229, 220, ${pulse})`;
    context.fillStyle = "rgba(145, 229, 220, 0.1)";
    [start, end].forEach((point) => {
      context.beginPath();
      context.arc(point.x, point.y, 7 + Math.sin(time * 0.004) * 1.5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    });

    context.strokeStyle = "rgba(145, 229, 220, 0.38)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(start.x - 42, start.y);
    context.lineTo(start.x - 29, start.y);
    context.moveTo(end.x + 29, end.y);
    context.lineTo(end.x + 42, end.y);
    context.stroke();

    context.fillStyle = COLORS.cyan;
    context.font = "600 9px 'Segoe UI', sans-serif";
    context.textAlign = "right";
    context.letterSpacing = "1px";
    context.fillText("SOURCE", start.x - 50, start.y + 3);
    context.textAlign = "center";
    context.fillText("LANTERN", end.x, end.y + 52);
    context.letterSpacing = "0px";
    context.restore();
  }

  function drawStrobeFlash(time) {
    const remaining = flashUntil - time;
    const fb = strobeFeedback && time < strobeFeedback.until ? strobeFeedback : null;

    if (remaining > 0) {
      const progress = 1 - remaining / FLASH_DURATION;
      const fade = remaining / FLASH_DURATION;
      const hit = lastBeamHit || castBeamHit();
      const { muzzle, endpoint } = hit;
      const isCorrect = fb ? fb.correct : Boolean(hit.gear && hit.gear.role === "target");
      const outerColor = isCorrect ? "145, 229, 220" : "255, 126, 103";
      const coreColor = isCorrect ? "247, 255, 245" : "255, 225, 210";

      context.save();
      context.beginPath();
      context.rect(78, 42, 844, 636);
      context.clip();
      context.fillStyle = isCorrect
        ? `rgba(180, 248, 236, ${0.13 * fade})`
        : `rgba(255, 126, 103, ${0.1 * fade})`;
      context.fillRect(78, 42, 844, 636);
      context.lineCap = "round";
      context.shadowColor = isCorrect ? COLORS.cyan : COLORS.coral;
      context.shadowBlur = 26;
      context.strokeStyle = `rgba(${outerColor}, ${0.26 * fade})`;
      context.lineWidth = 34 * fade;
      context.beginPath();
      context.moveTo(muzzle.x, muzzle.y);
      context.lineTo(endpoint.x, endpoint.y);
      context.stroke();
      const beam = context.createLinearGradient(muzzle.x, muzzle.y, endpoint.x, endpoint.y);
      beam.addColorStop(0, `rgba(${coreColor}, ${0.98 * fade})`);
      beam.addColorStop(0.5, `rgba(${outerColor}, ${0.86 * fade})`);
      beam.addColorStop(1, `rgba(${outerColor}, ${0.38 * fade})`);
      context.shadowBlur = 14;
      context.strokeStyle = beam;
      context.lineWidth = (isCorrect ? 6 : 4) * fade;
      context.beginPath();
      context.moveTo(muzzle.x, muzzle.y);
      context.lineTo(endpoint.x, endpoint.y);
      context.stroke();

      context.strokeStyle = `rgba(${outerColor}, ${0.78 * fade})`;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(muzzle.x, muzzle.y, 10 + progress * 80, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = isCorrect
        ? `rgba(240, 191, 104, ${0.65 * fade})`
        : `rgba(255, 126, 103, ${0.58 * fade})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(muzzle.x, muzzle.y, 5 + progress * 52, 0, Math.PI * 2);
      context.stroke();
      if (hit.gear) {
        context.strokeStyle = `rgba(${outerColor}, ${0.92 * fade})`;
        context.lineWidth = isCorrect ? 2.5 : 2;
        context.beginPath();
        context.arc(endpoint.x, endpoint.y, 6 + progress * (isCorrect ? 46 : 30), 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }

    // Floating alignment feedback badge (PERFECT / ALIGNED / TOO EARLY / TOO LATE / WRONG GEAR)
    if (fb) {
      const progress = 1 - (fb.until - time) / fb.duration;
      const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;
      const floatY = fb.y - progress * 28;
      const badgeW = Math.max(138, fb.title.length * 8.2 + 24);
      const badgeH = 38;
      const bx = Math.max(96, Math.min(904 - badgeW, fb.x - badgeW / 2));
      const by = Math.max(146, floatY - badgeH / 2);

      context.save();
      context.globalAlpha = alpha;
      roundedRect(
        bx,
        by,
        badgeW,
        badgeH,
        10,
        fb.correct ? "rgba(17, 46, 46, 0.94)" : "rgba(52, 24, 24, 0.94)",
        fb.correct ? "rgba(145, 229, 220, 0.85)" : "rgba(255, 126, 103, 0.85)",
      );
      context.textAlign = "center";
      context.fillStyle = fb.correct ? (fb.perfect ? "#ffe09a" : COLORS.cyan) : COLORS.coral;
      context.font = "700 11px 'Segoe UI', sans-serif";
      context.letterSpacing = "1.2px";
      context.fillText(fb.title, bx + badgeW / 2, by + 16);
      context.letterSpacing = "0px";
      context.fillStyle = COLORS.inkLight;
      context.font = "9.5px 'Segoe UI', sans-serif";
      context.fillText(fb.detail, bx + badgeW / 2, by + 30);
      context.textAlign = "left";
      context.restore();
    }
  }

  function drawFooter() {
    context.textAlign = "center";
    context.fillStyle = COLORS.muted;
    context.font = "10px 'Segoe UI', sans-serif";
    context.fillText("WASD MOVE  ·  Q / E AIM  ·  ARROWS + ENTER TURN  ·  SPACE FLASH  ·  C CROSS  ·  G BOOST  ·  B BOUNDS  ·  P PAUSE", 500, 580);
    context.fillText("JUMP OVER INKSTONE & SPINNING GEARS  ·  FREEZE TARGET TO CROSS SAFE GAP  ·  CLICK/DRAG GEARS & EMITTER", 500, 596);

    roundedRect(
      106,
      610,
      96,
      38,
      12,
      showFullBounds ? "rgba(145, 229, 220, 0.18)" : "rgba(32, 45, 54, 0.72)",
      showFullBounds ? "rgba(145, 229, 220, 0.65)" : "rgba(216, 200, 164, 0.28)",
    );
    context.fillStyle = showFullBounds ? COLORS.cyan : COLORS.ink;
    context.font = "600 9.5px 'Segoe UI', sans-serif";
    context.fillText(showFullBounds ? "BOUNDS: FULL" : "BOUNDS · B", 154, 634);

    roundedRect(212, 610, 86, 38, 12, "rgba(240, 191, 104, 0.12)", "rgba(240, 191, 104, 0.42)");
    context.fillStyle = COLORS.gold;
    context.font = "600 9.5px 'Segoe UI', sans-serif";
    context.fillText("BOOST · G", 255, 634);

    roundedRect(
      308,
      610,
      64,
      38,
      12,
      gearsPaused ? "rgba(255, 126, 103, 0.16)" : "rgba(32, 45, 54, 0.72)",
      gearsPaused ? "rgba(255, 126, 103, 0.58)" : "rgba(216, 200, 164, 0.28)",
    );
    context.fillStyle = gearsPaused ? COLORS.coral : COLORS.ink;
    context.font = "600 9.5px 'Segoe UI', sans-serif";
    context.fillText(gearsPaused ? "PLAY" : "PAUSE", 340, 634);

    context.fillStyle = "rgba(216, 200, 164, 0.16)";
    roundedRect(382, 616, 116, 32, 16, "rgba(32, 45, 54, 0.7)");
    context.fillStyle = COLORS.ink;
    context.font = "600 10.5px 'Segoe UI', sans-serif";
    context.fillText(`TURNS  ${String(moves).padStart(2, "0")}`, 440, 636);

    const crossReady = canSafelyCross().ok;
    roundedRect(
      508,
      610,
      128,
      38,
      12,
      crossReady ? "rgba(70, 185, 175, 0.28)" : "rgba(42, 34, 38, 0.76)",
      crossReady ? "rgba(185, 255, 245, 0.85)" : "rgba(255, 126, 103, 0.36)",
    );
    context.fillStyle = crossReady ? "#e6ffff" : "#cfa29a";
    context.font = "600 9.5px 'Segoe UI', sans-serif";
    context.fillText(
      selectedLevel === 1
        ? `CROSS · C  (${crossedTargetIds.size}/2)`
        : crossReady
          ? `CROSS · C  (×${safeCrossings})`
          : "LOCKED · C",
      572,
      634,
    );

    const isFrozen = gamePhase === GAME_PHASE.FROZEN && freezeState && freezeState.active;
    const flashing = performance.now() < flashUntil;
    roundedRect(
      646,
      610,
      130,
      38,
      12,
      isFrozen ? "rgba(86, 178, 196, 0.22)" : "rgba(145, 229, 220, 0.1)",
      isFrozen ? "rgba(195, 252, 255, 0.78)" : "rgba(145, 229, 220, 0.38)",
    );
    context.fillStyle = isFrozen ? "#e2ffff" : flashing ? COLORS.cyan : "#b4d7cf";
    context.font = "600 9.5px 'Segoe UI', sans-serif";
    context.fillText(isFrozen ? "RELEASE · SPACE" : flashing ? "FLASHING" : "FLASH · SPACE", 711, 634);

    roundedRect(786, 610, 102, 38, 12, "rgba(240, 191, 104, 0.1)", "rgba(240, 191, 104, 0.35)");
    context.fillStyle = COLORS.gold;
    context.font = "600 10.5px 'Segoe UI', sans-serif";
    context.fillText("RESHUFFLE", 837, 634);
    context.textAlign = "left";

    if (won) {
      context.fillStyle = "rgba(12, 21, 26, 0.74)";
      roundedRect(300, 316, 400, 118, 20, "rgba(12, 21, 26, 0.86)", "rgba(145, 229, 220, 0.58)");
      context.textAlign = "center";
      context.fillStyle = COLORS.cyan;
      context.font = "600 12px 'Segoe UI', sans-serif";
      context.letterSpacing = "3px";
      context.fillText("THE LIGHT IS ALIGNED", 500, 356);
      context.letterSpacing = "0px";
      context.fillStyle = COLORS.inkLight;
      context.font = "24px Georgia, serif";
      context.fillText("A beautiful connection.", 500, 394);
      context.fillStyle = COLORS.muted;
      context.font = "12px 'Segoe UI', sans-serif";
      context.fillText("Reshuffle for another arrangement", 500, 417);
      context.textAlign = "left";
    }
  }

  function draw(time) {
    if (!gameActive) {
      return;
    }
    const dt = lastFrameTime ? Math.min(0.05, Math.max(0.001, (time - lastFrameTime) / 1000)) : 1 / 60;
    lastFrameTime = time;
    updateGearPhysics(dt, time);
    updatePlayer(dt, time);
    updateTutorial(time);
    screenShake = Math.max(0, screenShake - dt * 26);
    frameGlow.strength = Math.max(0, frameGlow.strength - dt * 1.6);

    const bounds = canvas.getBoundingClientRect();
    context.clearRect(0, 0, bounds.width, bounds.height);
    const shakeX = screenShake > 0.1 ? (Math.random() - 0.5) * screenShake : 0;
    const shakeY = screenShake > 0.1 ? (Math.random() - 0.5) * screenShake * 0.6 : 0;
    context.save();
    context.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
    context.scale(scale, scale);
    drawBackground(time);
    drawFrame();
    drawHeader(time);
    drawTutorialPrompt(time);
    drawAimGuide();
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < GRID_SIZE; column += 1) {
        drawTile(row, column);
      }
    }
    drawStroboscopeRig(time);
    drawEndpoints(time);
    drawAllGears(time);
    drawStrobeFlash(time);
    drawFooter();
    context.restore();
    if (gameActive) {
      window.requestAnimationFrame(draw);
    }
  }

  function startGame() {
    resetPuzzle();
    instructionsPanel.hidden = true;
    levelsPanel.hidden = true;
    mainMenu.classList.add("is-leaving");
    gameShell.classList.add("is-playing");
    gameActive = true;
    canvas.focus();
    window.requestAnimationFrame(draw);
  }

  function returnToMenu() {
    gameActive = false;
    keysHeld.clear();
    gameShell.classList.remove("is-playing");
    mainMenu.classList.remove("is-leaving");
    instructionsPanel.hidden = true;
    levelsPanel.hidden = true;
    window.setTimeout(() => document.querySelector("#play-button").focus(), 0);
  }

  function updateLevelSelection() {
    const romanNumerals = ["I", "II", "III"];
    document.querySelectorAll(".level-option").forEach((option) => {
      const isSelected = Number(option.dataset.level) === selectedLevel;
      option.classList.toggle("is-selected", isSelected);
      option.setAttribute("aria-pressed", String(isSelected));
    });
    selectedLevelLabel.textContent = `${romanNumerals[selectedLevel]} · ${levels[selectedLevel].name.toUpperCase()}`;
  }

  document.querySelector("#play-button").addEventListener("click", startGame);
  document.querySelector("#instructions-button").addEventListener("click", () => {
    instructionsPanel.hidden = false;
    instructionsPanel.querySelector(".dialog-back").focus();
  });
  document.querySelector("#levels-button").addEventListener("click", () => {
    levelsPanel.hidden = false;
    levelsPanel.querySelector(".level-option.is-selected").focus();
  });
  document.querySelectorAll('[data-action="back"]').forEach((button) => {
    button.addEventListener("click", () => {
      instructionsPanel.hidden = true;
      levelsPanel.hidden = true;
      document.querySelector("#play-button").focus();
    });
  });
  document.querySelectorAll(".level-option").forEach((option) => {
    option.addEventListener("click", () => {
      selectedLevel = Number(option.dataset.level);
      updateLevelSelection();
    });
  });
  menuReturn.addEventListener("click", returnToMenu);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!instructionsPanel.hidden || !levelsPanel.hidden) {
        instructionsPanel.hidden = true;
        levelsPanel.hidden = true;
        document.querySelector("#play-button").focus();
      } else if (gameActive) {
        returnToMenu();
      }
    }
  });

  function toDesignCoordinates(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left - offsetX) / scale,
      y: (event.clientY - bounds.top - offsetY) / scale,
    };
  }

  function handlePointerMove(event) {
    lastPointer = toDesignCoordinates(event);
    if (draggedGear && (event.buttons & 1) === 1) {
      const targetX = lastPointer.x - dragOffset.x;
      const targetY = lastPointer.y - dragOffset.y;
      const stepX = targetX - draggedGear.x;
      const stepY = targetY - draggedGear.y;
      dragMoved += Math.hypot(lastPointer.x - dragLastPoint.x, lastPointer.y - dragLastPoint.y);
      draggedGear.x = targetX;
      draggedGear.y = targetY;
      draggedGear.vx = Math.max(-700, Math.min(700, stepX * 28));
      draggedGear.vy = Math.max(-700, Math.min(700, stepY * 28));
      dragLastPoint = { x: lastPointer.x, y: lastPointer.y };
      canvas.style.cursor = "grabbing";
      return;
    }
    if (rigDragging && (event.buttons & 1) === 1) {
      setAimFromPoint(lastPointer);
      canvas.style.cursor = "crosshair";
      return;
    }
    hoveredGear = gameActive ? findGearAt(lastPointer, 6) : null;
    canvas.style.cursor = hoveredGear ? "grab" : "pointer";
  }

  function boostGear(gear, amount = 7.5) {
    if (gear.frozen || gear.frozenByTrain) {
      spawnRipple(gear.x, gear.y, gear.outerRadius * 0.75, "#d8ffff");
      gameStatus.textContent = `${gear.label} is frozen at the safe boarding gap. Press Space to release.`;
      return;
    }
    const dir = Math.sign(gear.angularVelocity) || 1;
    gear.angularVelocity = clampAngular(gear.angularVelocity + dir * amount);
    gear.boostFlash = 1;
    spawnRipple(gear.x, gear.y, gear.outerRadius * 0.7, gear.accent === "cyan" ? COLORS.cyan : COLORS.gold);
    spawnSparks(gear.x, gear.y, Math.cos(gear.angle), Math.sin(gear.angle), 8, COLORS.cyan);
    const rpm = Math.round(Math.abs(gear.angularVelocity) * (60 / (Math.PI * 2)));
    gameStatus.textContent = `${gear.label} boosted to ${rpm} RPM.`;
  }

  function boostAllGears() {
    if (freezeState && freezeState.active) {
      unfreezeGears(performance.now(), false);
    }
    gears.forEach((gear) => {
      const dir = Math.sign(gear.angularVelocity) || 1;
      gear.angularVelocity = clampAngular(gear.angularVelocity + dir * 7);
      gear.boostFlash = 1;
      spawnRipple(gear.x, gear.y, gear.outerRadius * 0.65, COLORS.gold);
      spawnSparks(gear.x, gear.y, Math.cos(gear.angle), Math.sin(gear.angle), 6, COLORS.gold);
    });
    gameStatus.textContent = "All gears boosted to high speed.";
  }

  function toggleBoundsOverlay() {
    showFullBounds = !showFullBounds;
    gameStatus.textContent = showFullBounds
      ? "Full collision boundary telemetry enabled."
      : "Standard collision boundaries shown.";
  }

  function toggleGearsPaused() {
    gearsPaused = !gearsPaused;
    gameStatus.textContent = gearsPaused ? "Gears paused." : "Gears spinning.";
  }

  function toggleFrictionMode() {
    roomFriction = roomFriction === "high" ? "zero" : "high";
    if (roomFriction === "high") {
      frameGlow = { color: "amber", strength: 0.7 };
      gameStatus.textContent = "High-friction room state enabled. Movement and gears slowed by surface drag.";
    } else {
      frameGlow = { color: "ice", strength: 0.78 };
      gameStatus.textContent = "Zero-friction room state enabled. Surface is slick—movement slides smoothly.";
    }
  }

  function announceAim() {
    const degrees = Math.round((aimAngle * 180) / Math.PI);
    const angleLabel = `${degrees > 0 ? "+" : ""}${degrees}°`;
    const hit = castBeamHit();
    gameStatus.textContent = hit.gear
      ? `Aim ${angleLabel}. ${hit.gear.label} in sights; press Space to flash.`
      : `Aim ${angleLabel}. Adjust toward a gear.`;
  }

  function setAimFromPoint(point) {
    const angle = Math.atan2(point.y - RIG_ORIGIN.y, point.x - RIG_ORIGIN.x);
    aimAngle = Math.max(-MAX_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, angle));
    announceAim();
  }

  function adjustAim(direction) {
    aimAngle = Math.max(-MAX_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, aimAngle + direction * AIM_STEP));
    announceAim();
  }

  function triggerFlash() {
    const now = performance.now();
    if (freezeState && freezeState.active) {
      if (now >= freezeState.minReleaseAt) {
        unfreezeGears(now, true);
      }
      return;
    }
    if (now < strobeCooldownUntil) {
      return;
    }
    strobeCooldownUntil = now + 260;
    flashUntil = now + FLASH_DURATION;

    const state = getStrobeAlignmentState();
    lastBeamHit = state.hit;

    const spawnFeedback = ({ correct, perfect = false, title, detail, x, y, duration = 1600 }) => {
      strobeFeedback = {
        correct,
        perfect,
        title,
        detail,
        x,
        y,
        duration,
        until: now + duration,
      };
      frameGlow = { color: correct ? "cyan" : "coral", strength: 1 };
    };

    if (state.aimedAtTarget && state.target) {
      const target = state.target;
      const errDeg = Math.round(state.absDeg);
      const signedLabel = `${state.timingSign >= 0 ? "+" : "−"}${errDeg}°`;

      if (state.inWindow) {
        // CORRECT ALIGNMENT — freeze Target Gear & train at the safe boarding gap!
        strobeHits += 1;
        strobeStreak += 1;
        strobeBestStreak = Math.max(strobeBestStreak, strobeStreak);
        target.litUntil = now + levels[selectedLevel].freezeMs;
        target.boostFlash = 1;
        gearLitUntil = now + levels[selectedLevel].freezeMs;
        capturedStroke = {
          angle: state.gateAngle,
          gateAngle: state.gateAngle,
          correct: true,
          duration: 1900,
          until: now + 1900,
        };
        freezeGearTrain(target, state.gateAngle, now);
        if (selectedLevel === 0 && tutorialPhase === TUTORIAL_PHASE.FLASH) {
          tutorialPhase = TUTORIAL_PHASE.CROSS;
        }
        spawnRipple(state.hit.endpoint.x, state.hit.endpoint.y, 10, state.isPerfect ? COLORS.gold : "#d8ffff");
        spawnFeedback({
          correct: true,
          perfect: state.isPerfect,
          title: state.isPerfect ? "PERFECT FREEZE" : "GEAR FROZEN!",
          detail: `Safe gap locked ${(levels[selectedLevel].freezeMs / 1000).toFixed(1)}s · Δ ${errDeg}°`,
          x: target.x,
          y: target.y - target.outerRadius - 28,
          duration: 2100,
        });
        gameStatus.textContent = state.isPerfect
          ? `Perfect sync! Target gear frozen at safe boarding gap for ${(levels[selectedLevel].freezeMs / 1000).toFixed(1)} seconds.`
          : `Aligned! Target gear frozen at safe boarding gap (${errDeg}° off).`;
      } else {
        // INCORRECT TIMING — hit Target Gear, but stroke missed the gate window
        strobeMisses += 1;
        strobeStreak = 0;
        screenShake = 7;
        capturedStroke = {
          angle: target.angle,
          gateAngle: state.gateAngle,
          correct: false,
          duration: 1200,
          until: now + 1200,
        };
        spawnRipple(state.hit.endpoint.x, state.hit.endpoint.y, 8, COLORS.coral);
        spawnSparks(
          state.hit.endpoint.x,
          state.hit.endpoint.y,
          -Math.cos(aimAngle),
          -Math.sin(aimAngle),
          10,
          COLORS.coral,
        );
        const timingLabel = state.timingSign < 0 ? "TOO EARLY" : "TOO LATE";
        spawnFeedback({
          correct: false,
          title: timingLabel,
          detail: `Stroke off by ${signedLabel}`,
          x: target.x,
          y: target.y - target.outerRadius - 26,
          duration: 1350,
        });
        gameStatus.textContent = `${timingLabel}. Ink stroke missed the gate by ${signedLabel}.`;
      }
      return;
    }

    // INCORRECT AIM — beam missed the Target Gear
    strobeMisses += 1;
    strobeStreak = 0;
    screenShake = 5;
    if (state.hit.gear) {
      const wrongGear = state.hit.gear;
      wrongGear.collisionFlash = Math.max(wrongGear.collisionFlash, 0.9);
      spawnSparks(
        state.hit.endpoint.x,
        state.hit.endpoint.y,
        -Math.cos(aimAngle),
        -Math.sin(aimAngle),
        9,
        COLORS.coral,
      );
      spawnFeedback({
        correct: false,
        title: "WRONG GEAR",
        detail: `Hit ${wrongGear.label} · Aim at TARGET`,
        x: wrongGear.x,
        y: wrongGear.y - wrongGear.outerRadius - 24,
        duration: 1350,
      });
      gameStatus.textContent = `Misaligned aim. Beam hit ${wrongGear.label} instead of the Target Gear.`;
    } else {
      spawnFeedback({
        correct: false,
        title: "OFF TARGET",
        detail: "Aim the emitter at TARGET GEAR",
        x: state.hit.endpoint.x - Math.cos(aimAngle) * 70,
        y: state.hit.endpoint.y - Math.sin(aimAngle) * 70,
        duration: 1200,
      });
      gameStatus.textContent = "Stroboscope flash missed all gears. Aim at the Target Gear.";
    }
  }

  function rotateSelectedTile() {
    const tile = tiles[selectedCell.row] && tiles[selectedCell.row][selectedCell.column];
    if (!tile || won) {
      return;
    }
    tile.exits = tile.exits.map((direction) => rotate(direction, 1));
    moves += 1;
    const routeConnected = hasWon();
    won = routeConnected && haveAllTargetGapsBeenCrossed();
    if (won) {
      gamePhase = GAME_PHASE.SOLVED;
    }
    gameStatus.textContent = won
      ? `Shutter aligned. Lantern lit in ${moves} turns.`
      : routeConnected && selectedLevel === 1
        ? "Ink route connected. Freeze and cross both Target Gears to complete Split Circuit."
      : `Shutter row ${selectedCell.row + 1}, column ${selectedCell.column + 1} turned. ${moves} turns.`;
  }

  function moveSelection(direction) {
    const vector = step[direction];
    for (let distance = 1; distance < GRID_SIZE; distance += 1) {
      const row = selectedCell.row + vector.row * distance;
      const column = selectedCell.column + vector.column * distance;
      if (row < 0 || row >= GRID_SIZE || column < 0 || column >= GRID_SIZE) {
        return;
      }
      if (tiles[row][column]) {
        selectedCell = { row, column };
        gameStatus.textContent = `Shutter row ${row + 1}, column ${column + 1} selected.`;
        return;
      }
    }
  }

  function handlePointerDown(event) {
    if (!gameActive || event.button !== 0) {
      return;
    }
    const point = toDesignCoordinates(event);
    const boundsButton = point.x >= 106 && point.x <= 202 && point.y >= 610 && point.y <= 648;
    const boostButton = point.x >= 212 && point.x <= 298 && point.y >= 610 && point.y <= 648;
    const pauseButton = point.x >= 308 && point.x <= 372 && point.y >= 610 && point.y <= 648;
    const crossButton = point.x >= 508 && point.x <= 636 && point.y >= 610 && point.y <= 648;
    const flashButton = point.x >= 646 && point.x <= 776 && point.y >= 610 && point.y <= 648;
    const resetButton = point.x >= 786 && point.x <= 888 && point.y >= 610 && point.y <= 648;
    const frictionButton = point.x >= FRICTION_PILL.x
      && point.x <= FRICTION_PILL.x + FRICTION_PILL.w
      && point.y >= FRICTION_PILL.y
      && point.y <= FRICTION_PILL.y + FRICTION_PILL.h;
    if (frictionButton) {
      toggleFrictionMode();
      return;
    }
    if (boundsButton) {
      toggleBoundsOverlay();
      return;
    }
    if (boostButton) {
      boostAllGears();
      return;
    }
    if (pauseButton) {
      toggleGearsPaused();
      return;
    }
    if (crossButton) {
      attemptCrossing();
      return;
    }
    if (resetButton) {
      resetPuzzle();
      return;
    }
    if (flashButton) {
      triggerFlash();
      return;
    }

    // Direct click on either boarding dock pad triggers crossing attempt
    const dockTarget = getTargetGears().find((target) => {
      const docks = getBoardingEndpoints(target);
      return Math.hypot(point.x - docks.left.x, point.y - docks.left.y) <= 18
        || Math.hypot(point.x - docks.right.x, point.y - docks.right.y) <= 18;
    });
    if (dockTarget) {
      attemptCrossing(dockTarget);
      return;
    }

    const gear = findGearAt(point, 6);
    if (gear) {
      if (gear.frozen || gear.frozenByTrain) {
        boostGear(gear);
        return;
      }
      draggedGear = gear;
      dragOffset = { x: point.x - gear.x, y: point.y - gear.y };
      dragLastPoint = { x: point.x, y: point.y };
      dragMoved = 0;
      gear.vx = 0;
      gear.vy = 0;
      canvas.style.cursor = "grabbing";
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    const emitterDistance = Math.hypot(point.x - RIG_ORIGIN.x, point.y - RIG_ORIGIN.y);
    const overTargetArea = point.x >= 730 && point.x <= 900 && point.y >= 180 && point.y <= 570;
    if (emitterDistance <= 42 || overTargetArea) {
      rigDragging = true;
      if (overTargetArea) {
        setAimFromPoint(point);
      }
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    const column = Math.floor((point.x - GRID_X) / (TILE_SIZE + TILE_GAP));
    const row = Math.floor((point.y - GRID_Y) / (TILE_SIZE + TILE_GAP));
    if (row < 0 || row >= GRID_SIZE || column < 0 || column >= GRID_SIZE) {
      return;
    }
    const tileX = GRID_X + column * (TILE_SIZE + TILE_GAP);
    const tileY = GRID_Y + row * (TILE_SIZE + TILE_GAP);
    if (point.x > tileX + TILE_SIZE || point.y > tileY + TILE_SIZE || !tiles[row][column]) {
      return;
    }

    selectedCell = { row, column };
    rotateSelectedTile();
  }

  function handlePointerRelease() {
    if (draggedGear && dragMoved < 6) {
      boostGear(draggedGear);
    }
    draggedGear = null;
    rigDragging = false;
    hoveredGear = gameActive ? findGearAt(lastPointer, 6) : null;
    canvas.style.cursor = hoveredGear ? "grab" : "pointer";
  }

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerup", handlePointerRelease);
  canvas.addEventListener("pointercancel", handlePointerRelease);
  canvas.addEventListener("dblclick", (event) => {
    if (!gameActive) {
      return;
    }
    const gear = findGearAt(toDesignCoordinates(event), 6);
    if (gear && !gear.frozen && !gear.frozenByTrain) {
      gear.angularVelocity = -gear.angularVelocity;
      gear.baseSpeed = -gear.baseSpeed;
      gear.boostFlash = 1;
      spawnRipple(gear.x, gear.y, gear.outerRadius * 0.8, COLORS.gold);
      gameStatus.textContent = `${gear.label} spin direction reversed.`;
    }
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!gameActive) {
        return;
      }
      const gear = findGearAt(toDesignCoordinates(event), 8);
      if (gear && !gear.frozen && !gear.frozenByTrain) {
        event.preventDefault();
        const delta = event.deltaY < 0 ? 2.2 : -2.2;
        gear.angularVelocity = clampAngular(gear.angularVelocity + delta);
        gear.baseSpeed = clampAngular(gear.baseSpeed + delta * 0.5);
        gear.boostFlash = 0.6;
        spawnSparks(gear.x, gear.y, Math.cos(gear.angle), Math.sin(gear.angle), 2, COLORS.cyan);
      }
    },
    { passive: false },
  );
  window.addEventListener("blur", () => {
    keysHeld.clear();
  });
  window.addEventListener("keyup", (event) => {
    keysHeld.delete(event.key.toLowerCase());
  });
  window.addEventListener("keydown", (event) => {
    if (!gameActive) {
      return;
    }
    const lower = event.key.toLowerCase();
    if (lower === "w" || lower === "a" || lower === "s" || lower === "d") {
      keysHeld.add(lower);
      event.preventDefault();
      return;
    }
    const directions = {
      ArrowUp: NORTH,
      ArrowRight: EAST,
      ArrowDown: SOUTH,
      ArrowLeft: WEST,
    };
    if (Object.prototype.hasOwnProperty.call(directions, event.key)) {
      moveSelection(directions[event.key]);
      event.preventDefault();
    } else if (event.key === "Enter") {
      if (!event.repeat) {
        rotateSelectedTile();
      }
      event.preventDefault();
    } else if (event.code === "Space") {
      if (!event.repeat) {
        triggerFlash();
      }
      event.preventDefault();
    } else if (lower === "q" && !event.repeat) {
      adjustAim(-1);
    } else if (lower === "e" && !event.repeat) {
      adjustAim(1);
    } else if (lower === "c" && !event.repeat) {
      attemptCrossing();
    } else if (lower === "g" && !event.repeat) {
      boostAllGears();
    } else if (lower === "b" && !event.repeat) {
      toggleBoundsOverlay();
    } else if (lower === "f" && !event.repeat) {
      toggleFrictionMode();
    } else if (lower === "p" && !event.repeat) {
      toggleGearsPaused();
    } else if (lower === "r" && !event.repeat) {
      resetPuzzle();
    }
  });
  window.addEventListener("resize", resizeCanvas);

  canvas.tabIndex = 0;
  resizeCanvas();
  updateLevelSelection();
})();

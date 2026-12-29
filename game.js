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
    { name: "Beginner", minTurns: 1, maxTurns: 1 },
    { name: "Wandering", minTurns: 1, maxTurns: 2 },
    { name: "Master's hand", minTurns: 1, maxTurns: 3 },
  ];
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
  let showFullBounds = false;
  let gearsPaused = false;
  let hoveredGear = null;
  let draggedGear = null;
  let dragOffset = { x: 0, y: 0 };
  let dragLastPoint = { x: 0, y: 0 };
  let dragMoved = 0;
  let lastBeamHit = null;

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

    const target = makeGear({
      id: "target",
      label: "TARGET GEAR",
      x: TARGET_GEAR.x,
      y: TARGET_GEAR.y,
      teeth: 12,
      spokes: 6,
      angularVelocity: 5.2,
      angle: 0,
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

    gears.forEach((gear) => {
      gear.collisionFlash = Math.max(0, gear.collisionFlash - dt * 3.2);
      gear.meshFlash = Math.max(0, gear.meshFlash - dt * 3.2);
      gear.boostFlash = Math.max(0, gear.boostFlash - dt * 2.5);
      gear.collidingIds.clear();
      gear.meshedIds.clear();

      if (!gearsPaused) {
        gear.angle += gear.angularVelocity * dt;
        const speedDiff = gear.baseSpeed - gear.angularVelocity;
        if (Math.abs(gear.angularVelocity) > Math.abs(gear.baseSpeed)) {
          gear.angularVelocity += speedDiff * Math.min(1, dt * 0.45);
        }
      }

      if (gear !== draggedGear) {
        gear.x += gear.vx * dt;
        gear.y += gear.vy * dt;
        const damping = Math.pow(0.06, dt);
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
          if (!gearsPaused) {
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
    rigDragging = false;
    lastFrameTime = 0;
    resetGears();
    gameStatus.textContent = `Puzzle ready. Shutter row ${selectedCell.row + 1}, column ${selectedCell.column + 1} selected. Fast-spinning gears active.`;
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
    context.fillText("Turn the ink. Let the light find its way.", 121, 159);

    const flashing = time < flashUntil;
    const avgRpm = gears.length
      ? Math.round(
        (gears.reduce((sum, g) => sum + Math.abs(g.angularVelocity), 0) / gears.length) * (60 / (Math.PI * 2)),
      )
      : 0;
    const pulse = flashing ? 1 : 0.45 + (Math.sin(time * 0.004) + 1) * 0.2;
    context.globalAlpha = pulse;
    context.fillStyle = gearsPaused ? COLORS.gold : COLORS.cyan;
    context.beginPath();
    context.arc(853, 84, 4, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = COLORS.muted;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.textAlign = "right";
    context.letterSpacing = "2px";
    context.fillText(flashing ? "FLASHING" : gearsPaused ? "GEARS PAUSED" : "STROBE READY", 878, 88);
    context.letterSpacing = "1.5px";
    context.fillStyle = showFullBounds ? COLORS.cyan : COLORS.gold;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText(`${avgRpm} RPM · ${gears.length} GEARS`, 878, 108);
    context.letterSpacing = "0px";
    context.textAlign = "left";
  }

  function drawAimGuide() {
    const hit = castBeamHit();
    context.save();
    context.beginPath();
    context.rect(78, 42, 844, 636);
    context.clip();
    const guide = context.createLinearGradient(hit.muzzle.x, hit.muzzle.y, hit.endpoint.x, hit.endpoint.y);
    guide.addColorStop(0, hit.gear ? "rgba(145, 229, 220, 0.42)" : "rgba(240, 191, 104, 0.3)");
    guide.addColorStop(1, hit.gear ? "rgba(145, 229, 220, 0.14)" : "rgba(240, 191, 104, 0.02)");
    context.strokeStyle = guide;
    context.lineWidth = 2;
    context.setLineDash([5, 9]);
    context.beginPath();
    context.moveTo(hit.muzzle.x, hit.muzzle.y);
    context.lineTo(hit.endpoint.x, hit.endpoint.y);
    context.stroke();

    if (hit.gear) {
      context.setLineDash([]);
      context.strokeStyle = "rgba(145, 229, 220, 0.72)";
      context.fillStyle = "rgba(145, 229, 220, 0.85)";
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(hit.endpoint.x, hit.endpoint.y, 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(hit.endpoint.x, hit.endpoint.y, 9, 0, Math.PI * 2);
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
    context.shadowColor = COLORS.cyan;
    context.shadowBlur = 12;
    context.fillStyle = "#d8f6e8";
    context.beginPath();
    context.arc(70, 0, 8, 0, Math.PI * 2);
    context.fill();
    context.restore();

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

  function drawGearPath(gear, angleOverride = gear.angle) {
    const stepAngle = (Math.PI * 2) / gear.teeth;
    context.beginPath();
    for (let tooth = 0; tooth < gear.teeth; tooth += 1) {
      const base = angleOverride + tooth * stepAngle;
      const pts = [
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
    const isHovered = hoveredGear === gear;
    const isDragged = draggedGear === gear;
    const isColliding = gear.collisionFlash > 0.08;
    const isMeshed = gear.meshedIds.size > 0;
    const speed = Math.abs(gear.angularVelocity);

    context.save();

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
    if (lit) {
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
    context.shadowColor = lit
      ? "rgba(145, 229, 220, 0.72)"
      : isColliding
        ? "rgba(255, 126, 103, 0.58)"
        : isHovered || isDragged
          ? "rgba(240, 191, 104, 0.42)"
          : "rgba(0, 0, 0, 0.35)";
    context.shadowBlur = lit ? 22 : isColliding || isHovered || isDragged ? 16 : 8;
    drawGearPath(gear);
    context.fillStyle = bodyGrad;
    context.fill();
    context.lineWidth = lit || isHovered || isDragged ? 2 : 1.5;
    context.strokeStyle = lit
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

      for (let s = 0; s < gear.spokes; s += 1) {
        const a0 = gear.angle + (s * Math.PI * 2) / gear.spokes + 0.19;
        const a1 = gear.angle + ((s + 1) * Math.PI * 2) / gear.spokes - 0.19;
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

    // High-contrast timing index dot on tooth #0 so speed & direction pop
    const dotRadius = (gear.outerRadius + gear.innerRadius) / 2 - 1;
    const dotX = gear.x + Math.cos(gear.angle) * dotRadius;
    const dotY = gear.y + Math.sin(gear.angle) * dotRadius;
    context.beginPath();
    context.arc(dotX, dotY, 2.7, 0, Math.PI * 2);
    context.fillStyle = lit ? "#ffffff" : gear.angularVelocity >= 0 ? COLORS.cyan : COLORS.gold;
    context.fill();

    // 7) Optional telemetry overlay (full bounds mode) or Target Gear label
    if (gear.role === "target" && !showFullBounds && !isHovered) {
      context.fillStyle = lit ? COLORS.cyan : COLORS.muted;
      context.font = "600 9px 'Segoe UI', sans-serif";
      context.textAlign = "center";
      context.letterSpacing = "1px";
      context.fillText(lit ? "TARGET LIT" : "TARGET", gear.x, gear.y - gear.outerRadius - 8);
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

    // Collision & boost sparks
    sparks.forEach((p) => {
      const fade = p.life / p.maxLife;
      context.save();
      context.globalAlpha = fade;
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      context.fill();
      context.restore();
    });

    // Crisp hover tooltip pill for the hovered gear
    if (hoveredGear && !draggedGear) {
      const g = hoveredGear;
      const rpm = Math.round(Math.abs(g.angularVelocity) * (60 / (Math.PI * 2)));
      const dir = g.angularVelocity >= 0 ? "CW" : "CCW";
      const state = g.collisionFlash > 0.1
        ? "COLLIDING"
        : g.meshedIds.size > 0
          ? `MESH×${g.meshedIds.size}`
          : "FREE";
      const line1 = `${g.label} · ${g.teeth}T`;
      const line2 = `${rpm} RPM ${dir} · ${state}`;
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

  function drawAllGears(time) {
    drawArenaBoundaries();
    gears.forEach((gear) => drawGear(gear, time));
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
    context.textAlign = "left";
    context.fillText("LANTERN", end.x + 50, end.y + 3);
    context.letterSpacing = "0px";
    context.restore();
  }

  function drawStrobeFlash(time) {
    const remaining = flashUntil - time;
    if (remaining <= 0) {
      return;
    }

    const progress = 1 - remaining / FLASH_DURATION;
    const fade = remaining / FLASH_DURATION;
    const hit = lastBeamHit || castBeamHit();
    const { muzzle, endpoint } = hit;
    context.save();
    context.beginPath();
    context.rect(78, 42, 844, 636);
    context.clip();
    context.fillStyle = `rgba(242, 229, 198, ${0.1 * fade})`;
    context.fillRect(78, 42, 844, 636);
    context.lineCap = "round";
    context.shadowColor = COLORS.cyan;
    context.shadowBlur = 26;
    context.strokeStyle = `rgba(145, 229, 220, ${0.23 * fade})`;
    context.lineWidth = 34 * fade;
    context.beginPath();
    context.moveTo(muzzle.x, muzzle.y);
    context.lineTo(endpoint.x, endpoint.y);
    context.stroke();
    const beam = context.createLinearGradient(muzzle.x, muzzle.y, endpoint.x, endpoint.y);
    beam.addColorStop(0, `rgba(247, 255, 237, ${0.98 * fade})`);
    beam.addColorStop(0.5, `rgba(145, 229, 220, ${0.82 * fade})`);
    beam.addColorStop(1, `rgba(145, 229, 220, ${0.35 * fade})`);
    context.shadowBlur = 14;
    context.strokeStyle = beam;
    context.lineWidth = 5 * fade;
    context.beginPath();
    context.moveTo(muzzle.x, muzzle.y);
    context.lineTo(endpoint.x, endpoint.y);
    context.stroke();

    context.strokeStyle = `rgba(145, 229, 220, ${0.75 * fade})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(muzzle.x, muzzle.y, 10 + progress * 80, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(240, 191, 104, ${0.58 * fade})`;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(muzzle.x, muzzle.y, 5 + progress * 52, 0, Math.PI * 2);
    context.stroke();
    if (hit.gear) {
      context.strokeStyle = `rgba(145, 229, 220, ${0.9 * fade})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(endpoint.x, endpoint.y, 6 + progress * 34, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawFooter() {
    context.textAlign = "center";
    context.fillStyle = COLORS.muted;
    context.font = "10px 'Segoe UI', sans-serif";
    context.fillText("ARROWS SELECT  ·  ENTER TURN  ·  A / D AIM  ·  SPACE FLASH  ·  G BOOST  ·  B BOUNDS  ·  P PAUSE", 500, 580);
    context.fillText("CLICK GEAR TO BOOST  ·  DBL-CLICK REVERSE  ·  SCROLL SPEED  ·  DRAG TO COLLIDE & MESH", 500, 596);

    roundedRect(
      114,
      610,
      106,
      38,
      12,
      showFullBounds ? "rgba(145, 229, 220, 0.18)" : "rgba(32, 45, 54, 0.72)",
      showFullBounds ? "rgba(145, 229, 220, 0.65)" : "rgba(216, 200, 164, 0.28)",
    );
    context.fillStyle = showFullBounds ? COLORS.cyan : COLORS.ink;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText(showFullBounds ? "BOUNDS: FULL" : "BOUNDS · B", 167, 634);

    roundedRect(232, 610, 98, 38, 12, "rgba(240, 191, 104, 0.12)", "rgba(240, 191, 104, 0.42)");
    context.fillStyle = COLORS.gold;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText("BOOST · G", 281, 634);

    roundedRect(
      342,
      610,
      72,
      38,
      12,
      gearsPaused ? "rgba(255, 126, 103, 0.16)" : "rgba(32, 45, 54, 0.72)",
      gearsPaused ? "rgba(255, 126, 103, 0.58)" : "rgba(216, 200, 164, 0.28)",
    );
    context.fillStyle = gearsPaused ? COLORS.coral : COLORS.ink;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText(gearsPaused ? "PLAY" : "PAUSE", 378, 634);

    context.fillStyle = "rgba(216, 200, 164, 0.16)";
    roundedRect(424, 618, 152, 36, 18, "rgba(32, 45, 54, 0.7)");
    context.fillStyle = COLORS.ink;
    context.font = "600 11px 'Segoe UI', sans-serif";
    context.fillText(`TURNS  ${String(moves).padStart(2, "0")}`, 500, 641);

    const flashing = performance.now() < flashUntil;
    roundedRect(665, 610, 110, 38, 12, "rgba(145, 229, 220, 0.1)", "rgba(145, 229, 220, 0.38)");
    context.fillStyle = flashing ? COLORS.cyan : "#b4d7cf";
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.fillText(flashing ? "FLASHING" : "FLASH · SPACE", 720, 634);

    roundedRect(790, 610, 94, 38, 12, "rgba(240, 191, 104, 0.1)", "rgba(240, 191, 104, 0.35)");
    context.fillStyle = COLORS.gold;
    context.font = "600 11px 'Segoe UI', sans-serif";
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

    const bounds = canvas.getBoundingClientRect();
    context.clearRect(0, 0, bounds.width, bounds.height);
    context.save();
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);
    drawBackground(time);
    drawFrame();
    drawHeader(time);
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
    const dir = Math.sign(gear.angularVelocity) || 1;
    gear.angularVelocity = clampAngular(gear.angularVelocity + dir * amount);
    gear.boostFlash = 1;
    spawnRipple(gear.x, gear.y, gear.outerRadius * 0.7, gear.accent === "cyan" ? COLORS.cyan : COLORS.gold);
    spawnSparks(gear.x, gear.y, Math.cos(gear.angle), Math.sin(gear.angle), 8, COLORS.cyan);
    const rpm = Math.round(Math.abs(gear.angularVelocity) * (60 / (Math.PI * 2)));
    gameStatus.textContent = `${gear.label} boosted to ${rpm} RPM.`;
  }

  function boostAllGears() {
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
    flashUntil = now + FLASH_DURATION;
    lastBeamHit = castBeamHit();
    if (lastBeamHit.gear) {
      const g = lastBeamHit.gear;
      g.litUntil = now + 1800;
      g.boostFlash = 1;
      g.angularVelocity = clampAngular(g.angularVelocity + (Math.sign(g.angularVelocity) || 1) * 5.5);
      if (g.role === "target") {
        gearLitUntil = now + 1800;
      }
      spawnRipple(lastBeamHit.endpoint.x, lastBeamHit.endpoint.y, 8, COLORS.cyan);
      spawnSparks(
        lastBeamHit.endpoint.x,
        lastBeamHit.endpoint.y,
        -Math.cos(aimAngle),
        -Math.sin(aimAngle),
        12,
        COLORS.cyan,
      );
      gameStatus.textContent = `Flash hit ${g.label}! Stroboscopic freeze effect active.`;
    } else if (Math.abs(aimAngle) <= TARGET_TOLERANCE) {
      gearLitUntil = now + 1400;
      gameStatus.textContent = "Flash fired along target axis.";
    } else {
      gameStatus.textContent = "Stroboscope flash fired. Aim at a gear collision boundary to illuminate it.";
    }
  }

  function rotateSelectedTile() {
    const tile = tiles[selectedCell.row] && tiles[selectedCell.row][selectedCell.column];
    if (!tile || won) {
      return;
    }
    tile.exits = tile.exits.map((direction) => rotate(direction, 1));
    moves += 1;
    won = hasWon();
    gameStatus.textContent = won
      ? `Shutter aligned. Lantern lit in ${moves} turns.`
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
    const boundsButton = point.x >= 114 && point.x <= 220 && point.y >= 610 && point.y <= 648;
    const boostButton = point.x >= 232 && point.x <= 330 && point.y >= 610 && point.y <= 648;
    const pauseButton = point.x >= 342 && point.x <= 414 && point.y >= 610 && point.y <= 648;
    const resetButton = point.x >= 790 && point.x <= 884 && point.y >= 610 && point.y <= 648;
    const flashButton = point.x >= 665 && point.x <= 775 && point.y >= 610 && point.y <= 648;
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
    if (resetButton) {
      resetPuzzle();
      return;
    }
    if (flashButton) {
      triggerFlash();
      return;
    }

    const gear = findGearAt(point, 6);
    if (gear) {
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
    if (gear) {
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
      if (gear) {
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
  window.addEventListener("keydown", (event) => {
    if (!gameActive) {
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
    } else if (event.key === "Enter" || event.key.toLowerCase() === "e") {
      if (!event.repeat) {
        rotateSelectedTile();
      }
      event.preventDefault();
    } else if (event.code === "Space") {
      if (!event.repeat) {
        triggerFlash();
      }
      event.preventDefault();
    } else if (event.key.toLowerCase() === "a" && !event.repeat) {
      adjustAim(-1);
    } else if (event.key.toLowerCase() === "d" && !event.repeat) {
      adjustAim(1);
    } else if (event.key.toLowerCase() === "g" && !event.repeat) {
      boostAllGears();
    } else if (event.key.toLowerCase() === "b" && !event.repeat) {
      toggleBoundsOverlay();
    } else if (event.key.toLowerCase() === "p" && !event.repeat) {
      toggleGearsPaused();
    } else if (event.key.toLowerCase() === "r" && !event.repeat) {
      resetPuzzle();
    }
  });
  window.addEventListener("resize", resizeCanvas);

  canvas.tabIndex = 0;
  resizeCanvas();
  updateLevelSelection();
})();

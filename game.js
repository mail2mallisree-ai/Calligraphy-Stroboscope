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
  const MAX_AIM_ANGLE = (42 * Math.PI) / 180;
  const AIM_STEP = (2 * Math.PI) / 180;
  const TARGET_TOLERANCE = (4 * Math.PI) / 180;
  const COLORS = {
    ink: "#d8c8a4",
    inkLight: "#f2e4c4",
    muted: "#87939a",
    gold: "#f0bf68",
    cyan: "#91e5dc",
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
    gameStatus.textContent = `Puzzle ready. Shutter row ${selectedCell.row + 1}, column ${selectedCell.column + 1} selected.`;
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
    const pulse = flashing ? 1 : 0.45 + (Math.sin(time * 0.004) + 1) * 0.2;
    context.globalAlpha = pulse;
    context.fillStyle = COLORS.cyan;
    context.beginPath();
    context.arc(853, 84, 4, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = COLORS.muted;
    context.font = "600 10px 'Segoe UI', sans-serif";
    context.textAlign = "right";
    context.letterSpacing = "2px";
    context.fillText(flashing ? "FLASHING" : "STROBE READY", 878, 88);
    context.letterSpacing = "0px";
    context.textAlign = "left";
  }

  function drawAimGuide() {
    const muzzle = {
      x: RIG_ORIGIN.x + Math.cos(aimAngle) * 78,
      y: RIG_ORIGIN.y + Math.sin(aimAngle) * 78,
    };
    const endpoint = {
      x: muzzle.x + Math.cos(aimAngle) * 720,
      y: muzzle.y + Math.sin(aimAngle) * 720,
    };

    context.save();
    context.beginPath();
    context.rect(78, 42, 844, 636);
    context.clip();
    const guide = context.createLinearGradient(muzzle.x, muzzle.y, endpoint.x, endpoint.y);
    guide.addColorStop(0, "rgba(240, 191, 104, 0.3)");
    guide.addColorStop(1, "rgba(240, 191, 104, 0.02)");
    context.strokeStyle = guide;
    context.lineWidth = 2;
    context.setLineDash([5, 9]);
    context.beginPath();
    context.moveTo(muzzle.x, muzzle.y);
    context.lineTo(endpoint.x, endpoint.y);
    context.stroke();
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

  function drawTargetGear(time) {
    const lit = time < gearLitUntil;
    const rotation = lit ? time * 0.002 : 0;
    const { x, y } = TARGET_GEAR;

    context.save();
    context.shadowColor = lit ? "rgba(145, 229, 220, 0.85)" : "rgba(240, 191, 104, 0.16)";
    context.shadowBlur = lit ? 24 : 8;
    context.fillStyle = lit ? "#427b75" : "#26343a";
    context.strokeStyle = lit ? COLORS.cyan : "rgba(216, 200, 164, 0.7)";
    context.lineWidth = 2;
    context.beginPath();
    for (let tooth = 0; tooth < 12; tooth += 1) {
      const base = rotation + (tooth * Math.PI * 2) / 12;
      const points = [
        [0, 25],
        [0.2, 25],
        [0.25, 34],
        [0.7, 34],
        [0.75, 25],
        [1, 25],
      ];
      points.forEach(([fraction, radius], index) => {
        const angle = base + (fraction * Math.PI * 2) / 12;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (tooth === 0 && index === 0) {
          context.moveTo(px, py);
        } else {
          context.lineTo(px, py);
        }
      });
    }
    context.closePath();
    context.fill();
    context.stroke();

    context.strokeStyle = lit ? "rgba(220, 255, 242, 0.85)" : "rgba(216, 200, 164, 0.58)";
    context.lineWidth = 2;
    for (let spoke = 0; spoke < 6; spoke += 1) {
      const angle = rotation + (spoke * Math.PI) / 3;
      context.beginPath();
      context.moveTo(x + Math.cos(angle) * 9, y + Math.sin(angle) * 9);
      context.lineTo(x + Math.cos(angle) * 22, y + Math.sin(angle) * 22);
      context.stroke();
    }
    context.beginPath();
    context.arc(x, y, 9, 0, Math.PI * 2);
    context.fillStyle = lit ? "#baf4e5" : "#bba36e";
    context.fill();
    context.stroke();

    context.fillStyle = lit ? COLORS.cyan : COLORS.muted;
    context.font = "600 9px 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.letterSpacing = "1px";
    context.fillText(lit ? "GEAR LIT" : "TARGET GEAR", x, y - 48);
    context.letterSpacing = "0px";
    context.restore();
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
    const muzzle = {
      x: RIG_ORIGIN.x + Math.cos(aimAngle) * 78,
      y: RIG_ORIGIN.y + Math.sin(aimAngle) * 78,
    };
    const endpoint = {
      x: muzzle.x + Math.cos(aimAngle) * 720,
      y: muzzle.y + Math.sin(aimAngle) * 720,
    };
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
    context.restore();
  }

  function drawFooter() {
    context.textAlign = "center";
    context.fillStyle = COLORS.muted;
    context.font = "10px 'Segoe UI', sans-serif";
    context.fillText("ARROWS SELECT  ·  ENTER TURN  ·  A / D AIM  ·  SPACE FLASH  ·  R RESET", 500, 580);
    context.fillText("CLICK A DISC TO TURN  ·  CLICK OR DRAG THE RIG TOWARD THE GEAR", 500, 596);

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
    const bounds = canvas.getBoundingClientRect();
    context.clearRect(0, 0, bounds.width, bounds.height);
    context.save();
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);
    drawBackground(time);
    drawFrame();
    drawHeader(time);
    drawAimGuide();
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let column = 0; column < GRID_SIZE; column += 1) {
        drawTile(row, column);
      }
    }
    drawStroboscopeRig(time);
    drawEndpoints(time);
    drawTargetGear(time);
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
    if (rigDragging && (event.buttons & 1) === 1) {
      setAimFromPoint(lastPointer);
    }
  }

  function announceAim() {
    const degrees = Math.round((aimAngle * 180) / Math.PI);
    const angleLabel = `${degrees > 0 ? "+" : ""}${degrees}°`;
    const aligned = Math.abs(aimAngle) <= TARGET_TOLERANCE;
    gameStatus.textContent = aligned
      ? `Aim ${angleLabel}. Target gear aligned; press Space to flash.`
      : `Aim ${angleLabel}. Adjust toward the target gear.`;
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
    if (Math.abs(aimAngle) <= TARGET_TOLERANCE) {
      gearLitUntil = now + 1400;
      gameStatus.textContent = "Flash aligned. Target gear illuminated.";
    } else {
      gameStatus.textContent = "Stroboscope flash fired. Adjust the aim toward the target gear.";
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
    const resetButton = point.x >= 790 && point.x <= 884 && point.y >= 610 && point.y <= 648;
    const flashButton = point.x >= 665 && point.x <= 775 && point.y >= 610 && point.y <= 648;
    if (resetButton) {
      resetPuzzle();
      return;
    }
    if (flashButton) {
      triggerFlash();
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

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerup", () => {
    rigDragging = false;
  });
  canvas.addEventListener("pointercancel", () => {
    rigDragging = false;
  });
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
    } else if (event.key.toLowerCase() === "r" && !event.repeat) {
      resetPuzzle();
    }
  });
  window.addEventListener("resize", resizeCanvas);

  canvas.tabIndex = 0;
  resizeCanvas();
  updateLevelSelection();
})();

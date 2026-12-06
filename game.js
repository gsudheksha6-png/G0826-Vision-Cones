
"use strict";

// G0826: Vision Cones
// Two-level stealth game with keyboard and mobile touch controls.
// Commit 21: Animated Exit Proximity Pulse.

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  overlay: document.getElementById("overlay"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlayMessage: document.getElementById("overlayMessage"),
  mainButton: document.getElementById("mainButton"),
  restartButton: document.getElementById("restartButton"),
  mobileRestartButton: document.getElementById("mobileRestartButton"),
  levelText: document.getElementById("levelText"),
  timeText: document.getElementById("timeText"),
  scoreText: document.getElementById("scoreText"),
  detectionText: document.getElementById("detectionText"),
  missionText: document.getElementById("missionText"),
  progressFill: document.getElementById("progressFill"),
  progressText: document.getElementById("progressText"),
  tipText: document.getElementById("tipText"),
  statusDot: document.getElementById("statusDot")
};

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const keys = Object.create(null);
const touchButtons = document.querySelectorAll(".touch-btn");
const activePointers = new Map();

const PLAYER = {
  radius: 12,
  speed: 225,
  color: "#53e0c7"
};

const GAME = {
  maxDelta: 0.05,
  detectionGrace: 0.38,
  scorePerLevel: 500,
  timeBonus: 4
};

const LEVELS = {
  1: {
    time: null,
    mission: "Training: avoid the rotating vision cones and reach the exit. There is no time limit.",
    tip: "Training mode has no timer. Study each guard's sweep, then cross behind the cone.",
    spawn: { x: 65, y: 490 },
    exit: { x: 830, y: 65, radius: 25 },
    walls: [
      { x: 170, y: 105, w: 30, h: 245 },
      { x: 330, y: 220, w: 30, h: 270 },
      { x: 500, y: 75, w: 30, h: 245 },
      { x: 665, y: 220, w: 30, h: 270 }
    ],
    guards: [
      { x: 270, y: 130, range: 190, angle: 0.35, sweep: 0.85, speed: 0.72, width: 0.78, phase: 0 },
      { x: 590, y: 420, range: 185, angle: -2.2, sweep: 0.78, speed: 0.62, width: 0.78, phase: 2.1 }
    ],
    blockers: [],
    detectionRate: 1
  },

  2: {
    time: 95,
    mission: "Advanced: avoid the changing vision cones, move around the blockers and reach the exit before time runs out.",
    tip: "Level 2 adds moving cover and a timer. Pause behind safe cover and watch for a clear route.",
    spawn: { x: 65, y: 490 },
    exit: { x: 835, y: 65, radius: 25 },
    walls: [
      { x: 175, y: 90, w: 28, h: 190 },
      { x: 330, y: 275, w: 28, h: 220 },
      { x: 490, y: 75, w: 28, h: 190 },
      { x: 650, y: 275, w: 28, h: 220 }
    ],
    guards: [
      { x: 265, y: 120, range: 205, angle: 0.25, sweep: 1.05, speed: 1.05, width: 0.9, phase: 0.4 },
      { x: 430, y: 440, range: 205, angle: -2.1, sweep: 1.0, speed: 0.92, width: 0.88, phase: 2.4 },
      { x: 735, y: 155, range: 185, angle: 1.8, sweep: 0.9, speed: 1.1, width: 0.85, phase: 4.2 }
    ],
    blockers: [
      { x: 245, y: 350, w: 72, h: 18, axis: "y", center: 350, amplitude: 65, speed: 1.0, phase: 0.2 },
      { x: 555, y: 345, w: 76, h: 18, axis: "x", center: 555, amplitude: 55, speed: 1.2, phase: 1.8 }
    ],
    detectionRate: 1.35
  }
};

let state = "menu";
let levelNumber = 1;
let levelConfig = LEVELS[1];
let player = null;
let guards = [];
let walls = [];
let blockers = [];
let elapsed = 0;
let remainingTime = null;
let score = 0;
let detection = 0;
let lastTimestamp = 0;
let exitReached = false;

// Commit 8: Footstep animation state.
let footstepTimer = 0;
let footstepPhase = 0;
let footsteps = [];

// Commit 19: Player direction trail state.
let playerTrail = [];
let playerTrailTimer = 0;

function createPlayer(position) {
  return {
    x: position.x,
    y: position.y,
    radius: PLAYER.radius,
    facingX: 1,
    facingY: 0,
    moving: false
  };
}

function clearInputs() {
  Object.keys(keys).forEach(key => {
    keys[key] = false;
  });

  activePointers.clear();

  touchButtons.forEach(button => {
    button.classList.remove("pressed");
  });
}

function startLevel(number) {
  if (!LEVELS[number]) return;

  levelNumber = number;
  levelConfig = LEVELS[number];

  player = createPlayer(levelConfig.spawn);
  walls = levelConfig.walls.map(item => ({ ...item }));
  blockers = levelConfig.blockers.map(item => ({ ...item }));

  // Commit 13 and 16: Guard trail and spark states.
  guards = levelConfig.guards.map(item => ({
    ...item,
    trail: [],
    trailTimer: 0,
    sparkTimer: 0,
    sparks: []
  }));

  elapsed = 0;
  remainingTime = levelConfig.time;
  detection = 0;
  exitReached = false;
  lastTimestamp = 0;

  footstepTimer = 0;
  footstepPhase = 0;
  footsteps = [];

  // Commit 19: Reset player direction trail.
  playerTrail = [];
  playerTrailTimer = 0;

  clearInputs();
  state = "playing";

  ui.overlay.classList.add("hidden");
  ui.missionText.textContent = levelConfig.mission;
  ui.tipText.textContent = levelConfig.tip;
  ui.levelText.textContent = `${number} / 2`;
  ui.progressFill.style.width = "0%";
  ui.progressText.textContent = "Reach the exit";

  updateHud();
}

function restartGame() {
  score = 0;
  startLevel(1);
}

function finishLevel() {
  if (state !== "playing") return;

  exitReached = true;
  score += GAME.scorePerLevel;

  if (levelNumber === 2 && remainingTime !== null) {
    score += Math.max(0, Math.floor(remainingTime * GAME.timeBonus));
  }

  clearInputs();

  if (levelNumber === 1) {
    state = "levelComplete";
    ui.overlayTitle.textContent = "TRAINING COMPLETE";
    ui.overlayMessage.textContent =
      "Great work. You understand the guards' vision patterns. Level 2 adds moving blockers and a time limit.";
    ui.mainButton.textContent = "Start level 2";
  } else {
    state = "won";
    ui.overlayTitle.textContent = "MISSION COMPLETE";
    ui.overlayMessage.textContent =
      `You escaped both levels. Final score: ${score}.`;
    ui.mainButton.textContent = "Play again";
  }

  ui.overlay.classList.remove("hidden");
  updateHud();
}

function loseGame(message) {
  if (state !== "playing") return;

  state = "lost";
  clearInputs();

  ui.overlayTitle.textContent = "SPOTTED!";
  ui.overlayMessage.textContent = message;
  ui.mainButton.textContent = "Try again";

  ui.overlay.classList.remove("hidden");
  updateHud();
}

function getKey(event) {
  if (event.code === "Space") return " ";
  return event.key.toLowerCase();
}

const controlledKeys = new Set([
  "arrowup", "arrowdown", "arrowleft", "arrowright",
  "w", "a", "s", "d", "r"
]);

window.addEventListener("keydown", event => {
  const key = getKey(event);

  if (!controlledKeys.has(key)) return;

  event.preventDefault();
  keys[key] = true;

  if (key === "r" && !event.repeat) {
    if (state === "playing") {
      startLevel(levelNumber);
    } else {
      restartGame();
    }
  }
});

window.addEventListener("keyup", event => {
  const key = getKey(event);

  if (controlledKeys.has(key)) {
    keys[key] = false;
  }
});

window.addEventListener("blur", clearInputs);

document.addEventListener("visibilitychange", () => {
  clearInputs();
  lastTimestamp = 0;
});

// Mobile touch controls.
touchButtons.forEach(button => {
  const key = (button.dataset.key || "").toLowerCase();

  if (!key) return;

  button.addEventListener("pointerdown", event => {
    event.preventDefault();

    if (state !== "playing") return;

    activePointers.set(event.pointerId, { key, button });
    keys[key] = true;

    button.classList.add("pressed");

    try {
      button.setPointerCapture(event.pointerId);
    } catch (_) {}
  });

  const release = event => {
    if (!activePointers.has(event.pointerId)) return;

    const entry = activePointers.get(event.pointerId);
    activePointers.delete(event.pointerId);

    const stillHeld = Array.from(activePointers.values())
      .some(item => item.key === entry.key);

    keys[entry.key] = stillHeld;

    if (!stillHeld) {
      entry.button.classList.remove("pressed");
    }
  };

  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);

  button.addEventListener("contextmenu", event => {
    event.preventDefault();
  });
});

function getMovement() {
  let x = 0;
  let y = 0;

  if (keys.w || keys.arrowup) y -= 1;
  if (keys.s || keys.arrowdown) y += 1;
  if (keys.a || keys.arrowleft) x -= 1;
  if (keys.d || keys.arrowright) x += 1;

  const magnitude = Math.hypot(x, y);

  if (magnitude > 0) {
    x /= magnitude;
    y /= magnitude;
  }

  return { x, y };
}

function rectangles() {
  return walls.concat(blockers);
}

function circleRectCollision(x, y, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));

  const dx = x - closestX;
  const dy = y - closestY;

  return dx * dx + dy * dy < radius * radius;
}

function canOccupy(x, y) {
  if (
    x - PLAYER.radius < 0 ||
    x + PLAYER.radius > WIDTH ||
    y - PLAYER.radius < 0 ||
    y + PLAYER.radius > HEIGHT
  ) {
    return false;
  }

  return !rectangles().some(rect =>
    circleRectCollision(x, y, PLAYER.radius, rect)
  );
}

// Commit 8: Create a fading footprint behind the player.
function addFootstep() {
  if (!player) return;

  const side = footstepPhase % 2 === 0 ? -1 : 1;
  const backX = -player.facingX;
  const backY = -player.facingY;

  const sideX = -player.facingY * side;
  const sideY = player.facingX * side;

  const stepDistance = PLAYER.radius + 5;

  footsteps.push({
    x: player.x + backX * stepDistance + sideX * 5,
    y: player.y + backY * stepDistance + sideY * 5,
    angle: Math.atan2(player.facingY, player.facingX),
    life: 0.65,
    maxLife: 0.65,
    side
  });

  footstepPhase++;
}

// Commit 8: Update and fade old footprints.
function updateFootsteps(dt) {
  footsteps.forEach(step => {
    step.life -= dt;
  });

  footsteps = footsteps.filter(step => step.life > 0);

  if (player && player.moving) {
    footstepTimer += dt;

    if (footstepTimer >= 0.17) {
      footstepTimer = 0;
      addFootstep();
    }
  } else {
    footstepTimer = 0;
  }
}

// Commit 19: Update the animated player direction trail.
function updatePlayerTrail(dt) {
  if (!player) return;

  playerTrail.forEach(point => {
    point.life -= dt;
  });

  playerTrail = playerTrail.filter(point => point.life > 0);

  if (player.moving) {
    playerTrailTimer += dt;

    if (playerTrailTimer >= 0.035) {
      playerTrailTimer = 0;

      playerTrail.push({
        x: player.x - player.facingX * 9,
        y: player.y - player.facingY * 9,
        life: 0.38,
        maxLife: 0.38,
        size: 3 + Math.random() * 2
      });
    }
  } else {
    playerTrailTimer = 0;
  }

  if (playerTrail.length > 24) {
    playerTrail.shift();
  }
}

function movePlayer(dt) {
  const movement = getMovement();

  player.moving = false;

  if (!movement.x && !movement.y) return;

  player.facingX = movement.x;
  player.facingY = movement.y;

  const distance = PLAYER.speed * dt;

  const nextX = player.x + movement.x * distance;
  const nextY = player.y + movement.y * distance;

  let moved = false;

  if (canOccupy(nextX, player.y)) {
    if (Math.abs(nextX - player.x) > 0.001) {
      player.x = nextX;
      moved = true;
    }
  }

  if (canOccupy(player.x, nextY)) {
    if (Math.abs(nextY - player.y) > 0.001) {
      player.y = nextY;
      moved = true;
    }
  }

  player.moving = moved;
}

function updateBlockers() {
  blockers.forEach((blocker, index) => {
    const config = levelConfig.blockers[index];

    const offset = Math.sin(
      elapsed * config.speed + config.phase
    ) * config.amplitude;

    if (config.axis === "x") {
      blocker.x = config.center + offset;
    } else {
      blocker.y = config.center + offset;
    }
  });
}

function guardAngle(guard) {
  return guard.angle +
    Math.sin(elapsed * guard.speed + guard.phase) * guard.sweep;
}

function guardTurnDirection(guard) {
  const patrolProgress = elapsed * guard.speed + guard.phase;
  const angularVelocity =
    Math.cos(patrolProgress) * guard.speed * guard.sweep;

  if (Math.abs(angularVelocity) < 0.015) return 0;

  return angularVelocity > 0 ? 1 : -1;
}

function drawPatrolIndicator(guard, angle) {
  const direction = guardTurnDirection(guard);

  if (direction === 0) return;

  const radius = 23;
  const arcSize = 0.42;

  const startAngle = angle - direction * arcSize;
  const endAngle = angle + direction * arcSize;

  ctx.save();

  ctx.strokeStyle = "#ffe0a6";
  ctx.fillStyle = "#ffe0a6";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.arc(
    guard.x,
    guard.y,
    radius,
    startAngle,
    endAngle,
    direction < 0
  );
  ctx.stroke();

  const arrowX = guard.x + Math.cos(endAngle) * radius;
  const arrowY = guard.y + Math.sin(endAngle) * radius;
  const tangentAngle = endAngle + direction * Math.PI / 2;
  const arrowLength = 7;

  ctx.beginPath();
  ctx.moveTo(arrowX, arrowY);

  ctx.lineTo(
    arrowX - Math.cos(tangentAngle - 0.55) * arrowLength,
    arrowY - Math.sin(tangentAngle - 0.55) * arrowLength
  );

  ctx.lineTo(
    arrowX - Math.cos(tangentAngle + 0.55) * arrowLength,
    arrowY - Math.sin(tangentAngle + 0.55) * arrowLength
  );

  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function pointInsideVisionCone(point, guard) {
  if (!point) return false;

  const dx = point.x - guard.x;
  const dy = point.y - guard.y;
  const distance = Math.hypot(dx, dy);

  if (distance > guard.range || distance < 1) return false;

  const angleToPlayer = Math.atan2(dy, dx);
  const currentAngle = guardAngle(guard);

  const difference = Math.atan2(
    Math.sin(angleToPlayer - currentAngle),
    Math.cos(angleToPlayer - currentAngle)
  );

  if (Math.abs(difference) > guard.width / 2) return false;

  const steps = Math.max(2, Math.ceil(distance / 12));

  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    const sampleX = guard.x + dx * t;
    const sampleY = guard.y + dy * t;

    if (rectangles().some(rect => (
      sampleX >= rect.x &&
      sampleX <= rect.x + rect.w &&
      sampleY >= rect.y &&
      sampleY <= rect.y + rect.h
    ))) {
      return false;
    }
  }

  return true;
}

function updateDetection(dt) {
  const spotted = guards.some(guard =>
    pointInsideVisionCone(player, guard)
  );

  if (spotted) {
    detection = Math.min(
      1,
      detection + dt * levelConfig.detectionRate / GAME.detectionGrace
    );
  } else {
    detection = Math.max(0, detection - dt * 1.7);
  }

  if (detection >= 1) {
    loseGame(
      "A guard spotted you. Watch the moving vision cones and use cover to stay hidden."
    );
  }
}

function update(dt) {
  if (state !== "playing" || document.hidden) return;

  elapsed += dt;

  if (remainingTime !== null) {
    remainingTime = Math.max(0, remainingTime - dt);
  }

  updateBlockers();
  movePlayer(dt);
  updateFootsteps(dt);

  // Commit 19: Update player direction trail.
  updatePlayerTrail(dt);

  // Commit 13: Update guard patrol trails.
  updateGuardTrails(dt);

  // Commit 16: Update animated guard status sparks.
  updateGuardStatusSparks(dt);

  updateDetection(dt);

  const dx = player.x - levelConfig.exit.x;
  const dy = player.y - levelConfig.exit.y;

  if (Math.hypot(dx, dy) < levelConfig.exit.radius + PLAYER.radius) {
    finishLevel();
  } else if (remainingTime !== null && remainingTime <= 0) {
    loseGame("Time ran out. Find a safe route and reach the exit faster.");
  }

  updateHud();
}

// Commit 13: Store recent guard facing positions.
function updateGuardTrails(dt) {
  guards.forEach(guard => {
    guard.trailTimer += dt;

    if (guard.trailTimer >= 0.045) {
      guard.trailTimer = 0;

      const angle = guardAngle(guard);
      const trailLength = 31;

      guard.trail.push({
        x: guard.x + Math.cos(angle) * trailLength,
        y: guard.y + Math.sin(angle) * trailLength,
        life: 0.55,
        maxLife: 0.55
      });
    }

    guard.trail.forEach(point => {
      point.life -= dt;
    });

    guard.trail = guard.trail.filter(point => point.life > 0);

    if (guard.trail.length > 18) {
      guard.trail.shift();
    }
  });
}

// Commit 13: Draw the fading patrol trail.
function drawGuardTrails(guard) {
  if (!guard.trail || guard.trail.length < 2) return;

  const isAlerted = pointInsideVisionCone(player, guard);

  const trailColor = isAlerted
    ? "255, 107, 117"
    : "245, 190, 105";

  ctx.save();

  for (let i = 1; i < guard.trail.length; i++) {
    const previous = guard.trail[i - 1];
    const current = guard.trail[i];

    const alpha = Math.min(
      previous.life / previous.maxLife,
      current.life / current.maxLife
    );

    ctx.globalAlpha = alpha * (isAlerted ? 0.65 : 0.45);
    ctx.strokeStyle = `rgba(${trailColor}, 1)`;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(current.x, current.y);
    ctx.stroke();
  }

  guard.trail.forEach(point => {
    const alpha = point.life / point.maxLife;

    ctx.globalAlpha = alpha * 0.7;
    ctx.fillStyle = isAlerted ? "#ff8992" : "#ffe0a6";

    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.5 + alpha * 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

// Commit 16: Update animated guard status sparks.
function updateGuardStatusSparks(dt) {
  guards.forEach(guard => {
    guard.sparks = guard.sparks || [];
    guard.sparkTimer = (guard.sparkTimer || 0) + dt;

    const isAlerted = pointInsideVisionCone(player, guard);

    if (guard.sparkTimer >= 0.14) {
      guard.sparkTimer = 0;

      for (let i = 0; i < 2; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 18 + Math.random() * 28;

        guard.sparks.push({
          x: guard.x + Math.cos(angle) * 13,
          y: guard.y + Math.sin(angle) * 13,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.45,
          maxLife: 0.45,
          alerted: isAlerted
        });
      }
    }

    guard.sparks.forEach(spark => {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.life -= dt;
    });

    guard.sparks = guard.sparks.filter(spark => spark.life > 0);

    if (guard.sparks.length > 24) {
      guard.sparks.splice(0, guard.sparks.length - 24);
    }
  });
}

// Commit 16: Draw glowing status sparks around guards.
function drawGuardStatusSparks(guard) {
  if (!guard.sparks || guard.sparks.length === 0) return;

  ctx.save();

  guard.sparks.forEach(spark => {
    const alpha = Math.max(0, spark.life / spark.maxLife);
    const color = spark.alerted ? "#ff6875" : "#ffd58a";

    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowBlur = 9;
    ctx.shadowColor = color;

    ctx.beginPath();
    ctx.arc(
      spark.x,
      spark.y,
      1.5 + alpha * 1.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  });

  ctx.restore();
}

function updateHud() {
  ui.levelText.textContent = `${levelNumber} / 2`;

  ui.timeText.textContent = remainingTime === null
    ? "∞"
    : `${Math.ceil(remainingTime)}s`;

  ui.scoreText.textContent = String(score);

  const spotted = detection > 0.02;

  ui.detectionText.textContent = detection >= 0.7
    ? "Danger"
    : spotted
      ? "Nearby"
      : "Clear";

  ui.detectionText.style.color = detection >= 0.7
    ? "#ff6b75"
    : spotted
      ? "#f3c66b"
      : "#53e0c7";

  ui.statusDot.classList.toggle("alert", detection >= 0.7);

  const percent = Math.round(detection * 100);
  ui.progressFill.style.width = `${percent}%`;

  ui.progressFill.style.background = detection >= 0.7
    ? "linear-gradient(90deg, #e85b69, #ff9b79)"
    : "linear-gradient(90deg, #39bfae, #8af0c7)";

  ui.progressText.textContent = detection > 0
    ? `Detection risk: ${percent}%`
    : "Reach the exit";
}

function drawFloor() {
  ctx.fillStyle = "#101d29";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = "rgba(115, 157, 178, 0.09)";
  ctx.lineWidth = 1;

  for (let x = 20; x < WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }

  for (let y = 20; y < HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(83, 224, 199, .15)";
  ctx.setLineDash([5, 10]);
  ctx.strokeRect(12, 12, WIDTH - 24, HEIGHT - 24);
  ctx.setLineDash([]);
}

function drawWalls() {
  walls.forEach(wall => {
    ctx.fillStyle = "#536a7c";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.fillStyle = "rgba(255,255,255,.09)";
    ctx.fillRect(wall.x + 4, wall.y + 4, wall.w - 8, wall.h - 8);

    ctx.strokeStyle = "#7890a1";
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  });

  blockers.forEach(blocker => {
    ctx.fillStyle = "#8b9eaa";
    ctx.fillRect(blocker.x, blocker.y, blocker.w, blocker.h);

    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(
      blocker.x + 3,
      blocker.y + 3,
      blocker.w - 6,
      blocker.h - 6
    );

    ctx.strokeStyle = "#c0d0d8";
    ctx.strokeRect(blocker.x, blocker.y, blocker.w, blocker.h);
  });
}

function drawRangeIndicator(guard, angle, pulse, isAlerted) {
  const range = guard.range * (1 + pulse * 0.025);
  const startAngle = angle - guard.width / 2;
  const endAngle = angle + guard.width / 2;

  const indicatorColor = isAlerted ? "#ff7882" : "#f5c36f";

  ctx.save();

  ctx.beginPath();
  ctx.arc(guard.x, guard.y, range, startAngle, endAngle);

  ctx.strokeStyle = indicatorColor;
  ctx.globalAlpha = isAlerted ? 0.85 : 0.55;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.stroke();

  ctx.setLineDash([]);

  const markerProgress = (elapsed * 0.7 + guard.phase) % 1;
  const markerAngle =
    startAngle + (endAngle - startAngle) * markerProgress;

  const markerX = guard.x + Math.cos(markerAngle) * range;
  const markerY = guard.y + Math.sin(markerAngle) * range;

  ctx.globalAlpha = 1;
  ctx.fillStyle = indicatorColor;
  ctx.shadowBlur = 12;
  ctx.shadowColor = indicatorColor;

  ctx.beginPath();
  ctx.arc(markerX, markerY, 4 + pulse * 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawVision(guard) {
  const angle = guardAngle(guard);
  const isAlerted = pointInsideVisionCone(player, guard);
  const pulse = (Math.sin(elapsed * 4 + guard.phase) + 1) / 2;
  const visualRange = guard.range * (1 + pulse * 0.025);

  const fillOpacity = isAlerted
    ? 0.20 + pulse * 0.09
    : 0.14 + pulse * 0.07;

  const strokeOpacity = isAlerted
    ? 0.48 + pulse * 0.22
    : 0.25 + pulse * 0.15;

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(guard.x, guard.y);
  ctx.arc(
    guard.x,
    guard.y,
    visualRange,
    angle - guard.width / 2,
    angle + guard.width / 2
  );
  ctx.closePath();

  ctx.fillStyle = isAlerted
    ? `rgba(255, 91, 101, ${fillOpacity})`
    : `rgba(245, 177, 83, ${fillOpacity})`;

  ctx.fill();

  ctx.strokeStyle = isAlerted
    ? `rgba(255, 120, 130, ${strokeOpacity})`
    : `rgba(245, 190, 105, ${strokeOpacity})`;

  ctx.lineWidth = isAlerted ? 1.8 + pulse * 0.7 : 1.3 + pulse * 0.5;
  ctx.stroke();

  drawRangeIndicator(guard, angle, pulse, isAlerted);

  ctx.restore();
}

// Commit 15: Animated pulsing energy aura around each guard.
function drawGuardAura(guard, isAlerted) {
  const pulse = (Math.sin(elapsed * 3.5 + guard.phase) + 1) / 2;
  const color = isAlerted ? "255, 91, 101" : "245, 190, 105";
  const radius = 23 + pulse * 6;

  ctx.save();

  const gradient = ctx.createRadialGradient(
    guard.x, guard.y, 5,
    guard.x, guard.y, radius + 12
  );

  gradient.addColorStop(
    0,
    `rgba(${color}, ${isAlerted ? 0.25 : 0.18})`
  );

  gradient.addColorStop(
    0.65,
    `rgba(${color}, ${isAlerted ? 0.12 : 0.08})`
  );

  gradient.addColorStop(1, `rgba(${color}, 0)`);

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(guard.x, guard.y, radius + 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(${color}, ${0.35 + pulse * 0.4})`;
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.arc(guard.x, guard.y, radius, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 3; i++) {
    const angle = elapsed * 1.5 + guard.phase + i * (Math.PI * 2 / 3);
    const particleX = guard.x + Math.cos(angle) * radius;
    const particleY = guard.y + Math.sin(angle) * radius;

    ctx.fillStyle = isAlerted ? "#ff9ba2" : "#ffe0a6";
    ctx.shadowBlur = 8;
    ctx.shadowColor = ctx.fillStyle;

    ctx.beginPath();
    ctx.arc(particleX, particleY, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Commit 11: Animated detection pulse rings around guards.
function drawGuardDetectionPulse(guard, isAlerted) {
  const pulseSpeed = 1.4;
  const ringCount = 2;
  const baseRadius = 19;

  const pulseColor = isAlerted ? "#ff6b75" : "#f5c36f";

  ctx.save();

  ctx.strokeStyle = pulseColor;
  ctx.lineWidth = isAlerted ? 2 : 1.5;
  ctx.shadowBlur = isAlerted ? 12 : 7;
  ctx.shadowColor = pulseColor;

  for (let i = 0; i < ringCount; i++) {
    const progress = (
      elapsed * pulseSpeed + i * 0.5 + guard.phase * 0.1
    ) % 1;

    const radius = baseRadius + progress * 17;
    const alpha = (1 - progress) * (isAlerted ? 0.65 : 0.38);

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(guard.x, guard.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// Commit 12: Animated spotlight glow in front of each guard.
function drawGuardSpotlight(guard, isAlerted, angle) {
  const pulse = (Math.sin(elapsed * 5 + guard.phase) + 1) / 2;
  const spotlightDistance = 19;
  const spotlightRadius = 34 + pulse * 5;

  const lightX = guard.x + Math.cos(angle) * spotlightDistance;
  const lightY = guard.y + Math.sin(angle) * spotlightDistance;

  const lightColor = isAlerted ? "255, 91, 101" : "245, 190, 105";

  const gradient = ctx.createRadialGradient(
    lightX, lightY, 2,
    lightX, lightY, spotlightRadius
  );

  gradient.addColorStop(
    0,
    `rgba(${lightColor}, ${isAlerted ? 0.34 : 0.22})`
  );

  gradient.addColorStop(
    0.45,
    `rgba(${lightColor}, ${isAlerted ? 0.14 : 0.09})`
  );

  gradient.addColorStop(1, `rgba(${lightColor}, 0)`);

  ctx.save();

  ctx.globalAlpha = 0.75 + pulse * 0.2;
  ctx.fillStyle = gradient;

  ctx.beginPath();
  ctx.arc(lightX, lightY, spotlightRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = isAlerted ? 0.85 : 0.55;
  ctx.fillStyle = isAlerted ? "#ff9ba2" : "#ffe0a6";
  ctx.shadowBlur = 10 + pulse * 5;
  ctx.shadowColor = isAlerted ? "#ff6b75" : "#f5c36f";

  ctx.beginPath();
  ctx.arc(lightX, lightY, 2 + pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// Commit 14: Animated glowing guard eyes.
function drawGuardEyes(guard, isAlerted, angle) {
  const pulse = (Math.sin(elapsed * 6 + guard.phase) + 1) / 2;

  const eyeColor = isAlerted ? "#fff0f0" : "#fff0c2";
  const glowColor = isAlerted ? "#ff5363" : "#ffd27d";

  const forwardX = Math.cos(angle);
  const forwardY = Math.sin(angle);
  const sideX = -forwardY;
  const sideY = forwardX;

  const eyeForward = 7;
  const eyeSpacing = 3.5;

  ctx.save();

  ctx.fillStyle = eyeColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 8 + pulse * 8;
  ctx.globalAlpha = 0.8 + pulse * 0.2;

  for (const side of [-1, 1]) {
    const eyeX =
      guard.x + forwardX * eyeForward + sideX * eyeSpacing * side;

    const eyeY =
      guard.y + forwardY * eyeForward + sideY * eyeSpacing * side;

    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 2.1 + pulse * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Commit 17: Animated Guard Alert Badge Glow.
function drawGuardAlertBadge(guard) {
  const pulse = (Math.sin(elapsed * 8 + guard.phase) + 1) / 2;
  const badgeWidth = 58 + pulse * 4;
  const badgeHeight = 20;
  const badgeX = guard.x - badgeWidth / 2;
  const badgeY = guard.y - 49 - pulse * 2;

  ctx.save();

  ctx.globalAlpha = 0.35 + pulse * 0.3;
  ctx.fillStyle = "#ff5363";
  ctx.shadowBlur = 12 + pulse * 12;
  ctx.shadowColor = "#ff5363";

  ctx.beginPath();
  ctx.roundRect(
    badgeX - 2,
    badgeY - 2,
    badgeWidth + 4,
    badgeHeight + 4,
    8
  );
  ctx.fill();

  ctx.globalAlpha = 0.85 + pulse * 0.15;
  ctx.fillStyle = "#641f2b";
  ctx.strokeStyle = "#ff8992";
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.roundRect(
    badgeX,
    badgeY,
    badgeWidth,
    badgeHeight,
    7
  );
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff1f2";
  ctx.font = "bold 10px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("! ALERT", guard.x, badgeY + badgeHeight / 2);

  ctx.restore();
}

function drawGuard(guard) {
  const isAlerted = pointInsideVisionCone(player, guard);
  const alertPulse = 1 + Math.sin(elapsed * 10) * 0.12;
  const angle = guardAngle(guard);

  const guardColor = isAlerted ? "#ff5b65" : "#f0a45c";

  ctx.save();

  drawGuardAura(guard, isAlerted);
  drawGuardStatusSparks(guard);
  drawGuardDetectionPulse(guard, isAlerted);
  drawGuardSpotlight(guard, isAlerted, angle);

  ctx.shadowBlur = isAlerted ? 24 * alertPulse : 14;
  ctx.shadowColor = guardColor;
  ctx.fillStyle = guardColor;

  ctx.beginPath();
  ctx.arc(
    guard.x,
    guard.y,
    isAlerted ? 13 * alertPulse : 13,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.shadowBlur = 0;

  ctx.strokeStyle = isAlerted ? "#ffe1e1" : "#fff0d5";
  ctx.lineWidth = isAlerted ? 3 : 2;
  ctx.stroke();

  ctx.strokeStyle = isAlerted ? "#5c1720" : "#49301f";
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(guard.x, guard.y);
  ctx.lineTo(
    guard.x + Math.cos(angle) * 17,
    guard.y + Math.sin(angle) * 17
  );
  ctx.stroke();

  drawGuardEyes(guard, isAlerted, angle);
  drawPatrolIndicator(guard, angle);

  if (isAlerted) {
    drawGuardAlertBadge(guard);
  }

  ctx.restore();
}

// Commit 8: Draw fading animated footprints.
function drawFootsteps() {
  ctx.save();

  footsteps.forEach(step => {
    const alpha = Math.max(0, step.life / step.maxLife);

    ctx.save();
    ctx.translate(step.x, step.y);
    ctx.rotate(step.angle);

    ctx.globalAlpha = alpha * 0.48;
    ctx.fillStyle = "#9de8dc";

    ctx.beginPath();
    ctx.ellipse(0, 0, 3, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(2, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });

  ctx.restore();
}

// Commit 9: Animated exit beacon.
function drawExit() {
  const exit = levelConfig.exit;
  const pulse = (Math.sin(elapsed * 3) + 1) / 2;
  const scale = 1 + pulse * 0.08;
  const rotation = elapsed * 1.4;
  const beaconRadius = exit.radius + 12;

  ctx.save();
  ctx.translate(exit.x, exit.y);

  ctx.beginPath();
  ctx.arc(0, 0, beaconRadius + pulse * 9, 0, Math.PI * 2);
  ctx.strokeStyle = "#8bf0a8";
  ctx.globalAlpha = 0.18 + pulse * 0.25;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.shadowBlur = 22 + pulse * 10;
  ctx.shadowColor = "#8bf0a8";
  ctx.fillStyle = "rgba(139, 240, 168, .18)";

  ctx.beginPath();
  ctx.arc(0, 0, exit.radius + 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#9cf0a9";
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.arc(0, 0, exit.radius * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.rotate(rotation);

  ctx.beginPath();
  ctx.arc(0, 0, beaconRadius, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(156, 240, 169, 0.8)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  const lightX = Math.cos(rotation) * beaconRadius;
  const lightY = Math.sin(rotation) * beaconRadius;

  ctx.shadowBlur = 14;
  ctx.shadowColor = "#baffc5";
  ctx.fillStyle = "#caffd2";

  ctx.beginPath();
  ctx.arc(lightX, lightY, 4 + pulse * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.fillStyle = "#9cf0a9";
  ctx.font = "bold 11px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", 0, 0);

  ctx.restore();
}

// Commit 10: Animated player shield.
function drawPlayerShield() {
  if (!player) return;

  const fade = Math.max(0, 1 - detection / 0.18);
  if (fade <= 0) return;

  const pulse = (Math.sin(elapsed * 4) + 1) / 2;
  const rotation = elapsed * 0.9;
  const radius = PLAYER.radius + 10 + pulse * 3;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(rotation);

  ctx.globalAlpha = fade * (0.45 + pulse * 0.25);
  ctx.strokeStyle = "#53e0c7";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  for (let i = 0; i < 3; i++) {
    const startAngle = (Math.PI * 2 / 3) * i;

    ctx.beginPath();
    ctx.arc(0, 0, radius, startAngle, startAngle + 0.85);
    ctx.stroke();
  }

  ctx.fillStyle = "#a5fff0";
  ctx.shadowBlur = 10;
  ctx.shadowColor = "#53e0c7";

  for (let i = 0; i < 3; i++) {
    const angle = (Math.PI * 2 / 3) * i;

    ctx.beginPath();
    ctx.arc(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      2.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

// Commit 18: Animated Player Movement Aura.
function drawPlayerMovementAura() {
  if (!player || !player.moving) return;

  const pulse = (Math.sin(elapsed * 9) + 1) / 2;
  const radius = PLAYER.radius + 9 + pulse * 5;
  const rotation = elapsed * 2.5;

  ctx.save();
  ctx.translate(player.x, player.y);

  const gradient = ctx.createRadialGradient(
    0, 0, PLAYER.radius,
    0, 0, radius + 13
  );

  gradient.addColorStop(0, "rgba(83, 224, 199, 0.22)");
  gradient.addColorStop(0.65, "rgba(83, 224, 199, 0.10)");
  gradient.addColorStop(1, "rgba(83, 224, 199, 0)");

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rotation);
  ctx.strokeStyle = `rgba(83, 224, 199, ${0.4 + pulse * 0.4})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 7]);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);

  for (let i = 0; i < 3; i++) {
    const angle = (Math.PI * 2 / 3) * i;
    const particleX = Math.cos(angle) * radius;
    const particleY = Math.sin(angle) * radius;

    ctx.fillStyle = "#a5fff0";
    ctx.shadowBlur = 12;
    ctx.shadowColor = "#53e0c7";

    ctx.beginPath();
    ctx.arc(particleX, particleY, 2 + pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Commit 19: Draw the fading cyan player direction trail.
function drawPlayerTrail() {
  if (!playerTrail.length) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 1; i < playerTrail.length; i++) {
    const previous = playerTrail[i - 1];
    const current = playerTrail[i];

    const alpha = Math.min(
      previous.life / previous.maxLife,
      current.life / current.maxLife
    );

    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = "#53e0c7";
    ctx.lineWidth = 2 + alpha * 2;
    ctx.shadowBlur = 9;
    ctx.shadowColor = "#53e0c7";

    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(current.x, current.y);
    ctx.stroke();
  }

  playerTrail.forEach(point => {
    const alpha = Math.max(0, point.life / point.maxLife);

    ctx.globalAlpha = alpha * 0.8;
    ctx.fillStyle = "#a5fff0";
    ctx.shadowBlur = 12;
    ctx.shadowColor = "#53e0c7";

    ctx.beginPath();
    ctx.arc(
      point.x,
      point.y,
      point.size * alpha,
      0,
      Math.PI * 2
    );
    ctx.fill();
  });

  ctx.restore();
}

// Commit 21: Animated Exit Proximity Pulse.
function drawExitCompass() {
  if (!player || !levelConfig.exit) return;

  const compassX = WIDTH - 43;
  const compassY = HEIGHT - 43;

  const dx = levelConfig.exit.x - player.x;
  const dy = levelConfig.exit.y - player.y;
  const distance = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  const proximity = Math.max(0, 1 - distance / 350);
  const pulse = (Math.sin(elapsed * (4 + proximity * 5)) + 1) / 2;

  const compassRadius = 25 + proximity * 2;
  const glowStrength = 10 + pulse * 8 + proximity * 18;

  ctx.save();

  // Compass background and proximity glow.
  ctx.fillStyle = "rgba(12, 29, 40, 0.9)";
  ctx.strokeStyle = `rgba(83, 224, 199, ${0.55 + proximity * 0.4})`;
  ctx.lineWidth = 2 + proximity;

  ctx.shadowBlur = glowStrength;
  ctx.shadowColor = "#53e0c7";

  ctx.beginPath();
  ctx.arc(compassX, compassY, compassRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;

  // Extra proximity ring.
  if (proximity > 0.35) {
    const ringPulse = (Math.sin(elapsed * 7) + 1) / 2;

    ctx.beginPath();
    ctx.arc(
      compassX,
      compassY,
      compassRadius + 5 + ringPulse * 5,
      0,
      Math.PI * 2
    );

    ctx.strokeStyle = `rgba(83, 224, 199, ${0.2 + proximity * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Direction arrow.
  ctx.save();
  ctx.translate(compassX, compassY);
  ctx.rotate(angle);

  ctx.shadowBlur = glowStrength;
  ctx.shadowColor = "#53e0c7";
  ctx.fillStyle = `rgba(83, 224, 199, ${0.65 + pulse * 0.25 + proximity * 0.1})`;

  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // EXIT label.
  ctx.save();
  ctx.fillStyle = "#a5fff0";
  ctx.font = "bold 8px Arial";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", compassX, compassY + 36);
  ctx.restore();

  ctx.restore();
}

function drawPlayer() {
  if (!player) return;

  // Commit 18: Draw movement aura.
  drawPlayerMovementAura();

  drawPlayerShield();

  ctx.save();

  if (detection > 0.02) {
    const pulse = 1 + Math.sin(elapsed * 9) * 0.08;
    const ringRadius = (PLAYER.radius + 8 + detection * 7) * pulse;

    const warningColor = detection >= 0.7
      ? "#ff6b75"
      : "#f3c66b";

    ctx.beginPath();
    ctx.arc(player.x, player.y, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = warningColor;
    ctx.globalAlpha = 0.45 + detection * 0.5;
    ctx.lineWidth = 2 + detection * 2;
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  ctx.shadowBlur = 18;
  ctx.shadowColor = PLAYER.color;
  ctx.fillStyle = PLAYER.color;

  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;

  const eyeX = player.x + player.facingX * 5;
  const eyeY = player.y + player.facingY * 5;

  ctx.fillStyle = "#12343a";
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(226, 255, 248, 0.85)";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(
    player.x + player.facingX * 8,
    player.y + player.facingY * 8
  );
  ctx.lineTo(
    player.x + player.facingX * 15,
    player.y + player.facingY * 15
  );
  ctx.stroke();

  ctx.restore();
}

function render() {
  drawFloor();
  drawExit();

  guards.forEach(drawVision);

  // Commit 13: Patrol trails behind guards.
  guards.forEach(drawGuardTrails);

  drawWalls();
  drawFootsteps();

  // Commit 19: Draw player direction trail.
  drawPlayerTrail();

  guards.forEach(drawGuard);
  drawPlayer();

  // Commit 21: Draw exit proximity compass.
  drawExitCompass();

  ctx.fillStyle = "rgba(225, 239, 246, .58)";
  ctx.font = "bold 12px Arial";
  ctx.textAlign = "left";

  ctx.fillText(`G0826 · LEVEL ${levelNumber}`, 22, 30);
}

function gameLoop(timestamp) {
  if (document.hidden) {
    lastTimestamp = 0;
    requestAnimationFrame(gameLoop);
    return;
  }

  const rawDelta = lastTimestamp
    ? (timestamp - lastTimestamp) / 1000
    : 0;

  const dt = Math.min(Math.max(rawDelta, 0), GAME.maxDelta);

  lastTimestamp = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

ui.mainButton.addEventListener("click", () => {
  if (state === "menu") {
    startLevel(1);
  } else if (state === "levelComplete") {
    startLevel(2);
  } else {
    restartGame();
  }
});

ui.restartButton.addEventListener("click", () => {
  if (state === "playing") {
    startLevel(levelNumber);
  } else {
    restartGame();
  }
});

ui.mobileRestartButton.addEventListener("click", () => {
  if (state === "playing") {
    startLevel(levelNumber);
  } else {
    restartGame();
  }
});

// Initial screen.
drawFloor();

ctx.fillStyle = "#53e0c7";
ctx.font = "bold 25px Arial";
ctx.textAlign = "center";

ctx.fillText(
  "G0826: VISION CONES",
  WIDTH / 2,
  HEIGHT / 2
);

requestAnimationFrame(gameLoop);

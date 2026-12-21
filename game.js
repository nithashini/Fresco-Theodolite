(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = 1200;
  const HEIGHT = 720;

  // UI Elements
  const startMenu = document.getElementById("startMenu");
  const levelOverlay = document.getElementById("levelOverlay");
  const hud = document.getElementById("hud");
  const playBtn = document.getElementById("playBtn");
  const restartBtn = document.getElementById("restartBtn");
  const menuBtn = document.getElementById("menuBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayBtn = document.getElementById("replayBtn");
  const levelLabel = document.getElementById("levelLabel");
  const shardsLabel = document.getElementById("shardsLabel");
  const bridgesLabel = document.getElementById("bridgesLabel");
  const networkLabel = document.getElementById("networkLabel");
  const livesLabel = document.getElementById("livesLabel");
  const timerLabel = document.getElementById("timerLabel");
  const overlayEyebrow = document.getElementById("overlayEyebrow");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const tutorialPopup = document.getElementById("tutorialPopup");
  const tutorialBadge = document.getElementById("tutorialBadge");
  const tutorialText = document.getElementById("tutorialText");

  // Physics Constants
  const GRAVITY = 1850;
  const MAX_FALL_SPEED = 980;
  const MOVE_ACCEL = 2600;
  const AIR_ACCEL = 1900;
  const FRICTION = 2200;
  const MAX_SPEED = 310;
  const JUMP_VELOCITY = -670;
  const COYOTE_TIME = 0.1;
  const JUMP_BUFFER = 0.1;

  // Game State
  let gameState = "MENU"; // MENU, PLAYING, LEVEL_COMPLETE
  let currentLevelIndex = 0;
  let lastTime = 0;
  let elapsedTime = 0;

  // Input State
  const keys = {
    left: false,
    right: false,
    jump: false,
    jumpPressed: false,
    aim: false,
  };

  const mouse = {
    x: WIDTH / 2,
    y: HEIGHT / 2,
    rightDown: false,
  };

  let tutorialStep = 0; // 0: move, 1: jump, 2: aim, 3: exit, 4: done
  let theodoliteActive = false;
  let alignedNode = null;
  let bridgeSuccessTimer = 0;
  let bridgeFailedTimer = 0;
  let bridgeFailedText = "ALIGN LASER THROUGH BOTH NODES";
  let levelTimer = 0;
  let lives = 3;
  let unlockedLevel = 0;

  // Lightweight Web Audio API sound effects
  let audioCtx = null;
  function playTone(freq, duration = 0.18, type = "sine", volume = 0.12) {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  // Particles
  let particles = [];
  let ambientMotes = [];

  let musicStarted = false;
  function startMusic() {
    if (musicStarted) return;
    musicStarted = true;
    const notes = [220, 261.63, 329.63, 392.0, 329.63, 261.63];
    let step = 0;
    setInterval(() => {
      if (gameState !== "PLAYING") return;
      playTone(notes[step % notes.length], 0.9, "sine", 0.025);
      step++;
    }, 950);
  }

  function initAmbientMotes() {
    ambientMotes = [];
    for (let i = 0; i < 42; i++) {
      ambientMotes.push({
        x: Math.random() * WIDTH,
        y: Math.random() * HEIGHT,
        r: 1 + Math.random() * 2,
        vy: -8 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 8,
        alpha: 0.15 + Math.random() * 0.4,
      });
    }
  }

  function spawnDust(x, y, count = 6, color = "rgba(245, 230, 200, 0.7)") {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 90,
        vy: -20 - Math.random() * 60,
        size: 2 + Math.random() * 3.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
      });
    }
  }

  // Levels (Single-screen 1200x720, camera-free)
  // Types: "stone" (carved scaffold), "wood" (timber platform)
  const LEVELS = [
    {
      name: "I. The Lower Drum",
      spawn: { x: 80, y: 560 },
      goal: { x: 1085, y: 155, w: 46, h: 64 },
      platforms: [
        // Starting stone pier
        { x: 30, y: 620, w: 220, h: 100, type: "stone" },
        // Timber bridge over first chasm
        { x: 310, y: 575, w: 150, h: 22, type: "wood" },
        // Mid stone scaffold
        { x: 520, y: 520, w: 180, h: 200, type: "stone" },
        // Stepping wood platforms
        { x: 760, y: 455, w: 130, h: 22, type: "wood" },
        { x: 940, y: 390, w: 150, h: 22, type: "wood" },
        // Upper stone gallery
        { x: 730, y: 310, w: 170, h: 30, type: "stone" },
        { x: 480, y: 265, w: 180, h: 22, type: "wood" },
        { x: 720, y: 200, w: 140, h: 22, type: "wood" },
        // Goal stone pedestal
        { x: 970, y: 219, w: 200, h: 34, type: "stone" },
      ],
      compasses: [
        { x: 385, y: 530, collected: false },
        { x: 815, y: 265, collected: false },
        { x: 570, y: 220, collected: false },
      ],
      viaductNodes: [
        { x: 560, y: 390, r: 22, activated: false, charge: 0 },
        { x: 760, y: 390, r: 22, activated: false, charge: 0 },
      ],
      movingPlatforms: [
        { startX: 310, startY: 575, endX: 310, endY: 515, w: 120, h: 20, speed: 65, pauseDuration: 1.0 },
      ],
      swingingBeams: [
        { pivotX: 640, pivotY: 130, length: 130, maxAngle: 0.55, speed: 2.1, beamW: 36, beamH: 20 },
      ],
    },
    {
      name: "II. The Ribbed Vault",
      spawn: { x: 70, y: 560 },
      goal: { x: 1075, y: 120, w: 46, h: 64 },
      platforms: [
        // Left side leading to first chasm
        { x: 20, y: 620, w: 180, h: 100, type: "stone" },
        { x: 160, y: 520, w: 140, h: 24, type: "wood" },
        { x: 190, y: 420, w: 145, h: 28, type: "stone" },
        // Central stone pier between Bridge 1 and Bridge 2
        { x: 585, y: 420, w: 90, h: 28, type: "stone" },
        // Safe stone platform on the opposite side of Bridge 2
        { x: 900, y: 420, w: 180, h: 28, type: "stone" },
        { x: 980, y: 330, w: 150, h: 24, type: "wood" },
        { x: 800, y: 255, w: 140, h: 24, type: "wood" },
        { x: 990, y: 184, w: 170, h: 34, type: "stone" },
      ],
      compasses: [
        { x: 230, y: 475, collected: false },
        { x: 475, y: 375, collected: false },
        { x: 870, y: 210, collected: false },
      ],
      viaductNodes: [
        { x: 330, y: 420, r: 22, activated: false, charge: 0 },
        { x: 630, y: 420, r: 22, activated: false, charge: 0 },
        { x: 910, y: 420, r: 22, activated: false, charge: 0 },
      ],
      plasterZones: [
        { x: 945, y: 412, w: 70, h: 10, phase: "wet", timer: 3.0 },
      ],
      rotatingPlatforms: [
        { cx: 480, cy: 330, radius: 55, w: 95, h: 20, angularSpeed: 1.3 },
      ],
      movingBlocks: [
        { startX: 740, startY: 365, endX: 840, endY: 365, w: 54, h: 54, speed: 120, pauseDuration: 1.4, warningDuration: 0.75 },
      ],
    },
    {
      name: "III. The Lantern Crown",
      spawn: { x: 70, y: 560 },
      goal: { x: 577, y: 86, w: 46, h: 64 },
      platforms: [
        { x: 30, y: 620, w: 150, h: 100, type: "stone" },
        { x: 110, y: 460, w: 135, h: 26, type: "stone" },
        // Central stone pier between Bridge 1 & Bridge 2
        { x: 475, y: 460, w: 90, h: 26, type: "stone" },
        // Eastern stone pier between Bridge 2 & Bridge 3
        { x: 755, y: 460, w: 90, h: 26, type: "stone" },
        // Far eastern ascent
        { x: 1015, y: 460, w: 150, h: 260, type: "stone" },
        { x: 840, y: 360, w: 120, h: 22, type: "unstable" },
        { x: 640, y: 270, w: 120, h: 22, type: "unstable" },
        { x: 495, y: 150, w: 210, h: 32, type: "stone" },
      ],
      compasses: [
        { x: 360, y: 415, collected: false },
        { x: 900, y: 315, collected: false },
        { x: 700, y: 225, collected: false },
      ],
      viaductNodes: [
        { x: 240, y: 460, r: 22, activated: false, charge: 0 },
        { x: 520, y: 460, r: 22, activated: false, charge: 0 },
        { x: 800, y: 460, r: 22, activated: false, charge: 0 },
        { x: 1030, y: 460, r: 22, activated: false, charge: 0 },
        { x: 700, y: 270, r: 22, activated: false, charge: 0 },
        { x: 600, y: 150, r: 22, activated: false, charge: 0 },
      ],
      connections: [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
        { from: 2, to: 3 },
        { from: 2, to: 4 },
        { from: 4, to: 5 },
      ],
      gates: [
        { x: 390, y: 420, w: 24, h: 40, requiredConnections: [[0, 1]] },
        { x: 900, y: 420, w: 24, h: 40, requiredConnections: [[2, 3]] },
        { x: 570, y: 106, w: 60, h: 44, requiredConnections: [[2, 4], [4, 5]] },
      ],
      plasterZones: [
        { x: 485, y: 452, w: 65, h: 10, phase: "wet", timer: 3.0 },
        { x: 515, y: 142, w: 55, h: 10, phase: "warning", timer: 1.5 },
      ],
      movingPlatforms: [
        { startX: 310, startY: 455, endX: 310, endY: 375, w: 105, h: 20, speed: 75, pauseDuration: 1.0 },
      ],
      rotatingPlatforms: [
        { cx: 920, cy: 310, radius: 50, w: 90, h: 20, angularSpeed: -1.4 },
      ],
      swingingBeams: [
        { pivotX: 640, pivotY: 290, length: 135, maxAngle: 0.6, speed: 2.3, beamW: 38, beamH: 20 },
      ],
      movingBlocks: [
        { startX: 710, startY: 195, endX: 820, endY: 195, w: 52, h: 52, speed: 135, pauseDuration: 1.3, warningDuration: 0.75 },
      ],
    },
    {
      name: "IV. The Great Cupola",
      spawn: { x: 60, y: 560 },
      goal: { x: 1095, y: 96, w: 46, h: 64 },
      platforms: [
        // Starting stone pier
        { x: 20, y: 620, w: 140, h: 100, type: "stone" },
        // Collapsing floor tile over first deep chasm
        { x: 210, y: 560, w: 95, h: 22, type: "unstable" },
        // Checkpoint 1 stone pier
        { x: 360, y: 510, w: 130, h: 210, type: "stone" },
        // Mid-air unstable stepping stone
        { x: 700, y: 450, w: 95, h: 22, type: "unstable" },
        // Checkpoint 2 central stone pier
        { x: 850, y: 410, w: 130, h: 310, type: "stone" },
        // Upper-right stone landing
        { x: 960, y: 270, w: 180, h: 26, type: "stone" },
        // Upper-left stone gallery (Checkpoint 3)
        { x: 520, y: 230, w: 150, h: 28, type: "stone" },
        // Goal stone pedestal
        { x: 1030, y: 160, w: 150, h: 32, type: "stone" },
      ],
      checkpoints: [
        { x: 425, y: 510 },
        { x: 915, y: 410 },
        { x: 595, y: 230 },
      ],
      compasses: [
        { x: 257, y: 515, collected: false },
        { x: 747, y: 405, collected: false },
        { x: 790, y: 185, collected: false },
      ],
      viaductNodes: [
        { x: 150, y: 620, r: 22, activated: false, charge: 0 },
        { x: 375, y: 510, r: 22, activated: false, charge: 0 },
        { x: 475, y: 510, r: 22, activated: false, charge: 0 },
        { x: 865, y: 410, r: 22, activated: false, charge: 0 },
        { x: 965, y: 270, r: 22, activated: false, charge: 0 },
        { x: 660, y: 230, r: 22, activated: false, charge: 0 },
        { x: 535, y: 230, r: 22, activated: false, charge: 0 },
        { x: 1045, y: 160, r: 22, activated: false, charge: 0 },
      ],
      connections: [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
        { from: 2, to: 3, timeWindow: 10.0 },
        { from: 3, to: 4 },
        { from: 4, to: 5, timeWindow: 9.0 },
        { from: 5, to: 6 },
        { from: 6, to: 7, timeWindow: 8.5 },
      ],
      gates: [
        { x: 900, y: 370, w: 24, h: 40, requiredConnections: [[2, 3]] },
        { x: 1030, y: 116, w: 50, h: 44, requiredConnections: [[4, 5], [6, 7]] },
      ],
      plasterZones: [
        { x: 380, y: 502, w: 75, h: 10, phase: "wet", timer: 2.4 },
        { x: 875, y: 402, w: 75, h: 10, phase: "warning", timer: 1.2 },
        { x: 545, y: 222, w: 75, h: 10, phase: "wet", timer: 2.2 },
        { x: 990, y: 262, w: 70, h: 10, phase: "warning", timer: 1.3 },
      ],
      movingPlatforms: [
        { startX: 550, startY: 485, endX: 645, endY: 485, w: 95, h: 20, speed: 70, pauseDuration: 0.9 },
      ],
      rotatingPlatforms: [
        { cx: 790, cy: 290, radius: 52, w: 90, h: 20, angularSpeed: 1.35 },
      ],
      swingingBeams: [
        { pivotX: 650, pivotY: 280, length: 130, maxAngle: 0.58, speed: 2.2, beamW: 36, beamH: 20 },
      ],
      movingBlocks: [
        { startX: 985, startY: 215, endX: 1080, endY: 215, w: 50, h: 50, speed: 130, pauseDuration: 1.3, warningDuration: 0.75 },
      ],
    },
    {
      name: "V. The Grand Dome",
      spawn: { x: 60, y: 560 },
      goal: { x: 577, y: 86, w: 46, h: 64 },
      platforms: [
        // Lower western & eastern piers
        { x: 20, y: 620, w: 150, h: 100, type: "stone" },
        { x: 230, y: 540, w: 110, h: 22, type: "unstable" },
        { x: 400, y: 460, w: 130, h: 260, type: "stone" },
        { x: 670, y: 460, w: 130, h: 260, type: "stone" },
        { x: 870, y: 380, w: 120, h: 22, type: "wood" },
        { x: 1020, y: 300, w: 140, h: 420, type: "stone" },
        // Upper dome galleries
        { x: 160, y: 300, w: 140, h: 26, type: "stone" },
        { x: 500, y: 150, w: 200, h: 32, type: "stone" },
      ],
      checkpoints: [
        { x: 465, y: 460 },
        { x: 1090, y: 300 },
        { x: 230, y: 300 },
      ],
      compasses: [
        { x: 285, y: 495, collected: false },
        { x: 930, y: 335, collected: false },
        { x: 230, y: 255, collected: false },
      ],
      viaductNodes: [
        { x: 150, y: 620, r: 22, activated: false, charge: 0 },
        { x: 415, y: 460, r: 22, activated: false, charge: 0 },
        { x: 515, y: 460, r: 22, activated: false, charge: 0 },
        { x: 685, y: 460, r: 22, activated: false, charge: 0 },
        { x: 785, y: 460, r: 22, activated: false, charge: 0 },
        { x: 1035, y: 300, r: 22, activated: false, charge: 0 },
        { x: 1120, y: 300, r: 22, activated: false, charge: 0 },
        { x: 290, y: 300, r: 22, activated: false, charge: 0 },
        { x: 185, y: 300, r: 22, activated: false, charge: 0 },
        { x: 600, y: 150, r: 22, activated: false, charge: 0 },
      ],
      connections: [
        { from: 0, to: 1 },
        { from: 1, to: 2, requiresBuilt: [0, 1] },
        { from: 2, to: 3, requiresBuilt: [1, 2], timeWindow: 10.0 },
        { from: 3, to: 4, requiresBuilt: [2, 3] },
        { from: 4, to: 5, requiresBuilt: [3, 4] },
        { from: 5, to: 6, requiresBuilt: [4, 5] },
        { from: 5, to: 7, requiresBuilt: [5, 6], timeWindow: 9.5 },
        { from: 7, to: 8, requiresBuilt: [5, 7] },
        { from: 8, to: 9, requiresBuilt: [7, 8] },
      ],
      gates: [
        { x: 570, y: 106, w: 60, h: 44, requiredConnections: [[8, 9]] },
      ],
      plasterZones: [
        { x: 415, y: 452, w: 70, h: 10, phase: "wet", timer: 2.5 },
        { x: 695, y: 452, w: 70, h: 10, phase: "warning", timer: 1.3 },
      ],
      movingPlatforms: [
        { startX: 780, startY: 240, endX: 920, endY: 240, w: 100, h: 20, speed: 75, pauseDuration: 0.9 },
      ],
      rotatingPlatforms: [
        { cx: 590, cy: 310, radius: 55, w: 95, h: 20, angularSpeed: 1.35 },
      ],
      swingingBeams: [
        { pivotX: 600, pivotY: 210, length: 130, maxAngle: 0.55, speed: 2.1, beamW: 36, beamH: 20 },
      ],
      boss: { name: "The Plaster Guardian", maxHp: 3, x: 600, y: 215 },
    },
  ];

  let activeLevel = null;

  // Player Object
  const player = {
    x: 80,
    y: 560,
    w: 28,
    h: 46,
    vx: 0,
    vy: 0,
    facing: 1, // 1 right, -1 left
    onGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    animState: "idle", // idle, walk, jump, fall, land
    animTimer: 0,
    landingTimer: 0,
    isFalling: false,
    squashX: 1,
    squashY: 1,
  };

  function loadLevel(index) {
    currentLevelIndex = index;
    const template = LEVELS[index];
    activeLevel = {
      name: template.name,
      spawn: { ...template.spawn },
      goal: { ...template.goal },
      platforms: template.platforms.map((p) => ({
        ...p,
        triggered: false,
        timer: 2.0,
        collapsed: false,
      })),
      compasses: template.compasses.map((c) => ({ ...c, collected: false })),
      viaductNodes: template.viaductNodes.map((n) => ({ ...n, activated: false, charge: 0 })),
      connections: (template.connections || template.viaductNodes.slice(1).map((_, index) => ({
        from: index,
        to: index + 1,
      }))).map((connection) => ({ ...connection, built: false })),
      bridges: [],
      gates: (template.gates || []).map((gate) => ({ ...gate, openProgress: 0 })),
      plasterZones: (template.plasterZones || []).map((z) => ({ ...z })),
      checkpoints: (template.checkpoints || []).map((cp) => ({ ...cp, activated: false })),
      boss: template.boss
        ? {
            name: template.boss.name,
            x: template.boss.x,
            y: template.boss.y,
            hp: template.boss.maxHp,
            maxHp: template.boss.maxHp,
            state: "idle", // idle, telegraph, stunned, defeated
            timer: 3.0,
            attackType: 0,
            hitFlash: 0,
          }
        : null,
      movingPlatforms: (template.movingPlatforms || []).map((m) => ({
        ...m,
        x: m.startX,
        y: m.startY,
        dx: 0,
        dy: 0,
        progress: m.initialProgress || 0,
        dir: 1,
        state: "pause", // pause, warning, move
        timer: m.initialDelay !== undefined ? m.initialDelay : (m.pauseDuration || 1.0),
        warning: false,
      })),
      rotatingPlatforms: (template.rotatingPlatforms || []).map((r) => {
        const angle = r.initialAngle || 0;
        return {
          ...r,
          angle,
          x: r.cx + Math.cos(angle) * r.radius - r.w / 2,
          y: r.cy + Math.sin(angle) * r.radius - r.h / 2,
          dx: 0,
          dy: 0,
          warning: false,
        };
      }),
      swingingBeams: (template.swingingBeams || []).map((b) => ({
        ...b,
        phase: b.initialPhase || 0,
        angle: Math.sin(b.initialPhase || 0) * b.maxAngle,
        warning: false,
      })),
      movingBlocks: (template.movingBlocks || []).map((b) => ({
        ...b,
        x: b.startX,
        y: b.startY,
        dx: 0,
        dy: 0,
        progress: 0,
        dir: 1,
        state: "pause", // pause, warning, move
        timer: b.initialDelay !== undefined ? b.initialDelay : (b.pauseDuration || 1.4),
        warning: false,
      })),
      bridgesBuilt: 0,
      totalBridges: (template.connections || template.viaductNodes.slice(1)).length,
    };
    tutorialStep = index === 0 ? 0 : 4;
    theodoliteActive = false;
    alignedNode = null;
    bridgeSuccessTimer = 0;
    bridgeFailedTimer = 0;
    levelTimer = 0;
    lives = 3;
    updateTutorialUI();
    resetPlayer();
    updateHUD();
  }

  function updateTutorialUI() {
    if (currentLevelIndex !== 0 || gameState !== "PLAYING" || tutorialStep >= 4) {
      tutorialPopup.classList.add("hidden");
      return;
    }
    tutorialPopup.classList.remove("hidden");
    const steps = [
      {
        badge: "Step 1 of 4",
        html: "Use <strong>A / D</strong> or <strong>← / →</strong> to walk across the stone scaffold.",
      },
      {
        badge: "Step 2 of 4",
        html: "Press <strong>Space</strong> (or <strong>W / ↑</strong>) to jump over the chasm onto the wooden platform.",
      },
      {
        badge: "Step 3 of 4",
        html: "Press <strong>E</strong>, charge both golden nodes, then align the laser through both to form a bridge.",
      },
      {
        badge: "Step 4 of 4",
        html: "Navigate the upper scaffolds and enter the <strong>Arched Exit Door</strong> to complete Level 1.",
      },
    ];
    const current = steps[tutorialStep];
    tutorialBadge.textContent = current.badge;
    tutorialText.innerHTML = current.html;
  }

  function resetPlayer() {
    player.x = activeLevel.spawn.x;
    player.y = activeLevel.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.animState = "idle";
    player.squashX = 1;
    player.squashY = 1;
    spawnDust(player.x + player.w / 2, player.y + player.h, 10, "rgba(212, 175, 55, 0.75)");
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateHUD() {
    levelLabel.textContent = activeLevel.name;
    const collected = activeLevel.compasses.filter((c) => c.collected).length;
    shardsLabel.textContent = `Compasses: ${collected} / ${activeLevel.compasses.length}`;
    bridgesLabel.textContent = `Bridges: ${activeLevel.bridgesBuilt} / ${activeLevel.totalBridges}`;
    const activeNodes = activeLevel.viaductNodes.filter((node) => node.activated).length;
    networkLabel.textContent = `Nodes: ${activeNodes} / ${activeLevel.viaductNodes.length} · Links: ${activeLevel.bridgesBuilt} / ${activeLevel.totalBridges}`;
    livesLabel.textContent = `Lives: ${lives}`;
    timerLabel.textContent = formatTime(levelTimer);
  }

  // Input Listeners
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      if (!keys.jump) {
        keys.jumpPressed = true;
      }
      keys.jump = true;
    }
    if (e.code === "KeyE" && gameState === "PLAYING") {
      theodoliteActive = !theodoliteActive;
    }
    if (e.code === "KeyF" || e.code === "ShiftLeft") keys.aim = true;
    if (e.code === "KeyR" && gameState === "PLAYING") {
      loadLevel(currentLevelIndex);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      keys.jump = false;
    }
    if (e.code === "KeyF" || e.code === "ShiftLeft") keys.aim = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * WIDTH;
    mouse.y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 2) mouse.rightDown = true;
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 2) mouse.rightDown = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // UI Button Listeners
  playBtn.addEventListener("click", () => {
    startMenu.classList.add("hidden");
    hud.classList.remove("hidden");
    gameState = "PLAYING";
    loadLevel(0);
  });

  restartBtn.addEventListener("click", () => {
    if (gameState === "PLAYING") {
      loadLevel(currentLevelIndex);
    }
  });

  menuBtn.addEventListener("click", () => {
    gameState = "MENU";
    hud.classList.add("hidden");
    tutorialPopup.classList.add("hidden");
    levelOverlay.classList.add("hidden");
    startMenu.classList.remove("hidden");
  });

  nextLevelBtn.addEventListener("click", () => {
    levelOverlay.classList.add("hidden");
    if (currentLevelIndex + 1 < LEVELS.length) {
      loadLevel(currentLevelIndex + 1);
      gameState = "PLAYING";
    } else {
      loadLevel(0);
      gameState = "PLAYING";
    }
  });

  replayBtn.addEventListener("click", () => {
    levelOverlay.classList.add("hidden");
    loadLevel(currentLevelIndex);
    gameState = "PLAYING";
  });

  // AABB Overlap Helper
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function hasBuiltConnection(level, from, to) {
    return level.connections.some((connection) =>
      connection.built &&
      ((connection.from === from && connection.to === to) ||
        (connection.from === to && connection.to === from))
    );
  }

  function gateIsUnlocked(gate) {
    return gate.requiredConnections.every(([from, to]) =>
      hasBuiltConnection(activeLevel, from, to)
    );
  }

  function loseLife() {
    lives--;
    updateHUD();
    if (lives <= 0) {
      gameState = "LEVEL_COMPLETE";
      overlayEyebrow.textContent = "Scaffold Collapse";
      overlayTitle.textContent = "Out of Lives";
      overlayDesc.textContent = `You fell before completing ${activeLevel.name}.`;
      nextLevelBtn.textContent = "Retry Level";
      nextLevelBtn.onclick = () => {
        levelOverlay.classList.add("hidden");
        loadLevel(currentLevelIndex);
        gameState = "PLAYING";
        nextLevelBtn.onclick = null;
      };
      levelOverlay.classList.remove("hidden");
    } else {
      resetPlayer();
    }
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function updateCycleObject(obj, dt, warningDuration) {
    const prevX = obj.x;
    const prevY = obj.y;
    const pauseDur = obj.pauseDuration !== undefined ? obj.pauseDuration : 1.0;

    if (obj.state === "pause") {
      obj.warning = false;
      obj.timer -= dt;
      if (obj.timer <= 0) {
        obj.state = "warning";
        obj.timer = warningDuration;
      }
    } else if (obj.state === "warning") {
      obj.warning = true;
      obj.timer -= dt;
      if (obj.timer <= 0) {
        obj.state = "move";
        obj.warning = false;
      }
    } else if (obj.state === "move") {
      obj.warning = false;
      const dist = Math.hypot(obj.endX - obj.startX, obj.endY - obj.startY) || 1;
      const step = (obj.speed / dist) * dt;
      obj.progress += step * obj.dir;
      if (obj.progress >= 1) {
        obj.progress = 1;
        obj.dir = -1;
        obj.state = "pause";
        obj.timer = pauseDur;
      } else if (obj.progress <= 0) {
        obj.progress = 0;
        obj.dir = 1;
        obj.state = "pause";
        obj.timer = pauseDur;
      }
      const eased = 0.5 - 0.5 * Math.cos(obj.progress * Math.PI);
      obj.x = obj.startX + (obj.endX - obj.startX) * eased;
      obj.y = obj.startY + (obj.endY - obj.startY) * eased;
    }

    obj.dx = obj.x - prevX;
    obj.dy = obj.y - prevY;
  }

  function updateMovingObjects(dt) {
    for (const lift of activeLevel.movingPlatforms) {
      updateCycleObject(lift, dt, 0.6);
    }

    for (const rot of activeLevel.rotatingPlatforms) {
      const prevX = rot.x;
      const prevY = rot.y;
      rot.angle += rot.angularSpeed * dt;
      rot.x = rot.cx + Math.cos(rot.angle) * rot.radius - rot.w / 2;
      rot.y = rot.cy + Math.sin(rot.angle) * rot.radius - rot.h / 2;
      rot.dx = rot.x - prevX;
      rot.dy = rot.y - prevY;
      // Subtle warning pulse when approaching top/bottom apex
      rot.warning = Math.abs(Math.cos(rot.angle)) < 0.25;
    }

    for (const beam of activeLevel.swingingBeams) {
      beam.phase += beam.speed * dt;
      beam.angle = Math.sin(beam.phase) * beam.maxAngle;
      // Visual warning right before and during peak swing reversal
      beam.warning = Math.abs(Math.cos(beam.phase)) < 0.45;
    }

    for (const block of activeLevel.movingBlocks) {
      updateCycleObject(block, dt, block.warningDuration !== undefined ? block.warningDuration : 0.75);
    }
  }

  function updateBoss(dt) {
    const boss = activeLevel.boss;
    if (!boss || boss.state === "defeated") return;

    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);

    // Expire temporary plaster hazards
    for (let i = activeLevel.plasterZones.length - 1; i >= 0; i--) {
      const z = activeLevel.plasterZones[i];
      if (z.temporary) {
        z.life -= dt;
        if (z.life <= 0) activeLevel.plasterZones.splice(i, 1);
      }
    }

    boss.timer -= dt;
    if (boss.state === "stunned") {
      if (boss.timer <= 0) {
        boss.state = "idle";
        boss.timer = 2.8;
      }
      return;
    }

    if (boss.state === "idle") {
      if (boss.timer <= 0) {
        boss.state = "telegraph";
        boss.timer = 1.25;
        boss.attackType = (boss.attackType + 1) % 3;
        playTone(196, 0.22, "sawtooth", 0.09);
      }
    } else if (boss.state === "telegraph") {
      if (boss.timer <= 0) {
        // Execute telegraphed attack
        if (boss.attackType === 0) {
          // Temporary lime plaster hazard near player
          activeLevel.plasterZones.push({
            x: Math.max(40, Math.min(WIDTH - 120, player.x - 20)),
            y: player.y + player.h - 6,
            w: 75,
            h: 10,
            phase: "wet",
            timer: 2.2,
            temporary: true,
            life: 5.0,
          });
          playTone(145, 0.28, "triangle", 0.11);
        } else if (boss.attackType === 1) {
          // Disrupt a timed laser bridge if one is active
          const timed = activeLevel.bridges.find((b) => b.timeRemaining !== undefined);
          if (timed) {
            timed.timeRemaining = Math.min(timed.timeRemaining, 2.2);
            playTone(260, 0.25, "sawtooth", 0.1);
          }
        } else {
          // Trigger an unstable platform collapse
          const unstable = activeLevel.platforms.find(
            (p) => p.type === "unstable" && !p.collapsed && !p.triggered
          );
          if (unstable) {
            unstable.triggered = true;
            playTone(170, 0.2, "triangle", 0.11);
          }
        }
        spawnDust(boss.x, boss.y, 14, "rgba(255, 160, 90, 0.85)");
        boss.state = "idle";
        boss.timer = 3.2;
      }
    }
  }

  function update(dt) {
    elapsedTime += dt;

    // Update ambient dust motes
    for (const m of ambientMotes) {
      m.y += m.vy * dt;
      m.x += m.vx * dt;
      if (m.y < -10) {
        m.y = HEIGHT + 10;
        m.x = Math.random() * WIDTH;
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== "PLAYING" || !activeLevel) return;

    updateMovingObjects(dt);
    updateBoss(dt);

    // Carry player with moving platform they are standing on
    if (player.onGround && player.standingPlatform) {
      player.x += player.standingPlatform.dx || 0;
      player.y += player.standingPlatform.dy || 0;
    }

    levelTimer += dt;
    timerLabel.textContent = formatTime(levelTimer);

    // Horizontal Movement
    const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const accel = player.onGround ? MOVE_ACCEL : AIR_ACCEL;

    if (moveDir !== 0) {
      // Extra responsiveness when reversing direction
      const reversing = player.vx !== 0 && Math.sign(player.vx) !== moveDir;
      const turnMultiplier = reversing ? 1.8 : 1;
      player.vx += moveDir * accel * turnMultiplier * dt;
      player.facing = moveDir;
      if (Math.abs(player.vx) > MAX_SPEED) {
        player.vx = moveDir * MAX_SPEED;
      }
    } else {
      const decel = FRICTION * dt;
      if (Math.abs(player.vx) <= decel) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel;
      }
    }

    // Tutorial Step 0: Move left/right
    if (currentLevelIndex === 0 && tutorialStep === 0 && Math.abs(player.vx) > 40) {
      tutorialStep = 1;
      updateTutorialUI();
    }

    // Coyote & Jump Buffer
    if (player.onGround) {
      player.coyoteTimer = COYOTE_TIME;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    if (keys.jumpPressed) {
      player.jumpBufferTimer = JUMP_BUFFER;
      keys.jumpPressed = false;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.squashX = 0.82;
      player.squashY = 1.22;
      spawnDust(player.x + player.w / 2, player.y + player.h, 7);
      if (currentLevelIndex === 0 && tutorialStep === 1) {
        tutorialStep = 2;
        updateTutorialUI();
      }
    }

    // Variable jump height & apex hang-time for smoother platforming
    const nearApex = !player.onGround && Math.abs(player.vy) < 95;
    const gravityScale = nearApex ? 0.65 : 1;

    if (!keys.jump && player.vy < -220) {
      player.vy += GRAVITY * 1.45 * dt;
    }

    // Apply Gravity
    player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * gravityScale * dt);

    // Move & Collide X
    player.x += player.vx * dt;
    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
    } else if (player.x + player.w > WIDTH) {
      player.x = WIDTH - player.w;
      player.vx = 0;
    }

    const blockingRects = activeLevel.platforms.filter((plat) => !plat.collapsed)
      .concat(activeLevel.movingPlatforms)
      .concat(activeLevel.rotatingPlatforms)
      .concat(activeLevel.movingBlocks)
      .concat(activeLevel.gates.filter((gate) => gate.openProgress < 1));
    for (const plat of blockingRects) {
      if (rectsOverlap(player, plat)) {
        if (player.vx > 0) {
          player.x = plat.x - player.w;
        } else if (player.vx < 0) {
          player.x = plat.x + plat.w;
        }
        player.vx = 0;
      }
    }

    // Move & Collide Y
    const wasOnGround = player.onGround;
    const previousBottom = player.y + player.h;
    player.onGround = false;
    player.standingPlatform = null;
    player.y += player.vy * dt;

    // Prevent jumping above top screen boundary
    if (player.y < 0) {
      player.y = 0;
      if (player.vy < 0) player.vy = 0;
    }

    for (const plat of blockingRects) {
      if (rectsOverlap(player, plat)) {
        if (player.vy > 0) {
          player.y = plat.y - player.h;
          if (!wasOnGround && player.vy > 180) {
            player.squashX = 1.24;
            player.squashY = 0.78;
            player.landingTimer = 0.14;
            spawnDust(player.x + player.w / 2, player.y + player.h, 7);
          }
          player.vy = 0;
          player.onGround = true;
          player.standingPlatform = plat;
          if (plat.type === "unstable" && !plat.triggered) {
            plat.triggered = true;
            playTone(180, 0.12, "triangle", 0.1);
          }
        } else if (player.vy < 0) {
          player.y = plat.y + plat.h;
          player.vy = 0;
        }
      }
    }

    if (player.vy >= 0) {
      const feetX = player.x + player.w / 2;
      const currentBottom = player.y + player.h;
      for (const bridge of activeLevel.bridges) {
        const minX = Math.min(bridge.x1, bridge.x2);
        const maxX = Math.max(bridge.x1, bridge.x2);
        if (feetX < minX || feetX > maxX) continue;
        const progress = (feetX - bridge.x1) / (bridge.x2 - bridge.x1);
        const lineY = bridge.y1 + (bridge.y2 - bridge.y1) * progress;
        const length = Math.hypot(bridge.x2 - bridge.x1, bridge.y2 - bridge.y1);
        const surfaceY = lineY - (Math.abs(bridge.x2 - bridge.x1) / length) * 7;
        const slopeStep = Math.abs(
          ((bridge.y2 - bridge.y1) / (bridge.x2 - bridge.x1)) * player.vx * dt
        );
        const crossedSurface = previousBottom <= surfaceY + 2 && currentBottom >= surfaceY;
        const stayedOnSlope = wasOnGround && Math.abs(previousBottom - surfaceY) <= slopeStep + 2;
        if (crossedSurface || stayedOnSlope) {
          player.y = surfaceY - player.h;
          player.vy = 0;
          player.onGround = true;
        }
      }
    }

    // Checkpoints activation
    for (const cp of activeLevel.checkpoints) {
      if (!cp.activated && rectsOverlap(player, { x: cp.x - 20, y: cp.y - 52, w: 40, h: 52 })) {
        cp.activated = true;
        activeLevel.spawn = { x: cp.x - player.w / 2, y: cp.y - player.h };
        playTone(587.33, 0.22, "sine", 0.12);
        setTimeout(() => playTone(880, 0.25, "sine", 0.1), 80);
        spawnDust(cp.x, cp.y - 24, 14, "rgba(243, 212, 120, 0.95)");
      }
    }

    // Update timed laser bridges
    for (let i = activeLevel.bridges.length - 1; i >= 0; i--) {
      const bridge = activeLevel.bridges[i];
      if (bridge.timeRemaining !== undefined) {
        bridge.timeRemaining -= dt;
        if (bridge.timeRemaining <= 0) {
          const conn = activeLevel.connections.find(
            (c) => c.from === bridge.from && c.to === bridge.to
          );
          if (conn) conn.built = false;
          activeLevel.bridges.splice(i, 1);
          activeLevel.bridgesBuilt = Math.max(0, activeLevel.bridgesBuilt - 1);
          updateHUD();
          playTone(220, 0.2, "triangle", 0.08);
        }
      }
    }

    // Check collision with swinging construction beams
    const playerCx = player.x + player.w / 2;
    const playerCy = player.y + player.h / 2;
    for (const beam of activeLevel.swingingBeams) {
      const tipX = beam.pivotX + Math.sin(beam.angle) * beam.length;
      const tipY = beam.pivotY + Math.cos(beam.angle) * beam.length;
      const beamStartX = beam.pivotX + Math.sin(beam.angle) * (beam.length - beam.beamH);
      const beamStartY = beam.pivotY + Math.cos(beam.angle) * (beam.length - beam.beamH);
      const dist = pointToSegmentDist(playerCx, playerCy, beamStartX, beamStartY, tipX, tipY);
      if (dist < beam.beamW / 2 + 12) {
        spawnDust(playerCx, playerCy, 12, "rgba(255, 160, 80, 0.85)");
        playTone(130, 0.25, "sawtooth", 0.16);
        loseLife();
        return;
      }
    }

    // Update unstable floor tiles (2-second countdown)
    for (const plat of activeLevel.platforms) {
      if (plat.type === "unstable" && plat.triggered && !plat.collapsed) {
        const prevHalf = Math.ceil(plat.timer * 2);
        plat.timer -= dt;
        const currHalf = Math.ceil(plat.timer * 2);
        if (currHalf < prevHalf && plat.timer > 0) {
          playTone(340, 0.06, "triangle", 0.07);
        }
        if (plat.timer <= 0) {
          plat.collapsed = true;
          playTone(110, 0.28, "sawtooth", 0.14);
          for (let sx = plat.x + 12; sx < plat.x + plat.w; sx += 18) {
            spawnDust(sx, plat.y + plat.h / 2, 3, "rgba(140, 124, 104, 0.9)");
          }
        }
      }
    }

    player.isFalling = !player.onGround && player.vy > 0;
    if (player.landingTimer > 0) {
      player.landingTimer = Math.max(0, player.landingTimer - dt);
    }

    // Recover squash & stretch
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    // Animation State
    player.animTimer += dt;
    if (!player.onGround) {
      player.animState = player.isFalling ? "fall" : "jump";
    } else if (player.landingTimer > 0) {
      player.animState = "land";
    } else if (Math.abs(player.vx) > 25) {
      player.animState = "walk";
      if (Math.random() < dt * 8) {
        spawnDust(player.x + player.w / 2, player.y + player.h, 1, "rgba(215, 198, 170, 0.45)");
      }
    } else {
      player.animState = "idle";
    }

    // Chasm Respawn
    if (player.y > HEIGHT + 45) {
      loseLife();
    }

    // Active Drying Lime Plaster Hazards
    if (activeLevel.plasterZones) {
      for (const z of activeLevel.plasterZones) {
        z.timer -= dt;
        if (z.phase === "wet" && z.timer <= 0) {
          z.phase = "warning";
          z.timer = 1.5;
        } else if (z.phase === "warning") {
          if (Math.random() < dt * 8) {
            spawnDust(z.x + Math.random() * z.w, z.y, 1, "rgba(255, 255, 255, 0.7)");
          }
          if (z.timer <= 0) {
            z.phase = "active";
            z.timer = 2.5;
            spawnDust(z.x + z.w / 2, z.y, 8, "rgba(255, 255, 255, 0.85)");
          }
        } else if (z.phase === "active") {
          if (Math.random() < dt * 6) {
            spawnDust(z.x + Math.random() * z.w, z.y, 1, "rgba(255, 255, 255, 0.85)");
          }
          if (rectsOverlap(player, { x: z.x + 4, y: z.y - 4, w: z.w - 8, h: z.h + 4 })) {
            playTone(130, 0.25, "sawtooth", 0.14);
            loseLife();
            break;
          }
          if (z.timer <= 0) {
            z.phase = "wet";
            z.timer = 3.0;
          }
        }
      }
    }

    // Collect Compasses
    for (const c of activeLevel.compasses) {
      if (!c.collected) {
        const box = { x: c.x - 14, y: c.y - 14, w: 28, h: 28 };
        if (rectsOverlap(player, box)) {
          c.collected = true;
          updateHUD();
          spawnDust(c.x, c.y, 12, "rgba(243, 212, 120, 0.9)");
        }
      }
    }

    if (bridgeSuccessTimer > 0) {
      bridgeSuccessTimer = Math.max(0, bridgeSuccessTimer - dt);
    }
    if (bridgeFailedTimer > 0) {
      bridgeFailedTimer = Math.max(0, bridgeFailedTimer - dt);
    }

    // Plaster-Mosaic Theodolite Laser Sight & Viaduct Nodes
    const isAiming = theodoliteActive || keys.aim || mouse.rightDown;
    alignedNode = null;
    if (activeLevel.viaductNodes) {
      const originX = player.x + player.w / 2;
      const originY = player.y + 22;
      const dx = mouse.x - originX;
      const dy = mouse.y - originY;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;

      const hitIndices = [];
      for (let i = 0; i < activeLevel.viaductNodes.length; i++) {
        const node = activeLevel.viaductNodes[i];
        if (isAiming) {
          const tx = node.x - originX;
          const ty = node.y - originY;
          const proj = tx * ux + ty * uy;
          const perpDist = Math.abs(tx * uy - ty * ux);

          if (proj > 0 && perpDist <= node.r + 6) {
            alignedNode = node;
            hitIndices.push(i);
            if (!node.activated) {
              node.charge = Math.min(1, node.charge + dt * 2.0);
              if (node.charge >= 1) {
                node.activated = true;
                updateHUD();
                playTone(587.33, 0.22, "triangle", 0.14);
                spawnDust(node.x, node.y, 16, "rgba(243, 212, 120, 0.95)");
              }
            }
          } else if (!node.activated) {
            node.charge = Math.max(0, node.charge - dt * 0.8);
          }
        }
      }

      if (isAiming) {
        for (const connection of activeLevel.connections) {
          if (connection.built) continue;
          const nA = activeLevel.viaductNodes[connection.from];
          const nB = activeLevel.viaductNodes[connection.to];
          const prereqMet = !connection.requiresBuilt ||
            hasBuiltConnection(activeLevel, connection.requiresBuilt[0], connection.requiresBuilt[1]);
          if (
            prereqMet &&
            nA.activated && nB.activated &&
            hitIndices.includes(connection.from) && hitIndices.includes(connection.to)
          ) {
            connection.built = true;
            activeLevel.bridges.push({
              x1: nA.x, y1: nA.y, x2: nB.x, y2: nB.y,
              from: connection.from, to: connection.to, animation: 0,
              timeRemaining: connection.timeWindow,
              maxTime: connection.timeWindow,
            });
            activeLevel.bridgesBuilt++;
            if (activeLevel.boss && activeLevel.boss.state !== "defeated") {
              const targetHp = Math.max(0, activeLevel.boss.maxHp - Math.floor(activeLevel.bridgesBuilt / 3));
              if (targetHp < activeLevel.boss.hp) {
                activeLevel.boss.hp = targetHp;
                activeLevel.boss.hitFlash = 0.7;
                spawnDust(activeLevel.boss.x, activeLevel.boss.y, 26, "rgba(255, 220, 110, 0.95)");
                if (activeLevel.boss.hp <= 0) {
                  activeLevel.boss.state = "defeated";
                  playTone(523.25, 0.3, "sine", 0.14);
                  setTimeout(() => playTone(659.25, 0.3, "sine", 0.14), 100);
                  setTimeout(() => playTone(783.99, 0.45, "sine", 0.15), 200);
                } else {
                  activeLevel.boss.state = "stunned";
                  activeLevel.boss.timer = 2.2;
                  playTone(130, 0.35, "sawtooth", 0.14);
                }
              }
            }
            bridgeSuccessTimer = 2.6;
            updateHUD();
            playTone(523.25, 0.25, "sine", 0.12);
            setTimeout(() => playTone(659.25, 0.28, "sine", 0.12), 70);
            setTimeout(() => playTone(783.99, 0.35, "sine", 0.12), 140);
            spawnDust(nA.x, nA.y, 8, "rgba(243, 212, 120, 0.95)");
            spawnDust(nB.x, nB.y, 8, "rgba(243, 212, 120, 0.95)");
            if (currentLevelIndex === 0 && tutorialStep === 2) {
              tutorialStep = 3;
              updateTutorialUI();
            }
          }
        }
      }
    }

    for (const bridge of activeLevel.bridges) {
      bridge.animation = Math.min(1, bridge.animation + dt * 2.5);
    }
    for (const gate of activeLevel.gates) {
      if (gateIsUnlocked(gate)) gate.openProgress = Math.min(1, gate.openProgress + dt * 1.5);
    }

    // Check Goal
    if (activeLevel.gates.every((gate) => gate.openProgress >= 1) &&
      rectsOverlap(player, activeLevel.goal)) {
      gameState = "LEVEL_COMPLETE";
      tutorialStep = 4;
      updateTutorialUI();
      unlockedLevel = Math.max(unlockedLevel, currentLevelIndex + 1);
      spawnDust(activeLevel.goal.x + 23, activeLevel.goal.y + 24, 36, "rgba(243, 212, 120, 0.95)");
      setTimeout(() => spawnDust(activeLevel.goal.x - 20, activeLevel.goal.y + 10, 22, "rgba(255, 235, 160, 0.95)"), 120);
      setTimeout(() => spawnDust(activeLevel.goal.x + 66, activeLevel.goal.y + 10, 22, "rgba(255, 235, 160, 0.95)"), 240);
      playTone(659.25, 0.25, "sine", 0.12);
      setTimeout(() => playTone(783.99, 0.3, "sine", 0.12), 80);
      setTimeout(() => playTone(1046.5, 0.4, "sine", 0.12), 160);

      const collected = activeLevel.compasses.filter((c) => c.collected).length;
      const total = activeLevel.compasses.length;
      const timeBonus = Math.max(0, Math.round(600 - levelTimer * 5));
      const score = collected * 250 + activeLevel.bridgesBuilt * 300 + timeBonus;

      if (currentLevelIndex + 1 < LEVELS.length) {
        overlayEyebrow.textContent = "Blueprint Complete";
        overlayTitle.textContent = activeLevel.name;
        overlayDesc.textContent = `Score: ${score}  •  Time: ${formatTime(levelTimer)}  •  Compasses: ${collected}/${total}`;
        nextLevelBtn.textContent = "Continue";
      } else {
        overlayEyebrow.textContent = "The Plaster Guardian Defeated";
        overlayTitle.textContent = "Master Architect of the Grand Dome";
        overlayDesc.textContent = `Final Score: ${score}  •  Time: ${formatTime(levelTimer)}  •  Compasses: ${collected}/${total}  •  Credits: Fresco Theodolite (HTML5 Canvas)`;
        nextLevelBtn.textContent = "Play Again";
      }
        nextLevelBtn.textContent = "Play Again";
      }
      levelOverlay.classList.remove("hidden");
    }
  }

  // ==================== RENDERING ====================

  function drawGrandDomeBackground() {
    const px = (player.x - WIDTH / 2) * 0.04;
    const py = (player.y - HEIGHT / 2) * 0.02;

    // Celestial Renaissance dome vault
    const vault = ctx.createRadialGradient(WIDTH / 2 - px * 0.5, 90 - py * 0.5, 40, WIDTH / 2, HEIGHT / 2, 760);
    vault.addColorStop(0, "#3b2c4a");
    vault.addColorStop(0.35, "#1f1833");
    vault.addColorStop(0.75, "#120e21");
    vault.addColorStop(1, "#090710");
    ctx.fillStyle = vault;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Volumetric sunbeams from the oculus
    ctx.save();
    for (let i = -2; i <= 2; i++) {
      const beamX = WIDTH / 2 + i * 160 - px * 0.8 + Math.sin(elapsedTime * 0.4 + i) * 18;
      const grad = ctx.createLinearGradient(WIDTH / 2 - px * 0.4, 0, beamX, HEIGHT);
      grad.addColorStop(0, "rgba(255, 224, 140, 0.14)");
      grad.addColorStop(1, "rgba(255, 224, 140, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(WIDTH / 2 - 45 - px * 0.4, 0);
      ctx.lineTo(WIDTH / 2 + 45 - px * 0.4, 0);
      ctx.lineTo(beamX + 120, HEIGHT);
      ctx.lineTo(beamX - 120, HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Golden mosaic cupola rings (far parallax)
    ctx.save();
    ctx.strokeStyle = "rgba(212, 175, 55, 0.22)";
    ctx.lineWidth = 2;
    for (let r = 140; r <= 560; r += 85) {
      ctx.beginPath();
      ctx.arc(WIDTH / 2 - px * 0.4, 110 - py * 0.4, r, 0, Math.PI, false);
      ctx.stroke();
    }
    ctx.restore();

    // Massive receding Renaissance arches (mid parallax)
    ctx.save();
    ctx.strokeStyle = "rgba(180, 140, 80, 0.22)";
    ctx.lineWidth = 10;
    for (let i = 0; i < 5; i++) {
      const ax = 120 + i * 240 - px * 1.1;
      ctx.beginPath();
      ctx.arc(ax, 360, 110, Math.PI, 0, false);
      ctx.stroke();
      ctx.fillStyle = "rgba(45, 34, 52, 0.45)";
      ctx.fillRect(ax - 115, 360, 14, HEIGHT - 360);
      ctx.fillRect(ax + 101, 360, 14, HEIGHT - 360);
    }
    ctx.restore();

    // Pulsing golden sconces
    const glow = 0.5 + 0.5 * Math.sin(elapsedTime * 3.2);
    for (let i = 0; i < 4; i++) {
      const lx = 240 + i * 240 - px * 1.1;
      const ly = 370;
      const rad = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36 + glow * 10);
      rad.addColorStop(0, "rgba(255, 220, 120, 0.7)");
      rad.addColorStop(1, "rgba(255, 180, 60, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(lx, ly, 46, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating dust motes
    for (const m of ambientMotes) {
      ctx.fillStyle = `rgba(255, 228, 160, ${m.alpha * 1.25})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBackground() {
    if (currentLevelIndex === 4) {
      drawGrandDomeBackground();
      return;
    }
    // Warm Tuscan twilight sky
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#191526");
    sky.addColorStop(0.45, "#2f2438");
    sky.addColorStop(0.82, "#593b3b");
    sky.addColorStop(1, "#120e16");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle architectural drafting grid
    ctx.strokeStyle = "rgba(212, 175, 55, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }

    // Grand Dome Ribs Silhouette in background
    ctx.save();
    ctx.strokeStyle = "rgba(245, 230, 200, 0.08)";
    ctx.lineWidth = 3;
    const cx = WIDTH / 2;
    const baseY = HEIGHT - 40;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 170, baseY);
      ctx.quadraticCurveTo(cx + i * 145, 180, cx, 55);
      ctx.stroke();
    }

    // Concentric oculus rings
    ctx.strokeStyle = "rgba(212, 175, 55, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 55, 110, 0, Math.PI, false);
    ctx.stroke();
    ctx.restore();

    // Warm sunbeam / oculus glow
    const glow = ctx.createRadialGradient(WIDTH / 2, 50, 20, WIDTH / 2, 220, 480);
    glow.addColorStop(0, "rgba(243, 212, 120, 0.16)");
    glow.addColorStop(1, "rgba(243, 212, 120, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Ambient dust motes
    for (const m of ambientMotes) {
      ctx.fillStyle = `rgba(243, 212, 120, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Deep Chasm abyssal mist at bottom
    const chasm = ctx.createLinearGradient(0, HEIGHT - 95, 0, HEIGHT);
    chasm.addColorStop(0, "rgba(10, 8, 14, 0)");
    chasm.addColorStop(1, "rgba(8, 6, 12, 0.92)");
    ctx.fillStyle = chasm;
    ctx.fillRect(0, HEIGHT - 95, WIDTH, 95);
  }

  function drawArchitecture() {
    if (!activeLevel) return;

    ctx.save();
    // Background Renaissance stone arches
    ctx.strokeStyle = "rgba(180, 160, 132, 0.16)";
    ctx.lineWidth = 14;
    for (let x = 140; x <= 1060; x += 230) {
      ctx.beginPath();
      ctx.arc(x, 420, 85, Math.PI, 0, false);
      ctx.stroke();

      // Arch pillars
      ctx.fillStyle = "rgba(140, 124, 104, 0.14)";
      ctx.fillRect(x - 92, 420, 14, 280);
      ctx.fillRect(x + 78, 420, 14, 280);
    }

    // Decorative columns & wooden support beams under platforms
    for (const p of activeLevel.platforms) {
      if (p.type === "stone" && p.y < 600) {
        // Classical stone columns beneath elevated stone scaffolds
        const colW = 16;
        const leftX = p.x + 14;
        const rightX = p.x + p.w - 14 - colW;
        const colTop = p.y + p.h;
        const colH = HEIGHT - colTop;

        for (const cx of [leftX, rightX]) {
          ctx.fillStyle = "rgba(122, 108, 89, 0.55)";
          ctx.fillRect(cx, colTop, colW, colH);
          // Gilded capital
          ctx.fillStyle = "rgba(212, 175, 55, 0.55)";
          ctx.fillRect(cx - 3, colTop, colW + 6, 5);
        }
      } else if (p.type === "wood") {
        // Diagonal wooden support beams
        ctx.strokeStyle = "rgba(92, 56, 30, 0.7)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p.x + 16, p.y + p.h);
        ctx.lineTo(p.x + 42, p.y + p.h + 32);
        ctx.moveTo(p.x + p.w - 16, p.y + p.h);
        ctx.lineTo(p.x + p.w - 42, p.y + p.h + 32);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawNetworkBlueprints() {
    if (!activeLevel) return;

    ctx.save();
    ctx.font = "10px Cinzel, serif";
    ctx.textAlign = "center";
    for (const connection of activeLevel.connections) {
      if (connection.built) continue;
      const from = activeLevel.viaductNodes[connection.from];
      const to = activeLevel.viaductNodes[connection.to];
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      ctx.strokeStyle = "rgba(243, 212, 120, 0.2)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 8]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(245, 230, 200, 0.55)";
      ctx.fillText(`${connection.from + 1}-${connection.to + 1}`, midX, midY - 8);
    }
    ctx.restore();
  }

  function drawLaserBridges() {
    if (!activeLevel) return;

    for (const [index, bridge] of activeLevel.bridges.entries()) {
      const endX = bridge.x1 + (bridge.x2 - bridge.x1) * bridge.animation;
      const endY = bridge.y1 + (bridge.y2 - bridge.y1) * bridge.animation;
      const pulse = 0.82 + Math.sin(elapsedTime * 5 + index) * 0.18;

      ctx.save();
      ctx.lineCap = "round";
      ctx.globalAlpha = bridge.animation;
      ctx.shadowColor = "rgba(243, 212, 120, 0.95)";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = `rgba(243, 212, 120, ${pulse})`;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(bridge.x1, bridge.y1);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.shadowBlur = 5;
      ctx.strokeStyle = "#fff8dc";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bridge.x1, bridge.y1);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      const flow = (elapsedTime * 0.55 + index * 0.31) % Math.max(bridge.animation, 0.01);
      const particleX = bridge.x1 + (bridge.x2 - bridge.x1) * flow;
      const particleY = bridge.y1 + (bridge.y2 - bridge.y1) * flow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(particleX, particleY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGates() {
    if (!activeLevel) return;

    for (const gate of activeLevel.gates) {
      const slide = gate.openProgress * (gate.h + 12);
      const panelHeight = gate.h * (1 - gate.openProgress);
      if (panelHeight <= 0) continue;

      ctx.save();
      ctx.fillStyle = "rgba(21, 17, 22, 0.94)";
      ctx.strokeStyle = gateIsUnlocked(gate) ? "#f3d478" : "#8c7c68";
      ctx.lineWidth = 3;
      ctx.fillRect(gate.x, gate.y - slide, gate.w, panelHeight);
      ctx.strokeRect(gate.x, gate.y - slide, gate.w, panelHeight);

      ctx.strokeStyle = "rgba(212, 175, 55, 0.7)";
      ctx.lineWidth = 2;
      const bars = Math.max(2, Math.floor(gate.w / 14));
      for (let i = 1; i < bars; i++) {
        const x = gate.x + (gate.w * i) / bars;
        ctx.beginPath();
        ctx.moveTo(x, gate.y - slide);
        ctx.lineTo(x, gate.y - slide + panelHeight);
        ctx.stroke();
      }

      if (panelHeight > 18) {
        ctx.fillStyle = "#f5e6c8";
        ctx.font = "9px Cinzel, serif";
        ctx.textAlign = "center";
        ctx.fillText(gateIsUnlocked(gate) ? "OPENING" : "SEALED", gate.x + gate.w / 2, gate.y - slide - 6);
      }
      ctx.restore();
    }
  }

  function drawMovingObjects() {
    if (!activeLevel) return;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 14);

    // 1. Wooden lifts
    for (const lift of activeLevel.movingPlatforms) {
      // Guide rail
      ctx.save();
      ctx.strokeStyle = "rgba(212, 175, 55, 0.28)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(lift.startX + lift.w / 2, lift.startY + lift.h / 2);
      ctx.lineTo(lift.endX + lift.w / 2, lift.endY + lift.h / 2);
      ctx.stroke();
      ctx.restore();

      // Wooden lift body
      ctx.fillStyle = "#8a5a32";
      ctx.fillRect(lift.x, lift.y, lift.w, lift.h);
      ctx.fillStyle = "#b57c46";
      ctx.fillRect(lift.x, lift.y, lift.w, 5);
      ctx.strokeStyle = lift.warning
        ? `rgba(255, 196, 64, ${0.55 + pulse * 0.45})`
        : "rgba(42, 24, 12, 0.85)";
      ctx.lineWidth = lift.warning ? 3 : 1.5;
      ctx.strokeRect(lift.x, lift.y, lift.w, lift.h);

      // Brass corner rivets
      ctx.fillStyle = lift.warning ? "#ffd54f" : "#d4af37";
      ctx.fillRect(lift.x + 4, lift.y + 4, 5, 5);
      ctx.fillRect(lift.x + lift.w - 9, lift.y + 4, 5, 5);
    }

    // 2. Rotating platforms
    for (const rot of activeLevel.rotatingPlatforms) {
      // Orbit guide
      ctx.save();
      ctx.strokeStyle = "rgba(212, 175, 55, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(rot.cx, rot.cy, rot.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Spoke & hub
      ctx.strokeStyle = "rgba(130, 95, 55, 0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rot.cx, rot.cy);
      ctx.lineTo(rot.x + rot.w / 2, rot.y + rot.h / 2);
      ctx.stroke();

      ctx.fillStyle = rot.warning ? `rgba(255, 196, 64, ${0.6 + pulse * 0.4})` : "#d4af37";
      ctx.beginPath();
      ctx.arc(rot.cx, rot.cy, 6, 0, Math.PI * 2);
      ctx.fill();

      // Platform
      ctx.fillStyle = "#7d522d";
      ctx.fillRect(rot.x, rot.y, rot.w, rot.h);
      ctx.fillStyle = "#a6703d";
      ctx.fillRect(rot.x, rot.y, rot.w, 4);
      ctx.strokeStyle = "rgba(42, 24, 12, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rot.x, rot.y, rot.w, rot.h);
    }

    // 3. Swinging construction beams
    for (const beam of activeLevel.swingingBeams) {
      // Swing arc warning guide
      ctx.save();
      ctx.strokeStyle = beam.warning
        ? `rgba(255, 110, 64, ${0.35 + pulse * 0.4})`
        : "rgba(255, 140, 80, 0.16)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(
        beam.pivotX,
        beam.pivotY,
        beam.length - beam.beamH / 2,
        Math.PI / 2 - beam.maxAngle,
        Math.PI / 2 + beam.maxAngle
      );
      ctx.stroke();
      ctx.restore();

      // Rope / chain
      const tipX = beam.pivotX + Math.sin(beam.angle) * (beam.length - beam.beamH);
      const tipY = beam.pivotY + Math.cos(beam.angle) * (beam.length - beam.beamH);
      ctx.strokeStyle = "#5c4a38";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(beam.pivotX, beam.pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Pivot beacon
      ctx.fillStyle = beam.warning ? `rgba(255, 95, 55, ${0.65 + pulse * 0.35})` : "#d4af37";
      ctx.beginPath();
      ctx.arc(beam.pivotX, beam.pivotY, beam.warning ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();

      // Timber beam
      ctx.save();
      ctx.translate(beam.pivotX, beam.pivotY);
      ctx.rotate(-beam.angle);
      ctx.fillStyle = "#6e4423";
      ctx.fillRect(-beam.beamW / 2, beam.length - beam.beamH, beam.beamW, beam.beamH);
      ctx.strokeStyle = beam.warning
        ? `rgba(255, 110, 64, ${0.6 + pulse * 0.4})`
        : "#2b190c";
      ctx.lineWidth = beam.warning ? 3 : 2;
      ctx.strokeRect(-beam.beamW / 2, beam.length - beam.beamH, beam.beamW, beam.beamH);
      ctx.restore();
    }

    // 4. Moving stone blocks
    for (const block of activeLevel.movingBlocks) {
      // Track
      ctx.save();
      ctx.strokeStyle = "rgba(168, 152, 130, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(block.startX + block.w / 2, block.startY + block.h / 2);
      ctx.lineTo(block.endX + block.w / 2, block.endY + block.h / 2);
      ctx.stroke();
      ctx.restore();

      // Stone block body
      const grad = ctx.createLinearGradient(block.x, block.y, block.x, block.y + block.h);
      grad.addColorStop(0, "#9c8d78");
      grad.addColorStop(1, "#5c5042");
      ctx.fillStyle = grad;
      ctx.fillRect(block.x, block.y, block.w, block.h);

      ctx.strokeStyle = block.warning
        ? `rgba(255, 120, 60, ${0.6 + pulse * 0.4})`
        : "rgba(35, 28, 22, 0.7)";
      ctx.lineWidth = block.warning ? 3.5 : 2;
      ctx.strokeRect(block.x, block.y, block.w, block.h);

      if (block.warning) {
        ctx.fillStyle = `rgba(255, 196, 64, ${0.7 + pulse * 0.3})`;
        ctx.font = "bold 16px Cinzel, serif";
        ctx.textAlign = "center";
        ctx.fillText("!", block.x + block.w / 2, block.y + block.h / 2 + 6);
      }
    }
  }

  function drawBoss() {
    const boss = activeLevel && activeLevel.boss;
    if (!boss || boss.state === "defeated") return;

    const bob = Math.sin(elapsedTime * 2.2) * 8;
    const bx = boss.x;
    const by = boss.y + bob;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 14);

    // Protective barrier rings (1 per remaining HP)
    for (let i = 0; i < boss.hp; i++) {
      ctx.save();
      ctx.strokeStyle = boss.state === "telegraph"
        ? `rgba(255, 110, 64, ${0.45 + pulse * 0.45})`
        : "rgba(212, 175, 55, 0.45)";
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(bx, by, 54 + i * 14, elapsedTime * (i % 2 === 0 ? 0.8 : -0.8), elapsedTime * (i % 2 === 0 ? 0.8 : -0.8) + Math.PI * 1.6);
      ctx.stroke();
      ctx.restore();
    }

    // Guardian architectural body
    ctx.save();
    ctx.fillStyle = boss.hitFlash > 0 ? "#fff2c6" : "#b8a892";
    ctx.strokeStyle = boss.state === "telegraph" ? "#ff6b4a" : "#3a3026";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, by - 42);
    ctx.lineTo(bx + 36, by - 12);
    ctx.lineTo(bx + 24, by + 38);
    ctx.lineTo(bx - 24, by + 38);
    ctx.lineTo(bx - 36, by - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = boss.state === "telegraph" ? "#ff5232" : "#ffd54f";
    ctx.fillRect(bx - 16, by - 10, 10, 6);
    ctx.fillRect(bx + 6, by - 10, 10, 6);
    ctx.restore();

    // Boss Health Bar at top center
    const barW = 240;
    const barX = WIDTH / 2 - barW / 2;
    const barY = 18;
    ctx.fillStyle = "rgba(18, 14, 24, 0.82)";
    ctx.fillRect(barX - 4, barY - 4, barW + 8, 22);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(barX, barY, (barW * boss.hp) / boss.maxHp, 14);
    ctx.strokeStyle = "rgba(255, 224, 140, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, barW, 14);
    ctx.fillStyle = "#f5e6c8";
    ctx.font = "bold 11px Cinzel, serif";
    ctx.textAlign = "center";
    ctx.fillText(boss.name.toUpperCase(), WIDTH / 2, barY + 30);
  }

  function drawCheckpoints() {
    if (!activeLevel || !activeLevel.checkpoints) return;
    for (const cp of activeLevel.checkpoints) {
      // Pedestal post
      ctx.fillStyle = "#5c5042";
      ctx.fillRect(cp.x - 4, cp.y - 38, 8, 38);
      // Lantern / banner head
      ctx.fillStyle = cp.activated ? "#ffd54f" : "#8c7c68";
      ctx.beginPath();
      ctx.arc(cp.x, cp.y - 42, 8, 0, Math.PI * 2);
      ctx.fill();
      if (cp.activated) {
        ctx.strokeStyle = "rgba(255, 213, 79, 0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y - 42, 13 + Math.sin(elapsedTime * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawTimedBridgeTimers() {
    if (!activeLevel) return;
    for (const bridge of activeLevel.bridges) {
      if (bridge.timeRemaining === undefined) continue;
      const midX = (bridge.x1 + bridge.x2) / 2;
      const midY = (bridge.y1 + bridge.y2) / 2 - 18;
      const ratio = Math.max(0, bridge.timeRemaining / bridge.maxTime);
      const urgent = bridge.timeRemaining < 3.0;

      ctx.fillStyle = "rgba(20, 16, 12, 0.78)";
      ctx.fillRect(midX - 24, midY - 8, 48, 16);
      ctx.fillStyle = urgent ? "#ff6b4a" : "#ffd54f";
      ctx.fillRect(midX - 22, midY - 6, 44 * ratio, 4);
      ctx.font = "bold 10px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(`${bridge.timeRemaining.toFixed(1)}s`, midX, midY + 6);
    }
  }

  function drawPlatforms() {
    if (!activeLevel) return;

    for (const p of activeLevel.platforms) {
      if (p.collapsed) continue;
      if (p.type === "stone") {
        // Carved limestone scaffold
        const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        grad.addColorStop(0, "#a89882");
        grad.addColorStop(0.2, "#8c7c68");
        grad.addColorStop(1, "#574b3e");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Mortar block lines
        ctx.strokeStyle = "rgba(35, 28, 22, 0.35)";
        ctx.lineWidth = 1.5;
        const rowH = 24;
        for (let y = p.y + rowH; y < p.y + p.h; y += rowH) {
          ctx.beginPath();
          ctx.moveTo(p.x, y);
          ctx.lineTo(p.x + p.w, y);
          ctx.stroke();
        }
        for (let x = p.x + 40; x < p.x + p.w; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, p.y);
          ctx.lineTo(x, p.y + Math.min(p.h, 48));
          ctx.stroke();
        }

        // Golden cornice trim on top
        ctx.fillStyle = "#d4af37";
        ctx.fillRect(p.x, p.y, p.w, 4);
        ctx.strokeStyle = "#3a2f24";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      } else if (p.type === "wood") {
        // Wooden timber platform
        ctx.fillStyle = "#7a4e2d";
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Top highlight
        ctx.fillStyle = "#9c673e";
        ctx.fillRect(p.x, p.y, p.w, 5);

        // Wood grain & rivets
        ctx.strokeStyle = "#462a16";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        ctx.fillStyle = "#d4af37";
        ctx.beginPath();
        ctx.arc(p.x + 10, p.y + p.h / 2, 2.5, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 10, p.y + p.h / 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === "unstable") {
        const progress = p.triggered ? Math.min(1, 1 - p.timer / 2.0) : 0;
        const shakeX = p.triggered ? (Math.random() - 0.5) * (2 + progress * 6) : 0;
        const shakeY = p.triggered ? (Math.random() - 0.5) * (1 + progress * 3) : 0;
        const px = p.x + shakeX;
        const py = p.y + shakeY;

        ctx.save();
        // Color shifts from weathered stone to warning crimson-amber
        const r = Math.round(148 + progress * 60);
        const g = Math.round(128 - progress * 60);
        const b = Math.round(104 - progress * 55);
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(px, py, p.w, p.h);

        ctx.strokeStyle = "#3a241e";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px, py, p.w, p.h);

        // Cracks appear and deepen during countdown
        if (progress > 0.05) {
          ctx.strokeStyle = `rgba(30, 12, 10, ${0.45 + progress * 0.5})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(px + p.w * 0.25, py);
          ctx.lineTo(px + p.w * 0.3, py + p.h * 0.55);
          ctx.lineTo(px + p.w * 0.22, py + p.h);
          if (progress > 0.45) {
            ctx.moveTo(px + p.w * 0.65, py);
            ctx.lineTo(px + p.w * 0.6, py + p.h * 0.6);
            ctx.lineTo(px + p.w * 0.7, py + p.h);
          }
          ctx.stroke();
        }
        // Countdown indicator above triggered unstable tile
        if (p.triggered) {
          ctx.fillStyle = "#ffb4a2";
          ctx.font = "bold 12px Cinzel, serif";
          ctx.textAlign = "center";
          ctx.fillText(`${Math.max(0, p.timer).toFixed(1)}s`, px + p.w / 2, py - 6);
        }
        ctx.restore();
      } else if (p.type === "laser") {
        // Solid glowing golden laser viaduct bridge
        const pulse = 0.8 + Math.sin(elapsedTime * 5) * 0.2;
        ctx.save();
        ctx.shadowColor = "rgba(243, 212, 120, 0.85)";
        ctx.shadowBlur = 16;
        ctx.fillStyle = `rgba(243, 212, 120, ${0.88 * pulse})`;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#fff8dc";
        ctx.fillRect(p.x, p.y + 3, p.w, p.h - 6);
        // Countdown indicator above triggered unstable tile
        if (p.triggered) {
          ctx.fillStyle = "#ffb4a2";
          ctx.font = "bold 12px Cinzel, serif";
          ctx.textAlign = "center";
          ctx.fillText(`${Math.max(0, p.timer).toFixed(1)}s`, px + p.w / 2, py - 6);
        }
        ctx.restore();
      }
    }
  }

  function drawCompasses() {
    if (!activeLevel) return;
    for (const c of activeLevel.compasses) {
      if (c.collected) continue;
      const bob = Math.sin(elapsedTime * 3.5 + c.x * 0.02) * 5;
      const cy = c.y + bob;

      ctx.save();
      ctx.translate(c.x, cy);

      // Soft golden halo
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
      halo.addColorStop(0, "rgba(243, 212, 120, 0.45)");
      halo.addColorStop(1, "rgba(243, 212, 120, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      // Golden drafting compass icon
      ctx.strokeStyle = "#f3d478";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-8, 10);
      ctx.moveTo(0, -10);
      ctx.lineTo(8, 10);
      ctx.stroke();

      ctx.fillStyle = "#d4af37";
      ctx.beginPath();
      ctx.arc(0, -10, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGoal() {
    if (!activeLevel) return;
    const g = activeLevel.goal;
    const cx = g.x + g.w / 2;
    const cy = g.y + g.h / 2;

    ctx.save();
    // Glowing beacon behind exit door
    const pulse = 0.75 + Math.sin(elapsedTime * 3) * 0.25;
    const beacon = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
    beacon.addColorStop(0, `rgba(243, 212, 120, ${0.42 * pulse})`);
    beacon.addColorStop(1, "rgba(243, 212, 120, 0)");
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();

    // Stone arch frame of the exit door
    ctx.fillStyle = "#8c7c68";
    ctx.fillRect(g.x - 4, g.y + 14, g.w + 8, g.h - 14);
    ctx.beginPath();
    ctx.arc(cx, g.y + 14, (g.w + 8) / 2, Math.PI, 0, false);
    ctx.fill();

    // Warm glowing arched doorway
    const doorGrad = ctx.createLinearGradient(0, g.y, 0, g.y + g.h);
    doorGrad.addColorStop(0, "#f7df94");
    doorGrad.addColorStop(1, "#b88628");
    ctx.fillStyle = doorGrad;
    ctx.fillRect(g.x + 4, g.y + 18, g.w - 8, g.h - 18);
    ctx.beginPath();
    ctx.arc(cx, g.y + 18, (g.w - 8) / 2, Math.PI, 0, false);
    ctx.fill();

    // Gilded door trim & threshold
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 2;
    ctx.strokeRect(g.x + 4, g.y + 18, g.w - 8, g.h - 18);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(g.x - 6, g.y + g.h - 4, g.w + 12, 4);
    ctx.restore();
  }

  function drawPlayer() {
    if (gameState === "MENU") return;

    const cx = player.x + player.w / 2;
    const bottomY = player.y + player.h;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(player.facing * player.squashX, player.squashY);

    // Animation parameters
    let bob = 0;
    let legSwing = 0;
    let armSwing = 0;
    let capeAngle = 0;

    if (player.animState === "idle") {
      bob = Math.sin(player.animTimer * 3.2) * 1.5;
      capeAngle = Math.sin(player.animTimer * 2.2) * 0.06;
    } else if (player.animState === "walk") {
      bob = Math.abs(Math.sin(player.animTimer * 12)) * -3;
      legSwing = Math.sin(player.animTimer * 12) * 7;
      armSwing = -Math.sin(player.animTimer * 12) * 6;
      capeAngle = -0.18 + Math.sin(player.animTimer * 12) * 0.08;
    } else if (player.animState === "jump") {
      capeAngle = -0.35;
      bob = -2;
    } else if (player.animState === "fall") {
      capeAngle = 0.25;
      bob = 1;
    } else if (player.animState === "land") {
      bob = 4;
      capeAngle = 0.08;
    }

    // Architect's Crimson/Burgundy Cape
    ctx.save();
    ctx.translate(-4, -32 + bob);
    ctx.rotate(capeAngle);
    ctx.fillStyle = "#8c2d38";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-13, 22);
    ctx.lineTo(-3, 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Legs
    ctx.strokeStyle = "#2b242c";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    if (player.animState === "jump") {
      // Tucked knees while rising
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(-7, -5);
      ctx.moveTo(4, -14);
      ctx.lineTo(8, -7);
      ctx.stroke();
    } else if (player.animState === "fall") {
      // Extended legs bracing for landing
      ctx.beginPath();
      ctx.moveTo(-4, -14);
      ctx.lineTo(-6, -1);
      ctx.moveTo(4, -14);
      ctx.lineTo(6, -1);
      ctx.stroke();
    } else if (player.animState === "land") {
      // Bent knees on impact
      ctx.beginPath();
      ctx.moveTo(-4, -11);
      ctx.lineTo(-7, -2);
      ctx.moveTo(4, -11);
      ctx.lineTo(7, -2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4, -14 + bob * 0.3);
      ctx.lineTo(-4 - legSwing, -2);
      ctx.moveTo(4, -14 + bob * 0.3);
      ctx.lineTo(4 + legSwing, -2);
      ctx.stroke();
    }

    // Tunic / Torso
    ctx.fillStyle = "#d8c8ad";
    ctx.fillRect(-9, -34 + bob, 18, 21);
    // Golden sash
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(-9, -19 + bob, 18, 4);

    // Head
    ctx.fillStyle = "#f0d2b6";
    ctx.beginPath();
    ctx.arc(0, -40 + bob, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Renaissance Architect Beret
    ctx.fillStyle = "#6e222b";
    ctx.beginPath();
    ctx.ellipse(0, -46 + bob, 10, 4.5, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#1f181c";
    ctx.beginPath();
    ctx.arc(3.5, -40.5 + bob, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Arm + Brass Theodolite
    ctx.strokeStyle = "#c9b697";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2, -30 + bob);
    ctx.lineTo(8 + armSwing * 0.5, -21 + bob);
    ctx.stroke();

    ctx.fillStyle = "#f3d478";
    ctx.beginPath();
    ctx.arc(10 + armSwing * 0.5, -21 + bob, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTargetNode() {
    if (!activeLevel || !activeLevel.viaductNodes) return;

    for (const [index, node] of activeLevel.viaductNodes.entries()) {
      const connected = activeLevel.connections.some((connection) =>
        connection.built && (connection.from === index || connection.to === index)
      );
      const state = connected ? "LINKED" : node.activated ? "READY" : "DORMANT";
      ctx.save();
      ctx.translate(node.x, node.y);

      if (node.activated) {
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, node.r * 2.2);
        glow.addColorStop(0, "rgba(243, 212, 120, 0.38)");
        glow.addColorStop(1, "rgba(243, 212, 120, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, node.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer mosaic ring
      ctx.strokeStyle = node.activated ? "#f3d478" : "rgba(212, 175, 55, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, node.r, 0, Math.PI * 2);
      ctx.stroke();

      // Charge progress arc
      if (node.charge > 0 && !node.activated) {
        ctx.strokeStyle = "#ff6b4a";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, node.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * node.charge);
        ctx.stroke();
      }

      // Inner plaster-mosaic medallion
      ctx.fillStyle = node.activated ? "#f3d478" : "#8c2d38";
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = node.activated ? "#f5e6c8" : "rgba(245, 230, 200, 0.8)";
      ctx.font = "bold 9px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(`N${index + 1} ${state}`, 0, node.r + 15);
      ctx.restore();
    }

    // Success indicator when bridge is completed
    if (bridgeSuccessTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, bridgeSuccessTimer);
      ctx.fillStyle = "rgba(20, 16, 24, 0.85)";
      ctx.strokeStyle = "#f3d478";
      ctx.lineWidth = 1.5;
      ctx.fillRect(WIDTH / 2 - 150, 118, 300, 36);
      ctx.strokeRect(WIDTH / 2 - 150, 118, 300, 36);
      ctx.fillStyle = "#f3d478";
      ctx.font = "bold 14px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText("VIADUCT BRIDGE FORMED", WIDTH / 2, 141);
      ctx.restore();
    } else if (bridgeFailedTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, bridgeFailedTimer * 4);
      ctx.fillStyle = "rgba(40, 16, 18, 0.85)";
      ctx.strokeStyle = "#ff6b4a";
      ctx.lineWidth = 1.5;
      ctx.fillRect(WIDTH / 2 - 185, 118, 370, 34);
      ctx.strokeRect(WIDTH / 2 - 185, 118, 370, 34);
      ctx.fillStyle = "#ffb4a2";
      ctx.font = "bold 12px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(bridgeFailedText, WIDTH / 2, 139);
      ctx.restore();
    }
  }

  function drawLaserSight() {
    const isAiming = theodoliteActive || keys.aim || mouse.rightDown;
    if (gameState !== "PLAYING" || !isAiming) return;
    const ox = player.x + player.w / 2;
    const oy = player.y + 22;
    const dx = mouse.x - ox;
    const dy = mouse.y - oy;
    const angle = Math.atan2(dy, dx);
    const len = Math.hypot(dx, dy) || 1;
    const endX = ox + (dx / len) * 900;
    const endY = oy + (dy / len) * 900;
    const isAligned = Boolean(alignedNode);

    ctx.save();
    // Rotating brass theodolite device at player
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(0, -3, 16, 6);
    ctx.fillStyle = isAligned ? "#6ee7b7" : "#ff6b4a";
    ctx.beginPath();
    ctx.arc(16, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Laser aiming line
    ctx.strokeStyle = isAligned ? "rgba(110, 231, 183, 0.9)" : "rgba(255, 92, 64, 0.78)";
    ctx.lineWidth = isAligned ? 2.8 : 2;
    ctx.setLineDash(isAligned ? [] : [10, 6]);
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(angle) * 16, oy + Math.sin(angle) * 16);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reticle at cursor
    ctx.strokeStyle = isAligned ? "#6ee7b7" : "#f3d478";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, isAligned ? 11 : 8, 0, Math.PI * 2);
    ctx.stroke();

    if (isAligned) {
      ctx.fillStyle = "#6ee7b7";
      ctx.font = "bold 11px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText("ALIGNED", mouse.x, mouse.y - 16);
    }
    ctx.restore();
  }

  function drawPlasterZones() {
    if (!activeLevel || !activeLevel.plasterZones) return;
    for (const z of activeLevel.plasterZones) {
      ctx.save();
      if (z.phase === "wet") {
        ctx.fillStyle = "rgba(235, 232, 224, 0.45)";
        ctx.fillRect(z.x, z.y, z.w, z.h);
      } else if (z.phase === "warning") {
        const pulse = 0.5 + Math.sin(elapsedTime * 14) * 0.4;
        ctx.fillStyle = `rgba(245, 220, 180, ${0.5 + pulse * 0.3})`;
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.strokeStyle = "#f3d478";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(z.x, z.y, z.w, z.h);

        // Drying progress bar
        const pct = 1 - z.timer / 1.5;
        ctx.fillStyle = "rgba(20, 16, 24, 0.75)";
        ctx.fillRect(z.x, z.y - 10, z.w, 4);
        ctx.fillStyle = "#f3d478";
        ctx.fillRect(z.x, z.y - 10, z.w * pct, 4);
      } else if (z.phase === "active") {
        // Hardened caustic lime plaster with cracks
        ctx.fillStyle = "#f5f2eb";
        ctx.fillRect(z.x, z.y - 2, z.w, z.h + 2);
        ctx.strokeStyle = "#ff6b4a";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(z.x, z.y - 2, z.w, z.h + 2);

        // Cracks
        ctx.strokeStyle = "rgba(90, 40, 35, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(z.x + z.w * 0.2, z.y - 2);
        ctx.lineTo(z.x + z.w * 0.35, z.y + z.h);
        ctx.moveTo(z.x + z.w * 0.7, z.y - 2);
        ctx.lineTo(z.x + z.w * 0.6, z.y + z.h);
        ctx.stroke();

        // Active timer bar
        const pct = z.timer / 2.5;
        ctx.fillStyle = "rgba(20, 16, 24, 0.75)";
        ctx.fillRect(z.x, z.y - 10, z.w, 4);
        ctx.fillStyle = "#ff6b4a";
        ctx.fillRect(z.x, z.y - 10, z.w * pct, 4);
      }
      ctx.restore();
    }
  }

  function render() {
    drawBackground();
    drawArchitecture();
    drawNetworkBlueprints();
    drawPlatforms();
    drawMovingObjects();
    drawCheckpoints();
    drawTimedBridgeTimers();
    drawBoss();
    drawLaserBridges();
    drawPlasterZones();
    drawCompasses();
    drawTargetNode();
    drawGoal();
    drawGates();
    drawLaserSight();
    drawPlayer();
    drawParticles();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.033, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Initialize
  initAmbientMotes();
  loadLevel(0);
  requestAnimationFrame(loop);
})();

(() => {
  "use strict";

  const CANVAS_W = 1200;
  const CANVAS_H = 760;
  const GRAVITY = 1480;
  const STORAGE_KEY = "ceramic_astrolabe_unlocked_v1";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // ---------- DOM References ----------
  const hudTop = document.getElementById("hud-top");
  const hudBottom = document.getElementById("hud-bottom");
  const hudLevel = document.getElementById("hud-level");
  const hudTimer = document.getElementById("hud-timer");
  const hudScore = document.getElementById("hud-score");
  const hudHealth = document.getElementById("hud-health");
  const hudObjective = document.getElementById("hud-objective");
  const hudRings = document.getElementById("hud-rings");
  const hudToken = document.getElementById("hud-token");
  const hudProgressBar = document.getElementById("hud-progress-bar");
  const hudProgressText = document.getElementById("hud-progress-text");

  const overlays = {
    menu: document.getElementById("overlay-menu"),
    levels: document.getElementById("overlay-levels"),
    instructions: document.getElementById("overlay-instructions"),
    settings: document.getElementById("overlay-settings"),
    pause: document.getElementById("overlay-pause"),
    complete: document.getElementById("overlay-complete"),
    gameover: document.getElementById("overlay-gameover"),
  };

  // ---------- Audio Engine (Web Audio API) ----------
  const AudioEngine = {
    ctx: null,
    sfxEnabled: true,
    bgmEnabled: true,
    volume: 0.65,
    bgmTimer: null,
    bgmStep: 0,

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    },

    playTone(freq, duration = 0.12, type = "sine", gainVal = 0.18) {
      if (!this.sfxEnabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },

    playJump() {
      this.playTone(320, 0.12, "triangle", 0.15);
      setTimeout(() => this.playTone(460, 0.1, "triangle", 0.1), 40);
    },
    playPickup() { this.playTone(540, 0.1, "sine", 0.16); },
    playPlace() {
      this.playTone(440, 0.12, "triangle", 0.18);
      setTimeout(() => this.playTone(660, 0.16, "sine", 0.15), 70);
    },
    playRotate() { this.playTone(260, 0.06, "square", 0.07); },
    playAlignSuccess() {
      this.playTone(523.25, 0.14, "sine", 0.18);
      setTimeout(() => this.playTone(659.25, 0.14, "sine", 0.18), 90);
      setTimeout(() => this.playTone(783.99, 0.22, "sine", 0.2), 180);
    },
    playAlignFail() {
      this.playTone(210, 0.18, "sawtooth", 0.12);
      setTimeout(() => this.playTone(170, 0.22, "sawtooth", 0.12), 110);
    },
    playDamage() { this.playTone(140, 0.28, "sawtooth", 0.22); },
    playWind() { this.playTone(190, 0.35, "sine", 0.08); },
    playLevelWin() {
      [523, 659, 784, 1046].forEach((n, i) => {
        setTimeout(() => this.playTone(n, 0.24, "triangle", 0.18), i * 110);
      });
    },

    startBGM() {
      if (this.bgmTimer) return;
      const notes = [220, 261.63, 329.63, 293.66, 220, 392, 329.63, 261.63];
      this.bgmTimer = setInterval(() => {
        if (!this.bgmEnabled || state.mode !== "playing") return;
        this.init();
        if (!this.ctx) return;
        const freq = notes[this.bgmStep % notes.length];
        this.bgmStep++;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.035 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.7);
      }, 750);
    },
  };

  // ---------- Level Definitions (Exactly 3 Levels) ----------
  const LEVELS = [
    {
      id: 1,
      name: "Level 1: The First Alignment",
      subtitle: "One central astrolabe, 2 rotating rings, 3 star bearings, guarded platform.",
      windEnabled: false,
      cracksEnabled: false,
      skyTop: "#13172b",
      skyBottom: "#3a1b14",
      furnaces: [{ x: 140, y: 540 }, { x: 1060, y: 540 }],
      platforms: [
        { x: 40, y: 650, w: 1120, h: 42, guarded: true },
        { x: 140, y: 515, w: 220, h: 22, guarded: true },
        { x: 840, y: 515, w: 220, h: 22, guarded: true },
        { x: 450, y: 400, w: 300, h: 22, guarded: true },
      ],
      astrolabes: [
        {
          id: "A1",
          x: 600,
          y: 235,
          rings: [
            { label: "R1", radius: 92, angle: 40, target: 120, speed: 65, aligned: false },
            { label: "R2", radius: 62, angle: 210, target: 300, speed: 80, aligned: false },
          ],
        },
      ],
      pedestals: [
        { id: "P1", x: 250, y: 515, tokenId: null, astrolabeId: "A1" },
        { id: "P2", x: 600, y: 400, tokenId: null, astrolabeId: "A1" },
        { id: "P3", x: 950, y: 515, tokenId: null, astrolabeId: "A1" },
      ],
      tokens: [
        { id: "T1", label: "★1", x: 120, y: 620, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T2", label: "★2", x: 600, y: 620, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T3", label: "★3", x: 1080, y: 620, vx: 0, vy: 0, carried: false, placedOn: null },
      ],
      spawn: { x: 190, y: 590 },
    },
    {
      id: 2,
      name: "Level 2: The Storming Kiln",
      subtitle: "Interconnected nodes, 4 rings, guarded bridges, wind gusts & thermal cracks.",
      windEnabled: true,
      windInterval: 9.5,
      windDuration: 3.5,
      windForce: 250,
      cracksEnabled: true,
      crackInterval: 6.5,
      skyTop: "#1b1426",
      skyBottom: "#4b1f15",
      furnaces: [{ x: 100, y: 560 }, { x: 600, y: 560 }, { x: 1100, y: 560 }],
      platforms: [
        { x: 40, y: 660, w: 360, h: 38, guarded: true },
        { x: 440, y: 660, w: 320, h: 38, guarded: false },
        { x: 800, y: 660, w: 360, h: 38, guarded: true },
        { x: 160, y: 520, w: 230, h: 22, guarded: false },
        { x: 480, y: 430, w: 240, h: 22, guarded: true },
        { x: 810, y: 520, w: 230, h: 22, guarded: false },
      ],
      astrolabes: [
        {
          id: "A1",
          x: 340,
          y: 230,
          rings: [
            { label: "R1", radius: 80, angle: 15, target: 90, speed: 70, aligned: false },
            { label: "R2", radius: 52, angle: 140, target: 225, speed: 85, aligned: false },
          ],
        },
        {
          id: "A2",
          x: 860,
          y: 230,
          rings: [
            { label: "R3", radius: 80, angle: 260, target: 45, speed: 70, aligned: false },
            { label: "R4", radius: 52, angle: 90, target: 180, speed: 85, aligned: false },
          ],
        },
      ],
      pedestals: [
        { id: "P1", x: 275, y: 520, tokenId: null, astrolabeId: "A1" },
        { id: "P2", x: 600, y: 430, tokenId: null, astrolabeId: "A1" },
        { id: "P3", x: 925, y: 520, tokenId: null, astrolabeId: "A2" },
        { id: "P4", x: 980, y: 660, tokenId: null, astrolabeId: "A2" },
      ],
      tokens: [
        { id: "T1", label: "★1", x: 110, y: 630, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T2", label: "★2", x: 560, y: 630, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T3", label: "★3", x: 860, y: 630, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T4", label: "★4", x: 210, y: 490, vx: 0, vy: 0, carried: false, placedOn: null },
      ],
      spawn: { x: 150, y: 600 },
    },
    {
      id: 3,
      name: "Level 3: Twin Hearth Crucible",
      subtitle: "Twin astrolabes, 4 rings, exposed central causeway, fierce winds & fast cracks.",
      windEnabled: true,
      windInterval: 7.0,
      windDuration: 4.0,
      windForce: 320,
      cracksEnabled: true,
      crackInterval: 4.5,
      skyTop: "#140f24",
      skyBottom: "#5c1f14",
      furnaces: [{ x: 90, y: 560 }, { x: 600, y: 560 }, { x: 1110, y: 560 }],
      platforms: [
        { x: 40, y: 660, w: 280, h: 38, guarded: true },
        { x: 380, y: 620, w: 440, h: 26, guarded: false }, // Exposed central causeway
        { x: 880, y: 660, w: 280, h: 38, guarded: true },
        { x: 140, y: 500, w: 210, h: 22, guarded: false },
        { x: 475, y: 410, w: 250, h: 22, guarded: false },
        { x: 850, y: 500, w: 210, h: 22, guarded: false },
      ],
      astrolabes: [
        {
          id: "A1",
          x: 320,
          y: 220,
          rings: [
            { label: "R1", radius: 82, angle: 310, target: 60, speed: 75, aligned: false },
            { label: "R2", radius: 54, angle: 85, target: 210, speed: 90, aligned: false },
          ],
        },
        {
          id: "A2",
          x: 880,
          y: 220,
          rings: [
            { label: "R3", radius: 82, angle: 170, target: 315, speed: 75, aligned: false },
            { label: "R4", radius: 54, angle: 20, target: 135, speed: 90, aligned: false },
          ],
        },
      ],
      pedestals: [
        { id: "P1", x: 245, y: 500, tokenId: null, astrolabeId: "A1" },
        { id: "P2", x: 540, y: 410, tokenId: null, astrolabeId: "A1" },
        { id: "P3", x: 660, y: 410, tokenId: null, astrolabeId: "A2" },
        { id: "P4", x: 955, y: 500, tokenId: null, astrolabeId: "A2" },
        { id: "P5", x: 600, y: 620, tokenId: null, astrolabeId: "A1" },
      ],
      tokens: [
        { id: "T1", label: "★1", x: 100, y: 630, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T2", label: "★2", x: 420, y: 590, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T3", label: "★3", x: 780, y: 590, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T4", label: "★4", x: 1040, y: 630, vx: 0, vy: 0, carried: false, placedOn: null },
        { id: "T5", label: "★5", x: 190, y: 470, vx: 0, vy: 0, carried: false, placedOn: null },
      ],
      spawn: { x: 120, y: 600 },
    },
  ];

  // ---------- Game State ----------
  const state = {
    mode: "menu", // menu | playing | paused | complete | gameover
    unlockedLevel: Math.min(3, Math.max(1, Number(localStorage.getItem(STORAGE_KEY) || 1))),
    currentLevelIndex: 0,
    levelData: null,
    timeElapsed: 0,
    score: 0,
    health: 3,
    invulnTimer: 0,
    selectedRingIdx: 0,
    feedbackText: "",
    feedbackColor: "#ffd27d",
    feedbackTimer: 0,
    keys: {},
    particles: [],
    stars: Array.from({ length: 75 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * 440,
      r: 0.8 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
    })),
    wind: {
      active: false,
      warning: false,
      dir: 1,
      timer: 0,
    },
    cracks: [],
    crackSpawnTimer: 0,
    player: {
      x: 150,
      y: 550,
      w: 32,
      h: 48,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
      animTime: 0,
      carryingTokenId: null,
    },
  };

  // ---------- Helpers ----------
  function showOverlay(name) {
    Object.values(overlays).forEach((el) => el.classList.remove("active"));
    if (name && overlays[name]) overlays[name].classList.add("active");
    const playing = name === null;
    hudTop.classList.toggle("hidden", !playing);
    hudBottom.classList.toggle("hidden", !playing);
  }

  function setFeedback(text, color = "#ffd27d", duration = 1.8) {
    state.feedbackText = text;
    state.feedbackColor = color;
    state.feedbackTimer = duration;
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  function angleDiff(a, b) {
    let d = ((a - b) % 360 + 540) % 360 - 180;
    return Math.abs(d);
  }

  function getAllRings() {
    if (!state.levelData) return [];
    const list = [];
    state.levelData.astrolabes.forEach((a) => {
      a.rings.forEach((r) => list.push({ astrolabe: a, ring: r }));
    });
    return list;
  }

  // ---------- Level Loading ----------
  function startLevel(levelIndex) {
    state.currentLevelIndex = levelIndex;
    const template = LEVELS[levelIndex];
    state.levelData = JSON.parse(JSON.stringify(template));
    state.mode = "playing";
    state.timeElapsed = 0;
    state.health = 3;
    state.invulnTimer = 0;
    state.selectedRingIdx = 0;
    state.particles = [];
    state.cracks = [];
    state.crackSpawnTimer = template.cracksEnabled ? 2.5 : 999;
    state.wind = { active: false, warning: false, dir: 1, timer: template.windEnabled ? 4.5 : 999 };
    state.player = {
      x: template.spawn.x,
      y: template.spawn.y,
      w: 32,
      h: 48,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
      animTime: 0,
      carryingTokenId: null,
    };
    setFeedback(template.name, "#6ce5ff", 2.4);
    showOverlay(null);
    AudioEngine.startBGM();
    updateHUD();
  }

  function renderLevelCards() {
    const container = document.getElementById("level-cards");
    container.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const unlocked = idx + 1 <= state.unlockedLevel;
      const card = document.createElement("div");
      card.className = `level-card ${unlocked ? "" : "locked"}`;
      card.innerHTML = `
        <h3>${unlocked ? "★" : "🔒"} Level ${lvl.id}</h3>
        <p><strong>${lvl.name.replace(`Level ${lvl.id}: `, "")}</strong></p>
        <p>${lvl.subtitle}</p>
      `;
      if (unlocked) {
        card.addEventListener("click", () => startLevel(idx));
      }
      container.appendChild(card);
    });
  }

  // ---------- Input Handling ----------
  window.addEventListener("keydown", (e) => {
    state.keys[e.code] = true;

    if (e.code === "Escape" || e.code === "KeyP") {
      if (state.mode === "playing") {
        state.mode = "paused";
        showOverlay("pause");
      } else if (state.mode === "paused") {
        state.mode = "playing";
        showOverlay(null);
      }
      return;
    }

    if (state.mode !== "playing") return;

    if (e.code === "KeyR" && e.shiftKey) {
      startLevel(state.currentLevelIndex);
      return;
    }

    // Ring selection 1-4
    if (["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code)) {
      const idx = Number(e.code.replace("Digit", "")) - 1;
      const rings = getAllRings();
      if (idx < rings.length) {
        state.selectedRingIdx = idx;
        setFeedback(`Selected ${rings[idx].ring.label}`, "#6ce5ff", 1.0);
      }
    }

    // Token pickup / place
    if (e.code === "KeyE") {
      handleTokenInteraction();
    }

    // Confirm ring alignment
    if (e.code === "Enter" || e.code === "KeyF") {
      confirmRingAlignment();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  // ---------- Mechanics: Tokens & Astrolabe ----------
  function handleTokenInteraction() {
    const p = state.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;
    const tokens = state.levelData.tokens;
    const pedestals = state.levelData.pedestals;

    if (p.carryingTokenId) {
      const token = tokens.find((t) => t.id === p.carryingTokenId);
      // Check nearby empty pedestal
      const ped = pedestals.find((pd) => !pd.tokenId && Math.hypot(pd.x - px, pd.y - 16 - py) < 58);
      if (ped) {
        token.carried = false;
        token.placedOn = ped.id;
        token.x = ped.x;
        token.y = ped.y - 18;
        token.vx = 0;
        token.vy = 0;
        ped.tokenId = token.id;
        p.carryingTokenId = null;
        state.score += 100;
        AudioEngine.playPlace();
        spawnParticles(ped.x, ped.y - 18, "#6ce5ff", 16);
        setFeedback(`Placed ${token.label} on ${ped.id}!`, "#6ce5ff");
        checkLevelCompletion();
      } else {
        // Drop token
        token.carried = false;
        token.x = px + p.facing * 24;
        token.y = p.y + p.h - 14;
        token.vx = p.facing * 60;
        token.vy = -80;
        p.carryingTokenId = null;
        AudioEngine.playPickup();
      }
      return;
    }

    // Pick up nearby token (including repositioning from a pedestal)
    let closest = null;
    let bestDist = 56;
    for (const t of tokens) {
      const d = Math.hypot(t.x - px, t.y - py);
      if (d < bestDist) {
        bestDist = d;
        closest = t;
      }
    }
    if (closest) {
      if (closest.placedOn) {
        const oldPed = pedestals.find((pd) => pd.id === closest.placedOn);
        if (oldPed) oldPed.tokenId = null;
        closest.placedOn = null;
      }
      closest.carried = true;
      p.carryingTokenId = closest.id;
      AudioEngine.playPickup();
      setFeedback(`Carrying ${closest.label}`, "#ffd27d", 1.1);
    }
  }

  function confirmRingAlignment() {
    const rings = getAllRings();
    const item = rings[state.selectedRingIdx];
    if (!item) return;
    const { astrolabe, ring } = item;
    if (ring.aligned) {
      setFeedback(`${ring.label} already aligned!`, "#6ce5ff", 1.0);
      return;
    }
    const diff = angleDiff(ring.angle, ring.target);
    if (diff <= 14) {
      ring.angle = ring.target;
      ring.aligned = true;
      state.score += 150;
      AudioEngine.playAlignSuccess();
      spawnParticles(astrolabe.x, astrolabe.y, "#ffd27d", 24);
      setFeedback(`${ring.label} Aligned! (+150)`, "#7cff9b", 1.6);
      checkLevelCompletion();
    } else {
      AudioEngine.playAlignFail();
      setFeedback(`${ring.label} off by ${Math.round(diff)}° (need ≤ 14°)`, "#ff8a75", 1.5);
    }
  }

  function checkLevelCompletion() {
    const rings = getAllRings();
    const allRingsAligned = rings.every((r) => r.ring.aligned);
    const allPedestalsFilled = state.levelData.pedestals.every((pd) => pd.tokenId !== null);
    if (allRingsAligned && allPedestalsFilled) {
      state.mode = "complete";
      const timeBonus = Math.max(0, Math.round(300 - state.timeElapsed * 2));
      state.score += timeBonus;
      if (state.currentLevelIndex + 1 >= state.unlockedLevel && state.unlockedLevel < 3) {
        state.unlockedLevel = state.currentLevelIndex + 2;
        localStorage.setItem(STORAGE_KEY, String(state.unlockedLevel));
      }
      AudioEngine.playLevelWin();
      showCompleteOverlay();
    }
  }

  function showCompleteOverlay() {
    const isFinal = state.currentLevelIndex === LEVELS.length - 1;
    document.getElementById("complete-badge").textContent = isFinal ? "ALL 3 LEVELS CLEARED" : "ALIGNMENT COMPLETE";
    document.getElementById("complete-title").textContent = isFinal
      ? "Grand Ceramic Astronomer!"
      : `Level ${state.currentLevelIndex + 1} Cleared!`;
    document.getElementById("complete-desc").textContent = isFinal
      ? "You have mastered all three kiln sanctuaries and restored the celestial astrolabe."
      : "The constellation resonates. The next kiln sanctuary is now unlocked.";

    document.getElementById("complete-stats").innerHTML = `
      <div class="stat-box"><div class="label">TIME</div><div class="val">${formatTime(state.timeElapsed)}</div></div>
      <div class="stat-box"><div class="label">SCORE</div><div class="val">${state.score}</div></div>
      <div class="stat-box"><div class="label">INTEGRITY</div><div class="val">${"♥".repeat(state.health)}</div></div>
    `;

    const nextBtn = document.getElementById("btn-next-level");
    nextBtn.style.display = isFinal ? "none" : "inline-block";
    showOverlay("complete");
  }

  function triggerGameOver(reason) {
    state.mode = "gameover";
    document.getElementById("gameover-reason").textContent = reason;
    AudioEngine.playDamage();
    showOverlay("gameover");
  }

  function damagePlayer(reason) {
    if (state.invulnTimer > 0) return;
    state.health -= 1;
    state.invulnTimer = 1.4;
    AudioEngine.playDamage();
    spawnParticles(state.player.x + 16, state.player.y + 24, "#ff6b4a", 18);
    if (state.health <= 0) {
      triggerGameOver(reason);
    } else {
      setFeedback("Integrity damaged! Watch your footing.", "#ff8a75", 1.6);
    }
  }

  // ---------- Update Loop ----------
  function update(dt) {
    if (state.mode !== "playing") return;

    state.timeElapsed += dt;
    if (state.invulnTimer > 0) state.invulnTimer -= dt;
    if (state.feedbackTimer > 0) state.feedbackTimer -= dt;

    updateWind(dt);
    updateCracks(dt);
    updateRingRotation(dt);
    updatePlayer(dt);
    updateTokens(dt);
    updateParticles(dt);
    updateHUD();
  }

  function updateWind(dt) {
    const lvl = state.levelData;
    if (!lvl.windEnabled) return;
    state.wind.timer -= dt;
    if (!state.wind.active && !state.wind.warning && state.wind.timer <= 1.8) {
      state.wind.warning = true;
      state.wind.dir = Math.random() < 0.5 ? -1 : 1;
      setFeedback(`Wind Gust Incoming (${state.wind.dir > 0 ? "→" : "←"})!`, "#6ce5ff", 1.6);
    }
    if (!state.wind.active && state.wind.timer <= 0) {
      state.wind.active = true;
      state.wind.warning = false;
      state.wind.timer = lvl.windDuration;
      AudioEngine.playWind();
    } else if (state.wind.active && state.wind.timer <= 0) {
      state.wind.active = false;
      state.wind.timer = lvl.windInterval;
    }
  }

  function updateCracks(dt) {
    const lvl = state.levelData;
    if (!lvl.cracksEnabled) return;

    state.crackSpawnTimer -= dt;
    if (state.crackSpawnTimer <= 0) {
      state.crackSpawnTimer = lvl.crackInterval;
      const plat = lvl.platforms[Math.floor(Math.random() * lvl.platforms.length)];
      if (plat.w >= 140) {
        const cw = 64;
        const cx = plat.x + 24 + Math.random() * (plat.w - cw - 48);
        state.cracks.push({
          x: cx,
          y: plat.y,
          w: cw,
          warnTimer: 1.5,
          activeTimer: 4.0,
        });
      }
    }

    for (let i = state.cracks.length - 1; i >= 0; i--) {
      const c = state.cracks[i];
      if (c.warnTimer > 0) {
        c.warnTimer -= dt;
      } else {
        c.activeTimer -= dt;
        const p = state.player;
        if (
          p.onGround &&
          p.x + p.w > c.x &&
          p.x < c.x + c.w &&
          Math.abs(p.y + p.h - c.y) < 10
        ) {
          p.vy = -280;
          damagePlayer("Shattered by a glowing thermal crack.");
        }
        if (c.activeTimer <= 0) state.cracks.splice(i, 1);
      }
    }
  }

  function updateRingRotation(dt) {
    const rings = getAllRings();
    const item = rings[state.selectedRingIdx];
    if (!item || item.ring.aligned) return;

    let rotDir = 0;
    if (state.keys["KeyQ"] || state.keys["BracketLeft"]) rotDir -= 1;
    if (state.keys["KeyR"] && !state.keys["ShiftLeft"]) rotDir += 1;
    if (state.keys["BracketRight"]) rotDir += 1;

    if (rotDir !== 0) {
      item.ring.angle = (item.ring.angle + rotDir * item.ring.speed * dt + 360) % 360;
      if (Math.random() < 0.12) AudioEngine.playRotate();
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    const moveSpeed = 270;
    let move = 0;
    if (state.keys["KeyA"] || state.keys["ArrowLeft"]) move -= 1;
    if (state.keys["KeyD"] || state.keys["ArrowRight"]) move += 1;

    p.vx = move * moveSpeed;
    if (move !== 0) {
      p.facing = move;
      p.animTime += dt * 10;
    }

    if (state.wind.active) {
      p.vx += state.wind.dir * (state.levelData.windForce * 0.55);
    }

    if ((state.keys["KeyW"] || state.keys["ArrowUp"] || state.keys["Space"]) && p.onGround) {
      p.vy = -610;
      p.onGround = false;
      AudioEngine.playJump();
    }

    p.vy += GRAVITY * dt;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Screen bounds
    p.x = Math.max(16, Math.min(CANVAS_W - p.w - 16, p.x));

    // Platform collisions
    p.onGround = false;
    for (const plat of state.levelData.platforms) {
      const withinX = p.x + p.w > plat.x && p.x < plat.x + plat.w;
      if (withinX && p.vy >= 0 && prevY + p.h <= plat.y + 10 && p.y + p.h >= plat.y) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.onGround = true;
        if (plat.guarded) {
          // Guarded rails keep player from sliding off unintentionally when standing
          if (p.x < plat.x + 4) p.x = plat.x + 4;
          if (p.x + p.w > plat.x + plat.w - 4) p.x = plat.x + plat.w - p.w - 4;
        }
      }
    }

    // Fall into hearth
    if (p.y > CANVAS_H + 40) {
      damagePlayer("The ceramic astronomer fell into the kiln abyss.");
      if (state.health > 0) {
        p.x = state.levelData.spawn.x;
        p.y = state.levelData.spawn.y;
        p.vx = 0;
        p.vy = 0;
      }
    }
  }

  function updateTokens(dt) {
    const p = state.player;
    for (const t of state.levelData.tokens) {
      if (t.carried) {
        t.x = p.x + p.w / 2;
        t.y = p.y - 16;
        continue;
      }
      if (t.placedOn) continue;

      if (state.wind.active) {
        t.vx += state.wind.dir * (state.levelData.windForce * 0.45) * dt;
      }
      t.vy += GRAVITY * dt;
      const prevY = t.y;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vx *= 0.92;

      for (const plat of state.levelData.platforms) {
        if (t.x > plat.x && t.x < plat.x + plat.w && t.vy >= 0 && prevY + 12 <= plat.y + 10 && t.y + 12 >= plat.y) {
          t.y = plat.y - 12;
          t.vy = 0;
        }
      }

      // Recover token if it falls off-screen
      if (t.y > CANVAS_H + 30) {
        t.x = state.levelData.spawn.x + 40;
        t.y = state.levelData.spawn.y - 20;
        t.vx = 0;
        t.vy = 0;
      }
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateHUD() {
    const rings = getAllRings();
    const alignedCount = rings.filter((r) => r.ring.aligned).length;
    const placedCount = state.levelData.pedestals.filter((pd) => pd.tokenId !== null).length;
    const total = rings.length + state.levelData.pedestals.length;
    const pct = Math.round(((alignedCount + placedCount) / total) * 100);

    hudLevel.textContent = `${state.currentLevelIndex + 1} / 3`;
    hudTimer.textContent = formatTime(state.timeElapsed);
    hudScore.textContent = String(state.score);
    hudHealth.textContent = "♥".repeat(Math.max(0, state.health));
    hudObjective.textContent = `Rings ${alignedCount}/${rings.length} • Tokens ${placedCount}/${state.levelData.pedestals.length}`;

    hudRings.textContent = rings
      .map((item, idx) => `${idx === state.selectedRingIdx ? "▶" : ""}${item.ring.label}:${Math.round(item.ring.angle)}°/${item.ring.target}°`)
      .join(" | ");

    const carried = state.levelData.tokens.find((t) => t.id === state.player.carryingTokenId);
    hudToken.textContent = carried ? carried.label : "None";
    hudProgressBar.style.width = `${pct}%`;
    hudProgressText.textContent = `${pct}%`;
  }

  // ---------- Rendering ----------
  function render() {
    const lvl = state.levelData || LEVELS[0];

    // Celestial Sky
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, lvl.skyTop);
    grad.addColorStop(1, lvl.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Twinkling stars
    const now = performance.now() / 1000;
    for (const s of state.stars) {
      const alpha = 0.35 + 0.55 * Math.sin(now * 2 + s.phase);
      ctx.fillStyle = `rgba(255, 240, 210, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Terracotta Sanctuary Arch & Furnaces
    ctx.strokeStyle = "rgba(212, 163, 89, 0.22)";
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, CANVAS_W - 36, CANVAS_H - 36);

    for (const f of lvl.furnaces) {
      const fg = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, 95);
      fg.addColorStop(0, "rgba(255, 130, 50, 0.45)");
      fg.addColorStop(1, "rgba(255, 80, 20, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!state.levelData) return;

    // Astrolabes
    const allRings = getAllRings();
    state.levelData.astrolabes.forEach((astro) => {
      // Bronze mount
      ctx.strokeStyle = "rgba(212, 163, 89, 0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(astro.x, astro.y, 106, 0, Math.PI * 2);
      ctx.stroke();

      astro.rings.forEach((ring) => {
        const isSelected = allRings[state.selectedRingIdx]?.ring === ring;
        ctx.save();
        ctx.translate(astro.x, astro.y);

        // Target bearing marker
        const tRad = (ring.target * Math.PI) / 180;
        ctx.fillStyle = ring.aligned ? "#7cff9b" : "#6ce5ff";
        ctx.beginPath();
        ctx.arc(Math.cos(tRad) * ring.radius, Math.sin(tRad) * ring.radius, 6, 0, Math.PI * 2);
        ctx.fill();

        // Ring body
        ctx.rotate((ring.angle * Math.PI) / 180);
        ctx.strokeStyle = ring.aligned ? "#7cff9b" : isSelected ? "#ffd27d" : "#b87f3e";
        ctx.lineWidth = isSelected ? 6 : 4;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Ring star pointer
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(ring.radius, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    });

    // Platforms
    for (const plat of state.levelData.platforms) {
      ctx.fillStyle = "#6f2d1b";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.fillStyle = "#b85638";
      ctx.fillRect(plat.x, plat.y, plat.w, 6);

      if (plat.guarded) {
        ctx.strokeStyle = "#d4a359";
        ctx.lineWidth = 2;
        ctx.strokeRect(plat.x + 2, plat.y - 12, 4, 12);
        ctx.strokeRect(plat.x + plat.w - 6, plat.y - 12, 4, 12);
      }
    }

    // Thermal Cracks
    for (const c of state.cracks) {
      if (c.warnTimer > 0) {
        ctx.fillStyle = "rgba(255, 190, 60, 0.55)";
        ctx.fillRect(c.x, c.y - 4, c.w, 6);
      } else {
        ctx.fillStyle = "#ff4e26";
        ctx.fillRect(c.x, c.y - 3, c.w, 10);
      }
    }

    // Pedestals
    for (const pd of state.levelData.pedestals) {
      ctx.fillStyle = pd.tokenId ? "#6ce5ff" : "#d4a359";
      ctx.fillRect(pd.x - 14, pd.y - 12, 28, 12);
      ctx.font = "11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(pd.id, pd.x, pd.y + 14);
    }

    // Tokens
    for (const t of state.levelData.tokens) {
      ctx.fillStyle = t.placedOn ? "#7cff9b" : "#ffd27d";
      ctx.beginPath();
      ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a0f0c";
      ctx.font = "bold 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(t.label, t.x, t.y + 4);
    }

    // Player (Ceramic Astronomer)
    const p = state.player;
    if (!(state.invulnTimer > 0 && Math.floor(now * 14) % 2 === 0)) {
      ctx.fillStyle = "#e6cbb3";
      ctx.fillRect(p.x + 4, p.y + 14, p.w - 8, p.h - 14); // Robe
      ctx.fillStyle = "#d4a359";
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2, p.y + 10, 10, 0, Math.PI * 2); // Ceramic helm
      ctx.fill();
      ctx.fillStyle = "#6ce5ff";
      ctx.fillRect(p.x + (p.facing > 0 ? 18 : 8), p.y + 8, 6, 4); // Visor
    }

    // Wind visual streaks
    if (state.wind.active) {
      ctx.strokeStyle = "rgba(108, 229, 255, 0.35)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const wx = ((now * 500 * state.wind.dir + i * 140) % CANVAS_W + CANVAS_W) % CANVAS_W;
        const wy = 140 + (i * 55) % 520;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 48 * state.wind.dir, wy);
        ctx.stroke();
      }
    }

    // Particles
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Feedback Banner
    if (state.feedbackTimer > 0 && state.feedbackText) {
      ctx.fillStyle = "rgba(18, 10, 8, 0.8)";
      ctx.fillRect(CANVAS_W / 2 - 220, 62, 440, 34);
      ctx.strokeStyle = state.feedbackColor;
      ctx.strokeRect(CANVAS_W / 2 - 220, 62, 440, 34);
      ctx.fillStyle = state.feedbackColor;
      ctx.font = "bold 14px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(state.feedbackText, CANVAS_W / 2, 84);
    }
  }

  // ---------- Main Loop ----------
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ---------- UI Button Bindings ----------
  document.getElementById("btn-play").addEventListener("click", () => startLevel(0));
  document.getElementById("btn-levels").addEventListener("click", () => {
    renderLevelCards();
    showOverlay("levels");
  });
  document.getElementById("btn-levels-back").addEventListener("click", () => showOverlay("menu"));
  document.getElementById("btn-instructions").addEventListener("click", () => showOverlay("instructions"));
  document.getElementById("btn-instructions-back").addEventListener("click", () => showOverlay("menu"));
  document.getElementById("btn-settings").addEventListener("click", () => showOverlay("settings"));
  document.getElementById("btn-settings-back").addEventListener("click", () => showOverlay("menu"));

  document.getElementById("btn-pause").addEventListener("click", () => {
    state.mode = "paused";
    showOverlay("pause");
  });
  document.getElementById("btn-resume").addEventListener("click", () => {
    state.mode = "playing";
    showOverlay(null);
  });
  document.getElementById("btn-restart").addEventListener("click", () => startLevel(state.currentLevelIndex));
  document.getElementById("btn-pause-restart").addEventListener("click", () => startLevel(state.currentLevelIndex));
  document.getElementById("btn-pause-menu").addEventListener("click", () => {
    state.mode = "menu";
    showOverlay("menu");
  });

  document.getElementById("btn-next-level").addEventListener("click", () => {
    if (state.currentLevelIndex + 1 < LEVELS.length) {
      startLevel(state.currentLevelIndex + 1);
    }
  });
  document.getElementById("btn-complete-replay").addEventListener("click", () => startLevel(state.currentLevelIndex));
  document.getElementById("btn-complete-menu").addEventListener("click", () => {
    state.mode = "menu";
    showOverlay("menu");
  });

  document.getElementById("btn-retry").addEventListener("click", () => startLevel(state.currentLevelIndex));
  document.getElementById("btn-gameover-menu").addEventListener("click", () => {
    state.mode = "menu";
    showOverlay("menu");
  });

  // Sound toggles
  const toggleSfx = document.getElementById("toggle-sfx");
  const toggleBgm = document.getElementById("toggle-bgm");
  const rangeVol = document.getElementById("range-vol");
  const btnSound = document.getElementById("btn-sound");
  const btnMusic = document.getElementById("btn-music");

  toggleSfx.addEventListener("change", () => {
    AudioEngine.sfxEnabled = toggleSfx.checked;
    btnSound.textContent = AudioEngine.sfxEnabled ? "🔊 SFX" : "🔇 SFX";
  });
  toggleBgm.addEventListener("change", () => {
    AudioEngine.bgmEnabled = toggleBgm.checked;
    btnMusic.textContent = AudioEngine.bgmEnabled ? "🎵 BGM" : "🔇 BGM";
  });
  rangeVol.addEventListener("input", () => {
    AudioEngine.volume = Number(rangeVol.value) / 100;
  });
  btnSound.addEventListener("click", () => {
    AudioEngine.sfxEnabled = !AudioEngine.sfxEnabled;
    toggleSfx.checked = AudioEngine.sfxEnabled;
    btnSound.textContent = AudioEngine.sfxEnabled ? "🔊 SFX" : "🔇 SFX";
  });
  btnMusic.addEventListener("click", () => {
    AudioEngine.bgmEnabled = !AudioEngine.bgmEnabled;
    toggleBgm.checked = AudioEngine.bgmEnabled;
    btnMusic.textContent = AudioEngine.bgmEnabled ? "🎵 BGM" : "🔇 BGM";
  });
})();

(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const screen = document.querySelector("#screen");
  const startButton = document.querySelector("#start-button");
  const pauseButton = document.querySelector("#pause-button");
  const scoreElement = document.querySelector("#score");
  const fragmentsElement = document.querySelector("#fragments");
  const livesElement = document.querySelector("#lives");
  const bestElement = document.querySelector("#best");
  const healthElement = document.querySelector("#health");
  const scoreBar = document.querySelector("#score-bar");
  const clockElement = document.querySelector("#clock");
  const statusElement = document.querySelector("#status");
  const levelBadge = document.querySelector("#level-badge");
  const stageLevel = document.querySelector("#stage-level");
  const footerLevel = document.querySelector("#footer-level");
  const fieldIntro = document.querySelector("#field-intro");
  const hazardHelpTitle = document.querySelector("#hazard-help-title");
  const hazardHelpCopy = document.querySelector("#hazard-help-copy");
  const screenKicker = document.querySelector("#screen-kicker");
  const levelPicker = document.querySelector("#level-picker");
  const levelInstructions = document.querySelector(".level-instructions");
  const levelOneButton = document.querySelector("#level-one");
  const levelTwoButton = document.querySelector("#level-two");
  const levelTwoInstruction = document.querySelector("#level-two-instruction");
  const screenTitle = document.querySelector("#screen-title");
  const screenCopy = document.querySelector("#screen-copy");
  const keyHint = document.querySelector("#key-hint");
  const toast = document.querySelector("#toast");
  const soundButton = document.querySelector("#sound-button");
  const soundState = document.querySelector("#sound-state");

  const WORLD = 600;
  const CENTER = WORLD / 2;
  const RUN_DURATION = 60;
  let level = 1;
  const ORE_FEED_RADIUS = 166;
  const POSITIVE_RING_RADIUS = 145;
  const NEGATIVE_RING_RADIUS = 190;
  const platforms = [
    { x: 300, y: 145, rotation: 0 },
    { x: 433, y: 222, rotation: .24 },
    { x: 433, y: 378, rotation: -.2 },
    { x: 300, y: 455, rotation: .12 },
    { x: 167, y: 378, rotation: .2 },
    { x: 167, y: 222, rotation: -.18 }
  ];
  const keys = new Set();
  const player = { x: CENTER + 138, y: CENTER, vx: 0, vy: 0, radius: 8, invulnerable: 0 };
  let hazards = [];
  let shards = [];
  let ores = [];
  let connections = [];
  let bridges = [];
  let selectedOre = null;
  let particles = [];
  let rotorControl = 0;
  let drumSpinControl = 0;
  let drumDirection = 0;
  let pointerDrag = null;
  let pointerSpinDirection = 0;
  let state = "ready";
  let elapsed = 0;
  let score = 0;
  let oreBonus = 0;
  let fragments = 0;
  let lives = 3;
  let health = 100;
  let timeLeft = RUN_DURATION;
  let spawnTimer = 0;
  let shardTimer = 0;
  let oreTimer = 4.5;
  let lastTime = 0;
  let toastTimer = 0;
  let visualTime = 0;
  let audioContext = null;
  let soundOn = false;
  let best = Number(localStorage.getItem("jade-centrifuge-best") || 0);

  bestElement.textContent = pad(best);

  function pad(value) {
    return String(Math.max(0, Math.floor(value))).padStart(4, "0");
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(canvas.width / WORLD, 0, 0, canvas.height / WORLD, 0, 0);
    draw();
  }

  function reset() {
    elapsed = 0;
    score = 0;
    oreBonus = 0;
    fragments = 0;
    lives = 3;
    health = 100;
    timeLeft = RUN_DURATION;
    spawnTimer = level === 2 ? .55 : .8;
    shardTimer = level === 2 ? 1.2 : 2.5;
    oreTimer = level === 2 ? 2.8 : 4.5;
    hazards = [];
    shards = [];
    ores = [];
    connections = [];
    bridges = [];
    selectedOre = null;
    particles = [];
    rotorControl = 0;
    drumSpinControl = 0;
    drumDirection = 0;
    pointerDrag = null;
    pointerSpinDirection = 0;
    player.x = CENTER + 138;
    player.y = CENTER;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 1;
    updateHud();
  }

  function setLevel(nextLevel) {
    if (state === "playing" || state === "paused") return;
    level = nextLevel === 2 ? 2 : 1;
    const easy = level === 1;

    levelBadge.textContent = easy ? "LEVEL 1 · EASY" : "LEVEL 2 · CHALLENGE";
    stageLevel.textContent = easy ? "GARDEN TRAINING /// LEVEL 01" : "STONEFALL /// LEVEL 02";
    footerLevel.innerHTML = `LEVEL <b>${String(level).padStart(2, "0")}</b> <span class="footer-divider">/</span> 09`;
    fieldIntro.textContent = easy
      ? "Learn the garden, sort the jade, and connect opposite charges. Level 1 has no moving counterweights."
      : "Cracking stone counterweights patrol the garden. Sort quickly, keep moving, and protect your lives.";
    hazardHelpTitle.textContent = easy ? "Watch red ore" : "Dodge counterweights";
    hazardHelpCopy.innerHTML = easy ? "Each hit costs<br>one life" : "Cracked stones move<br>fast around the core";
    screenKicker.textContent = easy ? "CORE TEMPERATURE RISING" : "COUNTERWEIGHTS UNSTABLE";
    screenTitle.innerHTML = easy ? "LEVEL 1<br><em>First spin.</em>" : "LEVEL 2<br><em>Stonefall.</em>";
    screenCopy.textContent = easy
      ? "Easy mode · no moving counterweights. Take your time learning the drums."
      : "Challenge mode · fast, cracking stone counterweights are back. Sort ore and stay out of their orbit.";
    levelTwoInstruction.hidden = easy;
    screen.classList.remove("win-screen", "failure-screen");
    levelInstructions.setAttribute("aria-label", `Level ${level} instructions`);
    levelOneButton.classList.toggle("is-selected", easy);
    levelTwoButton.classList.toggle("is-selected", !easy);
    levelOneButton.setAttribute("aria-pressed", String(easy));
    levelTwoButton.setAttribute("aria-pressed", String(!easy));
    startButton.innerHTML = `BEGIN LEVEL ${String(level).padStart(2, "0")} <span aria-hidden="true">↗</span>`;
    keyHint.innerHTML = '<kbd>P</kbd> PAUSE / RESUME <span class="key-divider">·</span> <kbd>ENTER</kbd> START';
    canvas.setAttribute("aria-label", easy
      ? "Level 1 easy game arena with no moving counterweights. Use arrow keys or W and S to move, A and D to rotate, E and Q to sort ore, and click opposite ore blocks to connect."
      : "Level 2 challenge arena with moving cracking stone counterweights. Use arrow keys or W and S to move, A and D to rotate, E and Q to sort ore, and click opposite ore blocks to connect.");
  }

  function start() {
    if (state === "playing") return;
    reset();
    state = "playing";
    screen.classList.add("hidden");
    screen.classList.remove("win-screen", "failure-screen");
    pauseButton.textContent = "Ⅱ";
    pauseButton.setAttribute("aria-label", "Pause game");
    statusElement.textContent = `LEVEL ${String(level).padStart(2, "0")} ACTIVE`;
    levelPicker.hidden = true;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function finish(reason) {
    state = "over";
    const won = reason === "win";
    statusElement.textContent = won ? "LEVEL CLEARED" : "LEVEL FAILED";
    screenTitle.innerHTML = won ? "Chamber<br><em>stable!</em>" : "Run<br><em>failed.</em>";
    const result = won
      ? "You survived the full 60 seconds."
      : reason === "health" ? "Your health reached zero." : "You ran out of lives.";
    screenCopy.textContent = `${result} Final score: ${pad(score)}.`;
    startButton.innerHTML = `RESTART LEVEL ${String(level).padStart(2, "0")} <span aria-hidden="true">↗</span>`;
    keyHint.innerHTML = '<kbd>R</kbd> RESTART <span class="key-divider">·</span> SELECT A LEVEL ABOVE';
    screen.classList.remove("hidden");
    screen.classList.toggle("win-screen", won);
    screen.classList.toggle("failure-screen", !won);
    levelPicker.hidden = false;
    pauseButton.textContent = "Ⅱ";
    if (score > best) {
      best = score;
      localStorage.setItem("jade-centrifuge-best", String(best));
      bestElement.textContent = pad(best);
      showToast("NEW PERSONAL BEST");
    }
    playTone(115, 0.24, "sawtooth");
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      screenTitle.innerHTML = "Take a<br><em>breather.</em>";
      screenCopy.textContent = "The chamber is holding. Regroup, then get back in the orbit.";
      startButton.innerHTML = 'RESUME RUN <span aria-hidden="true">↗</span>';
      screen.classList.remove("hidden");
      pauseButton.textContent = "▶";
      pauseButton.setAttribute("aria-label", "Resume game");
      statusElement.textContent = "FIELD PAUSED";
    } else if (state === "paused") {
      state = "playing";
      screen.classList.add("hidden");
      pauseButton.textContent = "Ⅱ";
      pauseButton.setAttribute("aria-label", "Pause game");
      statusElement.textContent = `LEVEL ${String(level).padStart(2, "0")} ACTIVE`;
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function updateHud() {
    score = fragments * 100 + oreBonus;
    scoreElement.textContent = pad(score);
    fragmentsElement.textContent = String(fragments).padStart(2, "0");
    livesElement.textContent = String(lives).padStart(2, "0");
    healthElement.textContent = `${Math.ceil(health)}%`;
    scoreBar.style.width = `${Math.max(0, health)}%`;
    clockElement.textContent = formatTime(timeLeft);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    toastTimer = 1.2;
  }

  function playTone(frequency, duration = 0.08, type = "sine") {
    if (!soundOn) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioContext) audioContext = new AudioContextClass();
    if (audioContext.state === "suspended") audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.06, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  }

  function spawnHazard() {
    const angle = Math.random() * Math.PI * 2;
    const stone = level === 2;
    const radius = stone ? 204 + Math.random() * 68 : 214 + Math.random() * 62;
    const speed = stone ? 1.05 + Math.min(elapsed / 100, .55) : 0.4 + Math.min(elapsed / 90, 0.5);
    hazards.push({
      angle,
      radius,
      orbit: (Math.random() < 0.5 ? -1 : 1) * speed * (stone ? .75 + Math.random() * .55 : .65 + Math.random() * .7),
      size: stone ? 14 + Math.random() * 7 : 9 + Math.random() * 6,
      wobble: Math.random() * Math.PI * 2,
      crackPhase: Math.random() * Math.PI * 2,
      kind: stone ? "stone" : "debris",
      hue: Math.random() < 0.22 ? "gold" : "copper"
    });
  }

  function spawnShard() {
    const angle = Math.random() * Math.PI * 2;
    const radius = 44 + Math.random() * 185;
    shards.push({ x: CENTER + Math.cos(angle) * radius, y: CENTER + Math.sin(angle) * radius, rotation: Math.random() * 6.28, pulse: Math.random() * 6.28 });
  }

  function spawnOre() {
    const angle = Math.random() * Math.PI * 2;
    ores.push({
      x: CENTER + Math.cos(angle) * ORE_FEED_RADIUS,
      y: CENTER + Math.sin(angle) * ORE_FEED_RADIUS,
      angle,
      radius: ORE_FEED_RADIUS,
      rotation: Math.random() * Math.PI * 2,
      pulse: Math.random() * Math.PI * 2,
      positive: Math.random() < .58
    });
  }

  function selectOreAtPoint(clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    const x = (clientX - bounds.left) * WORLD / bounds.width;
    const y = (clientY - bounds.top) * WORLD / bounds.height;
    let closestOre = null;
    let closestDistance = 22;
    for (const ore of ores) {
      const distance = Math.hypot(x - ore.x, y - ore.y);
      if (distance < closestDistance) {
        closestOre = ore;
        closestDistance = distance;
      }
    }

    if (!closestOre) {
      selectedOre = null;
      return;
    }
    if (selectedOre === closestOre) {
      selectedOre = null;
      return;
    }
    if (closestOre.linked) {
      showToast("ORE ALREADY CONNECTED");
      return;
    }
    if (!selectedOre) {
      selectedOre = closestOre;
      showToast("ORE SELECTED — CHOOSE OPPOSITE POLARITY");
      return;
    }
    if (selectedOre.positive === closestOre.positive) {
      showToast("SAME POLARITY — CONNECTION BLOCKED");
      return;
    }

    selectedOre.linked = true;
    closestOre.linked = true;
    connections.push({ a: selectedOre, b: closestOre, sortedA: false, sortedB: false });
    selectedOre = null;
    playTone(390, .12);
    showToast("OPPOSITE POLARITIES CONNECTED");
  }

  function recordOreSort(ore, correctRing) {
    if (selectedOre === ore) selectedOre = null;
    const index = connections.findIndex(connection => connection.a === ore || connection.b === ore);
    if (index < 0) return false;

    const connection = connections[index];
    if (!correctRing) {
      const partner = connection.a === ore ? connection.b : connection.a;
      partner.linked = false;
      connections.splice(index, 1);
      return false;
    }

    if (connection.a === ore) connection.sortedA = true;
    else connection.sortedB = true;
    if (!connection.sortedA || !connection.sortedB) return false;

    bridges.push({
      a: { x: connection.a.x, y: connection.a.y },
      b: { x: connection.b.x, y: connection.b.y },
      phase: visualTime
    });
    connection.a.linked = false;
    connection.b.linked = false;
    connections.splice(index, 1);
    oreBonus += 300;
    return true;
  }

  function burst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 100;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .35 + Math.random() * .45, maxLife: .8, color, size: 1 + Math.random() * 2 });
    }
  }

  function loop(now) {
    if (state !== "playing") return;
    const dt = Math.min((now - lastTime) / 1000, 0.04);
    lastTime = now;
    update(dt);
    draw();
    if (state === "playing") requestAnimationFrame(loop);
  }

  function update(dt) {
    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);
    visualTime += dt;
    score = fragments * 100 + oreBonus;
    health = Math.max(0, health - dt * (level === 2 ? .48 : .34));
    if (health <= 0) {
      updateHud();
      finish("health");
      return;
    }
    if (timeLeft <= 0) {
      updateHud();
      finish("win");
      return;
    }
    player.invulnerable = Math.max(0, player.invulnerable - dt);

    let ax = (keys.has("arrowright") ? 1 : 0) - (keys.has("arrowleft") ? 1 : 0);
    let ay = (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - (keys.has("arrowup") || keys.has("w") ? 1 : 0);
    const rotateInput = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
    const keySpinInput = (keys.has("e") ? 1 : 0) - (keys.has("q") ? 1 : 0);
    const spinInput = keySpinInput || (pointerDrag ? pointerSpinDirection : 0);
    drumDirection = spinInput;
    rotorControl += rotateInput * dt * 2.2;
    drumSpinControl += spinInput * dt * 2.8;
    const inputLength = Math.hypot(ax, ay) || 1;
    ax /= inputLength;
    ay /= inputLength;
    const acceleration = 780;
    player.vx += ax * acceleration * dt;
    player.vy += ay * acceleration * dt;
    const drag = Math.pow(0.0009, dt);
    player.vx *= drag;
    player.vy *= drag;
    const maxSpeed = 255;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > maxSpeed) {
      player.vx = player.vx / speed * maxSpeed;
      player.vy = player.vy / speed * maxSpeed;
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    const edge = 268;
    const dx = player.x - CENTER;
    const dy = player.y - CENTER;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > edge) {
      player.x = CENTER + dx / distance * edge;
      player.y = CENTER + dy / distance * edge;
      player.vx *= -0.48;
      player.vy *= -0.48;
    }

    if (level > 1) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (hazards.length < 7) spawnHazard();
        spawnTimer = Math.max(.62, 1.25 - elapsed * .002) * (.85 + Math.random() * .3);
      }
    }
    shardTimer -= dt;
    if (shardTimer <= 0) {
      if (shards.length < (level === 2 ? 4 : 3)) spawnShard();
      shardTimer = level === 2 ? 2.2 + Math.random() * 1.1 : 3.5 + Math.random() * 1.5;
    }
    oreTimer -= dt;
    if (oreTimer <= 0) {
      if (ores.length < (level === 2 ? 3 : 2)) spawnOre();
      oreTimer = level === 2 ? 3 + Math.random() * 1.2 : 5.5 + Math.random() * 2.5;
    }

    for (const hazard of hazards) {
      hazard.angle += hazard.orbit * dt;
      hazard.wobble += dt * 2.3;
      hazard.crackPhase += dt * 4;
      const hx = CENTER + Math.cos(hazard.angle) * hazard.radius;
      const hy = CENTER + Math.sin(hazard.angle) * hazard.radius;
      if (Math.hypot(player.x - hx, player.y - hy) < player.radius + hazard.size + 2 && player.invulnerable <= 0) {
        health -= 16;
        player.invulnerable = .9;
        player.vx = (player.x - hx) * 5;
        player.vy = (player.y - hy) * 5;
        burst(hx, hy, "#dc9463", 9);
        playTone(160, .13, "triangle");
        showToast("IMPACT — HOLD YOUR LINE");
        if (health <= 0) {
          updateHud();
          finish("health");
          return;
        }
      }
    }

    shards = shards.filter(shard => {
      shard.rotation += dt * .7;
      shard.pulse += dt * 3;
      if (Math.hypot(player.x - shard.x, player.y - shard.y) < player.radius + 12) {
        fragments++;
        score += 100;
        burst(shard.x, shard.y, "#86f1ba", 12);
        playTone(520 + fragments * 25, .12);
        showToast("+100 JADE");
        return false;
      }
      return true;
    });

    ores = ores.filter(ore => {
      ore.rotation += dt * (ore.positive ? .55 : -.48);
      ore.pulse += dt * 2;
      if (!ore.positive && Math.hypot(player.x - ore.x, player.y - ore.y) < player.radius + 14) {
        recordOreSort(ore, false);
        lives = Math.max(0, lives - 1);
        burst(ore.x, ore.y, "#ef826c", 14);
        playTone(125, .18, "sawtooth");
        showToast("RED ORE — LIFE LOST");
        return false;
      }
      const requiredDirection = ore.positive ? 1 : -1;
      const routeMatchingOre = !selectedOre && drumDirection === requiredDirection;
      if (drumDirection !== 0 && (selectedOre === ore || routeMatchingOre)) {
        const correctRing = drumDirection === requiredDirection;
        const targetRadius = correctRing
          ? (ore.positive ? POSITIVE_RING_RADIUS : NEGATIVE_RING_RADIUS)
          : (ore.positive ? NEGATIVE_RING_RADIUS : POSITIVE_RING_RADIUS);
        ore.angle += drumDirection * dt * .42;
        ore.radius += (targetRadius - ore.radius) * Math.min(1, dt * 2.8);
        ore.x = CENTER + Math.cos(ore.angle) * ore.radius;
        ore.y = CENTER + Math.sin(ore.angle) * ore.radius;
        if (Math.abs(targetRadius - ore.radius) < 2.5) {
          const color = correctRing ? (ore.positive ? "#7ce6aa" : "#e4a071") : "#ef826c";
          burst(ore.x, ore.y, color, 14);
          const completedPair = recordOreSort(ore, correctRing);
          if (correctRing) {
            if (ore.positive) oreBonus += 100;
            if (ore.positive) health = Math.min(100, health + 12);
            playTone(ore.positive ? 680 : 510, .14);
            showToast(completedPair ? "POLARITY PAIR SORTED — +300" : ore.positive ? "+ORE — GREEN RING" : "−ORE — COPPER RING");
          } else {
            if (ore.positive) {
              health = Math.max(0, health - 16);
              playTone(145, .15, "triangle");
              showToast("WRONG RING — STABILITY LOST");
            } else {
              lives = Math.max(0, lives - 1);
              playTone(125, .18, "sawtooth");
              showToast("RED ORE — LIFE LOST");
            }
          }
          return false;
        }
      }
      ore.x = CENTER + Math.cos(ore.angle) * ore.radius;
      ore.y = CENTER + Math.sin(ore.angle) * ore.radius;
      return true;
    });
    if (health <= 0 || lives <= 0) {
      updateHud();
      finish(health <= 0 ? "health" : "lives");
      return;
    }

    particles = particles.filter(particle => {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= .97;
      particle.vy *= .97;
      return particle.life > 0;
    });
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toast.classList.remove("show");
    }
    updateHud();
  }

  function draw() {
    const scaleX = canvas.width / WORLD;
    const scaleY = canvas.height / WORLD;
    if (!canvas.width || !canvas.height) return;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.clearRect(0, 0, WORLD, WORLD);

    drawGardenBackground();
    drawPlatforms();

    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 276, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(198, 219, 185, .045)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const angle = i * Math.PI / 15;
      ctx.beginPath();
      ctx.moveTo(CENTER + Math.cos(angle) * 46, CENTER + Math.sin(angle) * 46);
      ctx.lineTo(CENTER + Math.cos(angle) * 280, CENTER + Math.sin(angle) * 280);
      ctx.stroke();
    }
    for (let r = 55; r < 285; r += 32) {
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, r, 0, Math.PI * 2);
      ctx.strokeStyle = r === 247 ? "rgba(182, 231, 105, .17)" : "rgba(198, 219, 185, .04)";
      ctx.setLineDash(r === 247 ? [2, 8] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const sweep = visualTime * .26;
    const beam = ctx.createLinearGradient(CENTER, CENTER, CENTER + Math.cos(sweep) * 260, CENTER + Math.sin(sweep) * 260);
    beam.addColorStop(0, "rgba(117, 211, 135, .12)");
    beam.addColorStop(1, "rgba(117, 211, 135, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(CENTER, CENTER);
    ctx.arc(CENTER, CENTER, 260, sweep - .13, sweep + .13);
    ctx.closePath();
    ctx.fill();

    const halo = ctx.createRadialGradient(CENTER, CENTER, 6, CENTER, CENTER, 76);
    halo.addColorStop(0, "rgba(80, 211, 150, .16)");
    halo.addColorStop(1, "rgba(80, 211, 150, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 76, 0, Math.PI * 2);
    ctx.fill();
    drawCollectorRings();
    drawBridges();
    drawCore();
    drawConnections();

    for (const shard of shards) drawShard(shard);
    for (const hazard of hazards) drawHazard(hazard);
    for (const ore of ores) drawOre(ore);
    drawPlayer();
    for (const particle of particles) {
      ctx.globalAlpha = Math.min(1, particle.life / .2);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.strokeStyle = "rgba(184, 216, 180, .2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 276, 0, Math.PI * 2);
    ctx.stroke();
    drawTicks();
  }

  function drawCollectorRings() {
    const collectors = [
      { radius: POSITIVE_RING_RADIUS, sign: "+", color: "#74e2a2", active: drumDirection === 1 },
      { radius: NEGATIVE_RING_RADIUS, sign: "−", color: "#df9a6e", active: drumDirection === -1 }
    ];
    for (const collector of collectors) {
      ctx.save();
      ctx.strokeStyle = collector.color;
      ctx.globalAlpha = collector.active ? .85 : .42;
      ctx.lineWidth = collector.active ? 2 : 1.4;
      ctx.setLineDash(collector.active ? [5, 5] : [2, 8]);
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, collector.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const labelX = CENTER - collector.radius;
      ctx.fillStyle = "#13231b";
      ctx.strokeStyle = collector.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(labelX, CENTER, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = collector.color;
      ctx.font = "bold 12px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(collector.sign, labelX, CENTER + 1);
      ctx.restore();
    }
  }

  function drawConnections() {
    for (const connection of connections) {
      const gradient = ctx.createLinearGradient(connection.a.x, connection.a.y, connection.b.x, connection.b.y);
      gradient.addColorStop(0, "rgba(102, 229, 164, .88)");
      gradient.addColorStop(1, "rgba(225, 148, 105, .88)");
      ctx.save();
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -visualTime * 12;
      ctx.beginPath();
      ctx.moveTo(connection.a.x, connection.a.y);
      ctx.lineTo(connection.b.x, connection.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawBridges() {
    for (const bridge of bridges) {
      const gradient = ctx.createLinearGradient(bridge.a.x, bridge.a.y, bridge.b.x, bridge.b.y);
      gradient.addColorStop(0, "#75efad");
      gradient.addColorStop(.5, "#d4f1b1");
      gradient.addColorStop(1, "#e29c72");
      ctx.save();
      ctx.lineCap = "round";
      ctx.globalAlpha = .3 + (Math.sin(visualTime * 2 + bridge.phase) + 1) * .1;
      ctx.strokeStyle = "#78edb0";
      ctx.lineWidth = 13;
      ctx.shadowColor = "#81edb5";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(bridge.a.x, bridge.a.y);
      ctx.lineTo(bridge.b.x, bridge.b.y);
      ctx.stroke();
      ctx.globalAlpha = .94;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(bridge.a.x, bridge.a.y);
      ctx.lineTo(bridge.b.x, bridge.b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#d8f6c2";
      for (const point of [bridge.a, bridge.b]) {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawGardenBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD);
    sky.addColorStop(0, "#35473d");
    sky.addColorStop(.48, "#20382f");
    sky.addColorStop(1, "#142820");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD, WORLD);

    const moonGlow = ctx.createRadialGradient(465, 100, 8, 465, 100, 135);
    moonGlow.addColorStop(0, "rgba(224, 223, 176, .2)");
    moonGlow.addColorStop(1, "rgba(224, 223, 176, 0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(330, 0, 270, 250);
    ctx.fillStyle = "rgba(231, 229, 194, .76)";
    ctx.beginPath();
    ctx.arc(466, 93, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(179, 192, 156, .2)";
    ctx.beginPath();
    ctx.arc(458, 86, 5, 0, Math.PI * 2);
    ctx.arc(474, 101, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(151, 174, 151, .2)";
    ctx.beginPath();
    ctx.moveTo(0, 255);
    ctx.lineTo(0, 203);
    ctx.lineTo(49, 142);
    ctx.lineTo(84, 191);
    ctx.lineTo(139, 128);
    ctx.lineTo(195, 205);
    ctx.lineTo(257, 153);
    ctx.lineTo(323, 224);
    ctx.lineTo(377, 154);
    ctx.lineTo(439, 214);
    ctx.lineTo(491, 158);
    ctx.lineTo(600, 240);
    ctx.lineTo(600, 305);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(119, 151, 129, .26)";
    ctx.beginPath();
    ctx.moveTo(0, 296);
    ctx.lineTo(0, 246);
    ctx.lineTo(92, 207);
    ctx.lineTo(152, 254);
    ctx.lineTo(234, 194);
    ctx.lineTo(323, 270);
    ctx.lineTo(410, 201);
    ctx.lineTo(505, 258);
    ctx.lineTo(600, 216);
    ctx.lineTo(600, 330);
    ctx.closePath();
    ctx.fill();

    const mist = ctx.createLinearGradient(0, 238, 0, 347);
    mist.addColorStop(0, "rgba(207, 218, 183, 0)");
    mist.addColorStop(.5, "rgba(207, 218, 183, .1)");
    mist.addColorStop(1, "rgba(207, 218, 183, 0)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 225, WORLD, 125);

    ctx.fillStyle = "#1c342a";
    ctx.beginPath();
    ctx.moveTo(0, 319);
    ctx.quadraticCurveTo(104, 283, 206, 318);
    ctx.quadraticCurveTo(334, 278, 454, 316);
    ctx.quadraticCurveTo(539, 288, 600, 309);
    ctx.lineTo(600, 415);
    ctx.lineTo(0, 415);
    ctx.closePath();
    ctx.fill();

    drawGardenPavilion();
    drawBamboo(34, 291, .86);
    drawBamboo(564, 299, .9);
    drawBamboo(104, 305, .55);

    const pond = ctx.createLinearGradient(0, 408, 0, 600);
    pond.addColorStop(0, "#24463a");
    pond.addColorStop(1, "#142a24");
    ctx.fillStyle = pond;
    ctx.beginPath();
    ctx.moveTo(0, 411);
    ctx.quadraticCurveTo(110, 388, 211, 418);
    ctx.quadraticCurveTo(345, 448, 600, 405);
    ctx.lineTo(600, 600);
    ctx.lineTo(0, 600);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(193, 214, 174, .13)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const y = 438 + i * 18;
      const x = (i % 2) * 54 + 18;
      ctx.beginPath();
      ctx.ellipse(x + 185, y + Math.sin(visualTime * .4 + i) * 2, 23 + (i % 3) * 8, 2, 0, .1, Math.PI - .1);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(493 - x * .25, y + 7, 17 + (i % 4) * 6, 1.5, 0, .1, Math.PI - .1);
      ctx.stroke();
    }

    drawLotus(137, 492, .85);
    drawLotus(434, 535, .67);
    drawStoneLantern(67, 372, .78);
    drawStoneLantern(537, 365, .68);

    ctx.strokeStyle = "rgba(225, 214, 173, .16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 415);
    ctx.quadraticCurveTo(110, 392, 211, 418);
    ctx.quadraticCurveTo(345, 448, 600, 405);
    ctx.stroke();
  }

  function drawGardenPavilion() {
    ctx.save();
    ctx.translate(423, 243);
    ctx.fillStyle = "rgba(17, 35, 28, .82)";
    ctx.strokeStyle = "rgba(208, 190, 143, .38)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(-63, -32);
    ctx.quadraticCurveTo(-54, -32, -48, -42);
    ctx.lineTo(-30, -61);
    ctx.quadraticCurveTo(-21, -48, -13, -48);
    ctx.lineTo(0, -68);
    ctx.lineTo(13, -48);
    ctx.quadraticCurveTo(26, -48, 34, -61);
    ctx.lineTo(51, -42);
    ctx.quadraticCurveTo(57, -32, 67, -32);
    ctx.lineTo(56, -27);
    ctx.lineTo(44, -34);
    ctx.lineTo(32, -42);
    ctx.lineTo(15, -29);
    ctx.lineTo(0, -52);
    ctx.lineTo(-15, -29);
    ctx.lineTo(-32, -42);
    ctx.lineTo(-46, -33);
    ctx.lineTo(-57, -27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(216, 199, 157, .42)";
    ctx.lineWidth = 3;
    for (const x of [-43, -15, 15, 43]) {
      ctx.beginPath();
      ctx.moveTo(x, -32);
      ctx.lineTo(x, 15);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(19, 38, 29, .92)";
    ctx.beginPath();
    ctx.moveTo(-48, 15);
    ctx.lineTo(-48, -4);
    ctx.quadraticCurveTo(0, -14, 48, -4);
    ctx.lineTo(48, 15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(216, 199, 157, .42)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-55, 16);
    ctx.quadraticCurveTo(0, 10, 55, 16);
    ctx.stroke();
    ctx.fillStyle = "rgba(226, 160, 94, .72)";
    ctx.shadowColor = "#e7ae6d";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBamboo(x, ground, scale) {
    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(scale, scale);
    const stems = [-14, 3, 19];
    for (let i = 0; i < stems.length; i++) {
      const stemX = stems[i];
      const top = 107 + (i % 2) * 24;
      ctx.strokeStyle = "rgba(139, 179, 120, .72)";
      ctx.lineWidth = i === 1 ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(stemX, 0);
      ctx.quadraticCurveTo(stemX - 10 + i * 6, top * .56, stemX + (i - 1) * 10, -top);
      ctx.stroke();
      for (let section = 1; section < 5; section++) {
        const nodeY = -section * (top / 5);
        const nodeX = stemX + (i - 1) * 10 * (section / 5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(nodeX - 4, nodeY);
        ctx.lineTo(nodeX + 4, nodeY);
        ctx.stroke();
        if (section > 1) {
          ctx.strokeStyle = "rgba(145, 180, 122, .62)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(nodeX, nodeY);
          ctx.quadraticCurveTo(nodeX + 12, nodeY - 5, nodeX + 27, nodeY - 16);
          ctx.moveTo(nodeX, nodeY);
          ctx.quadraticCurveTo(nodeX - 11, nodeY - 7, nodeX - 24, nodeY - 13);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawLotus(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(117, 169, 112, .68)";
    ctx.beginPath();
    ctx.ellipse(-10, 2, 15, 6, -.25, 0, Math.PI * 2);
    ctx.ellipse(11, 5, 13, 5, .2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(194, 215, 163, .5)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-7, -9);
    ctx.moveTo(0, 2);
    ctx.lineTo(1, -13);
    ctx.moveTo(0, 2);
    ctx.lineTo(8, -8);
    ctx.stroke();
    ctx.fillStyle = "#d899a0";
    ctx.shadowColor = "#e7a5a7";
    ctx.shadowBlur = 7;
    for (let petal = 0; petal < 5; petal++) {
      ctx.save();
      ctx.rotate(petal * Math.PI * 2 / 5);
      ctx.beginPath();
      ctx.ellipse(0, -10, 3, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#e8d28a";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStoneLantern(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(12, 27, 22, .58)";
    ctx.beginPath();
    ctx.ellipse(0, 4, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#788b79";
    ctx.strokeStyle = "rgba(214, 215, 177, .42)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-13, -2);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-7, -25);
    ctx.lineTo(7, -25);
    ctx.lineTo(8, -8);
    ctx.lineTo(13, -2);
    ctx.lineTo(9, 1);
    ctx.lineTo(-9, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(231, 183, 109, .72)";
    ctx.shadowColor = "#e7b76d";
    ctx.shadowBlur = 7;
    ctx.fillRect(-3, -21, 6, 10);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#889784";
    ctx.beginPath();
    ctx.moveTo(-17, -26);
    ctx.lineTo(-12, -32);
    ctx.lineTo(0, -37);
    ctx.lineTo(12, -32);
    ctx.lineTo(17, -26);
    ctx.lineTo(12, -24);
    ctx.lineTo(-12, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-10, 1, 20, 4);
    ctx.restore();
  }

  function drawPlatforms() {
    for (let i = 0; i < platforms.length; i++) {
      const platform = platforms[i];
      const pulse = .82 + (Math.sin(visualTime * 1.5 + i) + 1) * .09;
      ctx.save();
      ctx.translate(platform.x, platform.y);
      ctx.rotate(platform.rotation);
      ctx.globalAlpha = pulse;

      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 48);
      glow.addColorStop(0, "rgba(76, 222, 157, .28)");
      glow.addColorStop(1, "rgba(76, 222, 157, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 2, 48, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#183d32";
      ctx.strokeStyle = "rgba(107, 218, 164, .6)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-32, -14);
      ctx.lineTo(-22, -23);
      ctx.lineTo(23, -23);
      ctx.lineTo(33, -13);
      ctx.lineTo(33, 11);
      ctx.lineTo(23, 20);
      ctx.lineTo(-23, 20);
      ctx.lineTo(-32, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const jade = ctx.createLinearGradient(0, -21, 0, 15);
      jade.addColorStop(0, "#75d7a1");
      jade.addColorStop(.45, "#3fae7f");
      jade.addColorStop(1, "#23785f");
      ctx.fillStyle = jade;
      ctx.beginPath();
      ctx.moveTo(-26, -14);
      ctx.lineTo(-18, -19);
      ctx.lineTo(19, -19);
      ctx.lineTo(27, -12);
      ctx.lineTo(27, 7);
      ctx.lineTo(19, 13);
      ctx.lineTo(-19, 13);
      ctx.lineTo(-26, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(203, 250, 190, .56)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = "rgba(21, 85, 63, .72)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-14, -17);
      ctx.lineTo(-14, 11);
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 12);
      ctx.moveTo(14, -17);
      ctx.lineTo(14, 11);
      ctx.stroke();
      ctx.fillStyle = "rgba(211, 255, 190, .8)";
      for (const x of [-22, 22]) {
        ctx.beginPath();
        ctx.arc(x, -14, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawCore() {
    const orbit = visualTime * .52 + rotorControl;
    const nodeRadius = 69;
    const nodes = [0, 1].map(index => {
      const angle = orbit + index * Math.PI;
      return {
        x: CENTER + Math.cos(angle) * nodeRadius,
        y: CENTER + Math.sin(angle) * nodeRadius,
        index
      };
    });

    ctx.save();
    ctx.translate(CENTER, CENTER);

    const aura = ctx.createRadialGradient(0, 0, 28, 0, 0, 130);
    aura.addColorStop(0, "rgba(66, 207, 142, .16)");
    aura.addColorStop(1, "rgba(66, 207, 142, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(121, 218, 164, .34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(192, 225, 172, .36)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 122, visualTime * .16, visualTime * .16 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.rotate(orbit);
    ctx.strokeStyle = "rgba(133, 214, 160, .52)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-nodeRadius, 0);
    ctx.lineTo(nodeRadius, 0);
    ctx.stroke();
    ctx.strokeStyle = "rgba(207, 237, 177, .72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-nodeRadius, -3);
    ctx.lineTo(nodeRadius, -3);
    ctx.stroke();
    for (const x of [-nodeRadius, nodeRadius]) {
      ctx.fillStyle = "#234e3c";
      ctx.strokeStyle = "rgba(173, 235, 171, .7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d6d89e";
      ctx.beginPath();
      ctx.arc(x, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "#355f48";
    ctx.shadowColor = "#82e4aa";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(224, 242, 190, .8)";
    ctx.stroke();
    ctx.fillStyle = "#c8e78d";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const node of nodes) {
      const spin = visualTime * (node.index === 0 ? 1.65 : -1.35) + drumSpinControl;
      drawDensityDrum(node.x, node.y, spin);
      drawJadeNode(node.x, node.y, node.index);
    }
  }

  function drawDensityDrum(x, y, spin) {
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = "rgba(10, 28, 21, .78)";
    ctx.strokeStyle = "rgba(125, 219, 164, .66)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 43, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(165, 216, 156, .46)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 23, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(spin);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const innerX = Math.cos(angle) * 13;
      const innerY = Math.sin(angle) * 9;
      const outerX = Math.cos(angle) * 35;
      const outerY = Math.sin(angle) * 22;
      ctx.strokeStyle = i % 2 === 0 ? "rgba(175, 240, 171, .84)" : "rgba(68, 173, 125, .72)";
      ctx.lineWidth = i % 2 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(innerX, innerY);
      ctx.lineTo(outerX, outerY);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(219, 235, 174, .68)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(137, 210, 146, .8)";
    for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * 41, Math.sin(angle) * 27, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawJadeNode(x, y, index) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-visualTime * (index === 0 ? .7 : .55));
    const jade = ctx.createLinearGradient(-14, -15, 14, 15);
    jade.addColorStop(0, "#d5ef9b");
    jade.addColorStop(.42, "#63dfa1");
    jade.addColorStop(1, "#198366");
    ctx.fillStyle = jade;
    ctx.shadowColor = "#6ef0b4";
    ctx.shadowBlur = 19;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, -7);
    ctx.lineTo(14, 5);
    ctx.lineTo(0, 15);
    ctx.lineTo(-13, 5);
    ctx.lineTo(-11, -7);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(232, 255, 203, .86)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(239, 255, 209, .55)";
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(5, -4);
    ctx.lineTo(0, 1);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHazard(hazard) {
    const x = CENTER + Math.cos(hazard.angle) * hazard.radius;
    const y = CENTER + Math.sin(hazard.angle) * hazard.radius;
    const size = hazard.size + Math.sin(hazard.wobble) * 1.2;
    if (hazard.kind === "stone") {
      drawCrackingStone(x, y, size, hazard);
      return;
    }
    const gold = hazard.hue === "gold";
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hazard.angle + visualTime);
    ctx.shadowColor = gold ? "#efc272" : "#df8253";
    ctx.shadowBlur = 12;
    ctx.fillStyle = gold ? "#d9a660" : "#b9664b";
    ctx.beginPath();
    ctx.moveTo(-size * .72, -size * .55);
    ctx.lineTo(size * .66, -size * .74);
    ctx.lineTo(size, size * .14);
    ctx.lineTo(size * .22, size * .87);
    ctx.lineTo(-size * .75, size * .61);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 218, 164, .5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawCrackingStone(x, y, size, hazard) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hazard.angle + visualTime * .7);

    ctx.shadowColor = "#ef7658";
    ctx.shadowBlur = 7 + (Math.sin(hazard.crackPhase) + 1) * 3;
    const stone = ctx.createLinearGradient(-size, -size, size, size);
    stone.addColorStop(0, "#a19a82");
    stone.addColorStop(.45, "#696c60");
    stone.addColorStop(1, "#454e46");
    ctx.fillStyle = stone;
    ctx.strokeStyle = "rgba(224, 192, 139, .82)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-size * .72, -size * .62);
    ctx.lineTo(-size * .1, -size);
    ctx.lineTo(size * .65, -size * .72);
    ctx.lineTo(size, -size * .12);
    ctx.lineTo(size * .75, size * .72);
    ctx.lineTo(size * .05, size);
    ctx.lineTo(-size * .68, size * .7);
    ctx.lineTo(-size, size * .05);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    ctx.fillStyle = "rgba(206, 192, 153, .2)";
    ctx.beginPath();
    ctx.moveTo(-size * .65, -size * .55);
    ctx.lineTo(-size * .08, -size * .82);
    ctx.lineTo(size * .12, -size * .12);
    ctx.lineTo(-size * .48, size * .14);
    ctx.closePath();
    ctx.fill();

    const crackGlow = .7 + (Math.sin(hazard.crackPhase) + 1) * .15;
    ctx.strokeStyle = `rgba(255, 133, 100, ${crackGlow})`;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-size * .12, -size * .86);
    ctx.lineTo(size * .02, -size * .35);
    ctx.lineTo(-size * .36, -size * .05);
    ctx.lineTo(size * .12, size * .2);
    ctx.lineTo(size * .34, size * .72);
    ctx.moveTo(-size * .35, -size * .05);
    ctx.lineTo(-size * .76, size * .18);
    ctx.moveTo(size * .12, size * .2);
    ctx.lineTo(size * .63, -size * .13);
    ctx.stroke();

    ctx.fillStyle = "#ffb17a";
    ctx.shadowColor = "#ff7358";
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(size * .02, -size * .35, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShard(shard) {
    const pulse = 1 + Math.sin(shard.pulse) * .12;
    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.rotation);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "#60edac";
    ctx.shadowBlur = 17;
    ctx.fillStyle = "#71e8aa";
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, -2);
    ctx.lineTo(5, 7);
    ctx.lineTo(-5, 7);
    ctx.lineTo(-7, -2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(223, 255, 210, .7)";
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(3, -1);
    ctx.lineTo(0, 2);
    ctx.lineTo(-3, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawOre(ore) {
    const positive = ore.positive;
    const color = positive ? "#65e0a1" : "#df9164";
    const dark = positive ? "#176d51" : "#864631";
    const glow = positive ? "rgba(77, 228, 160, .3)" : "rgba(235, 131, 87, .28)";
    ctx.save();
    ctx.translate(ore.x, ore.y);
    ctx.rotate(ore.rotation);
    const pulse = 1 + Math.sin(ore.pulse) * .06;
    ctx.scale(pulse, pulse);

    ctx.fillStyle = ore === selectedOre ? "rgba(244, 241, 185, .36)" : glow;
    ctx.beginPath();
    ctx.arc(0, 0, ore === selectedOre ? 26 : 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = dark;
    ctx.strokeStyle = color;
    ctx.lineWidth = ore === selectedOre ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(-5, -14);
    ctx.lineTo(10, -13);
    ctx.lineTo(14, -7);
    ctx.lineTo(13, 9);
    ctx.lineTo(6, 14);
    ctx.lineTo(-10, 12);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = positive ? "#77e3a8" : "#e4a071";
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(-4, -11);
    ctx.lineTo(8, -10);
    ctx.lineTo(10, -5);
    ctx.lineTo(9, 6);
    ctx.lineTo(4, 10);
    ctx.lineTo(-7, 8);
    ctx.lineTo(-10, 3);
    ctx.closePath();
    ctx.fill();

    ctx.rotate(-ore.rotation);
    ctx.fillStyle = positive ? "#123e30" : "#532c23";
    ctx.font = "bold 17px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(positive ? "+" : "−", 0, 1);
    ctx.restore();
  }

  function drawPlayer() {
    const angle = Math.hypot(player.vx, player.vy) > 16 ? Math.atan2(player.vy, player.vx) : -Math.PI / 2;
    const moving = Math.hypot(player.vx, player.vy) > 35;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(angle + Math.PI / 2);
    const flicker = player.invulnerable > 0 && Math.floor(visualTime * 15) % 2 === 0;
    if (flicker) ctx.globalAlpha = .4;

    ctx.fillStyle = "rgba(9, 24, 19, .45)";
    ctx.beginPath();
    ctx.ellipse(0, 8, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (moving) {
      const sway = Math.sin(visualTime * 17) * 2;
      ctx.strokeStyle = "rgba(182, 231, 105, .9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 5);
      ctx.quadraticCurveTo(-3 + sway, 11, 1 - sway, 16);
      ctx.stroke();
    }

    ctx.shadowColor = "#62e2a2";
    ctx.shadowBlur = 11;
    ctx.fillStyle = "#2d9a70";
    ctx.beginPath();
    ctx.moveTo(-7, -1);
    ctx.quadraticCurveTo(-8, 3, -10, 7);
    ctx.lineTo(-5, 9);
    ctx.lineTo(0, 6);
    ctx.lineTo(5, 9);
    ctx.lineTo(10, 7);
    ctx.quadraticCurveTo(8, 3, 7, -1);
    ctx.quadraticCurveTo(0, -5, -7, -1);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(195, 249, 172, .8)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#b8e378";
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.quadraticCurveTo(0, -3, 5, 0);
    ctx.lineTo(4, 5);
    ctx.lineTo(0, 7);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#edc495";
    ctx.beginPath();
    ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#26372b";
    ctx.beginPath();
    ctx.arc(0, -8, 4.8, Math.PI, Math.PI * 2);
    ctx.lineTo(4, -5);
    ctx.quadraticCurveTo(0, -7, -4, -5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#d3a56e";
    ctx.beginPath();
    ctx.arc(0, -12, 1.5, 0, Math.PI * 2);
    ctx.fill();

    if (moving) {
      ctx.fillStyle = "rgba(113, 237, 167, .78)";
      ctx.beginPath();
      ctx.moveTo(-3, 9);
      ctx.lineTo(0, 14 + Math.sin(visualTime * 18) * 2);
      ctx.lineTo(3, 9);
      ctx.fill();
    }
    ctx.restore();
  }

  function endPointerDrag(event) {
    if (event && pointerDrag && !pointerDrag.moved && state === "playing") {
      selectOreAtPoint(event.clientX, event.clientY);
    }
    pointerDrag = null;
    pointerSpinDirection = 0;
    canvas.parentElement.classList.remove("dragging");
  }

  function drawTicks() {
    for (let i = 0; i < 48; i++) {
      const angle = i * Math.PI / 24;
      const outer = 288;
      const inner = i % 4 === 0 ? 281 : 285;
      ctx.strokeStyle = i % 4 === 0 ? "rgba(174, 202, 168, .35)" : "rgba(174, 202, 168, .16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(CENTER + Math.cos(angle) * inner, CENTER + Math.sin(angle) * inner);
      ctx.lineTo(CENTER + Math.cos(angle) * outer, CENTER + Math.sin(angle) * outer);
      ctx.stroke();
    }
  }

  startButton.addEventListener("click", () => {
    if (state === "paused") {
      togglePause();
      return;
    }
    setLevel(level);
    start();
  });

  levelOneButton.addEventListener("click", () => setLevel(1));
  levelTwoButton.addEventListener("click", () => setLevel(2));

  pauseButton.addEventListener("click", () => {
    if (state === "playing" || state === "paused") togglePause();
  });

  soundButton.addEventListener("click", () => {
    soundOn = !soundOn;
    soundButton.setAttribute("aria-pressed", String(soundOn));
    soundState.textContent = soundOn ? "ON" : "OFF";
    if (soundOn) playTone(440, .09);
  });

  window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    keys.add(key);
    if (key === "enter" && state !== "playing") startButton.click();
    if (key === "r" && state === "over") startButton.click();
    if (key === "p" && !event.repeat && (state === "playing" || state === "paused")) togglePause();
  });
  window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => {
    keys.clear();
    endPointerDrag();
  });
  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", event => {
    if (state !== "playing") return;
    pointerDrag = { x: event.clientX, y: event.clientY, moved: false };
    pointerSpinDirection = 0;
    canvas.parentElement.classList.add("dragging");
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", event => {
    if (!pointerDrag || state !== "playing") return;
    const dx = event.clientX - pointerDrag.x;
    const dy = event.clientY - pointerDrag.y;
    if (Math.hypot(dx, dy) > 3) pointerDrag.moved = true;
    rotorControl += dx * .012;
    drumSpinControl += dy * .012;
    if (Math.abs(dy) > .5) pointerSpinDirection = Math.sign(dy);
    pointerDrag.x = event.clientX;
    pointerDrag.y = event.clientY;
    event.preventDefault();
  });
  canvas.addEventListener("pointerup", endPointerDrag);
  canvas.addEventListener("pointercancel", endPointerDrag);
  canvas.addEventListener("lostpointercapture", endPointerDrag);

  setLevel(1);
  updateHud();
  resize();
  draw();
})();

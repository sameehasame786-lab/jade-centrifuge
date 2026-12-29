(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const screen = document.querySelector("#screen");
  const startButton = document.querySelector("#start-button");
  const pauseButton = document.querySelector("#pause-button");
  const scoreElement = document.querySelector("#score");
  const fragmentsElement = document.querySelector("#fragments");
  const bestElement = document.querySelector("#best");
  const stabilityElement = document.querySelector("#stability");
  const scoreBar = document.querySelector("#score-bar");
  const clockElement = document.querySelector("#clock");
  const statusElement = document.querySelector("#status");
  const screenTitle = document.querySelector("#screen-title");
  const screenCopy = document.querySelector("#screen-copy");
  const toast = document.querySelector("#toast");
  const soundButton = document.querySelector("#sound-button");
  const soundState = document.querySelector("#sound-state");

  const WORLD = 600;
  const CENTER = WORLD / 2;
  const keys = new Set();
  const player = { x: CENTER, y: CENTER, vx: 0, vy: 0, radius: 8, invulnerable: 0 };
  let hazards = [];
  let shards = [];
  let particles = [];
  let state = "ready";
  let elapsed = 0;
  let score = 0;
  let fragments = 0;
  let stability = 100;
  let spawnTimer = 0;
  let shardTimer = 0;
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
    fragments = 0;
    stability = 100;
    spawnTimer = 0.8;
    shardTimer = 1.2;
    hazards = [];
    shards = [];
    particles = [];
    player.x = CENTER;
    player.y = CENTER;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 1;
    updateHud();
  }

  function start() {
    if (state === "playing") return;
    reset();
    state = "playing";
    screen.classList.add("hidden");
    pauseButton.textContent = "Ⅱ";
    pauseButton.setAttribute("aria-label", "Pause game");
    statusElement.textContent = "FIELD ACTIVE";
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function finish() {
    state = "over";
    statusElement.textContent = "RUN COMPLETE";
    screenTitle.innerHTML = "Orbit<br><em>broken.</em>";
    screenCopy.textContent = `You held on for ${formatTime(elapsed)} and collected ${fragments} jade fragment${fragments === 1 ? "" : "s"}. Final score: ${pad(score)}.`;
    startButton.innerHTML = 'RUN IT BACK <span aria-hidden="true">↗</span>';
    screen.classList.remove("hidden");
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
      statusElement.textContent = "FIELD ACTIVE";
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function updateHud() {
    scoreElement.textContent = pad(score);
    fragmentsElement.textContent = String(fragments).padStart(2, "0");
    stabilityElement.textContent = `${Math.ceil(stability)}%`;
    scoreBar.style.width = `${Math.max(0, stability)}%`;
    clockElement.textContent = formatTime(elapsed);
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
    const radius = 214 + Math.random() * 62;
    const speed = 0.4 + Math.min(elapsed / 90, 0.5);
    hazards.push({
      angle,
      radius,
      orbit: (Math.random() < 0.5 ? -1 : 1) * speed * (0.65 + Math.random() * 0.7),
      size: 9 + Math.random() * 6,
      wobble: Math.random() * Math.PI * 2,
      hue: Math.random() < 0.22 ? "gold" : "copper"
    });
  }

  function spawnShard() {
    const angle = Math.random() * Math.PI * 2;
    const radius = 44 + Math.random() * 185;
    shards.push({ x: CENTER + Math.cos(angle) * radius, y: CENTER + Math.sin(angle) * radius, rotation: Math.random() * 6.28, pulse: Math.random() * 6.28 });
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
    visualTime += dt;
    score = Math.floor(elapsed * 10) + fragments * 100;
    stability = Math.max(0, 100 - elapsed * 0.34);
    player.invulnerable = Math.max(0, player.invulnerable - dt);

    let ax = (keys.has("ArrowRight") || keys.has("d") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("a") ? 1 : 0);
    let ay = (keys.has("ArrowDown") || keys.has("s") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("w") ? 1 : 0);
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

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnHazard();
      spawnTimer = Math.max(.46, 1.45 - elapsed * .008) * (.7 + Math.random() * .6);
    }
    shardTimer -= dt;
    if (shardTimer <= 0 && shards.length < 4) {
      spawnShard();
      shardTimer = 2.1 + Math.random() * 1.7;
    }

    for (const hazard of hazards) {
      hazard.angle += hazard.orbit * dt;
      hazard.wobble += dt * 2.3;
      const hx = CENTER + Math.cos(hazard.angle) * hazard.radius;
      const hy = CENTER + Math.sin(hazard.angle) * hazard.radius;
      if (Math.hypot(player.x - hx, player.y - hy) < player.radius + hazard.size + 2 && player.invulnerable <= 0) {
        stability -= 16;
        player.invulnerable = .9;
        player.vx = (player.x - hx) * 5;
        player.vy = (player.y - hy) * 5;
        burst(hx, hy, "#dc9463", 9);
        playTone(160, .13, "triangle");
        showToast("IMPACT — HOLD YOUR LINE");
        if (stability <= 0) {
          updateHud();
          finish();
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

    const bg = ctx.createRadialGradient(CENTER, CENTER, 30, CENTER, CENTER, 340);
    bg.addColorStop(0, "#19261d");
    bg.addColorStop(.58, "#111b15");
    bg.addColorStop(1, "#0e1511");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WORLD, WORLD);

    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 276, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(175, 207, 174, .055)";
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
      ctx.strokeStyle = r === 247 ? "rgba(182, 231, 105, .15)" : "rgba(175, 207, 174, .055)";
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
    drawCore();

    for (const shard of shards) drawShard(shard);
    for (const hazard of hazards) drawHazard(hazard);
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

  function drawCore() {
    ctx.save();
    ctx.translate(CENTER, CENTER);
    ctx.rotate(visualTime * .22);
    ctx.strokeStyle = "rgba(151, 221, 143, .34)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-visualTime * .5);
    ctx.strokeStyle = "rgba(151, 221, 143, .18)";
    ctx.beginPath();
    ctx.arc(0, 0, 41, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(visualTime * .28);
    const gradient = ctx.createLinearGradient(-18, -20, 19, 20);
    gradient.addColorStop(0, "#c8ed89");
    gradient.addColorStop(.45, "#4ccd9c");
    gradient.addColorStop(1, "#197c61");
    ctx.fillStyle = gradient;
    ctx.shadowColor = "#6ef0b4";
    ctx.shadowBlur = 23;
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(15, -9);
    ctx.lineTo(17, 8);
    ctx.lineTo(0, 20);
    ctx.lineTo(-16, 8);
    ctx.lineTo(-13, -10);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(223, 255, 194, .68)";
    ctx.stroke();
    ctx.fillStyle = "rgba(221, 255, 207, .5)";
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(8, -5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-7, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHazard(hazard) {
    const x = CENTER + Math.cos(hazard.angle) * hazard.radius;
    const y = CENTER + Math.sin(hazard.angle) * hazard.radius;
    const size = hazard.size + Math.sin(hazard.wobble) * 1.2;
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

  function drawPlayer() {
    const angle = Math.hypot(player.vx, player.vy) > 16 ? Math.atan2(player.vy, player.vx) : -Math.PI / 2;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(angle + Math.PI / 2);
    const flicker = player.invulnerable > 0 && Math.floor(visualTime * 15) % 2 === 0;
    if (flicker) ctx.globalAlpha = .4;
    ctx.shadowColor = "#d3ff91";
    ctx.shadowBlur = 13;
    ctx.fillStyle = "#d6f39c";
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 5);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#4a9b70";
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3, 5);
    ctx.lineTo(-3, 5);
    ctx.closePath();
    ctx.fill();
    if (Math.hypot(player.vx, player.vy) > 35) {
      ctx.fillStyle = "rgba(88, 225, 160, .65)";
      ctx.beginPath();
      ctx.moveTo(-3, 8);
      ctx.lineTo(0, 14 + Math.random() * 6);
      ctx.lineTo(3, 8);
      ctx.fill();
    }
    ctx.restore();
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
    startButton.innerHTML = 'INITIALIZE RUN <span aria-hidden="true">↗</span>';
    screenTitle.innerHTML = "A little<br><em>centrifugal</em><br>force.";
    screenCopy.textContent = "Pilot the jade core through a storm of spinning fragments. How long can you hold your orbit?";
    start();
  });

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
    if (key === "p" && (state === "playing" || state === "paused")) togglePause();
  });
  window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("resize", resize);

  resize();
  draw();
})();

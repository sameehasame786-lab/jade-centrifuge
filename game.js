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
  const platforms = [
    { x: 300, y: 145, rotation: 0 },
    { x: 433, y: 222, rotation: .24 },
    { x: 433, y: 378, rotation: -.2 },
    { x: 300, y: 455, rotation: .12 },
    { x: 167, y: 378, rotation: .2 },
    { x: 167, y: 222, rotation: -.18 }
  ];
  const keys = new Set();
  const player = { x: CENTER, y: CENTER + 56, vx: 0, vy: 0, radius: 8, invulnerable: 0 };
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
    player.y = CENTER + 56;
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

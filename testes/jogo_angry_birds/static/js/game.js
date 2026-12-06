/* Renderização, controles por Pointer Events e fluxo das fases. */
(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const context = canvas.getContext("2d");
  const WIDTH = 1200;
  const HEIGHT = 660;
  const FLOOR = 560;
  const SLING = { x: 170, y: 466 };
  const MAX_PULL = 100;
  const LAUNCH_POWER = 9.4;
  const ui = window.GameUI;
  let state = "home";
  let pausedFrom = null;
  let stageIndex = 0;
  let score = 0;
  let record = 0;
  let world = null;
  let aim = null;
  let particles = [];
  let clouds = [];
  let lastFrame = 0;
  let settleTimer = 0;
  let shotTimer = 0;
  let transitionTimer = 0;
  let scoreSaveTimer = 0;
  let deviceScale = 1;

  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: i * 220 + 20, y: 86 + (i % 3) * 48, size: 0.7 + (i % 4) * 0.12, speed: 5 + (i % 3) * 2 });
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    deviceScale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bounds.width * deviceScale);
    canvas.height = Math.round(bounds.height * deviceScale);
    const scale = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
    const offsetX = (canvas.width - WIDTH * scale) / 2;
    const offsetY = (canvas.height - HEIGHT * scale) / 2;
    context.setTransform(1, 0, 0, 1, 0, 0);
    const letterbox = context.createLinearGradient(0, 0, 0, canvas.height);
    letterbox.addColorStop(0, "#83c9e6");
    letterbox.addColorStop(0.42, "#b6e2eb");
    letterbox.addColorStop(0.67, "#a6d7a1");
    letterbox.addColorStop(1, "#d5b078");
    context.fillStyle = letterbox;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  }

  function freshWorld(level) {
    return {
      birds: Array.from({ length: level.birds }, function (_, index) {
        return {
          x: SLING.x - (index === 0 ? 0 : (index % 2) * 30 + 24),
          y: SLING.y + 24 + Math.floor(index / 2) * 1.5,
          r: 19,
          vx: 0,
          vy: 0,
          queued: true,
          dead: false,
          sleepTime: 0,
          flightTime: 0,
          launched: false,
          color: ["#e54e42", "#e9ab3e", "#69a9ca", "#e46e58", "#9a72bb", "#e0a13c"][index % 6]
        };
      }),
      pigs: level.pigs.map(function (pig) {
        return Object.assign({ vx: 0, vy: 0, r: pig.radius, health: 1, dead: false, grounded: false, fallDistance: 0, blink: Math.random() * 3 }, pig);
      }),
      blocks: level.blocks.map(function (block, index) {
        return Object.assign({
          vx: 0,
          vy: 0,
          dead: false,
          sleeping: true,
          damage: 0,
          durability: 1.08 + ((index % 3) * 0.22),
          mass: Math.max(0.7, block.w * block.h / 1800),
          shade: index % 2
        }, block);
      })
    };
  }

  function setScore(next) {
    score = Math.max(0, Math.round(next));
    ui.setText("score-value", score.toLocaleString("pt-BR"));
    window.clearTimeout(scoreSaveTimer);
    scoreSaveTimer = window.setTimeout(saveRecord, 500);
  }

  async function loadRecord() {
    try {
      const response = await fetch("/api/record", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Não foi possível carregar o recorde.");
      const data = await response.json();
      record = Number(data.record) || 0;
      ui.setText("record-value", record.toLocaleString("pt-BR"));
    } catch (error) {
      ui.setText("record-value", "—");
      ui.notify("Recorde indisponível neste momento");
    }
  }

  async function saveRecord() {
    try {
      const response = await fetch("/api/record", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ score: score })
      });
      if (!response.ok) throw new Error("Não foi possível salvar o recorde.");
      const data = await response.json();
      record = Number(data.record) || record;
      ui.setText("record-value", record.toLocaleString("pt-BR"));
    } catch (error) {
      ui.notify("Não foi possível salvar o recorde");
    }
  }

  function updateHud() {
    const level = window.GameLevels[stageIndex];
    ui.setText("level-value", (stageIndex + 1) + " / " + window.GameLevels.length);
    ui.setText("birds-value", world.birds.filter(function (bird) { return bird.queued && !bird.dead; }).length);
    ui.setText("hint-text", world.birds.some(function (bird) { return bird.queued; })
      ? "Puxe o pássaro para mirar"
      : "Aguarde a poeira baixar");
    if (level) document.getElementById("pause-button").disabled = state !== "playing" && state !== "settling";
  }

  function startLevel(index, keepScore) {
    stageIndex = index;
    if (!keepScore) setScore(0);
    world = freshWorld(window.GameLevels[stageIndex]);
    particles = [];
    aim = null;
    settleTimer = 0;
    shotTimer = 0;
    transitionTimer = 0;
    state = "playing";
    pausedFrom = null;
    ui.hideScreens();
    updateHud();
  }

  function startGame() {
    startLevel(0, false);
    loadRecord();
  }

  function restartLevel() {
    startLevel(stageIndex, true);
    ui.notify("Fase reiniciada");
  }

  function pauseToggle() {
    if (state === "playing" || state === "settling") {
      pausedFrom = state;
      state = "paused";
      ui.showScreen("pause-screen");
    } else if (state === "paused") {
      state = pausedFrom || "playing";
      pausedFrom = null;
      ui.hideScreens();
    }
    updateHud();
  }

  function worldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const offsetX = (rect.width - WIDTH * scale) / 2;
    const offsetY = (rect.height - HEIGHT * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale
    };
  }

  function currentBird() {
    return world && world.birds.find(function (bird) { return bird.queued && !bird.dead; });
  }

  function pointerDown(event) {
    if (state !== "playing" || !world) return;
    const point = worldPoint(event);
    const bird = currentBird();
    if (!bird || Math.hypot(point.x - bird.x, point.y - bird.y) > bird.r + 20) return;
    canvas.setPointerCapture(event.pointerId);
    aim = { pointerId: event.pointerId, bird: bird, x: point.x, y: point.y };
    event.preventDefault();
  }

  function pointerMove(event) {
    if (!aim || aim.pointerId !== event.pointerId) return;
    const point = worldPoint(event);
    const dx = point.x - SLING.x;
    const dy = point.y - SLING.y;
    const distance = Math.hypot(dx, dy);
    const scale = distance > MAX_PULL ? MAX_PULL / distance : 1;
    aim.x = SLING.x + dx * scale;
    aim.y = SLING.y + dy * scale;
    aim.bird.x = aim.x;
    aim.bird.y = aim.y;
    event.preventDefault();
  }

  function pointerUp(event) {
    if (!aim || aim.pointerId !== event.pointerId) return;
    const bird = aim.bird;
    const pullX = SLING.x - bird.x;
    const pullY = SLING.y - bird.y;
    aim = null;
    if (Math.hypot(pullX, pullY) < 12) {
      bird.x = SLING.x;
      bird.y = SLING.y + 24;
      return;
    }
    bird.queued = false;
    bird.launched = true;
    bird.flightTime = 0;
    bird.vx = pullX * LAUNCH_POWER;
    bird.vy = pullY * LAUNCH_POWER;
    shotTimer = 0;
    state = "settling";
    ui.sound("launch");
    updateHud();
    event.preventDefault();
  }

  function makeParticles(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 190;
      particles.push({ x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 35, life: 0.5 + Math.random() * 0.45, maxLife: 0.95, size: 2 + Math.random() * 5, color: color });
    }
  }

  function updateParticles(dt) {
    particles.forEach(function (particle) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 240 * dt;
      particle.vx *= 0.98;
      particle.life -= dt;
    });
    particles = particles.filter(function (particle) { return particle.life > 0; });
  }

  function handleEvents(events) {
    events.forEach(function (event) {
      if (event.type === "block") {
        setScore(score + 500);
        makeParticles(event.x, event.y, "#b8763d", 14);
        ui.sound("impact");
      } else if (event.type === "pig") {
        setScore(score + 5000);
        makeParticles(event.x, event.y, "#80bf64", 21);
        ui.sound("pig");
      } else if (event.type === "impact" && event.strength > 160) {
        makeParticles(event.x, event.y, "#fff3c1", 5);
        ui.sound("impact");
      }
    });
  }

  function resolveProgress(dt) {
    const pigsAlive = world.pigs.some(function (pig) { return !pig.dead; });
    const activeBird = world.birds.some(function (bird) { return bird.launched && !bird.dead; });
    const birdsWaiting = world.birds.some(function (bird) { return bird.queued && !bird.dead; });
    if (!pigsAlive) {
      if (state !== "won" && state !== "complete") {
        state = "won";
        const remaining = world.birds.filter(function (bird) { return bird.queued && !bird.dead; }).length;
        setScore(score + remaining * 10000);
        showResult(true, false);
        transitionTimer = 2.7;
      }
      return;
    }
    if (!activeBird && !birdsWaiting) {
      settleTimer += dt;
      if (settleTimer > 0.75 && state !== "lost") {
        state = "lost";
        showResult(false, false);
      }
    } else {
      settleTimer = 0;
    }
  }

  function showResult(won, final) {
    const title = document.getElementById("result-title");
    const eyebrow = document.getElementById("result-eyebrow");
    const icon = document.getElementById("result-icon");
    const copy = document.getElementById("result-copy");
    const primary = document.getElementById("result-primary-button");
    const retry = document.getElementById("result-restart-button");
    document.getElementById("final-score-value").textContent = score.toLocaleString("pt-BR");
    if (won && final) {
      title.innerHTML = "VOCÊ É<br><em>INCRÍVEL!</em>";
      eyebrow.innerHTML = "<span></span> TODAS AS FASES CONCLUÍDAS";
      icon.textContent = "🏆";
      copy.textContent = "O quintal está salvo. Que aventura!";
      primary.textContent = "JOGAR NOVAMENTE";
      primary.insertAdjacentHTML("beforeend", " <span>→</span>");
      primary.dataset.action = "new-game";
      retry.hidden = true;
    } else if (won) {
      title.innerHTML = "MANDOU<br><em>BEM!</em>";
      eyebrow.innerHTML = "<span></span> FASE CONCLUÍDA";
      icon.textContent = "★";
      copy.textContent = "Os porquinhos foram surpreendidos.";
      primary.innerHTML = "PRÓXIMA FASE <span>→</span>";
      primary.dataset.action = "next";
      retry.hidden = false;
    } else {
      title.innerHTML = "QUASE<br><em>LÁ!</em>";
      eyebrow.innerHTML = "<span></span> MAIS UMA TENTATIVA?";
      icon.textContent = "↻";
      copy.textContent = "Os porquinhos ainda estão no quintal.";
      primary.innerHTML = "TENTAR DE NOVO <span>→</span>";
      primary.dataset.action = "retry";
      retry.hidden = false;
    }
    ui.showScreen("result-screen");
    saveRecord();
  }

  function nextStage() {
    if (stageIndex + 1 >= window.GameLevels.length) {
      state = "complete";
      showResult(true, true);
    } else {
      startLevel(stageIndex + 1, true);
      ui.notify("Fase " + (stageIndex + 1) + ": " + window.GameLevels[stageIndex].name);
    }
  }

  function finishShotIfNeeded(dt) {
    if (state !== "settling") return;
    shotTimer += dt;
    const moving = world.birds.some(function (bird) {
      return bird.launched && !bird.dead && (Math.abs(bird.vx) > 24 || Math.abs(bird.vy) > 24);
    });
    const blocksMoving = world.blocks.some(function (block) {
      return !block.dead && (Math.abs(block.vx) > 16 || Math.abs(block.vy) > 22);
    });
    if ((!moving && !blocksMoving) || shotTimer > 2.4) {
      world.birds.forEach(function (bird) {
        if (bird.launched) bird.dead = true;
      });
      const next = currentBird();
      if (next) {
        next.queued = false;
        next.x = SLING.x;
        next.y = SLING.y + 24;
        next.queued = true;
        state = "playing";
      }
      updateHud();
    }
  }

  function drawBackground(time) {
    const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#83c9e6");
    sky.addColorStop(0.65, "#b6e2eb");
    sky.addColorStop(1, "#e5e8c1");
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.globalAlpha = 0.82;
    clouds.forEach(function (cloud) {
      const x = ((cloud.x + time * cloud.speed) % (WIDTH + 180)) - 90;
      context.fillStyle = "rgba(255,255,255,.78)";
      context.beginPath();
      context.ellipse(x, cloud.y, 37 * cloud.size, 13 * cloud.size, 0, 0, Math.PI * 2);
      context.ellipse(x - 19 * cloud.size, cloud.y + 1, 19 * cloud.size, 10 * cloud.size, 0, 0, Math.PI * 2);
      context.ellipse(x + 16 * cloud.size, cloud.y - 5, 23 * cloud.size, 14 * cloud.size, 0, 0, Math.PI * 2);
      context.fill();
    });
    context.restore();

    context.fillStyle = "#a6d7a1";
    context.beginPath();
    context.moveTo(0, 475);
    context.bezierCurveTo(180, 400, 270, 472, 440, 450);
    context.bezierCurveTo(630, 405, 740, 477, 930, 438);
    context.bezierCurveTo(1050, 410, 1120, 434, 1200, 400);
    context.lineTo(1200, FLOOR);
    context.lineTo(0, FLOOR);
    context.closePath();
    context.fill();
    context.fillStyle = "#8fc98e";
    context.beginPath();
    context.moveTo(0, 515);
    context.bezierCurveTo(200, 476, 350, 518, 530, 489);
    context.bezierCurveTo(730, 460, 890, 522, 1200, 478);
    context.lineTo(1200, FLOOR);
    context.lineTo(0, FLOOR);
    context.closePath();
    context.fill();

    context.fillStyle = "#d5b078";
    context.fillRect(0, FLOOR, WIDTH, HEIGHT - FLOOR);
    context.fillStyle = "#7caf58";
    context.fillRect(0, FLOOR - 5, WIDTH, 10);
    context.fillStyle = "#98c968";
    for (let x = 0; x < WIDTH; x += 16) {
      context.beginPath();
      context.moveTo(x, FLOOR - 4);
      context.lineTo(x + 4, FLOOR - 12 - (x % 3));
      context.lineTo(x + 8, FLOOR - 4);
      context.fill();
    }
    context.fillStyle = "rgba(126,84,48,.15)";
    for (let x = 25; x < WIDTH; x += 79) {
      context.beginPath();
      context.ellipse(x, FLOOR + 35 + (x % 20), 11, 3, 0.1, 0, Math.PI * 2);
      context.fill();
    }
    drawTree(715, 470, 0.73);
    drawTree(1138, 448, 1.08);
  }

  function drawTree(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "#8b6842";
    context.fillRect(-6, -62, 12, 65);
    context.fillStyle = "#78ad72";
    [[0, -89, 30], [-19, -71, 23], [19, -69, 24]].forEach(function (leaf) {
      context.beginPath();
      context.arc(leaf[0], leaf[1], leaf[2], 0, Math.PI * 2);
      context.fill();
    });
    context.restore();
  }

  function drawSlingshot() {
    context.save();
    context.lineCap = "round";
    context.strokeStyle = "#794522";
    context.lineWidth = 17;
    context.beginPath();
    context.moveTo(SLING.x, FLOOR + 1);
    context.lineTo(SLING.x - 7, SLING.y - 27);
    context.lineTo(SLING.x - 30, SLING.y - 72);
    context.moveTo(SLING.x - 5, SLING.y - 29);
    context.lineTo(SLING.x + 19, SLING.y - 72);
    context.stroke();
    context.strokeStyle = "#b5793e";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(SLING.x - 1, FLOOR - 3);
    context.lineTo(SLING.x - 8, SLING.y - 27);
    context.lineTo(SLING.x - 30, SLING.y - 72);
    context.moveTo(SLING.x - 5, SLING.y - 29);
    context.lineTo(SLING.x + 19, SLING.y - 72);
    context.stroke();
    context.strokeStyle = "#523a31";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(SLING.x - 30, SLING.y - 72);
    context.lineTo(aim ? aim.bird.x : SLING.x, aim ? aim.bird.y : SLING.y + 24);
    context.lineTo(SLING.x + 19, SLING.y - 72);
    context.stroke();
    context.restore();
  }

  function roundedRect(x, y, w, h, r) {
    context.beginPath();
    context.roundRect(x, y, w, h, r);
  }

  function drawBird(bird, isCurrent) {
    context.save();
    context.translate(bird.x, bird.y);
    const angle = bird.launched ? Math.atan2(bird.vy, bird.vx) * 0.22 : 0;
    context.rotate(angle);
    context.shadowColor = "rgba(48,54,49,.24)";
    context.shadowBlur = 9;
    context.shadowOffsetY = 5;
    context.fillStyle = bird.color;
    context.beginPath();
    context.arc(0, 0, bird.r, 0, Math.PI * 2);
    context.fill();
    context.shadowColor = "transparent";
    context.fillStyle = "rgba(255,255,255,.25)";
    context.beginPath();
    context.ellipse(-5, -8, 8, 4, -0.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f4e3c2";
    context.beginPath();
    context.ellipse(2, 8, 12, 8, 0.15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fff";
    context.beginPath();
    context.ellipse(7, -4, 5, 7, 0.1, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#28323b";
    context.beginPath();
    context.arc(9, -3, 2.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f0bf57";
    context.beginPath();
    context.moveTo(15, 2);
    context.lineTo(27, 6);
    context.lineTo(15, 10);
    context.closePath();
    context.fill();
    context.fillStyle = "#6b392f";
    context.beginPath();
    context.moveTo(-7, -17);
    context.lineTo(-2, -28);
    context.lineTo(3, -18);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(1, -18);
    context.lineTo(10, -26);
    context.lineTo(9, -15);
    context.closePath();
    context.fill();
    if (isCurrent && !aim && state === "playing") {
      context.strokeStyle = "rgba(255,255,255,.78)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, bird.r + 5, 0, Math.PI * 2);
      context.stroke();
    }
    context.restore();
  }

  function drawPig(pig, time) {
    context.save();
    context.translate(pig.x, pig.y);
    context.shadowColor = "rgba(35,73,42,.22)";
    context.shadowBlur = 7;
    context.shadowOffsetY = 4;
    context.fillStyle = "#6daa49";
    context.beginPath();
    context.arc(0, 0, pig.r, 0, Math.PI * 2);
    context.fill();
    context.shadowColor = "transparent";
    context.fillStyle = "#88c85a";
    context.beginPath();
    context.arc(-4, -7, pig.r * 0.68, Math.PI, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fff";
    context.beginPath();
    context.ellipse(-7, -3, 5.2, 6.4, -0.1, 0, Math.PI * 2);
    context.ellipse(6, -3, 5.2, 6.4, 0.1, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#273b2e";
    context.beginPath();
    context.arc(-6, -2, 2.3, 0, Math.PI * 2);
    context.arc(7, -2, 2.3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#91cb62";
    context.beginPath();
    context.ellipse(0, 9, 10, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#5e9d45";
    context.beginPath();
    context.ellipse(-3, 9, 1.7, 2.1, 0, 0, Math.PI * 2);
    context.ellipse(4, 9, 1.7, 2.1, 0, 0, Math.PI * 2);
    context.fill();
    if (Math.sin(time * 2.2 + pig.blink) > 0.997) {
      context.strokeStyle = "#386c39";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-12, -3); context.lineTo(-3, -3);
      context.moveTo(2, -3); context.lineTo(11, -3);
      context.stroke();
    }
    context.restore();
  }

  function drawBlock(block) {
    context.save();
    context.translate(block.x, block.y);
    context.rotate(block.angle || 0);
    const x = -block.w / 2;
    const y = -block.h / 2;
    context.shadowColor = "rgba(53,50,37,.22)";
    context.shadowBlur = 5;
    context.shadowOffsetY = 3;
    const gradient = context.createLinearGradient(x, y, x + block.w, y + block.h);
    gradient.addColorStop(0, block.shade ? "#bd8049" : "#c88c53");
    gradient.addColorStop(1, block.shade ? "#8f5d37" : "#a86e3d");
    context.fillStyle = gradient;
    roundedRect(x, y, block.w, block.h, Math.min(5, block.w * 0.2, block.h * 0.2));
    context.fill();
    context.shadowColor = "transparent";
    context.strokeStyle = "rgba(255,224,174,.55)";
    context.lineWidth = 2;
    context.stroke();
    context.strokeStyle = "rgba(91,52,29,.28)";
    context.lineWidth = 1;
    context.beginPath();
    if (block.w > block.h) {
      context.moveTo(x + 9, 0); context.lineTo(x + block.w - 8, 0);
      context.moveTo(x + 17, -block.h * 0.24); context.lineTo(x + block.w - 15, -block.h * 0.24);
    } else {
      context.moveTo(0, y + 8); context.lineTo(0, y + block.h - 8);
      context.moveTo(-block.w * 0.24, y + 15); context.lineTo(-block.w * 0.24, y + block.h - 15);
    }
    context.stroke();
    context.restore();
  }

  function drawTrajectory() {
    if (!aim) return;
    const velocity = { x: (SLING.x - aim.bird.x) * LAUNCH_POWER, y: (SLING.y - aim.bird.y) * LAUNCH_POWER };
    const points = window.GamePhysics.forecast({ x: aim.bird.x, y: aim.bird.y }, velocity, 28);
    context.save();
    points.forEach(function (point, index) {
      context.globalAlpha = 0.68 * (1 - index / points.length);
      context.fillStyle = "#fffaf1";
      context.beginPath();
      context.arc(point.x, point.y, Math.max(1.7, 4 - index * 0.07), 0, Math.PI * 2);
      context.fill();
    });
    context.restore();
  }

  function render(time) {
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground(time);
    drawSlingshot();
    drawTrajectory();
    if (world) {
      world.blocks.forEach(function (block) { if (!block.dead) drawBlock(block); });
      world.pigs.forEach(function (pig) { if (!pig.dead) drawPig(pig, time); });
      world.birds.forEach(function (bird, index) {
        if (bird.dead) return;
        const isCurrent = bird.queued && bird === currentBird();
        drawBird(bird, isCurrent);
      });
    } else {
      drawBird({ x: SLING.x, y: SLING.y + 24, r: 19, color: "#e54e42", vx: 0, vy: 0, queued: true }, true);
      drawPig({ x: 930, y: FLOOR - 21, r: 21, blink: 0 }, time);
    }
    particles.forEach(function (particle) {
      context.globalAlpha = Math.min(1, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    });
    context.globalAlpha = 1;
  }

  function frame(timestamp) {
    const dt = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.04) : 0;
    lastFrame = timestamp;
    const time = timestamp / 1000;
    clouds.forEach(function (cloud) { cloud.x += cloud.speed * dt; });
    if (state === "playing" || state === "settling") {
      const events = [];
      window.GamePhysics.step(world, dt, events);
      handleEvents(events);
      updateParticles(dt);
      finishShotIfNeeded(dt);
      resolveProgress(dt);
    } else {
      updateParticles(dt);
    }
    if (state === "won") {
      transitionTimer -= dt;
      if (transitionTimer <= 0) nextStage();
    }
    render(time);
    window.requestAnimationFrame(frame);
  }

  document.getElementById("play-button").addEventListener("click", startGame);
  document.getElementById("instructions-play-button").addEventListener("click", function () {
    if (!world) startGame();
    else {
      state = pausedFrom || (state === "paused" ? "playing" : state);
      pausedFrom = null;
      ui.hideScreens();
    }
  });
  document.getElementById("home-help-button").addEventListener("click", function () { ui.showScreen("instructions-screen"); });
  document.getElementById("help-button").addEventListener("click", function () {
    if (world) {
      pausedFrom = state;
      state = "paused";
    }
    ui.showScreen("instructions-screen");
    updateHud();
  });
  document.querySelectorAll("[data-close-screen]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (state === "paused") {
        state = pausedFrom || "playing";
        pausedFrom = null;
      }
      else if (state === "playing" || state === "settling") state = "playing";
      else state = "home";
      ui.hideScreens();
      updateHud();
    });
  });
  document.getElementById("pause-button").addEventListener("click", pauseToggle);
  document.getElementById("resume-button").addEventListener("click", pauseToggle);
  document.getElementById("restart-button").addEventListener("click", restartLevel);
  document.getElementById("pause-restart-button").addEventListener("click", restartLevel);
  document.getElementById("result-restart-button").addEventListener("click", restartLevel);
  document.getElementById("result-home-button").addEventListener("click", function () {
    state = "home";
    world = null;
    ui.showScreen("home-screen");
    setScore(0);
    ui.setText("level-value", "—");
    ui.setText("birds-value", "—");
  });
  document.getElementById("result-primary-button").addEventListener("click", function (event) {
    const action = event.currentTarget.dataset.action;
    if (action === "next") nextStage();
    else if (action === "new-game") startGame();
    else restartLevel();
  });
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  window.addEventListener("resize", resize);
  resize();
  loadRecord();
  window.requestAnimationFrame(frame);

  window.SlingshotGame = Object.freeze({
    start: startGame,
    restartLevel: restartLevel,
    pauseToggle: pauseToggle
  });
}());

/* Motor de física simples e determinístico, com colisões círculo/retângulo e retângulo/retângulo. */
(function () {
  "use strict";

  const GRAVITY = 980;
  const FLOOR = 560;
  const WIDTH = 1200;

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function circleRect(circle, rect) {
    const nearestX = clamp(circle.x, rect.x - rect.w / 2, rect.x + rect.w / 2);
    const nearestY = clamp(circle.y, rect.y - rect.h / 2, rect.y + rect.h / 2);
    const dx = circle.x - nearestX;
    const dy = circle.y - nearestY;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= circle.r * circle.r) return null;
    const distance = Math.sqrt(distanceSquared) || 0.001;
    return { nx: dx / distance, ny: dy / distance, depth: circle.r - distance };
  }

  function rectangles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const overlapX = (a.w + b.w) / 2 - Math.abs(dx);
    const overlapY = (a.h + b.h) / 2 - Math.abs(dy);
    if (overlapX <= 0 || overlapY <= 0) return null;
    return overlapX < overlapY
      ? { nx: dx >= 0 ? 1 : -1, ny: 0, depth: overlapX }
      : { nx: 0, ny: dy >= 0 ? 1 : -1, depth: overlapY };
  }

  function bounceCircle(body, hit, restitution) {
    body.x += hit.nx * hit.depth;
    body.y += hit.ny * hit.depth;
    const normalSpeed = body.vx * hit.nx + body.vy * hit.ny;
    if (normalSpeed < 0) {
      body.vx -= (1 + restitution) * normalSpeed * hit.nx;
      body.vy -= (1 + restitution) * normalSpeed * hit.ny;
    }
  }

  function step(world, dt, events) {
    const frame = Math.min(dt, 1 / 30);
    const bodies = world.birds.concat(world.pigs);

    world.blocks.forEach(function (block) {
      if (block.dead || block.sleeping) return;
      block.vy += GRAVITY * frame;
      block.x += block.vx * frame;
      block.y += block.vy * frame;
      block.vx *= Math.pow(0.992, frame * 60);
      if (block.y + block.h / 2 > FLOOR) {
        block.y = FLOOR - block.h / 2;
        if (block.vy > 115) block.damage += block.vy * 0.001;
        block.vy = block.vy > 28 ? -block.vy * 0.12 : 0;
        block.vx *= 0.83;
      }
      if (block.x - block.w / 2 < 0) { block.x = block.w / 2; block.vx = Math.abs(block.vx) * 0.25; }
      if (block.x + block.w / 2 > WIDTH) { block.x = WIDTH - block.w / 2; block.vx = -Math.abs(block.vx) * 0.25; }
      if (block.damage >= block.durability) {
        block.dead = true;
        events.push({ type: "block", x: block.x, y: block.y });
      }
    });

    world.blocks.forEach(function (a, index) {
      if (a.dead) return;
      world.blocks.slice(index + 1).forEach(function (b) {
        if (b.dead) return;
        const hit = rectangles(a, b);
        if (!hit) return;
        if (a.sleeping && b.sleeping) return;
        a.sleeping = false;
        b.sleeping = false;
        const total = a.mass + b.mass;
        const relative = (b.vx - a.vx) * hit.nx + (b.vy - a.vy) * hit.ny;
        const pushA = hit.depth * (b.mass / total);
        const pushB = hit.depth * (a.mass / total);
        a.x -= hit.nx * pushA;
        a.y -= hit.ny * pushA;
        b.x += hit.nx * pushB;
        b.y += hit.ny * pushB;
        if (relative < 0) {
          const impulse = -(1 + 0.12) * relative / (1 / a.mass + 1 / b.mass);
          a.vx -= impulse * hit.nx / a.mass;
          a.vy -= impulse * hit.ny / a.mass;
          b.vx += impulse * hit.nx / b.mass;
          b.vy += impulse * hit.ny / b.mass;
          if (Math.abs(relative) > 350) {
            a.damage += Math.abs(relative) * 0.00055;
            b.damage += Math.abs(relative) * 0.00055;
          }
        }
      });
    });

    world.pigs.forEach(function (pig) {
      if (pig.dead) return;
      pig.vy += GRAVITY * frame;
      pig.x += pig.vx * frame;
      pig.y += pig.vy * frame;
      pig.vx *= Math.pow(0.994, frame * 60);
      if (pig.y + pig.r < FLOOR) pig.fallDistance += Math.max(0, pig.vy) * frame;
      pig.grounded = false;
      if (pig.y + pig.r >= FLOOR) {
        if (pig.fallDistance > 95 || pig.vy > 640) pig.health = 0;
        pig.y = FLOOR - pig.r;
        pig.fallDistance = 0;
        pig.grounded = true;
        pig.vy = pig.vy > 110 ? -pig.vy * 0.12 : 0;
        pig.vx *= 0.76;
      }
      world.blocks.forEach(function (block) {
        if (block.dead) return;
        const hit = circleRect(pig, block);
        if (!hit) return;
        if (hit.ny < -0.5 && pig.vy >= 0) pig.grounded = true;
        bounceCircle(pig, hit, 0.12);
        pig.vx += block.vx * 0.08;
        pig.vy += block.vy * 0.05;
      });
      if (pig.x < -80 || pig.x > WIDTH + 80 || pig.y > 760) pig.health = 0;
      if (pig.health <= 0) {
        pig.dead = true;
        events.push({ type: "pig", x: pig.x, y: pig.y });
      }
    });

    world.birds.forEach(function (bird) {
      if (bird.dead || bird.queued) return;
      bird.flightTime += frame;
      if (bird.flightTime > 6) {
        bird.dead = true;
        return;
      }
      bird.vy += GRAVITY * frame;
      bird.x += bird.vx * frame;
      bird.y += bird.vy * frame;
      bird.vx *= Math.pow(0.999, frame * 60);
      if (bird.x < bird.r || bird.x > WIDTH - bird.r) {
        bird.x = clamp(bird.x, bird.r, WIDTH - bird.r);
        bird.vx *= -0.38;
      }
      if (bird.y + bird.r >= FLOOR) {
        bird.y = FLOOR - bird.r;
        if (bird.vy > 45) bird.vy = -bird.vy * 0.18;
        else bird.vy = 0;
        bird.vx *= 0.72;
        if (Math.abs(bird.vx) < 22 && Math.abs(bird.vy) < 22) bird.sleepTime += frame;
      }
      world.blocks.forEach(function (block) {
        if (block.dead) return;
        const hit = circleRect(bird, block);
        if (!hit) return;
        const impact = Math.abs(bird.vx * hit.nx + bird.vy * hit.ny);
        block.sleeping = false;
        world.blocks.forEach(function (nearby) {
          if (!nearby.dead && Math.abs(nearby.x - block.x) < 145 && Math.abs(nearby.y - block.y) < 110) {
            nearby.sleeping = false;
          }
        });
        bounceCircle(bird, hit, 0.3);
        block.vx += bird.vx * 0.12;
        block.vy += bird.vy * 0.09;
        block.damage += Math.max(0, impact - 100) * 0.002;
        if (impact > 80) events.push({ type: "impact", x: bird.x, y: bird.y, strength: impact });
        bird.vx *= 0.58;
        bird.vy *= 0.67;
      });
      world.pigs.forEach(function (pig) {
        if (pig.dead) return;
        const dx = pig.x - bird.x;
        const dy = pig.y - bird.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= pig.r + bird.r) return;
        const nx = distance > 0 ? dx / distance : 1;
        const ny = distance > 0 ? dy / distance : 0;
        const impact = Math.hypot(bird.vx, bird.vy);
        pig.x += nx * (pig.r + bird.r - distance);
        pig.y += ny * (pig.r + bird.r - distance);
        pig.vx += bird.vx * 0.42;
        pig.vy += bird.vy * 0.35;
        pig.health -= impact > 300 ? 2 : 1;
        bird.vx *= 0.42;
        bird.vy *= 0.48;
        events.push({ type: "impact", x: pig.x, y: pig.y, strength: impact });
      });
      if (bird.sleepTime > 1.7 || bird.x > WIDTH - 10 || bird.y > FLOOR + 30) {
        bird.dead = true;
      }
    });
  }

  function forecast(start, velocity, count) {
    const points = [];
    let x = start.x;
    let y = start.y;
    let vx = velocity.x;
    let vy = velocity.y;
    const dt = 0.075;
    for (let i = 0; i < count; i += 1) {
      vx *= Math.pow(0.999, dt * 60);
      vy += GRAVITY * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > FLOOR || x > 1200 || x < 0) break;
      points.push({ x: x, y: y });
    }
    return points;
  }

  window.GamePhysics = Object.freeze({ step: step, forecast: forecast, gravity: GRAVITY });
}());

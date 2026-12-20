const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const keys = new Set();
const mouse = { x: canvas.width / 2, y: canvas.height / 2 };
const SCALE = 34;
const ISO_X = Math.cos(Math.PI / 6);
const ISO_Y = Math.sin(Math.PI / 6);
const camera = { x: 0, y: 0.7, z: 0 };
const solids = [];
const projectiles = [];
const particles = [];
const waves = [];
let message = '';
let messageTimer = 0;
let gameTime = 0;
let targetedEnemy = null;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function normalize(x, y, z) {
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
}

function showMessage(text, duration = 2) {
  message = text;
  messageTimer = duration;
}

function addSolid(x, y, z, w, h, d, color, ground = false) {
  const solid = {
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: y - h / 2,
    maxY: y + h / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    color,
    ground
  };
  solids.push(solid);
}

addSolid(0, -0.25, 0, 30, 0.5, 30, '#607d8b', true);
addSolid(4, 0.75, -2, 4, 0.5, 4, '#78909c');
addSolid(-4, 1.5, 2, 4, 0.5, 4, '#78909c');
addSolid(0, 2.5, 5, 5, 0.5, 3, '#90a4ae');
addSolid(-6, 0.75, -4, 3, 0.5, 3, '#78909c');

const player = {
  pos: { x: 0, y: 0.7, z: 0 },
  size: { w: 0.8, h: 1.4, d: 0.8 },
  vy: 0,
  onGround: false,
  health: 100,
  invulnerable: 0,
  adrenaline: 0,
  adrenalineCooldown: 0,
  punchCooldown: 0,
  facing: { x: 1, z: 0 }
};

const companion = {
  pos: { x: 3, y: 3, z: 3 },
  state: 'follow',
  timer: 0,
  cooldown: 0,
  carried: false,
  sleepPos: null
};

function makeEnemy(x, y, z, range, phase) {
  return {
    pos: { x, y: y + 0.5, z },
    home: { x, y: y + 0.5, z },
    size: { w: 1, h: 1, d: 1 },
    health: 2,
    maxHealth: 2,
    range,
    phase
  };
}

const enemies = [
  makeEnemy(5, 0, 2, 2, 0),
  makeEnemy(-4, 1.75, 2, 1.2, 1.5),
  makeEnemy(0, 2.75, 5, 1.5, 3),
  makeEnemy(-6, 1, -4, 1, 4.5)
];

function entityBox(entity) {
  return {
    minX: entity.pos.x - entity.size.w / 2,
    maxX: entity.pos.x + entity.size.w / 2,
    minY: entity.pos.y - entity.size.h / 2,
    maxY: entity.pos.y + entity.size.h / 2,
    minZ: entity.pos.z - entity.size.d / 2,
    maxZ: entity.pos.z + entity.size.d / 2
  };
}

function boxesOverlap(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function entityHitsSolid(entity, solid) {
  return boxesOverlap(entityBox(entity), solid);
}

function pointHitsSolid(point, solid) {
  return point.x > solid.minX && point.x < solid.maxX && point.y > solid.minY && point.y < solid.maxY && point.z > solid.minZ && point.z < solid.maxZ;
}

function project(point) {
  const dx = point.x - camera.x;
  const dy = point.y - camera.y;
  const dz = point.z - camera.z;
  return {
    x: canvas.width / 2 + (dx - dz) * ISO_X * SCALE,
    y: canvas.height / 2 + (dx + dz) * ISO_Y * SCALE - dy * SCALE
  };
}

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const r = clamp((value >> 16) + amount, 0, 255);
  const g = clamp(((value >> 8) & 255) + amount, 0, 255);
  const b = clamp((value & 255) + amount, 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function polygon(points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function boxFromCenter(pos, w, h, d, color) {
  return {
    minX: pos.x - w / 2,
    maxX: pos.x + w / 2,
    minY: pos.y - h / 2,
    maxY: pos.y + h / 2,
    minZ: pos.z - d / 2,
    maxZ: pos.z + d / 2,
    color
  };
}

function drawBox(box) {
  const point = (x, y, z) => project({ x, y, z });
  const top = [
    point(box.minX, box.maxY, box.minZ),
    point(box.maxX, box.maxY, box.minZ),
    point(box.maxX, box.maxY, box.maxZ),
    point(box.minX, box.maxY, box.maxZ)
  ];
  const xFace = [
    point(box.maxX, box.minY, box.minZ),
    point(box.maxX, box.maxY, box.minZ),
    point(box.maxX, box.maxY, box.maxZ),
    point(box.maxX, box.minY, box.maxZ)
  ];
  const zFace = [
    point(box.minX, box.minY, box.maxZ),
    point(box.maxX, box.minY, box.maxZ),
    point(box.maxX, box.maxY, box.maxZ),
    point(box.minX, box.maxY, box.maxZ)
  ];
  polygon(zFace, shade(box.color, -45));
  polygon(xFace, shade(box.color, -15));
  polygon(top, shade(box.color, 35));
}

function drawSuchy() {
  const body = boxFromCenter({ x: player.pos.x, y: player.pos.y - 0.15, z: player.pos.z }, 0.72, 0.95, 0.65, '#2e7d32');
  drawBox(body);
  const belly = project({ x: player.pos.x, y: player.pos.y - 0.1, z: player.pos.z });
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.ellipse(belly.x, belly.y + 5, SCALE * 0.2, SCALE * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  const head = project({ x: player.pos.x, y: player.pos.y + 0.72, z: player.pos.z });
  circle(head.x, head.y, SCALE * 0.31, '#e8d8b0');
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(head.x - 10, head.y - 8, 11, Math.PI, Math.PI * 1.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(head.x + 10, head.y - 8, 11, Math.PI * 1.2, Math.PI * 2);
  ctx.stroke();

  const eyeColor = player.adrenaline > 0 ? '#ffeb3b' : '#263238';
  circle(head.x - 7, head.y, 3, eyeColor);
  circle(head.x + 7, head.y, 3, eyeColor);
  if (player.adrenaline > 0) {
    circle(head.x - 10, head.y - 5, 5, '#ff9800');
    circle(head.x + 10, head.y - 5, 5, '#ff9800');
    circle(head.x - 7, head.y, 3, '#fff59d');
    circle(head.x + 7, head.y, 3, '#fff59d');
  }

  const leftFoot = project({ x: player.pos.x - 0.2, y: player.pos.y - 0.65, z: player.pos.z });
  const rightFoot = project({ x: player.pos.x + 0.2, y: player.pos.y - 0.65, z: player.pos.z });
  ctx.fillStyle = '#263238';
  ctx.fillRect(leftFoot.x - 7, leftFoot.y, 14, 7);
  ctx.fillRect(rightFoot.x - 7, rightFoot.y, 14, 7);

  const shoulder = project({ x: player.pos.x + 0.35, y: player.pos.y + 0.25, z: player.pos.z });
  ctx.strokeStyle = '#90a4ae';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(shoulder.x + 18, shoulder.y + 12);
  ctx.stroke();
}

function drawEnemy(enemy) {
  drawBox(boxFromCenter(enemy.pos, 1, 1, 1, '#c62828'));
  const center = project(enemy.pos);
  circle(center.x - 8, center.y - 5, 4, '#ffffff');
  circle(center.x + 8, center.y - 5, 4, '#ffffff');
  circle(center.x - 8, center.y - 5, 2, '#212121');
  circle(center.x + 8, center.y - 5, 2, '#212121');

  ctx.fillStyle = '#37474f';
  ctx.fillRect(center.x - 22, center.y - 42, 44, 6);
  ctx.fillStyle = '#ef5350';
  ctx.fillRect(center.x - 22, center.y - 42, 44 * (enemy.health / enemy.maxHealth), 6);

  if (enemy === targetedEnemy) {
    ctx.strokeStyle = '#ffeb3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 34, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCompanion() {
  const base = project(companion.pos);
  const finalForm = companion.state === 'final';
  const sleeping = companion.state === 'sleep';
  const scale = SCALE * (finalForm ? 1.25 : companion.carried ? 0.8 : 1);

  if (finalForm) {
    circle(base.x, base.y - scale * 0.5, scale * 1.5, 'rgba(255, 215, 0, 0.22)');
    ctx.strokeStyle = '#fff59d';
    ctx.lineWidth = 4;
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI * 2 * i) / 10;
      ctx.beginPath();
      ctx.moveTo(base.x + Math.cos(angle) * scale * 0.8, base.y - scale * 0.5 + Math.sin(angle) * scale * 0.6);
      ctx.lineTo(base.x + Math.cos(angle) * scale * 1.25, base.y - scale * 0.5 + Math.sin(angle) * scale * 0.95);
      ctx.stroke();
    }
  }

  if (!sleeping) {
    ctx.strokeStyle = '#d84315';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(base.x - scale * 0.35, base.y + scale * 0.35);
    ctx.lineTo(base.x - scale * 0.45, base.y + scale * 1.25);
    ctx.moveTo(base.x + scale * 0.35, base.y + scale * 0.35);
    ctx.lineTo(base.x + scale * 0.45, base.y + scale * 1.25);
    ctx.stroke();
  }

  ctx.fillStyle = finalForm ? '#ffd54f' : '#f9a825';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, scale * 0.9, scale * (sleeping ? 0.45 : 0.65), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.ellipse(base.x - scale * 0.35, base.y - scale * 0.1, scale * 0.45, scale * 0.5, -0.4, 0, Math.PI * 2);
  ctx.fill();

  const head = { x: base.x + scale * 0.35, y: base.y - scale * 1.55 };
  ctx.strokeStyle = finalForm ? '#ffd54f' : '#f9a825';
  ctx.lineWidth = scale * 0.22;
  ctx.beginPath();
  ctx.moveTo(base.x + scale * 0.25, base.y - scale * 0.35);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();
  circle(head.x, head.y, scale * 0.34, finalForm ? '#ffe082' : '#f9a825');

  polygon([
    { x: head.x + scale * 0.2, y: head.y - 4 },
    { x: head.x + scale * 0.75, y: head.y + 5 },
    { x: head.x + scale * 0.2, y: head.y + 12 }
  ], '#ef6c00');

  if (sleeping) {
    ctx.strokeStyle = '#4e342e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(head.x - 10, head.y - 4);
    ctx.lineTo(head.x - 3, head.y - 4);
    ctx.moveTo(head.x + 8, head.y - 4);
    ctx.lineTo(head.x + 15, head.y - 4);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui';
    ctx.fillText('Z z', base.x + scale, base.y - scale);
  } else {
    circle(head.x - 8, head.y - 5, 5, '#7e57c2');
    circle(head.x + 10, head.y - 5, 5, '#ffeb3b');
    circle(head.x - 8, head.y - 5, 2, '#212121');
    circle(head.x + 10, head.y - 5, 2, '#212121');
  }
}

function drawProjectile(projectile) {
  const point = project(projectile.pos);
  circle(point.x, point.y, 8, '#29b6f6');
  circle(point.x - 2, point.y - 2, 3, '#e1f5fe');
}

function drawParticle(particle) {
  const point = project(particle.pos);
  ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
  circle(point.x, point.y, 5, particle.color);
  ctx.globalAlpha = 1;
}

function drawWave(wave) {
  const point = project(wave.pos);
  ctx.globalAlpha = clamp(wave.life / wave.maxLife, 0, 1);
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, wave.radius * SCALE, wave.radius * SCALE * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function selectTarget() {
  let mouseTarget = null;
  let mouseDistance = 140;
  let nearest = null;
  let nearestDistance = 15;

  for (const enemy of enemies) {
    if (enemy.health <= 0) continue;
    const point = project(enemy.pos);
    const mouseDistanceToEnemy = Math.hypot(point.x - mouse.x, point.y - mouse.y);
    const playerDistance = distance(player.pos, enemy.pos);
    if (mouseDistanceToEnemy < mouseDistance) {
      mouseTarget = enemy;
      mouseDistance = mouseDistanceToEnemy;
    }
    if (playerDistance < nearestDistance) {
      nearest = enemy;
      nearestDistance = playerDistance;
    }
  }

  return mouseTarget || nearest;
}

function spawnParticles(pos, color, count) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      pos: { x: pos.x, y: pos.y, z: pos.z },
      vel: {
        x: (Math.random() - 0.5) * 5,
        y: Math.random() * 4 + 1,
        z: (Math.random() - 0.5) * 5
      },
      life: 0.6 + Math.random() * 0.4,
      maxLife: 1,
      color
    });
  }
}

function damagePlayer(amount) {
  if (player.invulnerable > 0 || player.health <= 0) return;
  player.health = Math.max(0, player.health - amount);
  player.invulnerable = 1;
  showMessage(player.health > 0 ? 'Suchy est touché !' : 'Suchy est K.O. — R pour recommencer', 2.5);
}

function punch() {
  if (player.punchCooldown > 0 || player.health <= 0) return;
  player.punchCooldown = 0.45;
  let hit = false;

  for (const enemy of enemies) {
    if (enemy.health <= 0) continue;
    if (distance(player.pos, enemy.pos) < 2.2) {
      enemy.health -= 1;
      hit = true;
      const direction = normalize(enemy.pos.x - player.pos.x, 0, enemy.pos.z - player.pos.z);
      enemy.pos.x += direction.x * 0.8;
      enemy.pos.z += direction.z * 0.8;
      spawnParticles(enemy.pos, '#ffca28', 8);
    }
  }

  if (!hit) {
    spawnParticles({
      x: player.pos.x + player.facing.x * 0.8,
      y: player.pos.y,
      z: player.pos.z + player.facing.z * 0.8
    }, '#b0bec5', 4);
  }
}

function shootWater() {
  if (player.health <= 0) return;
  const target = selectTarget();
  const start = { x: player.pos.x, y: player.pos.y + 0.2, z: player.pos.z };
  const direction = target ? normalize(target.pos.x - start.x, target.pos.y - start.y, target.pos.z - start.z) : normalize(player.facing.x, 0, player.facing.z);
  projectiles.push({
    pos: start,
    vel: { x: direction.x * 12, y: direction.y * 12, z: direction.z * 12 },
    target,
    life: target ? 4 : 0.8,
    returning: false
  });
}

function companionOrder() {
  if (player.health <= 0) return;
  if (companion.state === 'sleep') {
    companion.carried = !companion.carried;
    showMessage(companion.carried ? 'Suchy porte FAAAAAAAAAAA.' : 'FAAAAAAAAAAA reste au sol.');
    return;
  }
  if (companion.state !== 'follow' || companion.cooldown > 0) return;

  companion.state = 'attack';
  companion.timer = 1;
  companion.cooldown = 6;
  showMessage('FAAAAAAAAAAA !');
  waves.push({ pos: { ...companion.pos }, radius: 0, maxRadius: 8, life: 1, maxLife: 1 });

  for (const enemy of enemies) {
    if (enemy.health > 0 && distance(companion.pos, enemy.pos) < 8) {
      enemy.health -= 2;
      spawnParticles(enemy.pos, '#ffd54f', 10);
    }
  }
}

function finalForm() {
  if (player.health <= 0 || companion.state !== 'follow') return;
  companion.state = 'final';
  companion.timer = 30;
  showMessage('FORME FINALE DE FAAAAAAAAAAA !', 3);
  waves.push({ pos: { ...companion.pos }, radius: 0, maxRadius: 16, life: 1.5, maxLife: 1.5 });

  for (const enemy of enemies) {
    if (enemy.health > 0 && distance(companion.pos, enemy.pos) < 16) {
      enemy.health -= 3;
      spawnParticles(enemy.pos, '#fff59d', 14);
    }
  }
}

function resetGame() {
  player.pos = { x: 0, y: 0.7, z: 0 };
  player.vy = 0;
  player.onGround = false;
  player.health = 100;
  player.invulnerable = 0;
  player.adrenaline = 0;
  player.adrenalineCooldown = 0;
  player.punchCooldown = 0;
  companion.pos = { x: 3, y: 3, z: 3 };
  companion.state = 'follow';
  companion.timer = 0;
  companion.cooldown = 0;
  companion.carried = false;
  companion.sleepPos = null;
  for (const enemy of enemies) {
    enemy.health = enemy.maxHealth;
    enemy.pos = { ...enemy.home };
  }
  projectiles.length = 0;
  particles.length = 0;
  waves.length = 0;
  showMessage('Prototype réinitialisé');
}

addEventListener('keydown', event => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Space' && player.onGround) {
    player.vy = 8;
    player.onGround = false;
  }
  if (event.code === 'KeyE') companionOrder();
  if (event.code === 'KeyF') finalForm();
  if (event.code === 'KeyR') resetGame();
});

addEventListener('keyup', event => keys.delete(event.code));

canvas.addEventListener('mousemove', event => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (event.clientX - rect.left) * canvas.width / rect.width;
  mouse.y = (event.clientY - rect.top) * canvas.height / rect.height;
});

canvas.addEventListener('mousedown', event => {
  if (event.button === 0) punch();
  if (event.button === 2) shootWater();
});

canvas.addEventListener('contextmenu', event => event.preventDefault());

function updatePlayer(dt) {
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.punchCooldown = Math.max(0, player.punchCooldown - dt);

  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const strafe = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  let dx = -forward + strafe;
  let dz = -forward - strafe;
  const inputLength = Math.hypot(dx, dz);

  if (inputLength > 0) {
    dx /= inputLength;
    dz /= inputLength;
    player.facing = { x: dx, z: dz };
  }

  const speed = player.adrenaline > 0 ? 7.5 : 6;
  const previousX = player.pos.x;
  player.pos.x += dx * speed * dt * (inputLength > 0 ? 1 : 0);
  if (solids.some(solid => entityHitsSolid(player, solid))) player.pos.x = previousX;

  const previousZ = player.pos.z;
  player.pos.z += dz * speed * dt * (inputLength > 0 ? 1 : 0);
  if (solids.some(solid => entityHitsSolid(player, solid))) player.pos.z = previousZ;

  const previousY = player.pos.y;
  player.vy -= 20 * dt;
  if (player.adrenaline > 0 && keys.has('Space')) player.vy += 42 * dt;
  player.vy = clamp(player.vy, -18, 9);
  player.pos.y += player.vy * dt;
  player.onGround = false;

  for (const solid of solids) {
    if (!entityHitsSolid(player, solid)) continue;
    const previousBottom = previousY - player.size.h / 2;
    const previousTop = previousY + player.size.h / 2;
    if (player.vy <= 0 && previousBottom >= solid.maxY - 0.05) {
      player.pos.y = solid.maxY + player.size.h / 2;
      player.vy = 0;
      player.onGround = true;
    } else if (player.vy > 0 && previousTop <= solid.minY + 0.05) {
      player.pos.y = solid.minY - player.size.h / 2;
      player.vy = 0;
    } else {
      player.pos.y = previousY;
      player.vy = 0;
    }
  }

  for (const enemy of enemies) {
    if (enemy.health <= 0 || !boxesOverlap(entityBox(player), entityBox(enemy))) continue;
    const previousBottom = previousY - player.size.h / 2;
    const enemyTop = enemy.pos.y + enemy.size.h / 2;
    if (player.vy < 0 && previousBottom >= enemyTop - 0.25) {
      enemy.health -= 1;
      player.vy = 10;
      player.onGround = false;
      spawnParticles(enemy.pos, '#ffca28', 8);
    } else {
      damagePlayer(10);
    }
  }

  if (player.pos.y < -10) {
    player.pos = { x: 0, y: 0.7, z: 0 };
    player.vy = 0;
    damagePlayer(10);
  }
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (enemy.health <= 0) continue;
    const playerDistance = distance(player.pos, enemy.pos);
    let targetX;
    let targetZ;

    if (playerDistance < 7 && Math.abs(player.pos.y - enemy.pos.y) < 2) {
      targetX = player.pos.x;
      targetZ = player.pos.z;
    } else {
      targetX = enemy.home.x + Math.cos(gameTime * 0.8 + enemy.phase) * enemy.range;
      targetZ = enemy.home.z + Math.sin(gameTime * 0.8 + enemy.phase) * enemy.range;
    }

    const direction = normalize(targetX - enemy.pos.x, 0, targetZ - enemy.pos.z);
    if (Math.hypot(targetX - enemy.pos.x, targetZ - enemy.pos.z) > 0.1) {
      enemy.pos.x += direction.x * 1.8 * dt;
      enemy.pos.z += direction.z * 1.8 * dt;
    }

    enemy.pos.x = clamp(enemy.pos.x, enemy.home.x - enemy.range - 2, enemy.home.x + enemy.range + 2);
    enemy.pos.z = clamp(enemy.pos.z, enemy.home.z - enemy.range - 2, enemy.home.z + enemy.range + 2);
    enemy.pos.y = enemy.home.y;
  }
}

function updateCompanion(dt) {
  companion.cooldown = Math.max(0, companion.cooldown - dt);

  if (companion.state === 'follow' || companion.state === 'attack' || companion.state === 'final') {
    const target = {
      x: player.pos.x + 2,
      y: player.pos.y + 2.5,
      z: player.pos.z + 2
    };
    const follow = Math.min(1, dt * 4);
    companion.pos.x += (target.x - companion.pos.x) * follow;
    companion.pos.y += (target.y - companion.pos.y) * follow;
    companion.pos.z += (target.z - companion.pos.z) * follow;
  }

  if (companion.state === 'attack') {
    companion.timer -= dt;
    if (companion.timer <= 0) companion.state = 'follow';
  }

  if (companion.state === 'final') {
    companion.timer -= dt;
    if (companion.timer <= 0) {
      companion.state = 'sleep';
      companion.timer = 60;
      companion.carried = false;
      companion.sleepPos = { x: companion.pos.x, y: 0.8, z: companion.pos.z };
      showMessage('FAAAAAAAAAAA s’endort pendant 1 minute.');
    }
  }

  if (companion.state === 'sleep') {
    companion.timer -= dt;
    const target = companion.carried ? { x: player.pos.x, y: player.pos.y + 1.4, z: player.pos.z } : companion.sleepPos;
    const follow = Math.min(1, dt * 5);
    companion.pos.x += (target.x - companion.pos.x) * follow;
    companion.pos.y += (target.y - companion.pos.y) * follow;
    companion.pos.z += (target.z - companion.pos.z) * follow;
    if (companion.timer <= 0) {
      companion.state = 'follow';
      companion.carried = false;
      showMessage('FAAAAAAAAAAA se réveille avec sa voix normale.');
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    const projectile = projectiles[i];
    projectile.life -= dt;

    if (projectile.returning || !projectile.target || projectile.target.health <= 0) {
      projectile.returning = true;
      const direction = normalize(player.pos.x - projectile.pos.x, player.pos.y - projectile.pos.y, player.pos.z - projectile.pos.z);
      projectile.vel = { x: direction.x * 14, y: direction.y * 14, z: direction.z * 14 };
      if (distance(projectile.pos, player.pos) < 0.6) {
        projectiles.splice(i, 1);
        continue;
      }
    } else {
      const desired = normalize(
        projectile.target.pos.x - projectile.pos.x,
        projectile.target.pos.y - projectile.pos.y,
        projectile.target.pos.z - projectile.pos.z
      );
      const assistance = Math.min(1, dt * 3);
      projectile.vel.x += (desired.x * 12 - projectile.vel.x) * assistance;
      projectile.vel.y += (desired.y * 12 - projectile.vel.y) * assistance;
      projectile.vel.z += (desired.z * 12 - projectile.vel.z) * assistance;
    }

    projectile.pos.x += projectile.vel.x * dt;
    projectile.pos.y += projectile.vel.y * dt;
    projectile.pos.z += projectile.vel.z * dt;

    if (solids.some(solid => pointHitsSolid(projectile.pos, solid))) projectile.returning = true;

    if (!projectile.returning && projectile.target && distance(projectile.pos, projectile.target.pos) < 0.7) {
      projectile.target.health -= 1;
      spawnParticles(projectile.target.pos, '#29b6f6', 8);
      projectiles.splice(i, 1);
      continue;
    }

    if (projectile.life <= 0) projectile.returning = true;
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.life -= dt;
    particle.vel.y -= 5 * dt;
    particle.pos.x += particle.vel.x * dt;
    particle.pos.y += particle.vel.y * dt;
    particle.pos.z += particle.vel.z * dt;
    if (particle.life <= 0) particles.splice(i, 1);
  }
}

function updateWaves(dt) {
  for (let i = waves.length - 1; i >= 0; i -= 1) {
    const wave = waves[i];
    wave.life -= dt;
    wave.radius += wave.maxRadius / wave.maxLife * dt;
    if (wave.life <= 0) waves.splice(i, 1);
  }
}

function updateAdrenaline(dt) {
  if (player.adrenaline > 0) {
    player.adrenaline -= dt;
    if (player.adrenaline <= 0) {
      player.adrenaline = 0;
      player.adrenalineCooldown = 5;
      showMessage('Suchy retrouve son état normal.');
    }
    return;
  }

  player.adrenalineCooldown = Math.max(0, player.adrenalineCooldown - dt);
  const danger = enemies.some(enemy => enemy.health > 0 && distance(player.pos, enemy.pos) < 5);
  if (danger && player.adrenalineCooldown <= 0 && player.health > 0) {
    player.adrenaline = 60;
    showMessage('Mode Adrénaline ! Espace pour voler.', 3);
  }
}

function updateCamera(dt) {
  const follow = Math.min(1, dt * 5);
  camera.x += (player.pos.x - camera.x) * follow;
  camera.y += (player.pos.y - camera.y) * follow;
  camera.z += (player.pos.z - camera.z) * follow;
}

function update(dt) {
  gameTime += dt;
  messageTimer = Math.max(0, messageTimer - dt);
  updatePlayer(dt);
  updateEnemies(dt);
  updateCompanion(dt);
  updateProjectiles(dt);
  updateParticles(dt);
  updateWaves(dt);
  updateAdrenaline(dt);
  updateCamera(dt);
}

function drawHUD() {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(12, 12, 320, 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = '16px system-ui';
  ctx.fillText(`PV : ${Math.ceil(player.health)}`, 24, 36);
  ctx.fillStyle = '#37474f';
  ctx.fillRect(24, 44, 220, 14);
  ctx.fillStyle = player.health > 30 ? '#66bb6a' : '#e53935';
  ctx.fillRect(24, 44, 220 * player.health / 100, 14);

  if (player.adrenaline > 0) {
    ctx.fillStyle = '#ffeb3b';
    ctx.fillText(`Adrénaline : ${Math.ceil(player.adrenaline)} s`, 24, 82);
  } else {
    const stateLabels = {
      follow: 'suit Suchy',
      attack: 'crie',
      final: 'forme finale',
      sleep: `sommeil : ${Math.ceil(companion.timer)} s`
    };
    ctx.fillStyle = '#ffd54f';
    ctx.fillText(`FAAAAAAAAAAA : ${stateLabels[companion.state]}`, 24, 82);
  }

  ctx.fillStyle = '#c8d0d4';
  ctx.font = '14px system-ui';
  ctx.fillText(`Forme finale : ${companion.state === 'final' ? `${Math.ceil(companion.timer)} s` : companion.state === 'sleep' ? 'récupération' : 'disponible'}`, 24, 102);

  if (messageTimer > 0) {
    ctx.font = 'bold 26px system-ui';
    const width = ctx.measureText(message).width;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(canvas.width / 2 - width / 2 - 16, 24, width + 32, 44);
    ctx.fillStyle = '#ffeb3b';
    ctx.fillText(message, canvas.width / 2 - width / 2, 54);
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(12, canvas.height - 58, canvas.width - 24, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '14px system-ui';
  ctx.fillText('WASD / flèches : déplacer · Espace : sauter ou voler en Adrénaline · Clic gauche : poing · Clic droit : projectile d’eau', 24, canvas.height - 34);
  ctx.fillText('E : ordre de FAAAAAAAAAAA / le porter pendant son sommeil · F : forme finale · R : réinitialiser', 24, canvas.height - 16);
}

function render() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#101820');
  gradient.addColorStop(1, '#243b4a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  targetedEnemy = selectTarget();
  const items = [];

  for (const solid of solids) {
    const depth = (solid.minX + solid.maxX) / 2 + (solid.minY + solid.maxY) / 2 + (solid.minZ + solid.maxZ) / 2;
    items.push({ depth, draw: () => drawBox(solid) });
  }

  for (const enemy of enemies) {
    if (enemy.health <= 0) continue;
    items.push({ depth: enemy.pos.x + enemy.pos.y + enemy.pos.z, draw: () => drawEnemy(enemy) });
  }

  items.push({ depth: player.pos.x + player.pos.y + player.pos.z, draw: drawSuchy });
  items.push({ depth: companion.pos.x + companion.pos.y + companion.pos.z, draw: drawCompanion });

  for (const projectile of projectiles) {
    items.push({ depth: projectile.pos.x + projectile.pos.y + projectile.pos.z, draw: () => drawProjectile(projectile) });
  }

  for (const particle of particles) {
    items.push({ depth: particle.pos.x + particle.pos.y + particle.pos.z, draw: () => drawParticle(particle) });
  }

  items.sort((a, b) => a.depth - b.depth);
  for (const item of items) item.draw();
  for (const wave of waves) drawWave(wave);
  drawHUD();
}

let previousTime = performance.now();
function frame(time) {
  const dt = Math.min((time - previousTime) / 1000, 0.033);
  previousTime = time;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

showMessage('Prototype Suchy — explore et combats !', 3);
requestAnimationFrame(frame);

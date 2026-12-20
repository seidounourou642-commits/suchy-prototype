const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const keys = new Set();
const player = { x: 80, y: 400, w: 42, h: 64, vy: 0, onGround: false };
const platforms = [
  { x: 0, y: 480, w: 960, h: 60 },
  { x: 250, y: 390, w: 180, h: 20 },
  { x: 540, y: 320, w: 180, h: 20 },
  { x: 760, y: 230, w: 140, h: 20 }
];

addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.code === 'Space' && player.onGround) {
    player.vy = -620;
    player.onGround = false;
  }
});

addEventListener('keyup', event => keys.delete(event.code));

function update(dt) {
  const direction = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const previousBottom = player.y + player.h;
  player.x += direction * 260 * dt;
  player.x = Math.max(0, Math.min(canvas.width - player.w, player.x));
  player.vy += 1600 * dt;
  player.y += player.vy * dt;
  player.onGround = false;

  for (const platform of platforms) {
    const overlapsX = player.x + player.w > platform.x && player.x < platform.x + platform.w;
    const crossesTop = previousBottom <= platform.y && player.y + player.h >= platform.y;
    if (overlapsX && crossesTop && player.vy >= 0) {
      player.y = platform.y - player.h;
      player.vy = 0;
      player.onGround = true;
    }
  }

  if (player.y > canvas.height) {
    player.x = 80;
    player.y = 400;
    player.vy = 0;
  }
}

function drawSuchy() {
  ctx.fillStyle = '#2e7d32';
  ctx.fillRect(player.x + 6, player.y + 14, player.w - 12, player.h - 22);
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(player.x + 12, player.y + 28, player.w - 24, 24);
  ctx.fillStyle = '#e8d8b0';
  ctx.beginPath();
  ctx.arc(player.x + 21, player.y + 12, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(player.x + 8, player.y + 4, 10, Math.PI, Math.PI * 1.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(player.x + 34, player.y + 4, 10, Math.PI * 1.2, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#263238';
  ctx.fillRect(player.x + 4, player.y + player.h - 8, 14, 8);
  ctx.fillRect(player.x + player.w - 18, player.y + player.h - 8, 14, 8);
}

function draw() {
  ctx.fillStyle = '#182228';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#263238';
  ctx.fillRect(0, 440, canvas.width, 100);

  for (const platform of platforms) {
    ctx.fillStyle = platform.y === 480 ? '#546e7a' : '#78909c';
    ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
  }

  drawSuchy();
  ctx.fillStyle = '#f4f1de';
  ctx.font = '20px system-ui';
  ctx.fillText('Prototype initial — Suchy', 20, 32);
}

let previousTime = performance.now();
function frame(time) {
  const dt = Math.min((time - previousTime) / 1000, 0.033);
  previousTime = time;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

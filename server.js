const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const WIDTH = 800, HEIGHT = 600;
const players = {};       // id -> {x, y, hp, kills, color, angle}
let bullets = [];         // {id, x, y, vx, vy, owner}
let bulletId = 0;

function spawnPlayer(id) {
  return {
    id,
    x: Math.random() * (WIDTH - 100) + 50,
    y: Math.random() * (HEIGHT - 100) + 50,
    hp: 100,
    kills: 0,
    angle: 0,
    color: `hsl(${Math.random() * 360}, 70%, 55%)`
  };
}

io.on('connection', (socket) => {
  console.log('Игрок подключился:', socket.id);
  players[socket.id] = spawnPlayer(socket.id);

  socket.emit('init', { id: socket.id, width: WIDTH, height: HEIGHT });
  io.emit('state', { players, bullets });

  socket.on('move', (data) => {
    const p = players[socket.id];
    if (!p) return;
    p.x = Math.max(20, Math.min(WIDTH - 20, data.x));
    p.y = Math.max(20, Math.min(HEIGHT - 20, data.y));
    p.angle = data.angle;
  });

  socket.on('shoot', () => {
    const p = players[socket.id];
    if (!p) return;
    const speed = 8;
    bullets.push({
      id: bulletId++,
      x: p.x,
      y: p.y,
      vx: Math.cos(p.angle) * speed,
      vy: Math.sin(p.angle) * speed,
      owner: socket.id
    });
  });

  socket.on('disconnect', () => {
    console.log('Игрок вышел:', socket.id);
    delete players[socket.id];
    io.emit('state', { players, bullets });
  });
});

// Игровой цикл на сервере: движение пуль и проверка попаданий
setInterval(() => {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx;
    b.y += b.vy;

    if (b.x < 0 || b.x > WIDTH || b.y < 0 || b.y > HEIGHT) {
      bullets.splice(i, 1);
      continue;
    }

    for (const id in players) {
      if (id === b.owner) continue;
      const p = players[id];
      const dx = p.x - b.x, dy = p.y - b.y;
      if (dx * dx + dy * dy < 20 * 20) {
        p.hp -= 20;
        bullets.splice(i, 1);
        if (p.hp <= 0) {
          if (players[b.owner]) players[b.owner].kills++;
          const dead = players[id];
          const respawned = spawnPlayer(id);
          respawned.kills = dead.kills;
          players[id] = respawned;
        }
        break;
      }
    }
  }
  io.emit('state', { players, bullets });
}, 1000 / 60);

server.listen(3000, () => {
  console.log('Сервер запущен: http://localhost:3000');
});

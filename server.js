const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const cors = require('cors');

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 3000;
const WORLD_SIZE = 800;

let players = {};
let coins = [];

// Generar monedas
for (let i = 0; i < 30; i++) spawnCoin();
function spawnCoin() {
    coins.push({
        id: Math.random().toString(36),
        x: Math.floor(Math.random() * (WORLD_SIZE - 20)),
        y: Math.floor(Math.random() * (WORLD_SIZE - 20))
    });
}

io.on('connection', (socket) => {
    console.log('Nuevo ente conectado:', socket.id);

    // Login
    socket.on('join', (username) => {
        players[socket.id] = {
            id: socket.id,
            username: username || 'Anonimo',
            x: Math.random() * WORLD_SIZE,
            y: Math.random() * WORLD_SIZE,
            color: username === 'TERMINATOR' ? 'red' : 'lime', // Solo visual
            score: 0,
            width: 20
        };
    });

    // Input (Solo recibimos intenciones de movimiento)
    socket.on('input', (input) => {
        const p = players[socket.id];
        if (!p) return;

        const speed = 5;
        if (input.up) p.y -= speed;
        if (input.down) p.y += speed;
        if (input.left) p.x -= speed;
        if (input.right) p.x += speed;

        // Limites
        p.x = Math.max(0, Math.min(WORLD_SIZE, p.x));
        p.y = Math.max(0, Math.min(WORLD_SIZE, p.y));

        // 1. Comer Monedas
        const coinIndex = coins.findIndex(c => Math.hypot(c.x - p.x, c.y - p.y) < 25);
        if (coinIndex !== -1) {
            coins.splice(coinIndex, 1);
            p.score += 10;
            spawnCoin();
        }

        // 2. Colisión PvP (Jugador vs Jugador o Bot vs Jugador)
        // El servidor no distingue, solo ve que dos circulos se tocan
        for (const id in players) {
            if (id !== socket.id) {
                const other = players[id];
                const dist = Math.hypot(other.x - p.x, other.y - p.y);
                
                if (dist < 30) {
                    // Si chocan, robamos puntos (Mecánica de 'La Trae' o 'Tag')
                    // Para evitar que se roben mutuamente infinito, ponemos un cooldown simple
                    if (p.score < other.score) {
                         // Si yo tengo menos puntos y choco al rico, le robo
                         // (Lógica simple para este ejemplo)
                         const robo = Math.floor(other.score * 0.1); // Robo el 10%
                         other.score -= robo;
                         p.score += robo;
                    }
                }
            }
        }
    });

    socket.on('disconnect', () => {
        delete players[socket.id];
    });
});

setInterval(() => {
    // Empaquetar estado
    const pack = Object.values(players).map(p => ({
        id: p.id, x: Math.round(p.x), y: Math.round(p.y), c: p.color, s: p.score, u: p.username
    }));
    io.volatile.emit('state', { p: pack, c: coins });
}, 50);

server.listen(PORT, () => console.log(`Árbitro listo en puerto ${PORT}`));
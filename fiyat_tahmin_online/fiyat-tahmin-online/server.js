const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

// 45 unique item IDs + reference prices (matching public/index.html IDs 1..45)
const ITEM_PRICES = {
  1: 4500, 2: 3200, 3: 9800, 4: 7500, 5: 1450,
  6: 6200, 7: 2900, 8: 48000, 9: 28500, 10: 26000,
  11: 14500, 12: 18000, 13: 4200, 14: 3800, 15: 2100,
  16: 480, 17: 1650, 18: 2750, 19: 1900, 20: 1250,
  21: 3400, 22: 4900, 23: 5200, 24: 22000, 25: 950,
  26: 420, 27: 3600, 28: 7800, 29: 16500, 30: 4600,
  31: 850, 32: 1750, 33: 2850, 34: 6900, 35: 8400,
  36: 1150, 37: 1350, 38: 1600, 39: 380, 40: 320,
  41: 540, 42: 680, 43: 2300, 44: 21500, 45: 2450
};
const ALL_ITEM_IDS = Object.keys(ITEM_PRICES).map(Number);

const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickFreshDeck(lastGameIds, count) {
  // Strictly exclude every item ID used in the immediately previous game
  const prevSet = new Set(lastGameIds || []);
  let candidates = ALL_ITEM_IDS.filter(id => !prevSet.has(id));
  if (candidates.length < count) {
    candidates = ALL_ITEM_IDS.slice();
  }
  return shuffle(candidates).slice(0, count);
}

function scoreGuess(guess, actual) {
  const diff = Math.abs(guess - actual);
  const ratio = diff / Math.max(actual, 1);
  const accuracyPct = Math.max(0, Math.round((1 - Math.min(ratio, 1)) * 100));
  const points = Math.max(0, Math.round(1000 * Math.max(0, 1 - ratio)));
  return { diff, accuracyPct, points };
}

function publicRoomState(room) {
  return {
    code: room.code,
    status: room.status,
    roundsTotal: room.roundsTotal,
    roundIdx: room.roundIdx,
    gamesPlayed: room.gamesPlayed,
    lastGameIds: room.lastGameIds,
    players: room.players.map(p => ({
      id: p.id,
      name: p.name,
      score: p.score,
      wins: p.wins,
      isHost: p.isHost,
      guessed: p.currentGuess !== null
    }))
  };
}

function startGameInRoom(room, roundsTotal) {
  if (roundsTotal && [5, 8, 10].includes(Number(roundsTotal))) {
    room.roundsTotal = Number(roundsTotal);
  }
  const excludedCount = room.lastGameIds.length;
  room.deck = pickFreshDeck(room.lastGameIds, room.roundsTotal);
  room.lastGameIds = room.deck.slice();
  room.gamesPlayed += 1;
  room.roundIdx = 0;
  room.status = 'playing';
  room.records = [];
  room.players.forEach(p => {
    p.score = 0;
    p.wins = 0;
    p.currentGuess = null;
  });

  io.to(room.code).emit('game_started', {
    room: publicRoomState(room),
    currentItemId: room.deck[0],
    excludedCount
  });
}

io.on('connection', socket => {
  socket.on('create_room', ({ name, roundsTotal }, ack) => {
    const cleanName = String(name || 'Oyuncu 1').trim().slice(0, 16) || 'Oyuncu 1';
    const rounds = [5, 8, 10].includes(Number(roundsTotal)) ? Number(roundsTotal) : 5;
    const code = generateRoomCode();
    const room = {
      code,
      status: 'waiting', // waiting | playing | reveal | finished
      roundsTotal: rounds,
      roundIdx: 0,
      deck: [],
      lastGameIds: [],
      gamesPlayed: 0,
      records: [],
      players: [{
        id: socket.id,
        name: cleanName,
        score: 0,
        wins: 0,
        isHost: true,
        currentGuess: null
      }]
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    if (typeof ack === 'function') ack({ ok: true, room: publicRoomState(room), youId: socket.id });
  });

  socket.on('join_room', ({ code, name }, ack) => {
    const roomCode = String(code || '').trim().toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Oda bulunamadı. Kodu kontrol et.' });
      return;
    }
    if (room.players.length >= 2) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Bu oda dolu (en fazla 2 oyuncu).' });
      return;
    }
    const cleanName = String(name || 'Oyuncu 2').trim().slice(0, 16) || 'Oyuncu 2';
    room.players.push({
      id: socket.id,
      name: cleanName,
      score: 0,
      wins: 0,
      isHost: false,
      currentGuess: null
    });
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    if (typeof ack === 'function') ack({ ok: true, room: publicRoomState(room), youId: socket.id });
    io.to(roomCode).emit('room_updated', { room: publicRoomState(room) });
  });

  socket.on('start_game', ({ roundsTotal } = {}) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room || room.players.length < 2) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) return;
    startGameInRoom(room, roundsTotal);
  });

  socket.on('submit_guess', ({ guess }, ack) => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room || room.status !== 'playing') return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || player.currentGuess !== null) return;

    const val = Math.round(Number(guess));
    if (!Number.isFinite(val) || val <= 0) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Geçerli bir fiyat gir.' });
      return;
    }

    player.currentGuess = val;
    if (typeof ack === 'function') ack({ ok: true });

    io.to(code).emit('guess_locked', {
      playerId: player.id,
      playerName: player.name,
      room: publicRoomState(room)
    });

    // Both players locked in -> reveal simultaneously!
    if (room.players.length === 2 && room.players.every(p => p.currentGuess !== null)) {
      const itemId = room.deck[room.roundIdx];
      const actualPrice = ITEM_PRICES[itemId];
      const [p1, p2] = room.players;
      const s1 = scoreGuess(p1.currentGuess, actualPrice);
      const s2 = scoreGuess(p2.currentGuess, actualPrice);

      let winnerId = null;
      if (s1.diff < s2.diff) winnerId = p1.id;
      else if (s2.diff < s1.diff) winnerId = p2.id;

      const p1Pts = s1.points + (winnerId === p1.id ? 200 : winnerId === null ? 100 : 0);
      const p2Pts = s2.points + (winnerId === p2.id ? 200 : winnerId === null ? 100 : 0);

      p1.score += p1Pts;
      p2.score += p2Pts;
      if (winnerId === p1.id) p1.wins += 1;
      if (winnerId === p2.id) p2.wins += 1;

      const record = {
        round: room.roundIdx + 1,
        itemId,
        actualPrice,
        winnerId,
        players: [
          { id: p1.id, name: p1.name, guess: p1.currentGuess, diff: s1.diff, accuracyPct: s1.accuracyPct, pts: p1Pts },
          { id: p2.id, name: p2.name, guess: p2.currentGuess, diff: s2.diff, accuracyPct: s2.accuracyPct, pts: p2Pts }
        ]
      };
      room.records.push(record);
      room.status = 'reveal';

      io.to(code).emit('round_reveal', {
        record,
        room: publicRoomState(room),
        isLastRound: room.roundIdx + 1 >= room.roundsTotal
      });
    }
  });

  socket.on('next_round', () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room || room.status !== 'reveal') return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) return;

    if (room.roundIdx + 1 >= room.roundsTotal) {
      room.status = 'finished';
      io.to(code).emit('game_finished', {
        room: publicRoomState(room),
        records: room.records
      });
      return;
    }

    room.roundIdx += 1;
    room.status = 'playing';
    room.players.forEach(p => { p.currentGuess = null; });
    io.to(code).emit('round_started', {
      room: publicRoomState(room),
      currentItemId: room.deck[room.roundIdx]
    });
  });

  socket.on('reset_pool', () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) return;
    room.lastGameIds = [];
    io.to(code).emit('room_updated', { room: publicRoomState(room) });
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;
    room.players = room.players.filter(p => p.id !== socket.id);
    if (room.players.length === 0) {
      rooms.delete(code);
      return;
    }
    // Promote remaining player to host
    room.players[0].isHost = true;
    room.status = 'waiting';
    room.players[0].currentGuess = null;
    io.to(code).emit('player_left', {
      message: 'Rakip bağlantıyı kopardı. Yeni bir oyuncu bekleyebilirsin.',
      room: publicRoomState(room)
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Fiyat Tahmin 1v1 Online sunucusu http://localhost:${PORT} adresinde çalışıyor!`);
});

import express from "express";
import cors from "cors";
import { randomUUID } from "crypto";

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3000;

const rooms = new Map();

function generateRoomCode() {
    let code;
    do {
        code = String(Math.floor(100000 + Math.random() * 900000));
    } while (rooms.has(code));
    return code;
}

app.get("/", (req, res) => {
    res.send("Who knows me best API is running");
});

// Create room
app.post("/api/rooms", (req, res) => {
    const { hostName } = req.body || {};
    const name = typeof hostName === "string" ? hostName.trim() : "";

    if (!name || name.length > 20) {
        return res.status(400).json({ error: "Host name must be between 1 and 20 characters." });
    }

    const roomCode = generateRoomCode();
    const hostPlayer = { id: randomUUID(), name, isHost: true };
    const room = {
        roomCode,
        players: [hostPlayer],
        status: "lobby",
        createdAt: Date.now(),
    };

    rooms.set(roomCode, room);

    res.status(201).json({
        roomCode,
        playerId: hostPlayer.id,
        players: room.players,
    });
});

// Get room info (for validating a code before opening the join dialog)
app.get("/api/rooms/:code", (req, res) => {
    const room = rooms.get(req.params.code);
    if (!room) {
        return res.status(404).json({ error: "Room not found." });
    }
    res.json({
        roomCode: room.roomCode,
        players: room.players,
        status: room.status,
    });
});

// Join room
app.post("/api/rooms/:code/join", (req, res) => {
    const code = req.params.code;
    const { playerName } = req.body || {};
    const name = typeof playerName === "string" ? playerName.trim() : "";

    if (!name || name.length > 20) {
        return res.status(400).json({ error: "Player name must be between 1 and 20 characters." });
    }

    const room = rooms.get(code);
    if (!room) {
        return res.status(404).json({ error: "Room not found." });
    }

    if (room.status !== "lobby") {
        return res.status(409).json({ error: "Game has already started." });
    }

    if (room.players.length >= 10) {
        return res.status(409).json({ error: "Room is full." });
    }

    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return res.status(409).json({ error: "That name is already taken in this room." });
    }

    const player = { id: randomUUID(), name, isHost: false };
    room.players.push(player);

    res.status(201).json({
        roomCode: code,
        playerId: player.id,
        players: room.players,
    });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
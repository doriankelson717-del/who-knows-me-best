import express from "express";
import cors from "cors";
const app = express();
app.use(cors())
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

app.post("/api/rooms", (req, res) => {
    const { hostName } = req.body || {};
    const name = typeof hostName === "string" ? hostName.trim() : "";

    if (!name || name.length > 20) {
        return res.status(400).json({
            error: "Host name must be between 1 and 20 characters.",
        });
    }

    const roomCode = generateRoomCode();
    const room = {
        roomCode,
        hostName: name,
        createdAt: Date.now(),
    };

    rooms.set(roomCode, room);

    res.status(201).json({ roomCode, hostName: name });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
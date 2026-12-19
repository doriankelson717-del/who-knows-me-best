import express from "express";
import { createServer } from "http"
import { Server } from "socket.io"
import cors from "cors";
import pool from "./db.js"

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: "*"
    },
});

const activeQuestions = new Map();
// Map<roomCode, { questionId, position, total, deadline, timerId }>

const QUESTION_DURATION_MS = 15000;
const BETWEEN_QUESTIONS_MS = 3000;

async function startQuestion(code, position) {
    try {
        const roomResult = await pool.query(
            "SELECT id FROM rooms WHERE code = $1",
            [code]
        );
        if (roomResult.rows.length === 0) return;
        const room = roomResult.rows[0];

        const questionsResult = await pool.query(
            "SELECT id, text, position FROM questions WHERE room_id = $1 ORDER BY position ASC",
            [room.id]
        );
        const questions = questionsResult.rows;
        const total = questions.length;

        if (position > total) {
            await finishGame(code);
            return;
        }

        const question = questions[position - 1];
        const deadline = Date.now() + QUESTION_DURATION_MS;

        const timerId = setTimeout(() => endQuestion(code), QUESTION_DURATION_MS);
        activeQuestions.set(code, {
            questionId: question.id,
            position,
            total,
            deadline,
            timerId,
        });

        io.to(code).emit("question-start", {
            id: question.id,
            text: question.text,
            position,
            total,
            deadline,
        });
    } catch (err) {
        console.error("startQuestion error:", err);
    }
}

async function endQuestion(code) {
    const state = activeQuestions.get(code);
    if (!state) return;

    try {
        const answerResult = await pool.query(
            "SELECT correct_answer FROM questions WHERE id = $1",
            [state.questionId]
        );
        const correctAnswer = answerResult.rows[0]?.correct_answer || "";

        const roomResult = await pool.query(
            "SELECT id FROM rooms WHERE code = $1",
            [code]
        );
        const roomId = roomResult.rows[0].id;

        const scoresResult = await pool.query(
            "SELECT id, name, score FROM players WHERE room_id = $1 ORDER BY score DESC",
            [roomId]
        );

        io.to(code).emit("question-end", {
            correctAnswer,
            scores: scoresResult.rows.map((p) => ({
                id: p.id,
                name: p.name,
                score: p.score,
            })),
        });

        activeQuestions.delete(code);

        if (state.position >= state.total) {
            setTimeout(() => finishGame(code), BETWEEN_QUESTIONS_MS);
        } else {
            setTimeout(() => startQuestion(code, state.position + 1), BETWEEN_QUESTIONS_MS);
        }
    } catch (err) {
        console.error("endQuestion error:", err);
    }
}

async function finishGame(code) {
    try {
        const roomResult = await pool.query(
            "SELECT id FROM rooms WHERE code = $1",
            [code]
        );
        if (roomResult.rows.length === 0) return;
        const roomId = roomResult.rows[0].id;

        await pool.query(
            "UPDATE rooms SET status = 'finished' WHERE id = $1",
            [roomId]
        );

        const scoresResult = await pool.query(
            "SELECT id, name, score FROM players WHERE room_id = $1 ORDER BY score DESC",
            [roomId]
        );

        io.to(code).emit("game-finished", {
            scores: scoresResult.rows.map((p) => ({
                id: p.id,
                name: p.name,
                score: p.score,
            })),
        });
    } catch (err) {
        console.error("finishGame error:", err);
    }
}

const PORT = 3000;

app.get("/", (req, res) => {
    res.send("Who knows me best API is running");
});

// Create room
app.post("/api/rooms", async (req, res) => {
    const { hostName } = req.body || {};
    const name = typeof hostName === "string" ? hostName.trim() : "";

    if (!name || name.length > 20) {
        return res.status(400).json({ error: "Host name must be between 1 and 20 characters." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        let roomCode;
        let roomId;

        for (let attempt = 0; attempt < 5; attempt++) {
            roomCode = String(Math.floor(100000 + Math.random() * 900000));
            try {
                const result = await client.query(
                    "INSERT INTO rooms (code) VALUES ($1) RETURNING id",
                    [roomCode]
                );
                roomId = result.rows[0].id;
                break;
            } catch (err) {
                if (err.code === "23505") continue; // duplicate code, retry
                throw err;
            }
        }

        if (!roomId) {
            throw new Error("Could not generate a unique room code");
        }

        const playerResult = await client.query(
            "INSERT INTO players (room_id, name, is_host) VALUES ($1, $2, TRUE) RETURNING id, name, is_host",
            [roomId, name]
        );

        await client.query("COMMIT");

        const hostPlayer = playerResult.rows[0];

        res.status(201).json({
            roomCode,
            playerId: hostPlayer.id,
            players: [{
                id: hostPlayer.id,
                name: hostPlayer.name,
                isHost: hostPlayer.is_host,
            }],
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error(err);
        res.status(500).json({ error: "Database error." });
    } finally {
        client.release();
    }
});

// Get room info (for validating a code before opening the join dialog)
app.get("/api/rooms/:code", async (req, res) => {
    try {
        const roomResult = await pool.query(
            "SELECT id, code, status FROM rooms WHERE code = $1", [req.params.code]
        );

        if (roomResult.rows.length === 0) {
            return res.status(404).json({ error: "Room not found." });
        }

        const room = roomResult.rows[0];

        const playersResult = await pool.query(
            "SELECT id, name, is_host FROM players WHERE room_id = $1 ORDER BY joined_at ASC", [room.id]
        );


        res.json({
            roomCode: room.code,
            status: room.status,
            players: playersResult.rows.map((p) => ({
                id: p.id,
                name: p.name,
                isHost: p.is_host,
            }))
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Database error." })
    }
});

// Join room
app.post("/api/rooms/:code/join", async (req, res) => {
    const code = req.params.code;
    const { playerName } = req.body || {};
    const name = typeof playerName === "string" ? playerName.trim() : "";

    if (!name || name.length > 20) {
        return res.status(400).json({ error: "Player name must be between 1 and 20 characters." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const roomResult = await client.query(
            "SELECT id, status FROM rooms WHERE code = $1",
            [code]
        );

        if (roomResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Room not found." });
        }

        const room = roomResult.rows[0];

        if (room.status !== "lobby") {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Game has already started." });
        }

        const countResult = await client.query(
            "SELECT COUNT(*)::int AS count FROM players WHERE room_id = $1",
            [room.id]
        );
        if (countResult.rows[0].count >= 10) {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Room is full." });
        }

        let player;
        try {
            const playerResult = await client.query(
                "INSERT INTO players (room_id, name, is_host) VALUES ($1, $2, FALSE) RETURNING id, name, is_host",
                [room.id, name]
            );
            player = playerResult.rows[0];
        } catch (err) {
            if (err.code === "23505") {
                await client.query("ROLLBACK");
                return res.status(409).json({ error: "That name is already taken in this room." });
            }
            throw err;
        }

        const playersResult = await client.query(
            "SELECT id, name, is_host FROM players WHERE room_id = $1 ORDER BY joined_at ASC",
            [room.id]
        );

        await client.query("COMMIT");

        io.to(code).emit("player-joined", {
            id: player.id,
            name: player.name,
            isHost: player.is_host
        })

        res.status(201).json({
            roomCode: code,
            playerId: player.id,
            players: playersResult.rows.map((p) => ({
                id: p.id,
                name: p.name,
                isHost: p.is_host,
            })),
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error(err);
        res.status(500).json({ error: "Database error." });
    } finally {
        client.release();
    }
});

// Add a question (host only)
app.post("/api/rooms/:code/questions", async (req, res) => {
    const code = req.params.code;
    const { playerId, questionText, correctAnswer } = req.body || {};

    // --- Validate input ---
    if (typeof playerId !== "string" || !playerId) {
        return res.status(400).json({ error: "playerId is required." });
    }

    const text = typeof questionText === "string" ? questionText.trim() : "";
    const answer = typeof correctAnswer === "string" ? correctAnswer.trim() : "";

    if (!text || text.length > 200) {
        return res.status(400).json({ error: "Question must be between 1 and 200 characters." });
    }
    if (!answer || answer.length > 100) {
        return res.status(400).json({ error: "Answer must be between 1 and 100 characters." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // --- Find the room ---
        const roomResult = await client.query(
            "SELECT id, status FROM rooms WHERE code = $1",
            [code]
        );
        if (roomResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Room not found." });
        }
        const room = roomResult.rows[0];

        // --- Only in lobby ---
        if (room.status !== "lobby") {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Cannot add questions after the game has started." });
        }

        // --- Verify player exists, belongs to this room, is host ---
        const playerResult = await client.query(
            "SELECT is_host FROM players WHERE id = $1 AND room_id = $2",
            [playerId, room.id]
        );
        if (playerResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(403).json({ error: "Player not found in this room." });
        }
        if (!playerResult.rows[0].is_host) {
            await client.query("ROLLBACK");
            return res.status(403).json({ error: "Only the host can add questions." });
        }

        // --- Check count ---
        const countResult = await client.query(
            "SELECT COUNT(*)::int AS count FROM questions WHERE room_id = $1",
            [room.id]
        );
        if (countResult.rows[0].count >= 10) {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Room already has 10 questions (maximum)." });
        }

        // --- Insert question ---
        const position = countResult.rows[0].count + 1;
        const questionResult = await client.query(
            `INSERT INTO questions (room_id, text, correct_answer, position)
             VALUES ($1, $2, $3, $4)
             RETURNING id, text, position`,
            [room.id, text, answer, position]
        );

        await client.query("COMMIT");

        const q = questionResult.rows[0];
        res.status(201).json({
            id: q.id,
            text: q.text,
            position: q.position,
        });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error(err);
        res.status(500).json({ error: "Database error." });
    } finally {
        client.release();
    }
});

// List questions
app.get("/api/rooms/:code/questions", async (req, res) => {
    try {
        const roomResult = await pool.query(
            "SELECT id FROM rooms WHERE code = $1",
            [req.params.code]
        );
        if (roomResult.rows.length === 0) {
            return res.status(404).json({ error: "Room not found." });
        }
        const room = roomResult.rows[0];

        const questionsResult = await pool.query(
            "SELECT id, text, position FROM questions WHERE room_id = $1 ORDER BY position ASC",
            [room.id]
        );

        res.json({
            questions: questionsResult.rows.map((q) => ({
                id: q.id,
                text: q.text,
                position: q.position,
            })),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Database error." });
    }
});

// Start the game (host only)
app.post("/api/rooms/:code/start", async (req, res) => {
    const code = req.params.code;
    const { playerId } = req.body || {};

    if (typeof playerId !== "string" || !playerId) {
        return res.status(400).json({ error: "playerId is required." });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const roomResult = await client.query(
            "SELECT id, status FROM rooms WHERE code = $1 FOR UPDATE",
            [code]
        );
        if (roomResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Room not found." });
        }
        const room = roomResult.rows[0];

        if (room.status !== "lobby") {
            await client.query("ROLLBACK");
            return res.status(409).json({ error: "Game already started or finished." });
        }

        const playerResult = await client.query(
            "SELECT is_host FROM players WHERE id = $1 AND room_id = $2",
            [playerId, room.id]
        );
        if (playerResult.rows.length === 0 || !playerResult.rows[0].is_host) {
            await client.query("ROLLBACK");
            return res.status(403).json({ error: "Only the host can start the game." });
        }

        const questionsResult = await client.query(
            "SELECT id, text, position FROM questions WHERE room_id = $1 ORDER BY position ASC",
            [room.id]
        );
        if (questionsResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "Add at least one question before starting." });
        }

        await client.query(
            "UPDATE rooms SET status = 'playing' WHERE id = $1",
            [room.id]
        );

        await client.query("COMMIT");

        const totalQuestions = questionsResult.rows.length;
        const firstQuestion = questionsResult.rows[0];

        io.to(code).emit("game-started", { totalQuestions });
        startQuestion(code, 1);

        res.json({ ok: true });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error(err);
        res.status(500).json({ error: "Database error." });
    } finally {
        client.release();
    }
});

io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);

    socket.on("join-room", ({ roomCode }) => {
        socket.join(roomCode);
        console.log(`Socket ${socket.id} joined room ${roomCode}`)
    })

    socket.on("disconnect", () => {
        console.log("Socket disconnected:", socket.id);
    });
});

httpServer.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
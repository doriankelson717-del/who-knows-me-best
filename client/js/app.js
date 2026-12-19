const socket = io("http://localhost:3000");

socket.on("connect", () => {
    console.log("Socket.IO connected:", socket.id);
});

socket.on("disconnect", () => {
    console.log("Socket.IO disconnected");
});

const joinRoomBtn = document.getElementById("join-room-btn");
const roomCodeInput = document.getElementById("room-code");

const createRoomBtn = document.getElementById("create-room-btn");
const hostDialog = document.getElementById("host-dialog");
const hostForm = document.getElementById("host-form");
const hostNameInput = document.getElementById("host-name");
const hostCancelBtn = document.getElementById("host-cancel");
const hostError = document.getElementById("host-error");

const joinDialog = document.getElementById("join-dialog");
const joinForm = document.getElementById("join-form");
const playerNameInput = document.getElementById("player-name");
const joinCancelBtn = document.getElementById("join-cancel");
const joinError = document.getElementById("join-error");

const lobbySection = document.getElementById("lobby");
const lobbyTitle = document.getElementById("lobby-title");
const lobbyMessage = document.getElementById("lobby-message");
const roomCodeDisplay = document.getElementById("room-code-display");
const playerList = document.getElementById("player-list");
const copyCodeBtn = document.getElementById("copy-code-btn");

const hostQuestionArea = document.getElementById("host-question-area");
const questionList = document.getElementById("question-list");
const addQuestionForm = document.getElementById("add-question-form");
const questionText = document.getElementById("question-text");
const correctAnswer = document.getElementById("correct-answer");
const questionError = document.getElementById("question-error");
const waitingMessage = document.getElementById("waiting-message");

const startGameBtn = document.getElementById("start-game-btn");
const gameSection = document.getElementById("game");
const gameProgress = document.getElementById("game-progress");
const gameQuestionText = document.getElementById("game-question-text");

const gameTimer = document.getElementById("game-timer");
const gameFeedback = document.getElementById("game-feedback");

// ---- State ----
let pendingJoinCode = null;
let currentRoomCode = null;
let currentPlayerId = null;
let timerInterval = null;

// ---- Player list rendering ----
function renderPlayerList(players) {
    playerList.innerHTML = "";
    players.forEach((player) => {
        const li = document.createElement("li");

        const nameSpan = document.createElement("span");
        nameSpan.textContent = player.name;
        li.appendChild(nameSpan);

        if (player.isHost) {
            const badge = document.createElement("span");
            badge.textContent = "Host";
            badge.className = "badge";
            li.appendChild(badge);
        }

        if (player.id === currentPlayerId) li.classList.add("is-me");
        playerList.appendChild(li);
    });
}

// ---- Lobby ----
function renderLobby({ roomCode, playerId, players }) {
    currentRoomCode = roomCode;
    currentPlayerId = playerId;

    roomCodeDisplay.textContent = roomCode;

    const me = players.find((p) => p.id === playerId);
    if (me.isHost) {
        lobbyTitle.textContent = "Room Created 🎉";
        lobbyMessage.textContent = `You are hosting as ${me.name}`;
        hostQuestionArea.hidden = false;
        waitingMessage.hidden = true;
        loadQuestions();
    } else {
        lobbyTitle.textContent = "You Joined! 🎉";
        lobbyMessage.textContent = `You are playing as ${me.name}`;
        hostQuestionArea.hidden = true;
        waitingMessage.hidden = false;
    }

    renderPlayerList(players);

    document.querySelector(".hero").hidden = true;
    document.querySelector(".actions").hidden = true;
    lobbySection.hidden = false;

    // Tell the server this socket belongs to the room, so we receive future broadcasts
    socket.emit("join-room", { roomCode });
}

// ---- Create room ----
createRoomBtn.addEventListener("click", () => {
    hostForm.reset();
    hostError.textContent = "";
    hostDialog.showModal();
    hostNameInput.focus();
});

hostCancelBtn.addEventListener("click", () => hostDialog.close());

hostForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const hostName = hostNameInput.value.trim();

    if (!hostName || hostName.length > 20) {
        hostError.textContent = "Please enter a name between 1 and 20 characters.";
        hostNameInput.focus();
        return;
    }

    try {
        const response = await fetch("http://localhost:3000/api/rooms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hostName }),
        });

        if (!response.ok) {
            const err = await response.json();
            hostError.textContent = err.error || "Something went wrong.";
            return;
        }

        const data = await response.json();
        hostDialog.close();
        renderLobby(data);
    } catch (err) {
        hostError.textContent = "Network error. Is the server running?";
        console.error(err);
    }
});

// ---- Join room ----
joinRoomBtn.addEventListener("click", async () => {
    const code = roomCodeInput.value.trim();

    if (!code) {
        alert("Please enter a room code.");
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/rooms/${code}`);

        if (response.status === 404) {
            alert("Room not found. Check the code.");
            return;
        }
        if (!response.ok) {
            alert("Could not check the room.");
            return;
        }

        const room = await response.json();
        if (room.status !== "lobby") {
            alert("This game has already started.");
            return;
        }

        pendingJoinCode = code;
        joinForm.reset();
        joinError.textContent = "";
        joinDialog.showModal();
        playerNameInput.focus();
    } catch (err) {
        alert("Network error. Is the server running?");
        console.error(err);
    }
});

joinCancelBtn.addEventListener("click", () => joinDialog.close());

joinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const playerName = playerNameInput.value.trim();

    if (!playerName || playerName.length > 20) {
        joinError.textContent = "Please enter a name between 1 and 20 characters.";
        playerNameInput.focus();
        return;
    }

    try {
        const response = await fetch(
            `http://localhost:3000/api/rooms/${pendingJoinCode}/join`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playerName }),
            }
        );

        if (!response.ok) {
            const err = await response.json();
            joinError.textContent = err.error || "Could not join room.";
            return;
        }

        const data = await response.json();
        joinDialog.close();
        renderLobby(data);
    } catch (err) {
        joinError.textContent = "Network error. Is the server running?";
        console.error(err);
    }
});

// ---- Copy room code ----
copyCodeBtn.addEventListener("click", async () => {
    const code = roomCodeDisplay.textContent;

    try {
        await navigator.clipboard.writeText(code);
        copyCodeBtn.textContent = "Copied!";
        setTimeout(() => {
            copyCodeBtn.textContent = "Copy";
        }, 1500);
    } catch (err) {
        copyCodeBtn.textContent = "Failed";
        setTimeout(() => {
            copyCodeBtn.textContent = "Copy";
        }, 1500);
    }
});

// ---- Questions ----
async function loadQuestions() {
    if (!currentRoomCode) return;

    try {
        const response = await fetch(`http://localhost:3000/api/rooms/${currentRoomCode}/questions`);
        if (!response.ok) return;

        const { questions } = await response.json();
        renderQuestions(questions);
    } catch (err) {
        console.error("Failed to load questions:", err);
    }
}

function renderQuestions(questions) {
    questionList.innerHTML = "";

    questions.forEach((q) => {
        const li = document.createElement("li");
        li.textContent = `${q.position}. ${q.text}`;
        questionList.appendChild(li);
    });

    startGameBtn.disabled = questions.length === 0;
}

addQuestionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    questionError.textContent = "";

    const text = questionText.value.trim();
    const answer = correctAnswer.value.trim();

    if (!text) {
        questionError.textContent = "Question cannot be empty.";
        return;
    }
    if (!answer) {
        questionError.textContent = "Correct answer cannot be empty.";
        return;
    }

    try {
        const response = await fetch(
            `http://localhost:3000/api/rooms/${currentRoomCode}/questions`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    playerId: currentPlayerId,
                    questionText: text,
                    correctAnswer: answer,
                }),
            }
        );

        if (!response.ok) {
            const err = await response.json();
            questionError.textContent = err.error || "Could not add question.";
            return;
        }

        addQuestionForm.reset();
        questionText.focus();
        await loadQuestions();
    } catch (err) {
        questionError.textContent = "Network error.";
        console.error(err);
    }
});

startGameBtn.addEventListener("click", async () => {
    startGameBtn.disabled = true;

    try {
        const response = await fetch(
            `http://localhost:3000/api/rooms/${currentRoomCode}/start`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ playerId: currentPlayerId }),
            }
        );

        if (!response.ok) {
            let errorMessage = `Request failed (${response.status})`;
            try {
                const err = await response.json();
                errorMessage = err.error || errorMessage;
            } catch {}
            alert(errorMessage);
            startGameBtn.disabled = false;
            return;
        }
    } catch (err) {
        alert("Network error.");
        console.error(err);
        startGameBtn.disabled = false;
    }
});

// ---- Real-time: another player joined ----
socket.on("player-joined", async () => {
    if (!currentRoomCode) return;

    try {
        const response = await fetch(`http://localhost:3000/api/rooms/${currentRoomCode}`);
        if (!response.ok) return;

        const room = await response.json();
        renderPlayerList(room.players);
    } catch (err) {
        console.error("player-joined refresh failed:", err);
    }
});

socket.on("game-started", () => {
    document.querySelector(".hero").hidden = true;
    document.querySelector(".actions").hidden = true;
    lobbySection.hidden = true;
    gameSection.hidden = false;
});

socket.on("question-start", ({ id, text, position, total, deadline }) => {
    gameProgress.textContent = `Question ${position} of ${total}`;
    gameQuestionText.textContent = text;
    gameQuestionText.style.opacity = "1";

    // Hide feedback from previous question, show timer
    gameFeedback.hidden = true;
    gameTimer.hidden = false;

    // Start (or restart) the countdown
    clearInterval(timerInterval);
    updateTimer(deadline);
    timerInterval = setInterval(() => updateTimer(deadline), 100);
});

function updateTimer(deadline) {
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    gameTimer.textContent = remaining;
    if (remaining === 0) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

socket.on("question-end", ({ correctAnswer }) => {
    clearInterval(timerInterval);
    timerInterval = null;

    gameTimer.hidden = true;
    gameQuestionText.style.opacity = "0.5";
    gameFeedback.hidden = false;
    gameFeedback.textContent = `Time's up! Correct answer: ${correctAnswer}`;
});

socket.on("game-finished", ({ scores }) => {
    clearInterval(timerInterval);
    timerInterval = null;

    gameProgress.textContent = "Game Over";
    gameTimer.hidden = true;
    gameFeedback.hidden = true;
    gameQuestionText.style.opacity = "1";

    if (scores.length > 0) {
        gameQuestionText.textContent = `${scores[0].name} wins with ${scores[0].score} points!`;
    } else {
        gameQuestionText.textContent = "Game finished.";
    }
});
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

// ---- State ----
let pendingJoinCode = null;

function renderLobby({ roomCode, playerId, players }) {
    roomCodeDisplay.textContent = roomCode;

    const me = players.find((p) => p.id === playerId);
    if (me.isHost) {
        lobbyTitle.textContent = "Room Created 🎉";
        lobbyMessage.textContent = `You are hosting as ${me.name}`;
    } else {
        lobbyTitle.textContent = "You Joined! 🎉";
        lobbyMessage.textContent = `You are playing as ${me.name}`;
    }

    // Render players list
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

        if (player.id === playerId) li.classList.add("is-me");

        playerList.appendChild(li);
    });

    // Show lobby, hide homepage
    document.querySelector(".hero").hidden = true;
    document.querySelector(".actions").hidden = true;
    lobbySection.hidden = false;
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

// Copy room code 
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
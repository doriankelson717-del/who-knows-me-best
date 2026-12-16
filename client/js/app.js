const joinRoomBtn = document.getElementById("join-room-btn");
const roomCodeInput = document.getElementById("room-code");

const createRoomBtn = document.getElementById("create-room-btn");
const dialog = document.getElementById("host-dialog");
const form = document.getElementById("host-form");
const nameInput = document.getElementById("host-name");
const cancelBtn = document.getElementById("host-cancel");
const errorText = document.getElementById("host-error");

const lobbySection = document.getElementById("lobby");
const roomCodeDisplay = document.getElementById("room-code-display");
const lobbyHostName = document.getElementById("lobby-host-name");
const copyCodeBtn = document.getElementById("copy-code-btn");

// Join room
joinRoomBtn.addEventListener("click", () => {
    const roomCode = roomCodeInput.value.trim();

    if (!roomCode) {
        alert("Please enter a room code.");
        return;
    }

    alert(`Joining room: ${roomCode}`);
});

// Create room — open dialog
createRoomBtn.addEventListener("click", () => {
    form.reset();
    errorText.textContent = "";
    dialog.returnValue = "";
    dialog.showModal();
    nameInput.focus();
});

cancelBtn.addEventListener("click", () => dialog.close());

// Create room — submit
form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const hostName = nameInput.value.trim();

    if (!hostName || hostName.length > 20) {
        errorText.textContent = "Please enter a name between 1 and 20 characters.";
        nameInput.focus();
        return;
    }

    try {

        const response = await fetch("http://localhost:3000/api/rooms", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ hostName }),
        });
        if (!response.ok) {
            errorText.textContent = "Something went wrong. Please try again";
            return;
        }
        const data = await response.json();

        roomCodeDisplay.textContent = data.roomCode;
        lobbyHostName.textContent = data.hostName;

        document.querySelector(".hero").hidden = true;
        document.querySelector(".actions").hidden = true;

        lobbySection.hidden = false;

        dialog.close();
    } catch (err) {
        errorText.textContent = "Network error. Is the server running";
        console.error(err);
    }
});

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
const joinRoomBtn = document.getElementById("join-room-btn");
const roomCodeInput = document.getElementById("room-code");

const createRoomBtn = document.getElementById("create-room-btn");
const dialog = document.getElementById("host-dialog");
const form = document.getElementById("host-form");
const nameInput = document.getElementById("host-name");
const cancelBtn = document.getElementById("host-cancel");
const errorText = document.getElementById("host-error");

// Join room
joinRoomBtn.addEventListener("click", () => {
    const roomCode = roomCodeInput.value.trim();

    if (!roomCode) {
        alert("Please enter a room code.");
        return;
    }

    alert(`Joining room: ${roomCode}`);
});

// Create room
createRoomBtn.addEventListener("click", () => {
    form.reset();
    errorText.textContent = "";
    dialog.showModal();
});

cancelBtn.addEventListener("click", () => dialog.close());

form.addEventListener("submit", (event) => {
    event.preventDefault();
    const hostName = nameInput.value.trim();

    if (typeof hostName !== "string" || !hostName || hostName.length > 20) {
        setTimeout(() => {
            errorText.textContent = "Please enter a valid name (less than 21 characters).";
        }, 3000);
        return;
    }
    console.log("Creating host:", hostName);
    dialog.close();
});
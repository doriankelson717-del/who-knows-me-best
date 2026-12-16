import express from "express";
const app = express();
app.use(express.json());
const PORT = 3000;

app.get("/", (req, res) => {
    res.send("Who know me best API is running");
});

app.post("/api/rooms", (req, res) => {
    const { hostName } = req.body || {};
    const name = typeof hostName === "string" ? hostName.trim() : "";
    if (!name || name.length > 20) {
        return res.status(400).json({ error: "Host name must be less than 21 characters." });
    }
    res.status(201).json({"hostName": name});
});


app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
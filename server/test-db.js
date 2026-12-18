import pool from "./db.js";

try {
    const result = await pool.query("SELECT NOW()");
    console.log("Connected! Server time is", result.rows[0].now);
} catch (err) {
    console.error("Connection failed:", err.message);
} finally {
    await pool.end();
}
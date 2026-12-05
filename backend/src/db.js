const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

pool.on("connect", () => {
    console.log("✅ PostgreSQL connected");
});

pool.on("error", (err) => {
    console.error("❌ PostgreSQL pool error:", err);
});

async function query(text, params) {
    return pool.query(text, params);
}

async function testDatabase() {
    const result = await pool.query(
        "SELECT current_database() AS database, NOW() AS time"
    );

    return result.rows[0];
}

module.exports = {
    pool,
    query,
    testDatabase
};
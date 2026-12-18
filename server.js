const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Pool } = require("pg");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Add your PostgreSQL connection string in the environment.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Render's internal database URL normally works without SSL.
  // If your provider requires SSL, set DATABASE_SSL=true.
  ssl: process.env.DATABASE_SSL === "true"
    ? { rejectUnauthorized: false }
    : false
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: []
    }
  }
}));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many clan submissions. Please try again later." }
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS clans (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(32) NOT NULL,
      tag VARCHAR(8) NOT NULL,
      game VARCHAR(60) NOT NULL,
      description VARCHAR(500) NOT NULL,
      owner_name VARCHAR(24) NOT NULL,
      roblox_url TEXT,
      discord_url TEXT,
      accent VARCHAR(7) NOT NULL DEFAULT '#2684ff',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS clans_name_lower_uq ON clans (LOWER(name));
    CREATE UNIQUE INDEX IF NOT EXISTS clans_tag_lower_uq ON clans (LOWER(tag));
  `);
}

function cleanString(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeHttpsUrl(value, allowedHosts) {
  const raw = cleanString(value, 300);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    if (!allowedHosts.some(host => url.hostname === host || url.hostname.endsWith("." + host))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/clans", async (req, res) => {
  try {
    const search = cleanString(req.query.search, 60);
    const game = cleanString(req.query.game, 60);
    const result = await pool.query(
      `SELECT id, name, tag, game, description, owner_name,
              roblox_url, discord_url, accent, created_at
       FROM clans
       WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR tag ILIKE '%' || $1 || '%' OR description ILIKE '%' || $1 || '%')
         AND ($2 = '' OR game ILIKE $2)
       ORDER BY created_at DESC
       LIMIT 100`,
      [search, game]
    );
    const count = await pool.query("SELECT COUNT(*)::int AS total FROM clans");
    res.json({ clans: result.rows, total: count.rows[0].total });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load clans right now." });
  }
});

app.get("/api/clans/:id", async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid clan ID." });
    const result = await pool.query(
      `SELECT id, name, tag, game, description, owner_name,
              roblox_url, discord_url, accent, created_at
       FROM clans WHERE id = $1`,
      [req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: "Clan not found." });
    res.json({ clan: result.rows[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load this clan." });
  }
});

app.post("/api/clans", createLimiter, async (req, res) => {
  const name = cleanString(req.body.name, 32);
  const tag = cleanString(req.body.tag, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const game = cleanString(req.body.game, 60);
  const description = cleanString(req.body.description, 500);
  const ownerName = cleanString(req.body.ownerName, 24);
  const accentInput = cleanString(req.body.accent, 7);
  const accent = /^#[0-9a-fA-F]{6}$/.test(accentInput) ? accentInput : "#2684ff";
  const robloxUrl = safeHttpsUrl(req.body.robloxUrl, ["roblox.com", "www.roblox.com"]);
  const discordUrl = safeHttpsUrl(req.body.discordUrl, ["discord.gg", "discord.com", "www.discord.com"]);

  if (name.length < 2) return res.status(400).json({ error: "Clan name must be at least 2 characters." });
  if (tag.length < 2) return res.status(400).json({ error: "Clan tag must be 2–8 letters or numbers." });
  if (!game) return res.status(400).json({ error: "Enter the Roblox game your clan plays." });
  if (description.length < 10) return res.status(400).json({ error: "Description must be at least 10 characters." });
  if (ownerName.length < 2) return res.status(400).json({ error: "Enter the clan owner's Roblox username." });
  if (req.body.robloxUrl && !robloxUrl) return res.status(400).json({ error: "Roblox link must be a valid HTTPS Roblox URL." });
  if (req.body.discordUrl && !discordUrl) return res.status(400).json({ error: "Discord link must be a valid HTTPS Discord invite or Discord URL." });

  try {
    const result = await pool.query(
      `INSERT INTO clans (name, tag, game, description, owner_name, roblox_url, discord_url, accent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, name, tag, game, description, owner_name, roblox_url, discord_url, accent, created_at`,
      [name, tag, game, description, ownerName, robloxUrl, discordUrl, accent]
    );
    res.status(201).json({ clan: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "That clan name or tag is already taken." });
    }
    console.error(error);
    res.status(500).json({ error: "Could not create your clan. Please try again." });
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`ClanSpace is running on port ${PORT}`);
    });
  })
  .catch(error => {
    console.error("Database initialization failed:", error);
    process.exit(1);
  });

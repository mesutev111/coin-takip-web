const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");

const app = express();
const DATA_FILE = path.join(__dirname, "data.json");
const PORT = process.env.PORT || 3000;

// ÖNEMLİ: Bu değerleri Render'da "Environment" sekmesinden ayarla,
// koda hiçbir zaman gerçek şifreyi yazma. Burada sadece yerel test için
// varsayılan bir değer var.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const GUEST_PASSWORD = process.env.GUEST_PASSWORD || "guest123";
const SESSION_SECRET = process.env.SESSION_SECRET || "bu-degeri-render-da-degistir";

app.use(express.json({ limit: "2mb" }));
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 30, // 30 gün
    },
  })
);

// ------------------------------------------------------------------
// VERİ SAKLAMA (sunucu tarafında tek ortak JSON dosyası)
// ------------------------------------------------------------------
function defaultData() {
  return { coins: {}, order: [], sortTriggeredTop: true };
}
function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return defaultData();
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed.coins) parsed.coins = {};
    if (!parsed.order) parsed.order = Object.keys(parsed.coins);
    if (typeof parsed.sortTriggeredTop !== "boolean") parsed.sortTriggeredTop = true;
    return parsed;
  } catch (e) {
    return defaultData();
  }
}
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ------------------------------------------------------------------
// YETKİLENDİRME
// ------------------------------------------------------------------
function requireAuth(req, res, next) {
  if (!req.session.role) return res.status(401).json({ error: "Giriş gerekli." });
  next();
}
function requireAdmin(req, res, next) {
  if (req.session.role !== "admin") {
    return res.status(403).json({ error: "Bu işlem için admin yetkisi gerekli." });
  }
  next();
}

// ------------------------------------------------------------------
// AUTH ROUTES
// ------------------------------------------------------------------
app.post("/api/login", (req, res) => {
  const { password } = req.body || {};
  if (password && password === ADMIN_PASSWORD) {
    req.session.role = "admin";
    return res.json({ role: "admin" });
  }
  if (password && password === GUEST_PASSWORD) {
    req.session.role = "guest";
    return res.json({ role: "guest" });
  }
  return res.status(401).json({ error: "Şifre yanlış." });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ role: req.session.role });
});

// ------------------------------------------------------------------
// VERİ ROUTES
// ------------------------------------------------------------------
app.get("/api/state", requireAuth, (req, res) => {
  res.json(loadData());
});

app.post("/api/state", requireAdmin, (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || !body.coins) {
    return res.status(400).json({ error: "Geçersiz veri." });
  }
  saveData(body);
  res.json({ ok: true });
});

// ------------------------------------------------------------------
// SAYFA ROUTES
// ------------------------------------------------------------------
app.use(express.static(path.join(__dirname, "public"), { index: false }));

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

app.get("/", (req, res) => {
  if (!req.session.role) return res.redirect("/login");
  res.sendFile(path.join(__dirname, "public", "app.html"));
});

app.get("*", (req, res) => res.redirect("/"));

app.listen(PORT, () => {
  console.log(`Coin Takip sunucusu çalışıyor: http://localhost:${PORT}`);
});

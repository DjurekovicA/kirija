// Kirije i racuni - mali server bez spoljnih paketa (potreban samo Node.js 18+)
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.PASSWORD || "";
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data", "payments.json");

fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
const BACKUP_DIR = path.join(path.dirname(DATA_FILE), "backups");
let db = {};
try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
catch (e) {
  if (e.code !== "ENOENT") { // fajl postoji, ali se ne moze procitati: sacuvaj kopiju da se nista ne izgubi
    const bad = DATA_FILE + ".corrupt-" + Date.now();
    try { fs.copyFileSync(DATA_FILE, bad); } catch (e2) {}
    console.log("GRESKA: baza se ne moze procitati, kopija sacuvana u " + bad);
  }
}

// Jednom dnevno kopira bazu u folder backups (cuva poslednjih 30)
function backup() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const f = path.join(BACKUP_DIR, "payments-" + new Date().toISOString().slice(0, 10) + ".json");
    if (!fs.existsSync(f)) {
      fs.copyFileSync(DATA_FILE, f);
      fs.readdirSync(BACKUP_DIR).sort().slice(0, -30).forEach(x => fs.unlinkSync(path.join(BACKUP_DIR, x)));
    }
  } catch (e) { console.log("Backup nije uspeo:", e.message); }
}

function save() {
  backup();
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DATA_FILE);
}
const sha = s => crypto.createHash("sha256").update(s).digest();
const KEY = /^(\d{4})-([1-4])-(kirija|struja|info)-([0-9]|1[01])$/;

function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

http.createServer((req, res) => {
  if (PASSWORD) {
    const h = req.headers.authorization || "";
    const given = Buffer.from(h.slice(6), "base64").toString().split(":").slice(1).join(":");
    if (!h.startsWith("Basic ") || !crypto.timingSafeEqual(sha(given), sha(PASSWORD))) {
      res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Kirije"' });
      return res.end("Potrebna lozinka");
    }
  }
  const u = new URL(req.url, "http://x");
  if (req.method === "GET" && (u.pathname === "/" || u.pathname === "/index.html")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return fs.createReadStream(path.join(__dirname, "public", "index.html")).pipe(res);
  }
  const m = u.pathname.match(/^\/api\/payments(?:\/([^/]+))?$/);
  if (!m) return send(res, 404, { error: "nije pronadjeno" });
  const k = m[1];

  if (req.method === "GET" && !k) return send(res, 200, db);

  if (req.method === "DELETE" && k) {
    delete db[k]; save();
    return send(res, 200, { ok: true });
  }

  if (req.method === "PUT" && k) {
    const kk = k.match(KEY);
    if (!kk) return send(res, 400, { error: "los kljuc" });
    let body = "";
    req.on("data", c => { body += c; if (body.length > 10000) req.destroy(); });
    req.on("end", () => {
      let b;
      try { b = JSON.parse(body); } catch (e) { return send(res, 400, { error: "los JSON" }); }
      const amount = Number(b.amount);
      if (!isFinite(amount) || amount < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(b.date))
        return send(res, 400, { error: "lose vrednosti" });
      db[k] = { apt: +kk[2], cat: kk[3], year: +kk[1], month: +kk[4], amount, date: b.date, at: Date.now() };
      save();
      send(res, 200, db[k]);
    });
    return;
  }
  send(res, 405, { error: "nije dozvoljeno" });
}).listen(PORT, () => {
  console.log("Radi na http://localhost:" + PORT);
  console.log("Baza: " + DATA_FILE + " (unosa: " + Object.keys(db).length + ")");
  if (!PASSWORD) console.log("UPOZORENJE: nije postavljena lozinka (PASSWORD). Ne izlazite na internet bez nje.");
});

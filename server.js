// Kirije i racuni - server. Ako postoji DATABASE_URL (npr. Neon Postgres) podaci se cuvaju tamo,
// inace u lokalnom fajlu data/payments.json.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.PASSWORD || "";
const DATABASE_URL = process.env.DATABASE_URL || "";
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data", "payments.json");

// ---------- skladiste: getAll(), put(k, rec), del(k) ----------
let store;
if (DATABASE_URL) {
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: DATABASE_URL, max: 3 });
  const ready = pool.query("CREATE TABLE IF NOT EXISTS payments (key text PRIMARY KEY, data jsonb NOT NULL)");
  store = {
    name: "Postgres baza",
    async getAll() {
      await ready;
      const r = await pool.query("SELECT key, data FROM payments");
      const o = {}; r.rows.forEach(x => { o[x.key] = x.data; }); return o;
    },
    async put(k, rec) {
      await ready;
      await pool.query(
        "INSERT INTO payments (key, data) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data",
        [k, JSON.stringify(rec)]);
    },
    async del(k) { await ready; await pool.query("DELETE FROM payments WHERE key = $1", [k]); },
  };
} else {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  let db = {};
  try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
  catch (e) {
    if (e.code !== "ENOENT") {
      const bad = DATA_FILE + ".corrupt-" + Date.now();
      try { fs.copyFileSync(DATA_FILE, bad); } catch (e2) {}
      console.log("GRESKA: baza se ne moze procitati, kopija sacuvana u " + bad);
    }
  }
  const save = () => { const t = DATA_FILE + ".tmp"; fs.writeFileSync(t, JSON.stringify(db, null, 1)); fs.renameSync(t, DATA_FILE); };
  store = {
    name: "fajl " + DATA_FILE + " (UPOZORENJE: na besplatnom hostingu se brise pri restartu)",
    async getAll() { return db; },
    async put(k, rec) { db[k] = rec; save(); },
    async del(k) { delete db[k]; save(); },
  };
}

// ---------- server ----------
const sha = s => crypto.createHash("sha256").update(s).digest();
const KEY = /^(\d{4})-([1-4])-(kirija|struja|info)-([0-9]|1[01])$/;
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };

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
  const fail = e => { console.log("Greska baze:", e.message); send(res, 500, { error: "greska baze" }); };

  if (req.method === "GET" && !k) return store.getAll().then(o => send(res, 200, o)).catch(fail);
  if (req.method === "DELETE" && k) return store.del(k).then(() => send(res, 200, { ok: true })).catch(fail);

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
      const rec = { apt: +kk[2], cat: kk[3], year: +kk[1], month: +kk[4], amount, date: b.date, at: Date.now() };
      store.put(k, rec).then(() => send(res, 200, rec)).catch(fail);
    });
    return;
  }
  send(res, 405, { error: "nije dozvoljeno" });
}).listen(PORT, async () => {
  console.log("Radi na http://localhost:" + PORT);
  console.log("Cuvanje podataka: " + store.name);
  try { console.log("Unosa u bazi: " + Object.keys(await store.getAll()).length); }
  catch (e) { console.log("GRESKA: baza nije dostupna:", e.message); }
  if (!PASSWORD) console.log("UPOZORENJE: nije postavljena lozinka (PASSWORD).");
});

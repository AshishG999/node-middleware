import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initialize, shutdown } from "@agstack/logger";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({ dest: path.join(__dirname, "..", "uploads") });

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text({ type: "text/plain" }));

const USERS = [
  { id: 1, name: "Alice", email: "alice@test.com" },
  { id: 2, name: "Bob", email: "bob@test.com" },
  { id: 3, name: "Charlie", email: "charlie@test.com" },
];

const PRODUCTS = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  name: `Product ${i + 1}`,
  price: Math.round(Math.random() * 1000) / 100,
  category: ["electronics", "clothing", "food", "books"][i % 4],
}));

function largeObject(size) {
  return { data: "x".repeat(size), timestamp: Date.now() };
}

// ─── Health ───────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

app.get("/", (_req, res) => {
  res.json({ name: "AGStack Playground", version: "1.0.0" });
});

// ─── Users CRUD ───────────────────────────────────────────
app.get("/users", (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const start = (page - 1) * limit;
  res.json({ page, limit, total: USERS.length, data: USERS.slice(start, start + limit) });
});

app.get("/users/:id", (req, res) => {
  const user = USERS.find((u) => u.id === parseInt(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json(user);
});

app.put("/users/:id", (req, res) => {
  const id = parseInt(req.params.id);
  const idx = USERS.findIndex((u) => u.id === id);
  if (idx === -1) return res.status(404).json({ error: "User not found" });
  USERS[idx] = { ...USERS[idx], ...req.body, id };
  res.json(USERS[idx]);
});

app.patch("/profile", (req, res) => {
  res.json({ updated: true, ...req.body });
});

app.delete("/users/:id", (req, res) => {
  const id = parseInt(req.params.id);
  const idx = USERS.findIndex((u) => u.id === id);
  if (idx === -1) return res.status(404).json({ error: "User not found" });
  USERS.splice(idx, 1);
  res.status(204).end();
});

// ─── Auth ─────────────────────────────────────────────────
app.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: "Missing credentials" });
  if (username === "admin" && password === "secret") {
    return res.json({ token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyIjoiYWRtaW4ifQ.test" });
  }
  res.status(401).json({ error: "Invalid credentials" });
});

app.post("/register", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "Missing fields" });
  if (password.length < 6) return res.status(422).json({ error: "Password too short" });
  res.status(201).json({ id: USERS.length + 1, email });
});

// ─── Products ─────────────────────────────────────────────
app.get("/products", (req, res) => {
  const { category, minPrice, maxPrice, sort } = req.query;
  let filtered = [...PRODUCTS];
  if (category) filtered = filtered.filter((p) => p.category === category);
  if (minPrice) filtered = filtered.filter((p) => p.price >= parseFloat(minPrice));
  if (maxPrice) filtered = filtered.filter((p) => p.price <= parseFloat(maxPrice));
  if (sort === "asc") filtered.sort((a, b) => a.price - b.price);
  if (sort === "desc") filtered.sort((a, b) => b.price - a.price);
  res.json({ count: filtered.length, data: filtered });
});

// ─── Upload ───────────────────────────────────────────────
app.post("/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  res.json({
    filename: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    duration: Date.now() - req.file.fieldName ? Date.now() : Date.now(),
  });
});

// ─── Orders with nested route params ──────────────────────
app.get("/orders/:orderId/items/:itemId", (req, res) => {
  res.json({ orderId: req.params.orderId, itemId: req.params.itemId });
});

// ─── Error endpoints ──────────────────────────────────────
app.get("/error", () => {
  throw new Error("Intentional unhandled exception");
});

app.get("/async-error", async () => {
  await Promise.reject(new Error("Intentional unhandled rejection"));
});

app.get("/timeout", async (_req, res) => {
  await new Promise((r) => setTimeout(r, 10000));
  res.json({ delayed: true });
});

app.get("/validation-error", (req, res) => {
  const id = parseInt(req.query.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  if (id < 0) return res.status(422).json({ error: "id must be positive" });
  res.json({ id });
});

// ─── External API proxy ───────────────────────────────────
app.get("/external-api", async (_req, res) => {
  try {
    const resp = await fetch("https://jsonplaceholder.typicode.com/todos/1");
    const data = await resp.json();
    res.json({ proxied: true, data });
  } catch {
    res.json({ proxied: true, source: "mock", data: { id: 1, title: "mock todo" } });
  }
});

// ─── Database mock ────────────────────────────────────────
app.get("/database", async (req, res) => {
  const { type, query } = req.query;
  const delay = parseInt(req.query.delay) || 10;
  await new Promise((r) => setTimeout(r, delay));
  const results = {
    postgres: { rows: [{ id: 1, name: "pg_result" }], duration: delay },
    mysql: { rows: [{ id: 1, name: "mysql_result" }], duration: delay },
    mongodb: { docs: [{ _id: "1", name: "mongo_result" }], duration: delay },
    redis: { value: "cached_value", duration: 1 },
  };
  res.json(results[type] || results.postgres);
});

// ─── Large response ───────────────────────────────────────
app.get("/large-response", (req, res) => {
  const size = parseInt(req.query.size) || 100_000;
  res.json(largeObject(size));
});

// ─── Streaming ────────────────────────────────────────────
app.get("/stream", (_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  let count = 0;
  const iv = setInterval(() => {
    res.write(`chunk ${count}\n`);
    if (++count >= 10) {
      clearInterval(iv);
      res.end();
    }
  }, 50);
});

// ─── Status code test endpoints ───────────────────────────
app.get("/status/:code", (req, res) => {
  const code = parseInt(req.params.code);
  const messages = {
    200: "OK", 201: "Created", 204: "No Content",
    400: "Bad Request", 401: "Unauthorized", 403: "Forbidden",
    404: "Not Found", 409: "Conflict", 422: "Unprocessable",
    429: "Too Many Requests", 500: "Internal Error", 502: "Bad Gateway", 503: "Service Unavailable",
  };
  if (code === 204) return res.status(204).end();
  res.status(code).json({ code, message: messages[code] || "Unknown" });
});

// ─── Body type test endpoints ─────────────────────────────
app.post("/echo", (req, res) => {
  res.json({
    method: req.method,
    contentType: req.headers["content-type"],
    body: req.body,
    bodySize: JSON.stringify(req.body).length,
  });
});

app.post("/echo-raw", express.raw({ type: "*/*" }), (req, res) => {
  res.json({
    method: req.method,
    contentType: req.headers["content-type"],
    bodySize: req.body.length,
    encoding: "binary",
  });
});

// ─── Security test endpoint ───────────────────────────────
app.post("/secure-data", (req, res) => {
  const { password, jwt, apiKey, creditCard, otp, secret, cookie } = req.body || {};
  res.json({
    received: {
      password: password ? "[MASKED]" : undefined,
      jwt: jwt ? "[MASKED]" : undefined,
      apiKey: apiKey ? "[MASKED]" : undefined,
      creditCard: creditCard ? "[MASKED]" : undefined,
      otp: otp ? "[MASKED]" : undefined,
      secret: secret ? "[MASKED]" : undefined,
      cookie: cookie ? "[MASKED]" : undefined,
    },
  });
});

// ─── Rate limiting test ───────────────────────────────────
const rateLimitMap = new Map();
app.get("/rate-limited", (req, res) => {
  const ip = req.ip;
  const count = (rateLimitMap.get(ip) || 0) + 1;
  rateLimitMap.set(ip, count);
  if (count > 5) return res.status(429).json({ error: "Rate limited" });
  res.json({ ok: true, remaining: 5 - count });
});

// ─── Global error handler ──────────────────────────────
app.use((err, _req, res, _next) => {
  res.status(500).json({ error: err.message || "Internal error" });
});

export { app };

// ─── Start / Stop ────────────────────────────────────────
export async function startServer(port = 0) {
  await initialize({ debug: true });
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

export async function stopServer() {
  await shutdown();
}

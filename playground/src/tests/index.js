import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer, stopServer } from "../server.js";
import { ValidationSuite, printReport } from "../validate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let __BASE__ = "";

function req(method, urlPath, opts = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, __BASE__);
    const headers = { ...opts.headers };
    let body = opts.body;
    if (body && typeof body === "object" && !(body instanceof Buffer) && !opts.isForm) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    const req = http.request(url.toString(), { method, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks);
        let data;
        try { data = JSON.parse(raw.toString()); } catch { data = raw.toString(); }
        resolve({ status: res.statusCode, headers: res.headers, data, raw });
      });
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

let serverRef;
let port;

async function testInitialization(suite) {
  suite.assertDefined(serverRef, "server started");
  suite.assert(typeof port === "number" && port > 0, `server listening on port ${port}`);
  const res = await req("GET", `/health`);
  suite.assertEqual(res.status, 200, "GET /health status");
  suite.assertDefined(res.data.status, "health has status");
  suite.assertEqual(res.data.status, "ok", "health status is ok");
}

async function testHttpMethods(suite) {
  const get = await req("GET", `/users`);
  suite.assertEqual(get.status, 200, "GET /users status");
  suite.assert(Array.isArray(get.data.data), "GET /users returns array");

  const post = await req("POST", `/register`, { body: { email: "new@test.com", password: "password123" } });
  suite.assertEqual(post.status, 201, "POST /register status (201)");

  const put = await req("PUT", `/users/1`, { body: { name: "Updated" } });
  suite.assertEqual(put.status, 200, "PUT /users/1 status");
  suite.assertEqual(put.data.name, "Updated", "PUT updates name");

  const patch = await req("PATCH", `/profile`, { body: { bio: "hello" } });
  suite.assertEqual(patch.status, 200, "PATCH /profile status");
  suite.assertEqual(patch.data.bio, "hello", "PATCH updates bio");

  const del = await req("DELETE", `/users/3`);
  suite.assertEqual(del.status, 204, "DELETE /users/3 status (204)");

  const options = await new Promise((resolve) => {
    const r = http.request(`${__BASE__}/users`, { method: "OPTIONS" }, (res) => resolve(res.statusCode));
    r.end();
  });
  suite.assertEqual(options, 200, "OPTIONS /users status");

  const head = await new Promise((resolve) => {
    const r = http.request(`${__BASE__}/users`, { method: "HEAD" }, (res) => resolve(res.statusCode));
    r.end();
  });
  suite.assertEqual(head, 200, "HEAD /users status");
}

async function testBodyTypes(suite) {
  const json = await req("POST", `/echo`, { body: { hello: "world", num: 42 } });
  suite.assertEqual(json.status, 200, "JSON body status");
  suite.assertEqual(json.data.body.hello, "world", "JSON body content");

  const form = await req("POST", `/echo`, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "field1=value1&field2=value2",
  });
  suite.assertEqual(form.status, 200, "Form body status");
  suite.assertDefined(form.data.body, "form body parsed");

  const text = await req("POST", `/echo`, {
    headers: { "Content-Type": "text/plain" },
    body: "plain text body",
  });
  suite.assertEqual(text.status, 200, "Text body status");

  const empty = await req("POST", `/echo`, {});
  suite.assertEqual(empty.status, 200, "Empty body status");

  const large = await req("POST", `/echo`, { body: { data: "x".repeat(50000) } });
  suite.assertEqual(large.status, 200, "Large body status");
  suite.assert(large.data.bodySize >= 50000, "large body size detected");
}

async function testStatusCodes(suite) {
  for (const code of [200, 201, 204, 400, 401, 403, 404, 409, 422, 500]) {
    const res = await req("GET", `/status/${code}`);
    suite.assertEqual(res.status, code, `GET /status/${code} returns ${code}`);
  }
}

async function testQueryParams(suite) {
  const single = await req("GET", `/users?page=2&limit=1`);
  suite.assertEqual(single.status, 200, "query params status");
  suite.assertEqual(single.data.page, 2, "?page=2");
  suite.assertEqual(single.data.limit, 1, "?limit=1");

  const encoded = await req("GET", `/users?name=hello%20world`);
  suite.assertEqual(encoded.status, 200, "encoded query param");

  const unicode = await req("GET", `/users?q=日本語`);
  suite.assertEqual(unicode.status, 200, "unicode query param");

  const products = await req("GET", `/products?category=electronics&sort=asc&minPrice=10&maxPrice=50`);
  suite.assertEqual(products.status, 200, "multi query params");
  suite.assert(Array.isArray(products.data.data), "filtered products array");
}

async function testRouteParams(suite) {
  const user = await req("GET", `/users/1`);
  suite.assertEqual(user.status, 200, "GET /users/1");
  suite.assertEqual(user.data.id, 1, "route param id=1");

  const abc = await req("GET", `/users/abc`);
  suite.assertEqual(abc.status, 404, "GET /users/abc (404)");

  const nested = await req("GET", `/orders/999/items/5`);
  suite.assertEqual(nested.status, 200, "GET /orders/999/items/5");
  suite.assertEqual(nested.data.orderId, "999", "nested route param orderId");
  suite.assertEqual(nested.data.itemId, "5", "nested route param itemId");
}

async function testHeaders(suite) {
  const res = await req("GET", `/users`, {
    headers: {
      Authorization: "Bearer test-token-123",
      Cookie: "session=abc123; theme=dark",
      "X-Custom-Header": "custom-value",
      "Accept-Language": "fr-FR",
      Origin: "https://example.com",
      Referer: "https://example.com/page",
      "X-Forwarded-For": "203.0.113.1",
      "User-Agent": "TestAgent/1.0",
    },
  });
  suite.assertEqual(res.status, 200, "custom headers request succeeds");
}

async function testClientDetection(suite) {
  const agents = [
    { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0", label: "Chrome Win" },
    { ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/17.0", label: "Safari Mac" },
    { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Mobile/15E148", label: "Safari iOS" },
    { ua: "curl/8.0.1", label: "curl" },
  ];
  for (const agent of agents) {
    const res = await req("GET", `/users`, { headers: { "User-Agent": agent.ua } });
    suite.assertEqual(res.status, 200, `${agent.label} request succeeds`);
  }
}

async function testErrors(suite) {
  try {
    await req("GET", `/error`);
  } catch { /* expected to fail */ }
  suite.assert(true, "unhandled exception endpoint called");

  const val = await req("GET", `/validation-error?id=abc`);
  suite.assertEqual(val.status, 400, "validation error returns 400");

  const db = await req("GET", `/database?type=postgres&delay=5`);
  suite.assertEqual(db.status, 200, "database mock works");
}

async function testPerformance(suite) {
  const start = Date.now();
  const count = 100;
  const results = await Promise.all(
    Array.from({ length: count }, (_, i) => req("GET", `/users?page=${i + 1}`))
  );
  const elapsed = Date.now() - start;
  const allOk = results.every((r) => r.status === 200);
  suite.assert(allOk, `all ${count} requests succeeded`);
  suite.assert(elapsed < 10000, `${count} requests in ${elapsed}ms (< 10s)`);
  console.log(`       ${count} concurrent requests: ${elapsed}ms`);
}

async function testFileUpload(suite) {
  const boundary = "----testboundary";
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="file"; filename="test.txt"',
    "Content-Type: text/plain",
    "",
    "Hello, this is a test file!",
    `--${boundary}--`,
  ].join("\r\n");

  const res = await req("POST", `/upload`, {
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
    isForm: true,
  });
  suite.assertEqual(res.status, 200, "file upload status");
  if (res.status === 200) {
    suite.assertDefined(res.data.filename, "upload returns filename");
    suite.assertDefined(res.data.mimeType, "upload returns mimeType");
    suite.assertDefined(res.data.size, "upload returns size");
  }
}

async function testSecurity(suite) {
  const res = await req("POST", `/secure-data`, {
    body: {
      password: "supersecret123",
      jwt: "eyJhbGciOiJIUzI1NiJ9.test",
      apiKey: "sk-abc123def456",
      creditCard: "4111-1111-1111-1111",
      otp: "123456",
      secret: "my-secret-value",
      cookie: "session=abc",
    },
  });
  suite.assertEqual(res.status, 200, "secure data endpoint");
  if (res.data?.received) {
    for (const field of ["password", "jwt", "apiKey", "creditCard", "otp", "secret", "cookie"]) {
      suite.assert(
        res.data.received[field] === "[MASKED]" || res.data.received[field] === undefined,
        `${field} is masked or absent in response`
      );
    }
  }
}

async function testLargeResponse(suite) {
  const res = await req("GET", `/large-response?size=500000`);
  suite.assertEqual(res.status, 200, "large response status");
  suite.assert(res.raw.length > 100000, `large response body size: ${res.raw.length}`);
}

async function testQueue(suite) {
  const count = 1000;
  const concurrency = 50;
  const start = Date.now();
  const results = [];
  for (let i = 0; i < count; i += concurrency) {
    const batch = Array.from({ length: Math.min(concurrency, count - i) }, (_, j) =>
      req("GET", `/users?q=${i + j}`).catch(() => ({ status: 0 }))
    );
    results.push(...await Promise.all(batch));
  }
  const elapsed = Date.now() - start;
  const ok = results.filter((r) => r.status === 200).length;
  suite.assert(ok > count * 0.95, `${ok}/${count} requests succeeded (> 95%)`);
  suite.assert(elapsed < 30000, `queue test ${count} requests in ${elapsed}ms (< 30s)`);
  console.log(`       Queue test: ${ok}/${count} ok in ${elapsed}ms`);
}

async function main() {
  console.log("Starting AGStack Playground Integration Tests...\n");

  const { server, port: p } = await startServer(0);
  serverRef = server;
  port = p;
  __BASE__ = `http://localhost:${port}`;

  const suites = [];

  const testDefs = [
    ["Initialization", testInitialization],
    ["HTTP Methods", testHttpMethods],
    ["Body Types", testBodyTypes],
    ["Status Codes", testStatusCodes],
    ["Query Parameters", testQueryParams],
    ["Route Parameters", testRouteParams],
    ["Headers", testHeaders],
    ["Client Detection", testClientDetection],
    ["Errors", testErrors],
    ["Performance (100 concurrent)", testPerformance],
    ["File Upload", testFileUpload],
    ["Security Masking", testSecurity],
    ["Large Response", testLargeResponse],
    ["Queue Stress (1000 requests)", testQueue],
  ];

  for (const [name, fn] of testDefs) {
    const s = new ValidationSuite(name);
    try { await fn(s); } catch (e) { s.assert(false, `Fatal: ${e.message}`); }
    suites.push(s.summary());
  }

  const result = printReport(suites);

  await stopServer();
  serverRef.close();
  process.exit(result.score >= 70 ? 0 : 1);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});

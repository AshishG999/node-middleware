import http from "node:http";
import { startServer } from "../server.js";

const RPS_TARGETS = [100, 500, 1000];
const DURATION_MS = 3000;

async function loadTest(rps, port) {
  const base = `http://localhost:${port}`;
  const intervalMs = 1000 / rps;
  let sent = 0;
  let completed = 0;
  let errors = 0;
  const latencies = [];
  const start = Date.now();
  const endTime = start + DURATION_MS;

  return new Promise((resolve) => {
    function send() {
      if (Date.now() >= endTime) return;
      sent++;
      const t0 = Date.now();
      const req = http.get(`${base}/users?t=${Date.now()}`, (res) => {
        latencies.push(Date.now() - t0);
        completed++;
        res.resume();
      });
      req.on("error", () => { errors++; completed++; });
      req.end();
      setTimeout(send, intervalMs);
    }

    send();

    setTimeout(() => {
      const elapsed = Date.now() - start;
      const actualRps = Math.round((completed / elapsed) * 1000);
      const avgLatency = latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : 0;
      const maxLatency = latencies.length > 0 ? Math.max(...latencies) : 0;
      const p99 = latencies.length > 0
        ? latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.99)]
        : 0;

      resolve({
        target: rps,
        actual: actualRps,
        sent,
        completed,
        errors,
        avgLatency,
        maxLatency,
        p99,
        duration: elapsed,
      });
    }, DURATION_MS + 500);
  });
}

async function main() {
  console.log("AGStack Logger — Load Test");
  console.log("=".repeat(50));

  const { server, port } = await startServer(0);
  console.log(`Server started on port ${port}\n`);

  for (const rps of RPS_TARGETS) {
    console.log(`\nTarget: ${rps} RPS for ${DURATION_MS / 1000}s`);
    const result = await loadTest(rps, port);
    console.log(`  Actual:     ${result.actual} RPS`);
    console.log(`  Sent:       ${result.sent}`);
    console.log(`  Completed:  ${result.completed}`);
    console.log(`  Errors:     ${result.errors}`);
    console.log(`  Avg Latency: ${result.avgLatency}ms`);
    console.log(`  P99 Latency: ${result.p99}ms`);
    console.log(`  Max Latency: ${result.maxLatency}ms`);
  }

  server.close();
  console.log("\nDone.");
  process.exit(0);
}

main().catch(console.error);

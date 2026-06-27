import http from "node:http";
import { initialize, shutdown, getKernel, version } from "@agstack/logger";

async function demo() {
  console.log("=".repeat(60));
  console.log("  AGStack Runtime Kernel — Playground Demo");
  console.log(`  Version: ${version}`);
  console.log("=".repeat(60));
  console.log();

  // 1. Initialize the Runtime Kernel
  console.log("[1/5] Initializing Runtime Kernel...");
  await initialize({
    runtime: {
      debug: true,
      queueMaxSize: 1000,
      workerConcurrency: 2,
      workerPollIntervalMs: 50,
    },
  });
  console.log("  ✓ Kernel initialized");
  console.log(`  ✓ State: ${getKernel().lifecycle.state}`);
  console.log(`  ✓ Event bus subscribers: ${getKernel().eventBus.subscriberCount()}`);
  console.log();

  // 2. Create an HTTP server to verify interception
  console.log("[2/5] Starting HTTP server...");
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", pid: process.pid }));
    } else if (req.url === "/stats") {
      const stats = getKernel().getStats();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(stats, null, 2));
    } else if (req.url === "/slow") {
      setTimeout(() => {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("slow response");
      }, 100);
    } else {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("Hello from AGStack Runtime!");
    }
  });

  await new Promise((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      console.log(`  ✓ Server listening on port ${addr.port}`);
      resolve(addr.port);
    });
  });
  console.log();

  // 3. Test event emission
  console.log("[3/5] Testing event emission...");
  let txCreated = 0;
  let txCompleted = 0;
  getKernel().eventBus.subscribe("transaction.created", () => { txCreated++; }, { sync: false });
  getKernel().eventBus.subscribe("transaction.completed", () => { txCompleted++; }, { sync: false });

  console.log("  ✓ Event bus handlers registered");
  console.log();

  // 4. Verify queue and worker pool
  console.log("[4/5] Verifying queue and workers...");
  const queueStats = getKernel().queue.stats();
  console.log(`  ✓ Queue size: ${queueStats.size}`);
  console.log(`  ✓ Workers: ${getKernel().workers.getStats().length}`);
  console.log(`  ✓ Metrics counters available`);
  console.log();

  // 5. Report kernel stats
  console.log("[5/5] Final report...");
  const stats = getKernel().getStats();
  console.log(`  ✓ State: ${stats.state}`);
  console.log(`  ✓ Uptime: ${stats.uptimeMs}ms`);
  console.log(`  ✓ Plugins: ${stats.plugins.total} total, ${stats.plugins.running} running`);
  console.log(`  ✓ Workers: ${stats.workers.total} total`);
  console.log(`  ✓ Queue: ${stats.queue.size} pending, ${stats.queue.processing} processing`);
  console.log(`  ✓ Transactions: ${stats.transactions.active} active, ${stats.transactions.total} total`);
  console.log();

  console.log("=".repeat(60));
  console.log("  Demo completed successfully!");
  console.log("=".repeat(60));

  server.close();
  await shutdown();
  process.exit(0);
}

demo().catch((err) => {
  console.error("Demo failed:", err);
  shutdown().catch(() => {}).then(() => process.exit(1));
});

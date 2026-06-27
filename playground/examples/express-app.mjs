import express from "express";
import { initialize, getKernel, shutdown } from "@agstack/logger";
import { PostgresStoragePlugin } from "@agstack/storage-postgres";
import { StorageFilePlugin } from "@agstack/storage-file";
import { NotificationWebhookPlugin } from "@agstack/notification-webhook";
import { SecurityPlugin } from "@agstack/security";

async function main() {
  await initialize({
    runtime: { debug: true },
  });

  const kernel = getKernel();

  kernel.registerPlugin(new PostgresStoragePlugin({ host: "localhost", port: 5432 }));
  kernel.registerPlugin(new StorageFilePlugin());
  kernel.registerPlugin(new NotificationWebhookPlugin());
  kernel.registerPlugin(new SecurityPlugin());

  await kernel.boot();

  const app = express();
  app.use(express.json());

  app.use((req, res, next) => {
    kernel.eventBus.publish("transaction.created", {
      transactionId: req.get("x-request-id") || crypto.randomUUID(),
      correlationId: crypto.randomUUID(),
      traceId: crypto.randomUUID(),
      method: req.method,
      path: req.path,
    });
    next();
  });

  app.get("/health", async (_req, res) => {
    const health = await kernel.getPluginHealth();
    res.json({
      status: kernel.healthMonitor.status,
      plugins: Array.from(health.entries()).map(([name, result]) => ({
        name,
        status: result.status,
        message: result.message,
      })),
    });
  });

  app.post("/transaction", async (req, res) => {
    const txn = {
      id: crypto.randomUUID(),
      correlationId: crypto.randomUUID(),
      traceId: crypto.randomUUID(),
      status: "completed",
      request: {
        timestamp: Date.now(),
        method: req.method,
        protocol: "http",
        httpVersion: "1.1",
        host: req.hostname,
        url: req.originalUrl,
        originalUrl: req.originalUrl,
        path: req.path,
        query: req.query,
        params: req.params,
        headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)])),
        cookies: {},
        requestId: crypto.randomUUID(),
        correlationId: crypto.randomUUID(),
        traceId: crypto.randomUUID(),
        clientIp: req.ip,
        proxyHeaders: {},
      },
      errors: [],
      events: [],
      metadata: {},
      startedAt: Date.now(),
    };

    const storagePlugins = kernel.pluginManager.getPluginsByType("storage");
    for (const plugin of storagePlugins) {
      await plugin.save(txn);
    }

    res.status(201).json({ status: "saved", transactionId: txn.id });
  });

  const server = app.listen(0, () => {
    const addr = server.address();
    console.log(`Express app listening on http://localhost:${addr.port}`);
    console.log(`  GET  /health`);
    console.log(`  POST /transaction`);
  });

  const cleanup = async () => {
    console.log("\nShutting down...");
    server.close();
    await shutdown();
    process.exit(0);
  };
  process.on("SIGTERM", cleanup);
  process.on("SIGINT", cleanup);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});

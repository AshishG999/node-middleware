import http from "node:http";
import { initialize, getKernel, shutdown, Kernel } from "@agstack/logger";
import { PostgresStoragePlugin } from "@agstack/storage-postgres";
import { StorageFilePlugin } from "@agstack/storage-file";
import { NotificationWebhookPlugin } from "@agstack/notification-webhook";
import { SecurityPlugin } from "@agstack/security";

async function main(): Promise<void> {
  await initialize({
    runtime: { debug: true },
  });

  const kernel: Kernel = getKernel();

  kernel.registerPlugin(new PostgresStoragePlugin({ host: "localhost", port: 5432 }));
  kernel.registerPlugin(new StorageFilePlugin());
  kernel.registerPlugin(new NotificationWebhookPlugin());
  kernel.registerPlugin(new SecurityPlugin());

  await kernel.boot();

  const server = http.createServer((req: http.IncomingMessage, res: http.ServerResponse): void => {
    kernel.eventBus.publish("transaction.created", {
      transactionId: req.headers["x-request-id"] as string || crypto.randomUUID(),
      correlationId: crypto.randomUUID(),
      traceId: crypto.randomUUID(),
      method: req.method as string,
      path: req.url as string,
    });

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "ok",
      plugins: kernel.pluginManager.getAllPlugins().map((p) => p.metadata.name),
    }));
  });

  server.listen(0, (): void => {
    const addr = server.address() as { port: number };
    console.log(`TS HTTP server listening on http://localhost:${addr.port}`);
  });

  const cleanup = async (): Promise<void> => {
    console.log("\nShutting down...");
    server.close();
    await shutdown();
    process.exit(0);
  };
  process.on("SIGTERM", cleanup);
  process.on("SIGINT", cleanup);
}

main().catch((err: unknown) => {
  console.error("Fatal:", err);
  process.exit(1);
});

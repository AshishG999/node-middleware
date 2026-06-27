let exitCode = 0;

async function verify(name, importFn, checks) {
  try {
    const mod = await importFn();
    if (checks) {
      checks(mod);
    }
    console.log(`\u2713 ${name}: OK`);
  } catch (err) {
    console.error(`\u2717 ${name}: FAILED \u2014 ${err.message}`);
    exitCode = 1;
  }
}

await verify("@agstack/plugin-sdk", () => import("@agstack/plugin-sdk"), (m) => {
  if (typeof m.BasePlugin !== "function") throw new Error("BasePlugin missing");
  if (typeof m.BaseStoragePlugin !== "function") throw new Error("BaseStoragePlugin missing");
  if (typeof m.HealthCheckResult !== "undefined") { } // type-only, just check import works
});
await verify("@agstack/logger", () => import("@agstack/logger"), (m) => {
  if (typeof m.initialize !== "function") throw new Error("initialize missing");
  if (typeof m.getKernel !== "function") throw new Error("getKernel missing");
  if (typeof m.shutdown !== "function") throw new Error("shutdown missing");
});
await verify("@agstack/storage-postgres", () => import("@agstack/storage-postgres"), (m) => {
  if (typeof m.PostgresStoragePlugin !== "function") throw new Error("PostgresStoragePlugin missing");
});
await verify("@agstack/storage-file", () => import("@agstack/storage-file"));
await verify("@agstack/storage-elasticsearch", () => import("@agstack/storage-elasticsearch"));
await verify("@agstack/notification-webhook", () => import("@agstack/notification-webhook"));
await verify("@agstack/security", () => import("@agstack/security"));

process.exit(exitCode);

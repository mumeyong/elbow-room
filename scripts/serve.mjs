// Serve a build on this computer: the room and the workshops, each on its own port and so on its
// own origin, as they would be on the web. Stop it with Ctrl+C.
//
// Usage: node scripts/serve.mjs [local|draft]
import { spawn } from "node:child_process";
import path from "node:path";
import { ROOT, sitesFor } from "./sites.mjs";

const target = process.argv[2] || "local";
const sites = sitesFor(target);
const running = sites.map(({ key, address }) => {
  const { hostname, port } = new URL(address);
  return spawn(process.execPath, [path.join(ROOT, "vendor/agentify-website/scripts/serve_site.mjs"), path.join(ROOT, "dist", target, key), "--host", hostname, "--port", port], { stdio: ["ignore", "ignore", "inherit"] });
});
const stop = () => { for (const child of running) child.kill(); process.exit(); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
for (const child of running) child.on("exit", (code) => { if (code) { console.error("A site could not start. Is its port in use?"); stop(); } });
console.log(`Elbow Room: ${sites.find((site) => site.key === "room").address}\nWorkshops: ${sites.filter((site) => site.key !== "room").map((site) => site.address).join("  ")}`);

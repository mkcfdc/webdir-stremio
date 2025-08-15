import { handler } from "./handlers/entry.ts";
import { logger } from "./utils/index.ts";

const PORT = Number(Deno.env.get("PORT") ?? "0");

Deno.serve({
  port: PORT,
  hostname: "0.0.0.0",
  onListen: ({ hostname, port }) => {
    logger.info(`✅ Seedbox Stremio Addon running at http://${hostname}:${port}`);
  },
}, handler);

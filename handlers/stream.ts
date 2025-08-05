import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles, directoryCache, CACHE_TTL } from "../utils/getSeedboxFiles.ts";
import { withCors } from "../utils/withCors.ts";

export async function streamHandler(cfg: Config, id: string): Promise<Response> {
  logger.info("▶️ Stream request", { id });
  const auth =
    cfg.username && cfg.password
      ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
      : undefined;

  // id = sb:<folder>:<filename>
  const idParts = id.split(':');
  // Rejoin parts after the second one to handle filenames with colons
  const filename = decodeURIComponent(idParts.slice(2).join(':'));

  const entry = directoryCache.get(cfg.dashboardUrl);
  let url: string | undefined;
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    // map key = <filename>
    url = entry.fileMap[filename];
  }
  if (!url) {
    // fallback full crawl
    const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
    const match = files.find(f => f.name === filename);
    url = match?.url;
  }

  if (!url) {
    logger.warn("File not found to stream", { filename });
    return withCors(JSON.stringify({ streams: [] }), 404);
  }

  return withCors(
    JSON.stringify({ streams: [{ title: filename, url }] })
  );
}
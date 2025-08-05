import { directoryCache, getSeedboxFiles, CACHE_TTL } from "../utils/getSeedboxFiles.ts";

import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { withCors } from "../utils/withCors.ts";

export async function metaHandler(cfg: Config, id: string): Promise<Response> {
  logger.info("🔍 Meta request", { id });
  const auth =
    cfg.username && cfg.password
      ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
      : undefined;

  let allFiles = [];
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);

  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    logger.debug("⚡️ Meta handler using cached file list!");
    allFiles = cacheEntry.files;
  } else {
    logger.debug("🐌 Meta handler cache miss, crawling...");
    allFiles = await getSeedboxFiles(cfg.dashboardUrl, auth);
  }

  const folder = id.replace(/^sb:/, '');
  const entries = allFiles.filter(f => {
    const rel = f.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
    const pathParts = rel.split('/').filter(Boolean);
    const fileFolder = pathParts.length > 1 ? pathParts[0] : '_root';
    return fileFolder === folder;
  });

  const videos = entries.map(f => {
    return {
      id: `sb:${folder}:${encodeURIComponent(f.name)}`,
      title: f.name,
    };
  })
  .sort((a, b) => a.title.localeCompare(b.title));

  const meta = {
    meta: {
      id,
      type: "other",
      name: folder === '_root' ? '[Root]' : folder,
      poster: "https://placehold.co/100x100?text=Folder",
      videos,
    }
  };

  return withCors(JSON.stringify(meta));
}
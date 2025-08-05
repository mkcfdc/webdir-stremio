import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles } from "../utils/getSeedboxFiles.ts";
import { withCors } from "../utils/withCors.ts";

export async function metaHandler(cfg: Config, id: string): Promise<Response> {
  logger.info("🔍 Meta request", { id });
  const auth =
    cfg.username && cfg.password
      ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
      : undefined;

  const folder = id.replace(/^sb:/, '');
  const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
  const entries = files.filter(f => {
    const rel = f.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
    return rel.startsWith(`/${folder}/`) || (folder === '_root' && !rel.includes('/'));
  });

  const videos = entries.map(f => {
    const rel = f.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
    const parts = rel.split('/').filter(Boolean);
    const name = parts.slice(-1)[0];
    return {
      id: `sb:${folder}:${encodeURIComponent(name)}`,
      title: name,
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
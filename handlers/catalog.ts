import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { withCors } from "../utils/withCors.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles } from "../utils/getSeedboxFiles.ts";
import { isAVideoFile } from "../utils/misc.ts";

export async function catalogHandler(cfg: Config, search?: string): Promise<Response> {
  logger.info("📋 Catalog request");
  const auth =
    cfg.username && cfg.password
      ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
      : undefined;

  const files = await getSeedboxFiles(cfg.dashboardUrl, auth);

  const groups = new Map<string, Array<string>>();
  for (const f of files) {
    const rel = f.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
    const parts = rel.split('/').filter(Boolean);
    const folder = parts.length > 1 ? parts[0] : '_root';
    const name = parts.slice(-1)[0];
    groups.has(folder) || groups.set(folder, []);
    groups.get(folder)!.push(name);
  }
  groups.delete('_root');

  let metas = Array.from(groups.entries())
    .filter(([_folder, names]) => names.some(isAVideoFile))
    .map(([folder, _names]) => ({
      id: `sb:${folder}`,
      type: "other",
      name: folder === '_root' ? '[Root]' : folder,
      poster: "https://placehold.co/100x100?text=Folder",
    }));

  if (search) {
    const rawTerm = search;
    const q = decodeURIComponent(rawTerm)
      .toLowerCase()
      .trim()
      .replace(/\./g, " ");

    logger.info("🔍 Applying search filter", {
      raw: rawTerm,
      normalized: q,
      total: metas.length,
    });

    const before = metas.length;
    metas = metas.filter(({ name }) => {
      if (name.toLowerCase().includes(q)) return true;
      const filesInFolder = groups.get(name)!;
      return filesInFolder.some(fn =>
        fn.toLowerCase().includes(q)
      );
    });

    logger.info("🔍 Filtered results", { before, after: metas.length });
  }

  return withCors(JSON.stringify({ metas }));
}
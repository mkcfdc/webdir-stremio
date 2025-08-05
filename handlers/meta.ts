import { directoryCache, getSeedboxFiles, CACHE_TTL } from "../utils/getSeedboxFiles.ts";

import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { withCors } from "../utils/withCors.ts";
import { parseName } from "../utils/parseName.ts";
import { getTmdbData } from "../services/tmdb.ts";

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
    // Parse the name for each individual file
    const { formattedTitle } = parseName(f.name);
    return {
      id: `sb:${folder}:${encodeURIComponent(f.name)}`,
      title: formattedTitle,
    };
  })
    .sort((a, b) => a.title.localeCompare(b.title));

  // Determine the name and parse the folder title once
  const firstEntry = entries[0];
  let metaName = folder === '_root' ? '[Root]' : folder;
  let parsedNameFromFolder;
  if (firstEntry) {
    parsedNameFromFolder = parseName(folder);
    if (parsedNameFromFolder.formattedTitle) {
      metaName = parsedNameFromFolder.formattedTitle;
    }
  }

  const meta: any = {
    id,
    type: "other",
    name: metaName,
    poster: "https://placehold.co/100x100?text=Folder",
    videos,
  };

  // Check for TMDB data using the parsed folder name
  if (Deno.env.get("TMDB_API_KEY") && parsedNameFromFolder && parsedNameFromFolder.parsed.title) {
    const tmdbType = parsedNameFromFolder.type === "movie" ? "movie" : "tv";
    const tmdbData = await getTmdbData(parsedNameFromFolder.parsed.title, tmdbType);
    if (tmdbData) {
      meta.poster = `https://image.tmdb.org/t/p/w500${tmdbData.poster_path}`;
      meta.background = `https://image.tmdb.org/t/p/original${tmdbData.backdrop_path}`;
      meta.description = tmdbData.overview;
      // Stremio supports genres as an array of strings
      meta.genres = tmdbData.genres?.map((g: any) => g.name);
      // For series, use the name from TMDb
      if (tmdbType === "tv") {
        meta.name = tmdbData.name;
      } else {
        // For movies, use the title from TMDb
        meta.name = tmdbData.title;
      }
    }
  }

  // The final response should have the meta object at the top level
  return withCors(JSON.stringify({ meta }));
}
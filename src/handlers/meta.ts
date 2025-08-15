import { directoryCache, getSeedboxFiles, CACHE_TTL } from "../utils/getSeedboxFiles.ts";
import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { withCors } from "../utils/withCors.ts";
import { parseName } from "../utils/parseName.ts";
import { getTmdbData } from "../services/tmdb.ts";

// Define the structure of a video entry
interface VideoEntry {
  id: string;
  title: string;
}

// Define the structure of the meta response
interface Meta {
  id: string;
  type: string;
  name: string;
  poster: string;
  background?: string;
  description?: string;
  genres?: string[];
  videos: VideoEntry[];
}

export async function metaHandler(cfg: Config, id: string): Promise<Response> {
  logger.info("🔍 Processing meta request", { id });

  const auth = cfg.username && cfg.password 
    ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
    : undefined;

  let allFiles = [];
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);
  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    logger.debug("⚡️ Using cached file list");
    allFiles = cacheEntry.files;
  } else {
    logger.debug("🐌 Cache miss, fetching files...");
    allFiles = await getSeedboxFiles(cfg.dashboardUrl, auth);
  }

  const folder = id.replace(/^sb:/, "");
  const entries = allFiles.filter((file) => {
    const relativePath = file.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
    const pathParts = relativePath.split("/").filter(Boolean);
    const fileFolder = pathParts.length > 1 ? pathParts[0] : "_root";
    return fileFolder === folder;
  });

  const videos: VideoEntry[] = entries
    .map((file) => {
      const { formattedTitle } = parseName(file.name);
      return {
        id: `sb:${folder}:${encodeURIComponent(file.name)}`,
        title: formattedTitle,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  const firstEntry = entries[0];
  let metaName = folder === "_root" ? "[Root]" : folder;
  let parsedNameFromFolder;
  if (firstEntry) {
    parsedNameFromFolder = parseName(folder);
    if (parsedNameFromFolder.formattedTitle) {
      metaName = parsedNameFromFolder.formattedTitle;
    }
  }

  // Initialize meta object
  const meta: Meta = {
    id,
    type: "other",
    name: metaName,
    poster: "https://placehold.co/100x100?text=Folder",
    videos,
  };

  // Fetch TMDB data if API key and parsed title are available
  const tmdbApiKey = Deno.env.get("TMDB_API_KEY");
  if (tmdbApiKey && parsedNameFromFolder?.parsed?.title) {
    const tmdbType = parsedNameFromFolder.type === "movie" ? "movie" : "tv";
    const tmdbData = await getTmdbData(parsedNameFromFolder.parsed.title, tmdbType);
    if (tmdbData) {
      meta.poster = `https://image.tmdb.org/t/p/w500${tmdbData.poster_path}`;
      meta.background = `https://image.tmdb.org/t/p/original${tmdbData.backdrop_path}`;
      meta.description = tmdbData.overview;
      meta.genres = tmdbData.genres?.map((genre: { name: string }) => genre.name);
      meta.name = tmdbType === "tv" ? tmdbData.name : tmdbData.title;
    }
  }

  return withCors(JSON.stringify({ meta }));
}
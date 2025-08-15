// deno-lint-ignore-file no-explicit-any
import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { withCors } from "../utils/withCors.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles } from "../utils/getSeedboxFiles.ts";
import { isAVideoFile } from "../utils/misc.ts";
import { parseName } from "../utils/parseName.ts";
import { getTmdbData } from "../services/tmdb.ts";

// In-memory cache for TMDb data (expires after 1 hour)
const tmdbCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 60 * 60 * 1000; // 1 hour in milliseconds

interface FolderMeta {
  id: string;
  type: "movie" | "tv" | "other";
  name: string;
  poster: string;
  background?: string;
  description?: string;
  files: string[];
  releaseDate?: string;
  genres?: string[];
}

export async function catalogHandler(
  cfg: Config,
  search?: string,
  page: number = 1,
  pageSize: number = 50
): Promise<Response> {
  try {
    logger.info("📋 Processing catalog request", { search, page, pageSize });

    // Validate input parameters
    if (page < 1 || pageSize < 1) {
      logger.error("Invalid pagination parameters", { page, pageSize });
      return withCors(
        JSON.stringify({ error: "Invalid pagination parameters" }),
        400
      );
    }

    // Authentication setup
    const auth = cfg.username && cfg.password
      ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
      : undefined;

    // Fetch files from seedbox
    const files = await getSeedboxFiles(cfg.dashboardUrl, auth).catch((err) => {
      logger.error("Failed to fetch seedbox files", { error: err.message });
      throw new Error("Failed to fetch seedbox files");
    });

    // Group files by folder
    const groups = new Map<string, string[]>();
    for (const file of files) {
      const rel = file.url.replace(cfg.dashboardUrl.replace(/\/+$/, ""), "");
      const parts = rel.split("/").filter(Boolean);
      const folder = parts.length > 1 ? parts[0] : "_root";
      const name = parts[parts.length - 1];
      groups.set(folder, [...(groups.get(folder) || []), name]);
    }

    // Process folder metadata in parallel
    const folderMetas = new Map<string, FolderMeta>();
    const tmdbPromises: Promise<void>[] = [];
    const tmdbApiKey = Deno.env.get("TMDB_API_KEY");

    for (const [folder, files] of groups.entries()) {
      if (folder === "_root") continue;

      const mainFile = files.find(isAVideoFile);
      if (!mainFile) continue;

      const parsed = parseName(folder);
      const meta: FolderMeta = {
        id: `sb:${folder}`,
        type: "other",
        name: folder,
        poster: "https://placehold.co/100x100?text=Folder",
        files,
      };

      // Fetch TMDb data if available
      if (tmdbApiKey && parsed.parsed.title) {
        const cacheKey = `${parsed.type}:${parsed.parsed.title}`;
        const cached = tmdbCache.get(cacheKey);

        if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
          // Use cached data
          Object.assign(meta, {
            poster: `https://image.tmdb.org/t/p/w500${cached.data.poster_path}`,
            background: `https://image.tmdb.org/t/p/original${cached.data.backdrop_path}`,
            description: cached.data.overview,
            releaseDate: cached.data.release_date || cached.data.first_air_date,
            genres: cached.data.genres?.map((g: any) => g.name),
          });
        } else {
          // Queue TMDb fetch
          tmdbPromises.push(
            getTmdbData(parsed.parsed.title, parsed.type === "movie" ? "movie" : "tv")
              .then((tmdbData) => {
                if (tmdbData) {
                  tmdbCache.set(cacheKey, { data: tmdbData, timestamp: Date.now() });
                  Object.assign(meta, {
                    poster: `https://image.tmdb.org/t/p/w500${tmdbData.poster_path}`,
                    background: `https://image.tmdb.org/t/p/original${tmdbData.backdrop_path}`,
                    description: tmdbData.overview,
                    releaseDate: tmdbData.release_date || tmdbData.first_air_date,
                    genres: tmdbData.genres?.map((g: any) => g.name),
                  });
                }
              })
              .catch((err) => {
                logger.warn("Failed to fetch TMDb data", {
                  folder,
                  error: err.message,
                });
              })
          );
        }
      }

      folderMetas.set(folder, meta);
    }

    // Wait for all TMDb requests to complete
    await Promise.all(tmdbPromises);

    // Filter and paginate results
    let metas = Array.from(folderMetas.values());

    if (search) {
      const rawTerm = search;
      const q = decodeURIComponent(rawTerm)
        .toLowerCase()
        .trim()
        .replace(/\./g, " ")
        .replace(/[^a-z0-9\s]/g, ""); // Enhanced search sanitization

      logger.info("🔍 Applying search filter", {
        raw: rawTerm,
        normalized: q,
        total: metas.length,
      });

      const before = metas.length;
      metas = metas.filter((meta) => {
        // Search in name, description, and genres
        const searchFields = [
          meta.name.toLowerCase(),
          meta.description?.toLowerCase() || "",
          ...(meta.genres?.map((g) => g.toLowerCase()) || []),
        ];
        const filesInFolder = meta.files;
        return (
          searchFields.some((field) => field.includes(q)) ||
          filesInFolder.some((fn) => fn.toLowerCase().includes(q))
        );
      });

      logger.info("🔍 Filtered results", { before, after: metas.length });
    }

    // Sort by release date (newest first) if available
    metas.sort((a, b) => {
      const dateA = a.releaseDate ? new Date(a.releaseDate).getTime() : 0;
      const dateB = b.releaseDate ? new Date(b.releaseDate).getTime() : 0;
      return dateB - dateA || a.name.localeCompare(b.name);
    });

    // Pagination
    const total = metas.length;
    const start = (page - 1) * pageSize;
    const paginatedMetas = metas.slice(start, start + pageSize);

    // Clean up cache (remove expired entries)
    for (const [key, { timestamp }] of tmdbCache.entries()) {
      if (Date.now() - timestamp > CACHE_TTL) {
        tmdbCache.delete(key);
      }
    }

    return withCors(
      JSON.stringify({
        metas: paginatedMetas,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      })
    );
  } catch (err: unknown) {
    logger.error("Catalog handler failed", { error: err.message });
    return withCors(
      JSON.stringify({ error: "Internal server error" }),
      500
    );
  }
}
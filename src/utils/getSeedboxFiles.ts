import { load } from "cheerio";
import { logger } from "./logger.ts";
import { isAVideoFile } from "./misc.ts";

interface SeedboxFile {
  name: string;
  url: string;
  mtime: number;
}

interface CacheEntry {
  timestamp: number;
  files: SeedboxFile[];
  fileMap: Record<string, string>;
}

export const MAX_CRAWL_DEPTH = 3;
export const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
export const directoryCache = new Map<string, CacheEntry>();

export async function getSeedboxFiles(
  url: string,
  authHeader?: string,
  depth = 0,
  visited = new Set<string>(),
): Promise<SeedboxFile[]> {
  if (visited.has(url) || depth > MAX_CRAWL_DEPTH) return [];
  visited.add(url);

  // Check cache for root call
  if (depth === 0) {
    const cached = directoryCache.get(url);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      logger.debug("📥 Cache hit", { url });
      return cached.files;
    }
  }

  try {
    const res = await fetch(url, authHeader ? { headers: { Authorization: authHeader } } : {});
    if (!res.ok) throw new Error(`HTTP error: ${res.status}`);

    const $ = load(await res.text());
    const files: SeedboxFile[] = [];
    const subDirPromises: Promise<SeedboxFile[]>[] = [];

    $("tr").each((_, row) => {
      const cells = $(row).find("td");
      if (cells.length < 4) return;

      const link = $(row).find("a");
      const name = link.text().trim();
      const href = link.attr("href");

      if (!href || href === "/" || href === "../") return;

      const targetUrl = new URL(href, url).href;

      if (href.endsWith("/")) {
        subDirPromises.push(getSeedboxFiles(targetUrl, authHeader, depth + 1, visited));
      } else if (isAVideoFile(name)) {
        const mtime = Date.parse(cells.eq(1).text().trim()) || 0;
        files.push({ name, url: targetUrl, mtime });
      }
    });

    const results = await Promise.all(subDirPromises);
    files.push(...results.flat());

    // Cache and sort only at root level
    if (depth === 0) {
      files.sort((a, b) => b.mtime - a.mtime);
      directoryCache.set(url, {
        timestamp: Date.now(),
        files,
        fileMap: Object.fromEntries(files.map((f) => [f.name, f.url])),
      });
      logger.debug("📤 Cached", { url, count: files.length });
    }

    return files;
  } catch (err) {
    logger.error("Failed to fetch files", { url, depth, err });
    return [];
  }
}
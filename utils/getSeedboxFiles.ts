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
export const directoryCache = new Map<string, CacheEntry>();
export const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in ms

/**
 * Recursively crawls a web directory (like a seedbox listing) to find video files.
 * @param url The starting URL to crawl.
 * @param authHeader The Authorization header string, if required.
 * @param depth The current recursion depth.
 * @param visited A set of already visited URLs to prevent infinite loops.
 * @returns A promise that resolves to an array of found files.
 */
export async function getSeedboxFiles(
  url: string,
  authHeader?: string,
  depth = 0,
  visited: Set<string> = new Set(),
): Promise<SeedboxFile[]> {
  if (visited.has(url)) {
    return [];
  }
  visited.add(url);

  // Check cache only for the root call
  if (depth === 0) {
    const entry = directoryCache.get(url);
    if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
      logger.debug("📥 Cache hit for root", { url });
      return entry.files;
    }
  }

  if (depth > MAX_CRAWL_DEPTH) {
    return [];
  }

  const found: SeedboxFile[] = [];
  const recursivePromises: Promise<SeedboxFile[]>[] = [];

  try {
    const res = await fetch(
      url,
      authHeader ? { headers: { Authorization: authHeader } } : {},
    );

    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    const html = await res.text();
    const $ = load(html);

    $("tr").each((_i, row) => {
      const cells = $(row).find("td");
      if (cells.length < 4) return;

      const link = $(row).find("a");
      if (!link.length) return;

      const name = link.text().trim();
      const href = link.attr("href");

      if (!href || href === "/" || href === "../") return;

      const targetUrl = new URL(href, url).href;

      if (href.endsWith("/")) {
        recursivePromises.push(
          getSeedboxFiles(targetUrl, authHeader, depth + 1, visited),
        );
      } else if (isAVideoFile(name)) {
        const dateStr = cells.eq(1).text().trim();
        let mtime = Date.parse(dateStr);

        // Check if Date.parse() failed (it returns NaN).
        if (isNaN(mtime)) {
          // You can uncomment the log below to see exactly what date strings are failing.
          // logger.warn(`Could not parse date string: "${dateStr}"`, { url: targetUrl });
          mtime = 0; // Use a default/fallback value.
        }

        found.push({ name, url: targetUrl, mtime });
      }
    });

    const deeperResults = await Promise.all(recursivePromises);
    found.push(...deeperResults.flat());
  } catch (err) {
    logger.error("getSeedboxFiles error", { err, url, depth });
  }

  if (depth === 0) {
    found.sort((a, b) => b.mtime - a.mtime);

    const fileMap = Object.fromEntries(found.map((f) => [f.name, f.url]));
    directoryCache.set(url, {
      timestamp: Date.now(),
      files: found,
      fileMap,
    });

    logger.debug("📤 Cached listing for root", {
      url,
      count: found.length,
    });
  }

  return found;
}

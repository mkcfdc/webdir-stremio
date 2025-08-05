import { DOMParser } from "@b-fuze/deno-dom";

import { logger } from "./logger.ts";
import { isAVideoFile } from "./misc.ts";

interface FileEntry {
  name: string;
  url: string;
  mtime: number;
}

interface CacheEntry {
  timestamp: number;
  files: Array<{ name: string; url: string }>;
  fileMap: Record<string, string>;
}

export const MAX_CRAWL_DEPTH = 3;
export const directoryCache = new Map<string, CacheEntry>();
export const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in ms

export async function getSeedboxFiles(
  url: string,
  authHeader?: string,
  depth = 0,
  visited = new Set<string>(),
): Promise<FileEntry[]> {
  if (visited.has(url)) return [];
  visited.add(url);

  if (depth === 0) {
    const entry = directoryCache.get(url);
    if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
      logger.debug("📥 Cache hit for root", { url });

      return entry.files as FileEntry[];
    }
  }
  if (depth > MAX_CRAWL_DEPTH) return [];

  const found: FileEntry[] = [];
  try {
    const res = await fetch(
      url,
      authHeader ? { headers: { Authorization: authHeader } } : {}
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const doc  = new DOMParser().parseFromString(html, "text/html");
    if (!doc) throw new Error("DOMParser returned null");

    for (const row of doc.querySelectorAll("tr")) {
      const cells = row.querySelectorAll("td");
      if (cells.length < 4) continue;            
      const link = row.querySelector("a");
      if (!link) continue;

      const name = link.textContent!.trim();
      const href = link.getAttribute("href")!;
      if (href === "/" || href === "../") continue;

      const target = new URL(href, url).href;
      if (href.endsWith("/")) {
        // directory, recurse
        const deeper = await getSeedboxFiles(
          target, authHeader, depth + 1, visited
        );
        found.push(...deeper);
      } else if (isAVideoFile(name)) {
        
        const dateStr = cells[1].textContent!.trim();
        const mtime   = Date.parse(dateStr);
        found.push({ name, url: target, mtime });
      }
    }
  } catch (err) {
    logger.error("getSeedboxFiles error", { err, url, depth });
  }

  if (depth === 0) {
    
    found.sort((a, b) => b.mtime - a.mtime);

    const fileMap = Object.fromEntries(found.map(f => [f.name, f.url]));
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
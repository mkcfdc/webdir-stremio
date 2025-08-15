import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles, directoryCache, CACHE_TTL } from "../utils/getSeedboxFiles.ts";
import { withCors } from "../utils/withCors.ts";

// Define the structure of a stream response
interface Stream {
  title: string;
  url: string;
}

// Define the structure of the stream response
interface StreamResponse {
  streams: Stream[];
}

// Base URL for the proxy endpoint (e.g., your server's public URL)
const PROXY_BASE_URL = Deno.env.get("PROXY_BASE_URL") || "http://localhost:8080";

// Generate proxied URL for the proxy handler
function getProxiedUrl(encoded: string, filename: string): string {
  return `${PROXY_BASE_URL}/${encoded}/proxy/${encodeURIComponent(filename)}`;
}

// Stream handler: Returns metadata with a proxied URL
export async function streamHandler(cfg: Config, encoded: string, id: string): Promise<Response> {
  logger.info("▶️ Processing stream request", { id });

  // Generate Basic Auth header for seedbox if credentials are provided
  const auth = cfg.username && cfg.password
    ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
    : undefined;

  // Parse ID: format is sb:<folder>:<filename>
  const idParts = id.split(":");
  const filename = decodeURIComponent(idParts.slice(2).join(":"));

  // Check cache for file URL
  let internalUrl: string | undefined;
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);
  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    logger.debug("⚡️ Using cached file map");
    internalUrl = cacheEntry.fileMap[filename];
  }

  // Fallback to full crawl if cache miss or file not found
  if (!internalUrl) {
    logger.debug("🐌 Cache miss, fetching files...");
    const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
    const match = files.find((file) => file.name === filename);
    internalUrl = match?.url;
  }

  // Return 404 if file is not found
  if (!internalUrl) {
    logger.warn("File not found to stream", { filename });
    return withCors(JSON.stringify({ streams: [] } as StreamResponse), 404);
  }

  // Return stream response with proxied URL
  const response: StreamResponse = {
    streams: [{ title: filename, url: getProxiedUrl(encoded, filename) }],
  };
  return withCors(JSON.stringify(response));
}

export async function proxyHandler(cfg: Config, filename: string): Promise<Response> {
  logger.info("📡 Proxying file request", { filename });

  // Generate Basic Auth header for seedbox if credentials are provided
  const auth = cfg.username && cfg.password
    ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
    : undefined;

  // Decode the filename
  const decodedFilename = decodeURIComponent(filename);

  // Check cache for file URL
  let internalUrl: string | undefined;
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);
  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    logger.info("⚡️ Using cached file map for proxy");
    internalUrl = cacheEntry.fileMap[decodedFilename];
  } else {
    logger.info("🐌 Cache miss, fetching files for proxy...");
    const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
    const match = files.find((file) => file.name === decodedFilename);
    internalUrl = match?.url;
  }

  // Return 404 if file not found
  if (!internalUrl) {
    logger.warn("File not found to proxy", { filename: decodedFilename });
    return new Response("File not found", { status: 404 });
  }

  // Fetch the file from the internal URL
  try {
    const headers: Record<string, string> = {
      "Accept-Encoding": "identity", // Prevent compression issues
      "Connection": "keep-alive",
    };
    if (auth) {
      headers["Authorization"] = auth;
    }

    const response = await fetch(internalUrl, { headers, cache: "no-store", });
    if (!response.ok) {
      logger.error("Failed to fetch file from internal URL", {
        url: internalUrl,
        status: response.status,
      });
      return new Response("Failed to fetch file", { status: response.status });
    }

    // Stream the response with appropriate headers
    const contentType = response.headers.get("content-type") || "application/octet-stream";
    const streamHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(decodedFilename)}"`,
      "Access-Control-Allow-Origin": "*",
      "Transfer-Encoding": "chunked",
    };

    return new Response(response.body, {
      status: 200,
      headers: streamHeaders,
    });
  } catch (error) {
    logger.error("Error proxying file", { filename: decodedFilename, error: String(error) });
    return new Response("Internal server error", { status: 500 });
  }
}
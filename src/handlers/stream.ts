import { logger } from "../utils/logger.ts";
import type { Config } from "../utils/parseUserConfig.ts";
import { toBase64 } from "../utils/misc.ts";
import { getSeedboxFiles, directoryCache, CACHE_TTL } from "../utils/getSeedboxFiles.ts";
import { withCors } from "../utils/withCors.ts";

interface Stream {
  title: string;
  url: string;
}

interface StreamResponse {
  streams: Stream[];
}

const PROXY_BASE_URL = Deno.env.get("PROXY_BASE_URL") || "http://localhost:8080";

function getProxiedUrl(encoded: string, filename: string): string {
  return `${PROXY_BASE_URL}/${encoded}/proxy/${encodeURIComponent(filename)}`;
}

export async function streamHandler(cfg: Config, encoded: string, id: string): Promise<Response> {
  logger.info("▶️ Processing stream request", { id });

  const auth = cfg.username && cfg.password
    ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
    : undefined;

  const idParts = id.split(":");
  if (idParts.length < 3) {
    logger.warn("Invalid stream ID format", { id });
    return withCors(JSON.stringify({ streams: [] } as StreamResponse), 400);
  }
  const filename = decodeURIComponent(idParts.slice(2).join(":"));

  let internalUrl: string | undefined;
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);
  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    logger.debug("⚡️ Using cached file map");
    internalUrl = cacheEntry.fileMap[filename];
  }

  if (!internalUrl) {
    logger.debug("🐌 Cache miss, fetching files...");
    try {
      const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
      const match = files.find((file) => file.name === filename);
      internalUrl = match?.url;
    } catch (error) {
      const errorDetails = error instanceof Error ? { message: error.message, stack: error.stack } : { error: String(error) };
      logger.error("Failed to fetch files during stream request", { ...errorDetails });
      // Return a 502 Bad Gateway as we failed to talk to the upstream server
      return withCors(JSON.stringify({ error: "Upstream server error" }), 502);
    }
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

export async function proxyHandler(req: Request, cfg: Config, filename: string): Promise<Response> {

  if (!filename || filename === "undefined") {
    logger.error("Proxy handler called with invalid filename.", {
      receivedFilename: filename,
      url: req.url,
    });
    return new Response("Bad Request: Filename is missing.", { status: 400 });
  }

  logger.info("📡 Proxying file request", { filename });

  const auth = cfg.username && cfg.password
    ? `Basic ${toBase64(`${cfg.username}:${cfg.password}`)}`
    : undefined;

  const decodedFilename = decodeURIComponent(filename);

  // Get the internal URL from cache or by fetching
  let internalUrl: string | undefined;
  const cacheEntry = directoryCache.get(cfg.dashboardUrl);
  if (cacheEntry && Date.now() - cacheEntry.timestamp < CACHE_TTL) {
    internalUrl = cacheEntry.fileMap[decodedFilename];
  } else {
    logger.info("🐌 Cache miss, fetching files for proxy...");
    try {
      const files = await getSeedboxFiles(cfg.dashboardUrl, auth);
      const match = files.find((file) => file.name === decodedFilename);
      internalUrl = match?.url;
    } catch (error) {
       const errorDetails = error instanceof Error ? { message: error.message, stack: error.stack } : { error: String(error) };
       logger.error("Failed to fetch files during proxy request", { ...errorDetails });
       return new Response("Bad Gateway: Could not contact upstream server.", { status: 502 });
    }
  }

  if (!internalUrl) {
    logger.warn("File not found to proxy", { filename: decodedFilename });
    return new Response("File not found", { status: 404 });
  }

  // Prepare headers to send to the upstream server
  const upstreamHeaders = new Headers();
  if (auth) {
    upstreamHeaders.set("Authorization", auth);
  }

  // Forward the Range header from the client
  const range = req.headers.get("range");
  if (range) {
    upstreamHeaders.set("range", range);
    logger.info(`Forwarding range request: ${range}`);
  }

  try {
    const upstreamResponse = await fetch(internalUrl, {
      headers: upstreamHeaders,
    });

    if (!upstreamResponse.ok) {
      logger.error("Failed to fetch file from internal URL", {
        url: internalUrl,
        status: upstreamResponse.status,
      });
      // Return the upstream error response directly
      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
      });
    }

    const clientHeaders = new Headers({
      "Access-Control-Allow-Origin": "*",
      "Accept-Ranges": "bytes",
      "Content-Type": upstreamResponse.headers.get("Content-Type") || "application/octet-stream",
    });

    const contentLength = upstreamResponse.headers.get("Content-Length");
    if (contentLength) {
      clientHeaders.set("Content-Length", contentLength);
    }

    const contentRange = upstreamResponse.headers.get("Content-Range");
    if (contentRange) {
      clientHeaders.set("Content-Range", contentRange);
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: clientHeaders,
    });

  } catch (error) {
    const errorDetails = error instanceof Error
      ? { message: error.message, stack: error.stack }
      : { error: String(error) };

    logger.error("Error proxying file", { filename: decodedFilename, ...errorDetails });
    return new Response("Internal Server Error", { status: 500 });
  }
}
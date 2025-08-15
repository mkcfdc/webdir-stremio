import {
  catalogHandler,
  configureFormHtml,
  manifestHandler,
  metaHandler,
  streamHandler,
  proxyHandler,
} from "./index.ts";

import {
  type Config,
  logger,
  parseUserConfig,
  toBase64,
  withCors,
} from "../utils/index.ts";

// Main request handler for routing incoming requests
export const handler = async (req: Request): Promise<Response> => {
  logger.info("🌐 Incoming request", { method: req.method, url: req.url });

  const url = new URL(req.url);
  const path = url.pathname;
  const parts = path.split("/").filter(Boolean);

  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return withCors("", 204);
  }

  // Handle configuration form
  if (path === "/configure") {
    if (req.method === "GET") {
      return configureFormHtml();
    }
    if (req.method === "POST") {
      const form = await req.formData();
      const cfg: Partial<Config> = {
        dashboardUrl: form.get("dashboardUrl")?.toString() || "",
        username: form.get("username")?.toString() || "",
        password: form.get("password")?.toString() || "",
      };
      if (!cfg.dashboardUrl) {
        return configureFormHtml(
          "<p style='color:red;'>Dashboard URL is required.</p>",
          cfg,
        );
      }
      const encoded = toBase64(JSON.stringify(cfg as Config));
      const manifestUrl = `${url.origin}/${encoded}/manifest.json`;
      return configureFormHtml(
        `<p>✅ Your manifest URL is:<br><code>${manifestUrl}</code></p>`,
        cfg,
      );
    }
  }

  // Handle manifest: /{cfg}/manifest.json
  if (parts.length === 2 && parts[1] === "manifest.json") {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) {
      return new Response("Invalid config", { status: 400 });
    }
    return manifestHandler();
  }

  // Handle catalog: /{cfg}/catalog/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "catalog" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) {
      return new Response("Invalid config", { status: 400 });
    }
    return await catalogHandler(cfg);
  }

  // Handle catalog search: /{cfg}/catalog/other/search={query}.json
  if (
    parts.length === 5 &&
    parts[1] === "catalog" &&
    parts[2] === "other" &&
    parts[4].startsWith("search=") &&
    parts[4].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) {
      return new Response("Invalid config", { status: 400 });
    }
    const query = parts[4].slice("search=".length, -5);
    return await catalogHandler(cfg, query);
  }

  // Handle meta: /{cfg}/meta/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "meta" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) {
      return new Response("Invalid config", { status: 400 });
    }
    const id = decodeURIComponent(parts[3].slice(0, -5));
    return await metaHandler(cfg, id);
  }

  // Handle stream: /{cfg}/stream/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "stream" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    const encoded = parts[0];
    if (!cfg) {
      return new Response("Invalid config", { status: 400 });
    }
    const id = decodeURIComponent(parts[3].slice(0, -5));
    return await streamHandler(cfg, encoded, id);
  }

  // Handle proxy: /{cfg}/proxy/{filename}
  if (parts.length === 3 && parts[1] === "proxy") {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) {
      logger.error("Invalid config for proxy route", { config: parts[0] });
      return new Response("Invalid config", { status: 400 });
    }
    const filename = decodeURIComponent(parts[2]);
    return await proxyHandler(cfg, filename);
  }

  // Return 404 for unknown routes
  return new Response("Not found", { status: 404 });
};
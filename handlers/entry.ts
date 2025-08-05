import {
  catalogHandler,
  configureFormHtml,
  manifestHandler,
  metaHandler,
  streamHandler,
} from "./index.ts";
import {
  type Config,
  logger,
  parseUserConfig,
  toBase64,
  withCors,
} from "../utils/index.ts";

export const handler = async (req: Request) => {
  logger.info("🌐 Incoming request", { method: req.method, url: req.url });

  const url = new URL(req.url);
  const path = url.pathname;
  const parts = path.split("/").filter(Boolean);

  if (req.method === "OPTIONS") {
    return withCors("", 204);
  }

  if (path === "/configure") {
    if (req.method === "GET") return configureFormHtml();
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

  // /{cfg}/manifest.json
  if (parts.length === 2 && parts[1] === "manifest.json") {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) return new Response("Invalid config", { status: 400 });
    return manifestHandler();
  }

  // /{cfg}/catalog/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "catalog" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) return new Response("Invalid config", { status: 400 });
    return await catalogHandler(cfg);
  }
  if (
    parts.length === 5 &&
    parts[1] === "catalog" &&
    parts[2] === "other" &&
    parts[4].startsWith("search=") &&
    parts[4].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) return new Response("Invalid config", { status: 400 });

    const raw = parts[4].slice("search=".length, -5);

    return await catalogHandler(cfg, raw);
  }

  // /{cfg}/meta/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "meta" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) return new Response("Invalid config", { status: 400 });
    const id = decodeURIComponent(parts[3].slice(0, -5));
    return await metaHandler(cfg, id);
  }

  // /{cfg}/stream/other/{id}.json
  if (
    parts.length === 4 &&
    parts[1] === "stream" &&
    parts[2] === "other" &&
    parts[3].endsWith(".json")
  ) {
    const cfg = parseUserConfig(parts[0]);
    if (!cfg) return new Response("Invalid config", { status: 400 });
    const id = decodeURIComponent(parts[3].slice(0, -5));
    return await streamHandler(cfg, id);
  }

  return new Response("Not found", { status: 404 });
};

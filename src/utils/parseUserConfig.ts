import { logger, fromBase64 } from "./index.ts";
import type { Config } from "../types/types.ts";

export function parseUserConfig(encoded: string): Config | null {
  try {
    const json = fromBase64(encoded);
    const obj = JSON.parse(json);
    if (typeof obj.dashboardUrl === "string" && obj.dashboardUrl.trim()) {
      return {
        dashboardUrl: obj.dashboardUrl,
        username: obj.username || "",
        password: obj.password || "",
      };
    }
  } catch (err) {
    logger.error("parseUserConfig failed", { err, encoded });
  }
  return null;
}
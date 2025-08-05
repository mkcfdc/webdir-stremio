import { logger } from "./logger.ts";
import { fromBase64 } from "./misc.ts";


export interface Config {
  dashboardUrl: string;
  username: string;
  password: string;
}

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
import { logger, withCors } from "../utils/index.ts";

export function manifestHandler(): Response {
  logger.info("🚀 Serving manifest");

  const manifest = {
    id: "stremio.web.directory",
    version: "1.0.0",
    name: "Web Directory",
    description: "Stream folders of videos from a web directory",
    logo: "https://placehold.co/100x100/3673F1/FFFFFF?text=Web Directory",
    resources: [
      "catalog",
      { name: "meta", types: ["other"], idPrefixes: ["sb:"] },
      "stream",
    ],
    types: ["other"],
    catalogs: [
      {
        type: "other",
        id: "seedbox_catalog",
        name: "Folders",
        extra: [
          { "name": "search", "isRequired": false },
        ],
      },
    ],
    idPrefixes: ["sb:"],
  };

  return withCors(JSON.stringify(manifest));
}

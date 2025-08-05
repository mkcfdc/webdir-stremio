import * as log from "@std/log";

const LOG_LEVEL = Deno.env.get("LOG_LEVEL") || "INFO";
const ENV = Deno.env.get("ENV") || "development";

const consoleHandler = new log.ConsoleHandler(LOG_LEVEL as log.LevelName, {
  formatter: log.formatters.jsonFormatter,
  useColors: ENV === "development",
});

log.setup({
  handlers: {
    console: consoleHandler,
  },
  loggers: {
    default: {
      level: LOG_LEVEL as log.LevelName,
      handlers: ["console"],
    },
  },
});

export const logger = log.getLogger();
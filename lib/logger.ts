type Level = "info" | "warn" | "error";

const silent = () => process.env.NODE_ENV === "test" || process.env.LOG_SILENT === "1";

function write(level: Level, message: string, meta?: Record<string, unknown>) {
  if (silent()) return;
  const line = JSON.stringify({ level, message, ...meta, at: new Date().toISOString() });
  if (level === "error") console.error(line);
  else console.log(line);
}

export const logger = {
  info: (message: string, meta?: Record<string, unknown>) => write("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => write("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => write("error", message, meta),
};

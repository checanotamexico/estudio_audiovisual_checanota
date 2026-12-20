import { randomUUID } from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

export type StructuredLogger = {
  requestId: string;
  info: (step: string, meta?: Record<string, unknown>) => void;
  warn: (step: string, meta?: Record<string, unknown>) => void;
  error: (step: string, meta?: Record<string, unknown>) => void;
};

export function createRequestLogger(requestId: string = randomUUID()): StructuredLogger {
  const emit = (level: LogLevel, step: string, meta: Record<string, unknown> = {}) => {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      requestId,
      step,
      ...meta,
    };
    console.log(JSON.stringify(entry));
  };

  return {
    requestId,
    info: (step, meta) => emit("info", step, meta),
    warn: (step, meta) => emit("warn", step, meta),
    error: (step, meta) => emit("error", step, meta),
  };
}

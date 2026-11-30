
import pino from "pino";

export const logger = pino({
  level:
    process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "production" ? "info" : "debug"),

  timestamp: pino.stdTimeFunctions.isoTime,

  base: {
    service: "cuk-store",
    environment: process.env.NODE_ENV || "development",
  },

  redact: {
    paths: [
      "password",
      "newPassword",
      "confirmPassword",
      "token",
      "resetToken",
      "accessToken",
      "refreshToken",
      "secret",
      "authorization",
      "cookie",
      "headers.cookie",
      "headers.authorization",
      "smtp_pass",
      "clientSecret",
      "*.password",
      "*.token",
    ],
    censor: "[REDACTED]",
  },

  serializers: {
    err: pino.stdSerializers.err,
  },
});

import type { ErrorRequestHandler } from "express";
import { isProduction } from "../config/env.js";
import { HttpError } from "../utils/HttpError.js";

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  const status = err instanceof HttpError ? err.status : 500;
  const message = status === 500 && isProduction ? "Internal Server Error" : err.message;

  if (status === 500) console.error(err);

  if (res.headersSent) return next(err);

  res.status(status).json({ error: { message } });
};

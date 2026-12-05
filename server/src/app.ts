import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env, isProduction } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { apiRouter } from "./routes/index.js";
import { generatedImagesDir } from "./services/tools.service.js";

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

export function createApp() {
  // Gumagawa ng bagong Express app instance, ito yung main "server object" natin
  const app = express();

  // Nagse-set ng security HTTP headers para protected against common attacks (XSS, clickjacking, etc.)
  app.use(helmet());
  // Pinapayagan lang yung frontend origin (e.g. localhost:5173) na mag-request sa API natin
  app.use(cors({ origin: env.corsOrigin }));
  // Pina-parse yung JSON body ng request para magamit as req.body
  app.use(express.json());
  // Nilo-log bawat request sa console; "dev" ay short at colored, "combined" ay detailed para sa production
  app.use(morgan(isProduction ? "combined" : "dev"));

  app.use("/api/images", express.static(generatedImagesDir));
  // Lahat ng routes natin ay naka-prefix sa /api (e.g. /api/health)
  app.use("/api", apiRouter);

  // sa production, ito na rin ang page. yung GET / kanina ay 404 kasi api lang ang naka-serve
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.join(clientDist, "index.html"), (err) => {
        if (err) next(err);
      });
    });
  }

  // Kapag walang tumamang route sa taas, dito babagsak at magre-return ng 404
  app.use(notFound);
  // Huling middleware, sinasalo lahat ng errors at nire-return as JSON na may tamang status code
  app.use(errorHandler);

  // Ibinabalik yung configured app para i-start sa index.ts (or gamitin sa tests)
  return app;
}

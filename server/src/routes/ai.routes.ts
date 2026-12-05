import { Router } from "express";
import { chat } from "../controller/ai.controller.js";

export const aiRouter = Router();

aiRouter.post("/chat", chat);

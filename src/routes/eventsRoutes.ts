import { Router } from "express";
import { createEvent, getReplay } from "../controllers/eventsController";
import { asyncHandler } from "./asyncHandler";

export const eventsRouter = Router();

eventsRouter.post("/", asyncHandler(createEvent));
eventsRouter.get("/replay", asyncHandler(getReplay));

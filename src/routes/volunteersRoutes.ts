import { Router } from "express";
import { listVolunteers } from "../controllers/volunteersController";
import { asyncHandler } from "./asyncHandler";

export const volunteersRouter = Router();

volunteersRouter.get("/", asyncHandler(listVolunteers));

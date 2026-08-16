import { Router } from "express";
import { listDonations } from "../controllers/donationsController";
import { asyncHandler } from "./asyncHandler";

export const donationsRouter = Router();

donationsRouter.get("/", asyncHandler(listDonations));

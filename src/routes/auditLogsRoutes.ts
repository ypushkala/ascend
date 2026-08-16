import { Router } from "express";
import { listAuditLogs } from "../controllers/auditLogsController";
import { asyncHandler } from "./asyncHandler";

export const auditLogsRouter = Router();

auditLogsRouter.get("/", asyncHandler(listAuditLogs));

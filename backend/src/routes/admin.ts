import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { ethers } from "ethers";
import { config } from "../config";
import { requireAdmin } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { logAudit } from "../lib/audit";

const prisma = new PrismaClient();
const router = Router();

// ── Validation schemas ──────────────────────────────────────────────

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const seedAdminSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const createElectionSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).default(""),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  candidates: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        imageUrl: z.string().url().optional(),
      })
    )
    .min(2),
});

const updateElectionSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
});

const eligibleVotersSchema = z.object({
  addresses: z.array(z.string()).min(1),
  isEligible: z.boolean(),
});

const publishSchema = z.object({
  chainElectionId: z.string().min(1),
});

// ── POST /api/admin/login ───────────────────────────────────────────

router.post("/login", validate(loginSchema), async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const user = await prisma.adminUser.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const token = jwt.sign(
    { userId: user.id, email: user.email },
    config.jwtSecret,
    { expiresIn: "8h" }
  );

  await logAudit(email, "LOGIN");
  res.json({ token, email: user.email });
});

// ── POST /api/admin/seed — dev only ─────────────────────────────────

router.post("/seed", validate(seedAdminSchema), async (req: Request, res: Response) => {
  if (!config.enableDevSeed) {
    res.status(403).json({ error: "Seed endpoint disabled" });
    return;
  }

  const { email, password } = req.body;
  const existing = await prisma.adminUser.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: "Admin already exists" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.adminUser.create({ data: { email, passwordHash } });

  res.status(201).json({ message: "Admin user created" });
});

// ── Protected routes below ──────────────────────────────────────────

// POST /api/admin/elections — create new election (DRAFT)
router.post(
  "/elections",
  requireAdmin,
  validate(createElectionSchema),
  async (req: Request, res: Response) => {
    const { title, description, startTime, endTime, candidates } = req.body;

    if (new Date(endTime) <= new Date(startTime)) {
      res.status(400).json({ error: "End time must be after start time" });
      return;
    }

    const election = await prisma.election.create({
      data: {
        title,
        description,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        status: "DRAFT",
        candidates: {
          create: candidates.map(
            (c: { name: string; imageUrl?: string }, i: number) => ({
              candidateIndex: i,
              name: c.name,
              imageUrl: c.imageUrl,
            })
          ),
        },
      },
      include: { candidates: true },
    });

    await logAudit(req.admin!.email, "CREATE_ELECTION", {
      electionId: election.id,
    });

    res.status(201).json({
      ...election,
      chainElectionId: election.chainElectionId?.toString() ?? null,
    });
  }
);

// GET /api/admin/elections — list ALL elections (including drafts)
router.get("/elections", requireAdmin, async (_req: Request, res: Response) => {
  const elections = await prisma.election.findMany({
    include: {
      candidates: { orderBy: { candidateIndex: "asc" } },
      _count: { select: { eligibleVoters: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const serialized = elections.map((e) => ({
    ...e,
    chainElectionId: e.chainElectionId?.toString() ?? null,
  }));

  res.json(serialized);
});

// PUT /api/admin/elections/:id — update election metadata
router.put(
  "/elections/:id",
  requireAdmin,
  validate(updateElectionSchema),
  async (req: Request, res: Response) => {
    const election = await prisma.election.findUnique({
      where: { id: req.params.id },
    });

    if (!election) {
      res.status(404).json({ error: "Election not found" });
      return;
    }

    if (election.status !== "DRAFT") {
      res
        .status(400)
        .json({ error: "Can only update DRAFT elections" });
      return;
    }

    const data: Record<string, unknown> = {};
    if (req.body.title) data.title = req.body.title;
    if (req.body.description !== undefined)
      data.description = req.body.description;
    if (req.body.startTime) data.startTime = new Date(req.body.startTime);
    if (req.body.endTime) data.endTime = new Date(req.body.endTime);

    const updated = await prisma.election.update({
      where: { id: req.params.id },
      data,
    });

    await logAudit(req.admin!.email, "UPDATE_ELECTION", {
      electionId: updated.id,
    });

    res.json({
      ...updated,
      chainElectionId: updated.chainElectionId?.toString() ?? null,
    });
  }
);

// POST /api/admin/elections/:id/eligible — bulk add/update eligibility
router.post(
  "/elections/:id/eligible",
  requireAdmin,
  validate(eligibleVotersSchema),
  async (req: Request, res: Response) => {
    const { addresses, isEligible } = req.body;
    const electionId = req.params.id;

    const election = await prisma.election.findUnique({
      where: { id: electionId },
    });
    if (!election) {
      res.status(404).json({ error: "Election not found" });
      return;
    }

    // Validate and normalize addresses
    const normalized: string[] = [];
    for (const addr of addresses) {
      try {
        normalized.push(ethers.getAddress(addr).toLowerCase());
      } catch {
        res
          .status(400)
          .json({ error: `Invalid Ethereum address: ${addr}` });
        return;
      }
    }

    // Upsert each voter
    await Promise.all(
      normalized.map((address) =>
        prisma.eligibleVoter.upsert({
          where: { electionId_address: { electionId, address } },
          update: { isEligible },
          create: { electionId, address, isEligible },
        })
      )
    );

    await logAudit(req.admin!.email, "SET_ELIGIBLE_VOTERS", {
      electionId,
      count: normalized.length,
      isEligible,
    });

    res.json({ updated: normalized.length });
  }
);

// POST /api/admin/elections/:id/publish — mark as PUBLISHED with chainElectionId
router.post(
  "/elections/:id/publish",
  requireAdmin,
  validate(publishSchema),
  async (req: Request, res: Response) => {
    const election = await prisma.election.findUnique({
      where: { id: req.params.id },
    });

    if (!election) {
      res.status(404).json({ error: "Election not found" });
      return;
    }

    if (election.status !== "DRAFT") {
      res
        .status(400)
        .json({ error: "Election is already published" });
      return;
    }

    const updated = await prisma.election.update({
      where: { id: req.params.id },
      data: {
        chainElectionId: BigInt(req.body.chainElectionId),
        status: "PUBLISHED",
      },
    });

    await logAudit(req.admin!.email, "PUBLISH_ELECTION", {
      electionId: updated.id,
      chainElectionId: req.body.chainElectionId,
    });

    res.json({
      ...updated,
      chainElectionId: updated.chainElectionId?.toString() ?? null,
    });
  }
);

// GET /api/admin/elections/:id/export-eligible — export eligible list for on-chain
router.get(
  "/elections/:id/export-eligible",
  requireAdmin,
  async (req: Request, res: Response) => {
    const voters = await prisma.eligibleVoter.findMany({
      where: { electionId: req.params.id, isEligible: true },
      select: { address: true },
    });

    // Return checksummed addresses for contract interaction
    const checksummed = voters.map((v) => ethers.getAddress(v.address));
    res.json({ addresses: checksummed, count: checksummed.length });
  }
);

export default router;

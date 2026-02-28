import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { ethers } from "ethers";

const prisma = new PrismaClient();
const router = Router();

// GET /api/elections — list all non-draft elections
router.get("/elections", async (_req: Request, res: Response) => {
  try {
    const elections = await prisma.election.findMany({
      where: { status: { not: "DRAFT" } },
      include: { candidates: { orderBy: { candidateIndex: "asc" } } },
      orderBy: { createdAt: "desc" },
    });

    // Serialize BigInt as string
    const serialized = elections.map((e) => ({
      ...e,
      chainElectionId: e.chainElectionId?.toString() ?? null,
    }));

    res.json(serialized);
  } catch (err) {
    console.error("Error listing elections:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/elections/:id — election detail
router.get("/elections/:id", async (req: Request, res: Response) => {
  try {
    const election = await prisma.election.findUnique({
      where: { id: req.params.id },
      include: { candidates: { orderBy: { candidateIndex: "asc" } } },
    });

    if (!election) {
      res.status(404).json({ error: "Election not found" });
      return;
    }

    res.json({
      ...election,
      chainElectionId: election.chainElectionId?.toString() ?? null,
    });
  } catch (err) {
    console.error("Error fetching election:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/elections/:id/eligibility/:address — check voter eligibility
router.get(
  "/elections/:id/eligibility/:address",
  async (req: Request, res: Response) => {
    try {
      // Validate and normalize Ethereum address
      let normalizedAddress: string;
      try {
        normalizedAddress = ethers.getAddress(req.params.address).toLowerCase();
      } catch {
        res.status(400).json({ error: "Invalid Ethereum address" });
        return;
      }

      const record = await prisma.eligibleVoter.findUnique({
        where: {
          electionId_address: {
            electionId: req.params.id,
            address: normalizedAddress,
          },
        },
      });

      res.json({ eligible: record?.isEligible ?? false });
    } catch (err) {
      console.error("Error checking eligibility:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

export default router;

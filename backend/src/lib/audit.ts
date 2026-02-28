import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function logAudit(
  actorEmail: string,
  action: string,
  metadata: Record<string, unknown> = {}
) {
  await prisma.auditLog.create({
    data: {
      actorEmail,
      action,
      metadata: metadata as unknown as import("@prisma/client").Prisma.InputJsonValue,
    },
  });
}

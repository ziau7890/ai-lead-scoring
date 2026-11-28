import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { getServerEnv } from "@/lib/env";

function createPrismaClient() {
  const { DATABASE_URL, NODE_ENV } = getServerEnv();
  if (!DATABASE_URL) {
    throw new Error("Invalid server environment: DATABASE_URL is required for persistence");
  }
  const adapter = new PrismaPg({ connectionString: DATABASE_URL, max: 10 });
  return new PrismaClient({
    adapter,
    log: NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// Reuse one client across hot reloads in development so we don't exhaust connections.
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createPrismaClient> };

export function getDb() {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

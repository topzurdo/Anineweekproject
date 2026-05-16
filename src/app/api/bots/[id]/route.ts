import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { removeBot, removeBotContainerByName, stopBot } from "@/lib/sandbox/orchestrator";

async function findUserBot(userId: string, botId: string) {
  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, userId))
    .limit(1);
  const org = orgs[0];
  if (!org) return null;
  const bots = await db
    .select()
    .from(schema.bot)
    .where(and(eq(schema.bot.id, botId), eq(schema.bot.organizationId, org.id)))
    .limit(1);
  return bots[0] ?? null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id } = await params;
  const bot = await findUserBot(session.user.id, id);
  if (!bot) return NextResponse.json({ error: "Не найден" }, { status: 404 });
  const { encryptedToken: _enc, ...botPublic } = bot;
  void _enc;
  return NextResponse.json({ ...botPublic, hasToken: Boolean(bot.encryptedToken) });
}

async function latestDeployment(botId: string) {
  const rows = await db
    .select()
    .from(schema.deployment)
    .where(eq(schema.deployment.botId, botId))
    .orderBy(desc(schema.deployment.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

async function cleanupBotContainers(botId: string): Promise<void> {
  try {
    await removeBotContainerByName(botId);
  } catch (e) {
    console.warn("[bot delete] removeBotContainerByName:", e);
  }
  try {
    const dep = await latestDeployment(botId);
    if (dep?.containerId) {
      await stopBot(dep.containerId);
      await removeBot(dep.containerId);
    }
  } catch (e) {
    console.warn("[bot delete] deployment container:", e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  const { id } = await params;
  const bot = await findUserBot(session.user.id, id);
  if (!bot) return NextResponse.json({ error: "Не найден" }, { status: 404 });
  await cleanupBotContainers(id);
  await db.delete(schema.bot).where(eq(schema.bot.id, id));
  return NextResponse.json({ deleted: true });
}

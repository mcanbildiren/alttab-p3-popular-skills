import { NextResponse } from "next/server";
import { z } from "zod";
import { createHold, HoldError } from "@/modules/booking/holds";

const holdSchema = z.object({
  sessionId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
});

export async function POST(req: Request) {
  const parsed = holdSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Doğrulama hatası", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const hold = await createHold(parsed.data.sessionId, parsed.data.quantity);
    return NextResponse.json(hold, { status: 201 });
  } catch (e) {
    if (e instanceof HoldError) {
      const status = e.reason === "SESSION_NOT_FOUND" ? 404 : 409;
      return NextResponse.json({ error: e.message }, { status });
    }
    throw e;
  }
}

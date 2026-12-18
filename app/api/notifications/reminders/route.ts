import { NextResponse } from "next/server";
import { sendDueReminders } from "@/modules/notification/reminders";

export async function POST() {
  const sent = await sendDueReminders();
  return NextResponse.json({ sent });
}

import { NextResponse } from "next/server";
import { createCart } from "@/modules/booking/cart";

export async function POST() {
  const cart = await createCart();
  return NextResponse.json(cart, { status: 201 });
}

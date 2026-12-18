import { prisma } from "@/lib/db";

export async function createCart() {
  return prisma.cart.create({ data: {} });
}

export async function getCart(cartId: string) {
  return prisma.cart.findUnique({
    where: { id: cartId },
    include: { items: { include: { session: { include: { event: true } } } } },
  });
}

export async function addItem(cartId: string, sessionId: string, quantity: number) {
  const existing = await prisma.cartItem.findFirst({ where: { cartId, sessionId } });
  if (existing) {
    return prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + quantity },
    });
  }
  return prisma.cartItem.create({ data: { cartId, sessionId, quantity } });
}

export async function removeItem(cartId: string, itemId: string) {
  await prisma.cartItem.deleteMany({ where: { id: itemId, cartId } });
}

import { expect, test } from "@playwright/test";

test("ana sayfa yayındaki etkinlikleri listeler, taslakları göstermez", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Etkinlikler" })).toBeVisible();
  await expect(page.getByTestId("event-card")).toHaveCount(3);
  await expect(page.getByText("Taslak Festival")).toHaveCount(0);

  await page.getByRole("link", { name: "Tiyatro" }).click();
  await expect(page.getByTestId("event-card")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Küçük Prens" })).toBeVisible();
});

test("bilet satın alma akışı onay sayfasında biter", async ({ page }) => {
  await page.goto("/events/pazartesi-sendromu");
  await page.getByLabel("Adet").fill("2");
  // 2 × 500 TL, hizmet bedeli 40 TL, KDV 208 TL
  await expect(page.getByTestId("quote-total")).toHaveText("1.248,00 ₺");

  await page.getByLabel("Ad soyad").fill("E2E Kullanıcı");
  await page.getByLabel("E-posta").fill("e2e@example.com");
  await page.getByLabel("Kart numarası").fill("4242424242424242");
  await page.getByRole("button", { name: "Satın al" }).click();

  await expect(page.getByRole("heading", { name: "Rezervasyonunuz onaylandı" })).toBeVisible();
  await expect(page.getByTestId("reservation-code")).toHaveText(/^[A-Z2-9]{8}$/);
  await expect(page.getByTestId("reservation-total")).toHaveText("1.248,00 ₺");
});

test("promosyon kodu fiyatı düşürür, reddedilen kart hata gösterir", async ({ page }) => {
  await page.goto("/events/pazartesi-sendromu");
  await page.getByLabel("Promosyon kodu").fill("HOSGELDIN10");
  // 500 TL - %10 = 450, hizmet 18, KDV 93,60
  await expect(page.getByTestId("quote-total")).toHaveText("561,60 ₺");

  await page.getByLabel("Ad soyad").fill("Red Kart");
  await page.getByLabel("E-posta").fill("red@example.com");
  await page.getByLabel("Kart numarası").fill("4000000000000002");
  await page.getByRole("button", { name: "Satın al" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ödeme" })).toHaveText("Ödeme reddedildi");
});

test("yönetici yeni etkinlik oluşturur", async ({ page }) => {
  await page.goto("/admin/events/new");
  await page.getByLabel("Başlık").fill("E2E Konseri");
  await page.getByLabel("Açıklama").fill("Playwright ile oluşturuldu");
  await page.getByLabel("Seans tarihi").fill("2030-05-01T20:00");
  await page.getByLabel("Kontenjan").fill("100");
  await page.getByLabel("Fiyat (TL)").fill("250");
  await page.getByRole("button", { name: "Kaydet" }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId("admin-event-row").filter({ hasText: "E2E Konseri" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: "E2E Konseri" })).toBeVisible();
});

test("rapor ekranı satışları gösterir", async ({ page }) => {
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Raporlar" })).toBeVisible();
  // Önceki testteki satış (2 bilet) raporda görünür
  await expect(page.getByTestId("total-tickets")).toHaveText("2");
  await expect(page.getByTestId("sales-row")).toHaveCount(1);
});

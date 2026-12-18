# Sahne Bilet

Etkinlik ve bilet satış platformu. Eğitim projesidir: uygulama çalışır ve tüm testler yeşildir; amaç bu kod tabanını AI kodlama ajanlarıyla güvenle refactor etmektir.

Harici servis yoktur. Ödeme ve e-posta sahte (fake) adapter'larla çalışır.

## Teknoloji

- Next.js 16 (App Router), React 19, TypeScript (`strict`)
- Prisma 6 + SQLite
- Zod
- Vitest (unit + route handler testleri), Playwright (e2e)

## Kurulum

Node.js 20.9 veya üzeri gerekir.

```bash
npm install
cp .env.example .env
npm run setup      # prisma generate + şema + örnek veri
npm run dev        # http://localhost:3000
```

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: unit + API route testleri (ayrı `prisma/test.db` kullanır) |
| `npm run test:e2e` | Playwright: derler, `prisma/e2e.db` ile 3100 portunda çalıştırır |
| `npm run setup` | Geliştirme veritabanını oluşturur ve örnek veriyi yükler |
| `npm run db:seed` | Örnek veriyi yeniden yükler (mevcut veriyi siler) |

## Modüller

`modules/` altında her alan ayrı bir klasördedir. Route handler'lar `app/api/` altında, sayfalar `app/` altındadır.

| Modül | Klasör | Sorumluluk |
| --- | --- | --- |
| Catalog | `modules/catalog` | Etkinlik, mekan, seans, kategori sorguları |
| Booking | `modules/booking` | Sepet, koltuk tutma (10 dk), kontenjan, rezervasyon kodu |
| Pricing | `modules/pricing` | Erken kayıt, grup indirimi, promosyon kodu, hizmet bedeli, KDV |
| Payment | `modules/payment` | Sahte ödeme sağlayıcısı, iade |
| Notification | `modules/notification` | Sahte e-posta (EmailLog tablosu), onay/hatırlatma/iade şablonları |
| Reporting | `modules/reporting` | Satış raporu, doluluk oranı, CSV export |
| Admin | `app/admin` | Etkinlik oluşturma/düzenleme, rapor ekranı |

## Mimari özet

- Tutarlar kuruş cinsinden tam sayı olarak saklanır (`priceKurus`, `totalKurus`).
- Satın alma `POST /api/bookings` ile yapılır: doğrulama, kontenjan kontrolü, fiyat, ödeme, onay e-postası ve loglama bu route'ta gerçekleşir.
- Fiyat teklifi `POST /api/pricing/quote` ile `modules/pricing` üzerinden hesaplanır.
- Rezervasyon durumları: `PENDING` → `CONFIRMED` / `FAILED`, iptalde `CANCELLED`.

### Fiyat kuralları

1. Ara toplam = birim fiyat × adet
2. Otomatik indirim (birleşmez, büyük olan): seansa ≥ 30 gün varsa %15 erken kayıt; 5+ bilette %5, 10+ bilette %10 grup
3. Promosyon kodu (yüzde veya sabit tutar), otomatik indirimden sonra
4. Hizmet bedeli: net tutarın %4'ü, en az 10 ₺ (net 0 ise yok)
5. KDV: %20, net + hizmet bedeli üzerinden

### Diğer iş kuralları

- Tek seferde 1–20 bilet.
- İptal: seansa 48 saatten fazla varsa; hizmet bedeli (ve KDV'si) iade edilmez.
- Hatırlatma: `POST /api/notifications/reminders`, önümüzdeki 24 saatte başlayan seanslar için bir kez.
- Sahte ödeme: `0002` ile biten kart numaraları reddedilir.

### Örnek veri

Promosyon kodları: `HOSGELDIN10` (%10), `INDIRIM50` (50 ₺, en az 2 bilet), `TEKSEFERLIK` (%25, tek kullanım), `ESKIKOD` (süresi dolmuş).

## API

| Metot | Yol |
| --- | --- |
| GET, POST | `/api/events` (`?category=`, `?all=1`) |
| GET, PATCH | `/api/events/[id]` |
| GET | `/api/categories`, `/api/venues` |
| GET | `/api/sessions/[id]/availability` |
| POST | `/api/holds` |
| POST | `/api/cart` · GET, POST, DELETE `/api/cart/[id]` |
| POST | `/api/pricing/quote` |
| GET, POST | `/api/bookings` (`GET ?email=`) |
| GET | `/api/bookings/[code]` |
| POST | `/api/bookings/[code]/cancel` |
| GET | `/api/reports/sales`, `/api/reports/occupancy`, `/api/reports/export?type=sales\|occupancy` |
| POST | `/api/notifications/reminders` |

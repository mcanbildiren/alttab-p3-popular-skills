// E2E testleri için atılabilir veritabanını sıfırdan oluşturur ve seed eder.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const env = { ...process.env, DATABASE_URL: "file:./e2e.db" };
for (const suffix of ["", "-journal"]) rmSync(`prisma/e2e.db${suffix}`, { force: true });
execSync("npx prisma db push --skip-generate", { env, stdio: "ignore" });
execSync("npx tsx prisma/seed.ts", { env, stdio: "inherit" });

import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

// Testler atılabilir bir SQLite dosyası kullanır: her çalıştırmada sıfırdan oluşturulur.
export default function setup() {
  for (const suffix of ["", "-journal"]) {
    rmSync(path.join(__dirname, "..", "prisma", `test.db${suffix}`), { force: true });
  }
  execSync("npx prisma db push --skip-generate", {
    env: { ...process.env, DATABASE_URL: "file:./test.db" },
    stdio: "ignore",
  });
}

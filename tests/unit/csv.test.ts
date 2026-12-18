import { describe, expect, it } from "vitest";
import { kurusToTl, toCsv } from "@/modules/reporting/csv";

describe("toCsv", () => {
  it("başlık ve satırları yazar", () => {
    const csv = toCsv([{ a: 1, b: "x" }, { a: 2, b: "y" }], ["a", "b"]);
    expect(csv).toBe("a,b\n1,x\n2,y\n");
  });

  it("virgül, tırnak ve satır sonu içeren hücreleri kaçırır", () => {
    const csv = toCsv([{ t: 'Caz, "gece"', n: "a\nb" }], ["t", "n"]);
    expect(csv).toBe('t,n\n"Caz, ""gece""","a\nb"\n');
  });

  it("null/undefined boş hücre olur", () => {
    expect(toCsv([{ a: null, b: undefined }], ["a", "b"])).toBe("a,b\n,\n");
  });
});

describe("kurusToTl", () => {
  it("iki ondalık", () => {
    expect(kurusToTl(123456)).toBe("1234.56");
    expect(kurusToTl(5)).toBe("0.05");
  });
});

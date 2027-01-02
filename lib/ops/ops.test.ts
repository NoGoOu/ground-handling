import { describe, expect, it } from "vitest";
import { appMode, configProblems, ikarusAllowed, isProduction, pastReevaluationAllowed, productionConfigProblems, seedAllowed, takeBackAllowed } from "@/lib/ops/config";
import { appVersion, formatVersion } from "@/lib/ops/version";
import { parseFirstAdmin } from "@/lib/ops/first-admin";

// Production mode (docs/spec/uzemeltetes.md, "Telepítés").

const good = {
  APP_ENV: "production",
  DOMAIN: "beosztas.example.com",
  APP_PUBLIC_URL: "https://beosztas.example.com",
  AUTH_SECRET: "k3Jx9vQ2mLp7Rt4Wz8Yb1Nc6Hd5Fg0Sa2Ue7Io9",
  POSTGRES_PASSWORD: "c0rrect-h0rse-battery-staple",
  DATABASE_URL: "postgresql://ground_handling:secret@db:5432/ground_handling",
};

describe("the production settings", () => {
  it("accept a complete set, with or without SMTP", () => {
    expect(productionConfigProblems(good)).toEqual([]);
    expect(productionConfigProblems({ ...good, SMTP_HOST: "smtp.example.com", SMTP_PORT: "587", SMTP_SECURE: "false" })).toEqual([]);
  });

  it("name every missing setting", () => {
    expect(productionConfigProblems({ APP_ENV: "production" })).toEqual([
      "DOMAIN: hiányzik",
      "APP_PUBLIC_URL: hiányzik",
      "AUTH_SECRET: hiányzik",
      "POSTGRES_PASSWORD: hiányzik",
      "DATABASE_URL: hiányzik",
    ]);
    expect(productionConfigProblems({ ...good, AUTH_SECRET: "   " })).toEqual(["AUTH_SECRET: hiányzik"]);
  });

  it("refuse the demo values and short secrets, and never print a value", () => {
    const problems = productionConfigProblems({
      ...good,
      AUTH_SECRET: "insecure-demo-secret-change-me",
      POSTGRES_PASSWORD: "short-pass",
    });
    expect(problems).toEqual([
      "AUTH_SECRET: a demo értéke; éles módban saját érték kell",
      "POSTGRES_PASSWORD: legalább 16 karakter kell",
    ]);
    expect(problems.join(" ")).not.toContain("short-pass");
    expect(productionConfigProblems({ ...good, POSTGRES_PASSWORD: "ground_handling" })).toEqual([
      "POSTGRES_PASSWORD: a demo értéke; éles módban saját érték kell",
    ]);
    expect(productionConfigProblems({ ...good, AUTH_SECRET: "x".repeat(31) })).toEqual(["AUTH_SECRET: legalább 32 karakter kell"]);
    // The database password goes into DATABASE_URL as it is.
    expect(productionConfigProblems({ ...good, POSTGRES_PASSWORD: "p@ss:word/with#marks" })).toEqual([
      "POSTGRES_PASSWORD: csak betű, számjegy és a - _ . ~ jelek lehetnek benne (pl. openssl rand -hex 24)",
    ]);
  });

  it("want an https public address on the domain", () => {
    expect(productionConfigProblems({ ...good, APP_PUBLIC_URL: "http://beosztas.example.com" })).toEqual([
      "APP_PUBLIC_URL: https:// kezdetű nyilvános cím kell (pl. https://beosztas.example.com)",
    ]);
    // Plain http is for development on localhost, never for production.
    expect(productionConfigProblems({ ...good, DOMAIN: "localhost", APP_PUBLIC_URL: "http://localhost" })).toHaveLength(1);
    expect(productionConfigProblems({ ...good, APP_PUBLIC_URL: "https://other.example.com" })).toEqual([
      "APP_PUBLIC_URL: a gépneve nem egyezik a DOMAIN-nel",
    ]);
    expect(productionConfigProblems({ ...good, DOMAIN: "https://beosztas.example.com" })[0]).toMatch(/^DOMAIN: /);
    // The local trial of the production setup runs on https://localhost.
    expect(productionConfigProblems({ ...good, DOMAIN: "localhost", APP_PUBLIC_URL: "https://localhost" })).toEqual([]);
  });

  it("check the form of the SMTP settings only when SMTP is set", () => {
    expect(productionConfigProblems({ ...good, SMTP_PORT: "x" })).toEqual([]);
    expect(productionConfigProblems({ ...good, SMTP_HOST: "smtp.example.com", SMTP_PORT: "70000", SMTP_SECURE: "yes" })).toEqual([
      "SMTP_PORT: 1 és 65535 közötti szám kell",
      "SMTP_SECURE: true vagy false lehet",
    ]);
  });

  it("refuse the demo seed in production only", () => {
    expect(isProduction(good)).toBe(true);
    expect(seedAllowed(good)).toBe(false);
    expect(seedAllowed({})).toBe(true);
    expect(seedAllowed({ APP_ENV: "development" })).toBe(true);
  });
});

describe("the local test mode", () => {
  const local = {
    APP_ENV: "local-test",
    AUTH_SECRET: good.AUTH_SECRET,
    POSTGRES_PASSWORD: good.POSTGRES_PASSWORD,
    DATABASE_URL: good.DATABASE_URL,
  };

  it("needs its own secrets, but no domain and no public address", () => {
    expect(configProblems(local)).toEqual([]);
    expect(configProblems({ APP_ENV: "local-test" })).toEqual(["AUTH_SECRET: hiányzik", "POSTGRES_PASSWORD: hiányzik", "DATABASE_URL: hiányzik"]);
    expect(configProblems({ ...local, AUTH_SECRET: "insecure-demo-secret-change-me", POSTGRES_PASSWORD: "ground_handling" })).toEqual([
      "AUTH_SECRET: a demo értéke; helyi teszt módban is saját érték kell",
      "POSTGRES_PASSWORD: a demo értéke; helyi teszt módban is saját érték kell",
    ]);
  });

  it("takes the Ikarus import but no demo data; production takes neither", () => {
    expect([seedAllowed(local), ikarusAllowed(local)]).toEqual([false, true]);
    expect([seedAllowed(good), ikarusAllowed(good)]).toEqual([false, false]);
    expect([seedAllowed({}), ikarusAllowed({})]).toEqual([true, true]);
  });

  it("may take back a publication, as in development; production may not", () => {
    expect([{}, local, good, { APP_ENV: "prod" }].map(takeBackAllowed)).toEqual([true, true, false, false]);
  });

  it("may bring past flights to the rules of now, as in development; production may not", () => {
    expect([{}, local, good, { APP_ENV: "prod" }].map(pastReevaluationAllowed)).toEqual([true, true, false, false]);
  });

  it("is not reached by a typo, and neither is the demo mode", () => {
    for (const APP_ENV of ["local_test", "prod", "Production", "production "]) {
      expect(appMode({ APP_ENV })).toBeNull();
      expect(configProblems({ APP_ENV })).toHaveLength(1);
      expect([seedAllowed({ APP_ENV }), ikarusAllowed({ APP_ENV })]).toEqual([false, false]);
    }
    expect(configProblems({ APP_ENV: "" })).toEqual([]);
    expect(configProblems(good)).toEqual([]);
  });
});

describe("the first admin", () => {
  it("follows the rules of the user form", () => {
    expect(parseFirstAdmin({ name: " Üzemeltető Ödön ", username: "Admin.Odon", password: "hosszu-jelszo" })).toEqual({
      ok: true,
      data: { name: "Üzemeltető Ödön", username: "admin.odon", password: "hosszu-jelszo" },
    });
    expect(parseFirstAdmin({ name: "", username: "admin", password: "hosszu-jelszo" }).ok).toBe(false);
    expect(parseFirstAdmin({ name: "Ödön", username: "a b", password: "hosszu-jelszo" }).ok).toBe(false);
    expect(parseFirstAdmin({ name: "Ödön", username: "admin", password: "rovid" }).ok).toBe(false);
  });
});

describe("the running version", () => {
  it("comes from the build, or is unknown", () => {
    expect(appVersion({ APP_COMMIT: "8df7a26", APP_BUILD_DATE: "2026-10-02T10:00:00Z" })).toEqual({ commit: "8df7a26", date: "2026-10-02T10:00:00Z" });
    expect(appVersion({})).toEqual({ commit: "unknown", date: "unknown" });
    expect(appVersion({ APP_COMMIT: " " })).toEqual({ commit: "unknown", date: "unknown" });
    expect(formatVersion({ commit: "a4ae87d", date: "2026-10-02T12:30:00+02:00" })).toBe("a4ae87d (2026. 10. 02. 12:30)");
    expect(formatVersion({ commit: "a4ae87d", date: "unknown" })).toBe("a4ae87d");
    expect(formatVersion({ commit: "unknown", date: "unknown" })).toBe("ismeretlen (nem az éles építés)");
  });
});

describe("the latest backup on the admin page", () => {
  it("is fresh within two days, and warned about after", async () => {
    const { backupState } = await import("@/lib/ops/backups");
    const now = new Date("2026-10-02T12:00:00Z");
    const backup = (hoursAgo: number) => ({ name: "backup-20261002-033000.tar.gz", at: new Date(now.getTime() - hoursAgo * 3_600_000), bytes: 1000 });
    expect(backupState(backup(8), now).kind).toBe("ok");
    expect(backupState(backup(48), now).kind).toBe("ok");
    expect(backupState(backup(49), now).kind).toBe("old");
    expect(backupState(null, now)).toEqual({ kind: "none" });
  });

  it("writes the size short", async () => {
    const { formatSize } = await import("@/lib/ops/backups");
    expect(formatSize(32_768)).toBe("32 kB");
    expect(formatSize(100)).toBe("1 kB");
    expect(formatSize(1_468_006)).toBe("1.4 MB");
    expect(formatSize(25_232_932_864)).toBe("23.5 GB");
  });

  it("lists only finished packages, the newest first", async () => {
    const { mkdtemp, writeFile, utimes } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const { listBackups } = await import("@/lib/ops/backups");
    const dir = await mkdtemp(path.join(tmpdir(), "gh-backups-"));
    await writeFile(path.join(dir, "backup-20261001-033000.tar.gz"), "a");
    await writeFile(path.join(dir, "backup-20261002-033000.tar.gz"), "bb");
    await writeFile(path.join(dir, ".work-abc123"), "half-made");
    await writeFile(path.join(dir, "notes.txt"), "x");
    await utimes(path.join(dir, "backup-20261001-033000.tar.gz"), new Date("2026-10-01T01:31:00Z"), new Date("2026-10-01T01:31:00Z"));
    await utimes(path.join(dir, "backup-20261002-033000.tar.gz"), new Date("2026-10-02T01:31:00Z"), new Date("2026-10-02T01:31:00Z"));
    expect((await listBackups(dir))!.map((b) => [b.name, b.bytes])).toEqual([
      ["backup-20261002-033000.tar.gz", 2],
      ["backup-20261001-033000.tar.gz", 1],
    ]);
    expect(await listBackups(path.join(dir, "missing"))).toBeNull();
  });
});

describe("watching the disk", () => {
  it("tells the share in use like df, and warns above 80 percent", async () => {
    const { diskUsage } = await import("@/lib/ops/disk");
    const GB = 1_073_741_824;
    expect(diskUsage(40 * GB, 23 * GB)).toEqual({ totalBytes: 40 * GB, freeBytes: 23 * GB, usedPercent: 43, warning: false });
    expect(diskUsage(40 * GB, 8 * GB).warning).toBe(false);
    expect(diskUsage(40 * GB, 7.9 * GB)).toMatchObject({ usedPercent: 80, warning: false });
    expect(diskUsage(40 * GB, 7.5 * GB)).toMatchObject({ usedPercent: 81, warning: true });
    expect(diskUsage(0, 0).usedPercent).toBe(0);
  });

  it("adds up the files under a directory", async () => {
    const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const { directorySize } = await import("@/lib/ops/disk");
    const dir = await mkdtemp(path.join(tmpdir(), "gh-disk-"));
    await mkdir(path.join(dir, "files", "faults"), { recursive: true });
    await writeFile(path.join(dir, "backup-20261005-033000.tar.gz"), "x".repeat(1000));
    await writeFile(path.join(dir, "files", "faults", "a.jpg"), "y".repeat(500));
    expect(await directorySize(dir)).toBe(1500);
    expect(await directorySize(path.join(dir, "files"))).toBe(500);
    expect(await directorySize(path.join(dir, "missing"))).toBe(0);
  });
});

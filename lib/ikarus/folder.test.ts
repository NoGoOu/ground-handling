import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fetchSnapshot, sourceUrl } from "./fetch";
import { windowAround } from "./files";
import { compressClosedDays, measureFolder, openFolder, saveSnapshot } from "./folder";
import { mergeInOrder } from "./merge";
import { readSnapshots } from "./read";
import { sampleRecord, sampleSnapshotText } from "./sample.fixture";

// The refresh's folder and its source, with made-up snapshots and a server on
// this machine.

const at = (iso: string) => new Date(iso);
const temp = () => mkdtempSync(path.join(tmpdir(), "gh-ikarus-"));
const REPOSITORY = path.resolve(import.meta.dirname, "../..");

describe("the refresh's own folder", () => {
  it("is made, marked and opened again, but never a folder with something else in it", () => {
    const dir = path.join(temp(), "ikarus");
    expect(openFolder(dir, REPOSITORY)).toBe("ok");
    saveSnapshot(dir, at("2026-10-01T06:10:00Z"), sampleSnapshotText([sampleRecord()], []));
    expect(openFolder(dir, REPOSITORY)).toBe("ok");
    const backup = temp();
    mkdirSync(path.join(backup, "2026-10-01"));
    expect(openFolder(backup, REPOSITORY)).toBe("notOwn");
    expect(readdirSync(backup)).toEqual(["2026-10-01"]);
  });

  it("is never inside the repository", () => {
    expect(openFolder(path.join(REPOSITORY, "ikarus"), REPOSITORY)).toBe("insideRepo");
    expect(existsSync(path.join(REPOSITORY, "ikarus"))).toBe(false);
  });

  it("keeps the snapshots in the form of the backup", () => {
    const dir = temp();
    saveSnapshot(dir, at("2026-10-01T23:55:42Z"), sampleSnapshotText([sampleRecord()], []));
    expect(readdirSync(path.join(dir, "2026-10-01"))).toEqual(["aodb_20261001_2355Z.json"]);
    const { snapshots, read } = readSnapshots(dir);
    expect([...snapshots].map((s) => [s.takenAt, s.arrivals.length])).toEqual([[at("2026-10-01T23:55:00Z"), 1]]);
    expect(read).toMatchObject({ count: 1, unreadable: 0, first: at("2026-10-01T23:55:00Z"), last: at("2026-10-01T23:55:00Z") });
  });

  it("keeps the first snapshot of a minute, and a kept one is never written over", () => {
    const dir = temp();
    saveSnapshot(dir, at("2026-10-01T10:00:05Z"), "first");
    saveSnapshot(dir, at("2026-10-01T10:00:40Z"), "second");
    expect(readFileSync(path.join(dir, "2026-10-01", "aodb_20261001_1000Z.json"), "utf8")).toBe("first");
  });

  it("says when a snapshot cannot be written, and leaves nothing half-written", () => {
    const dir = temp();
    // In the place of the day's folder there is a file, as if the disk refused the folder.
    writeFileSync(path.join(dir, "2026-10-01"), "");
    expect(() => saveSnapshot(dir, at("2026-10-01T10:00:00Z"), "{}")).toThrow();
    mkdirSync(path.join(dir, "2026-10-02", "aodb_20261002_1000Z.json.tmp"), { recursive: true });
    expect(() => saveSnapshot(dir, at("2026-10-02T10:00:00Z"), "{}")).toThrow();
    expect(readdirSync(path.join(dir, "2026-10-02")).filter((name) => name.endsWith(".json"))).toEqual([]);
  });
});

/** Ten minutes of a made-up day, a flight getting its estimate on the way. */
function madeUpFolder(days: string[]): string {
  const dir = temp();
  for (const day of days)
    for (const [minute, estimatedTime] of [["00", null], ["05", "07:30"], ["10", "07:45"]] as const)
      saveSnapshot(dir, at(`${day}T05:${minute}:00Z`), sampleSnapshotText([sampleRecord({ estimatedTime })], [], { bom: true }));
  return dir;
}

const filesOf = (dir: string, day: string) => readdirSync(path.join(dir, day)).sort();
const merged = (dir: string) => mergeInOrder(readSnapshots(dir).snapshots);

describe("compressing the closed days", () => {
  const NOW = at("2026-10-03T12:00:00Z");

  it("compresses every snapshot before today by itself, byte for byte, and keeps everything, however old", async () => {
    const dir = madeUpFolder(["2025-01-01", "2026-10-02", "2026-10-03"]);
    writeFileSync(path.join(dir, "2025-01-01", "jegyzet.txt"), "x");
    const original = readFileSync(path.join(dir, "2025-01-01", "aodb_20250101_0505Z.json"));
    const before = merged(dir);
    expect(await compressClosedDays(dir, NOW)).toEqual({ compressed: 6, failed: 0, finished: true });
    const day = (name: string, end: string) => ["00", "05", "10"].map((m) => `aodb_${name}_05${m}Z.json${end}`);
    expect(filesOf(dir, "2025-01-01")).toEqual([...day("20250101", ".gz"), "jegyzet.txt"]);
    expect(filesOf(dir, "2026-10-02")).toEqual(day("20261002", ".gz"));
    expect(filesOf(dir, "2026-10-03")).toEqual(day("20261003", ""));
    expect(gunzipSync(readFileSync(path.join(dir, "2025-01-01", "aodb_20250101_0505Z.json.gz"))).equals(original)).toBe(true);
    // Plain and compressed together read as the plain ones did.
    expect(merged(dir)).toEqual(before);
    expect(await compressClosedDays(dir, NOW)).toEqual({ compressed: 0, failed: 0, finished: true });
  });

  it("goes on where it was stopped", async () => {
    const dir = madeUpFolder(["2026-10-01", "2026-10-02"]);
    let files = 0;
    expect(await compressClosedDays(dir, NOW, () => files++ === 4)).toEqual({ compressed: 4, failed: 0, finished: false });
    expect(await compressClosedDays(dir, NOW)).toEqual({ compressed: 2, failed: 0, finished: true });
  });

  it("finishes a file whose original was left, and keeps the original next to a damaged or different one", async () => {
    const dir = madeUpFolder(["2026-10-01"]);
    const file = (minute: string) => path.join(dir, "2026-10-01", `aodb_20261001_05${minute}Z.json`);
    const before = merged(dir);
    writeFileSync(`${file("00")}.gz`, gzipSync(readFileSync(file("00"))));
    writeFileSync(`${file("05")}.gz`, gzipSync(readFileSync(file("05"))).subarray(0, 40));
    writeFileSync(`${file("10")}.gz`, gzipSync("{}"));
    expect(merged(dir)).toEqual(before);
    expect(await compressClosedDays(dir, NOW)).toEqual({ compressed: 1, failed: 2, finished: true });
    expect([existsSync(file("00")), existsSync(file("05")), existsSync(file("10"))]).toEqual([false, true, true]);
    expect(merged(dir)).toEqual(before);
  });

  it("keeps the original when the compressed one cannot be written", async () => {
    const dir = madeUpFolder(["2026-10-01"]);
    const names = filesOf(dir, "2026-10-01");
    mkdirSync(path.join(dir, "2026-10-01", `${names[0]}.gz.tmp`));
    expect(await compressClosedDays(dir, NOW)).toEqual({ compressed: 2, failed: 1, finished: true });
    expect(existsSync(path.join(dir, "2026-10-01", names[0]))).toBe(true);
    expect([...readSnapshots(dir).snapshots]).toHaveLength(3);
  });
});

describe("counting the folder", () => {
  it("gives the first snapshot, how many and how big, once for a minute and for snapshots only", async () => {
    const dir = temp();
    expect(await measureFolder(dir)).toEqual({ first: null, count: 0, bytes: 0 });
    expect(saveSnapshot(dir, at("2026-10-01T05:00:00Z"), "árvíz")).toBe(7);
    expect(saveSnapshot(dir, at("2026-10-01T05:00:30Z"), "árvíz")).toBe(0);
    saveSnapshot(dir, at("2026-10-02T05:00:00Z"), "{}");
    writeFileSync(path.join(dir, "2026-10-01", "jegyzet.txt"), "not a snapshot");
    writeFileSync(path.join(dir, "2026-10-01", "aodb_20261001_0500Z.json.gz"), "left next to its original");
    expect(await measureFolder(dir)).toEqual({ first: at("2026-10-01T05:00:00Z"), count: 2, bytes: 9 });
    expect(await measureFolder(dir, () => true)).toBeNull();
  });

  it("is smaller after the compression, with as many snapshots", async () => {
    const dir = madeUpFolder(["2026-10-01"]);
    const before = (await measureFolder(dir))!;
    await compressClosedDays(dir, at("2026-10-03T12:00:00Z"));
    const after = (await measureFolder(dir))!;
    expect([after.first, after.count]).toEqual([before.first, 3]);
    expect(after.bytes).toBeLessThan(before.bytes);
  });
});

describe("reading a folder", () => {
  it("reads a file compressed since it was listed, and counts a damaged one as unreadable", async () => {
    const dir = madeUpFolder(["2026-10-01"]);
    const { snapshots, read } = readSnapshots(dir);
    const times: Date[] = [];
    for (const snapshot of snapshots) {
      if (times.length === 0) await compressClosedDays(dir, at("2026-10-03T12:00:00Z"));
      times.push(snapshot.takenAt);
    }
    expect(times).toHaveLength(3);
    const damaged = path.join(dir, "2026-10-01", "aodb_20261001_0505Z.json.gz");
    writeFileSync(damaged, readFileSync(damaged).subarray(0, 40));
    const again = readSnapshots(dir);
    expect([...again.snapshots]).toHaveLength(2);
    expect(again.read).toMatchObject({ count: 2, unreadable: 1 });
    expect(read.unreadable).toBe(0);
  });

  it("reads only the chosen days with two days around them, with one end open too", () => {
    const dir = madeUpFolder(["2026-10-01", "2026-10-05", "2026-10-09"]);
    const days = (from: string | null, to: string | null) => [
      ...new Set([...readSnapshots(dir, windowAround(from, to)).snapshots].map((s) => s.takenAt.getUTCDate())),
    ];
    expect(days("2026-10-05", "2026-10-06")).toEqual([5]);
    expect(days("2026-10-07", null)).toEqual([5, 9]);
    expect(days(null, "2026-10-03")).toEqual([1, 5]);
    expect(days(null, null)).toEqual([1, 5, 9]);
  });
});

describe("fetching the flight list", () => {
  it("takes a flight list, and tells the kind of a failure without the address", async () => {
    const server = createServer((request, response) => {
      if (request.url === "/ok") return void response.end(sampleSnapshotText([sampleRecord()], [], { bom: true }));
      if (request.url === "/login") return void response.end("<html>");
      if (request.url === "/other") return void response.end('{"data":null}');
      if (request.url === "/slow") return void response.write("{");
      response.writeHead(503).end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const takenAt = at("2026-10-01T06:10:00Z");
    const get = (route: string) => fetchSnapshot(new URL(route, base), takenAt, 300);
    expect(await get("/ok")).toMatchObject({ ok: true, snapshot: { takenAt, arrivals: [{ id: 900001 }] } });
    expect(await get("/down")).toEqual({ ok: false, error: "http", status: 503 });
    expect(await get("/login")).toEqual({ ok: false, error: "json", status: null });
    expect(await get("/other")).toEqual({ ok: false, error: "shape", status: null });
    expect(await get("/slow")).toEqual({ ok: false, error: "timeout", status: null });
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    expect(await get("/ok")).toEqual({ ok: false, error: "unreachable", status: null });
  });

  it("wants a web address", () => {
    expect(sourceUrl(" https://example.invalid/list ")?.hostname).toBe("example.invalid");
    for (const bad of [undefined, "", "example", "file:///etc/passwd"]) expect(sourceUrl(bad)).toBeNull();
  });
});

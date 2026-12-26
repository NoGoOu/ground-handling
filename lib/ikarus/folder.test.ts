import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fetchSnapshot, sourceUrl } from "./fetch";
import { deleteSnapshotsBefore, openFolder, saveSnapshot } from "./folder";
import { readSnapshotDir } from "./read";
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
    const { snapshots, unreadable } = readSnapshotDir(dir);
    expect(unreadable).toEqual([]);
    expect(snapshots.map((s) => [s.takenAt, s.arrivals.length])).toEqual([[at("2026-10-01T23:55:00Z"), 1]]);
  });

  it("deletes only old snapshots, and the day folders left empty", () => {
    const dir = temp();
    for (const time of ["2026-08-01T10:00:00Z", "2026-08-02T10:00:00Z", "2026-10-01T10:00:00Z"]) saveSnapshot(dir, at(time), "{}");
    writeFileSync(path.join(dir, "2026-08-02", "jegyzet.txt"), "x");
    expect(deleteSnapshotsBefore(dir, at("2026-08-02T12:00:00Z"))).toBe(2);
    expect(readdirSync(dir).sort()).toEqual(["2026-08-02", "2026-10-01"]);
    expect(readdirSync(path.join(dir, "2026-08-02"))).toEqual(["jegyzet.txt"]);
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

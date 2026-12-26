import type { RefreshError } from "./refresh";
import { parseSnapshot, type Snapshot } from "./snapshot";

// Fetching the AODB flight list (docs/spec/jaratrend-import.md, "Folyamatos
// frissítés"). The address is a secret of the machine: a failure tells its
// kind and at most the HTTP status, never the address or a message that may
// quote it.

/** How long one fetch may take. */
export const FETCH_TIMEOUT_MS = 30_000;

export type FetchResult =
  | { ok: true; text: string; snapshot: Snapshot }
  | { ok: false; error: RefreshError; status: number | null };

/** The address from the settings, when it is a web address; null otherwise. */
export function sourceUrl(text: string | undefined): URL | null {
  if (!text?.trim() || !URL.canParse(text.trim())) return null;
  const url = new URL(text.trim());
  return url.protocol === "https:" || url.protocol === "http:" ? url : null;
}

export async function fetchSnapshot(url: URL, takenAt: Date, timeoutMs = FETCH_TIMEOUT_MS): Promise<FetchResult> {
  const failed = (error: RefreshError, status: number | null = null): FetchResult => ({ ok: false, error, status });
  let text: string;
  try {
    // The limit holds for the whole answer, not only for its beginning.
    const response = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) {
      await response.body?.cancel();
      return failed("http", response.status);
    }
    text = await response.text();
  } catch (error) {
    return failed(error instanceof Error && error.name === "TimeoutError" ? "timeout" : "unreachable");
  }
  const parsed = parseSnapshot(text, takenAt);
  return parsed.ok ? { ok: true, text, snapshot: parsed.snapshot } : failed(parsed.error);
}

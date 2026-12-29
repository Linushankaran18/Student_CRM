// A pretend Google Sheets, held in memory. It copies the behaviour the CRM
// relies on: trailing blanks are dropped, and appends go after the last row.
import { COLUMNS, type Tab } from "../lib/constants";

export class FakeSheets {
  tabs = new Map<string, string[][]>();
  calls: { kind: string; body?: unknown; url: string }[] = [];
  /** Runs before each request. Return a status to fail; "lost" saves, then drops the reply. */
  intercept: (kind: string) => number | "lost" | undefined = () => undefined;

  constructor(withHeaders = true) {
    if (withHeaders) {
      for (const [tab, columns] of Object.entries(COLUMNS)) this.tabs.set(tab, [[...columns]]);
    }
  }
  rows(tab: Tab) {
    return this.tabs.get(tab)!.slice(1);
  }
  count(kind: string) {
    return this.calls.filter((c) => c.kind === kind).length;
  }

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "oauth2.googleapis.com") {
      return Response.json({ access_token: "fake", expires_in: 3600, token_type: "Bearer" });
    }
    if (url.hostname !== "sheets.googleapis.com") throw new Error(`Unexpected request: ${url}`);
    const path = decodeURIComponent(url.pathname).replace(/^\/v4\/spreadsheets\/[^/:]+/, "");
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const kind =
      path === "/values:batchGet" ? "read"
      : path === "/values:batchUpdate" ? "update"
      : path.endsWith(":append") ? "append"
      : path === ":batchUpdate" ? "structure" : "tabs";
    this.calls.push({ kind, body, url: url.toString() });
    const outcome = this.intercept(kind);
    if (typeof outcome === "number") return Response.json({ error: "fake" }, { status: outcome });
    const result = this.handle(kind, path, url, body);
    if (outcome === "lost") throw new TypeError("connection dropped");
    return Response.json(result);
  };

  private get(name: string) {
    const tab = this.tabs.get(name);
    if (!tab) throw new Error(`No tab ${name}`);
    return tab;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handle(kind: string, path: string, url: URL, body: any): unknown {
    if (kind === "read") {
      return {
        valueRanges: url.searchParams.getAll("ranges").map((range) => {
          const values = this.get(range.split("!")[0]).map((row) => {
            const copy = [...row];
            while (copy.length && copy.at(-1) === "") copy.pop();
            return copy;
          });
          while (values.length && values.at(-1)!.length === 0) values.pop();
          return values.length ? { range, values } : { range };
        }),
      };
    }
    if (kind === "update") {
      if (body.valueInputOption !== "RAW") throw new Error("Not RAW");
      for (const { range, values } of body.data) {
        const [, tab, row] = /^(\w+)!A(\d+):[A-Z]\2$/.exec(range)!;
        this.get(tab)[Number(row) - 1] = [...values[0]];
      }
      return {};
    }
    if (kind === "append") {
      if (url.searchParams.get("valueInputOption") !== "RAW") throw new Error("Not RAW");
      this.get(path.replace("/values/", "").split("!")[0]).push(...body.values.map((r: string[]) => [...r]));
      return {};
    }
    if (kind === "structure") {
      for (const request of body.requests) {
        if (request.addSheet) this.tabs.set(request.addSheet.properties.title, []);
      }
      return {};
    }
    return { sheets: [...this.tabs.keys()].map((title, sheetId) => ({ properties: { sheetId, title } })) };
  }
}

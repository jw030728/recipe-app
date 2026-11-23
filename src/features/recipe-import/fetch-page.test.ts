import { beforeEach, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
vi.mock("server-only", () => ({}));
const mock = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup: mock.lookup }));
vi.mock("node:http", () => ({ request: mock.request }));
vi.mock("node:https", () => ({ request: mock.request }));
import {
  decodeHtml,
  fetchRecipePage,
  importUrl,
  MAX_HTML,
  pinnedAddress,
  publicAddress,
} from "./fetch-page";
beforeEach(() => {
  vi.resetAllMocks();
  mock.lookup.mockResolvedValue([{ address: "8.8.8.8", family: 4 }]);
});
it.each([
  "http://localhost",
  "http://127.1",
  "http://2130706433",
  "http://0x7f000001",
  "http://[::1]",
  "http://[::ffff:127.0.0.1]",
  "http://10.0.0.1",
  "http://169.254.169.254/latest/meta-data/",
  "http://100.100.100.200",
  "http://192.168.1.1",
  "ftp://example.com",
  "https://a:b@example.com",
  "https://example.com:8443",
])("blocks unsafe URL %s", (u) => {
  expect(() => importUrl(u)).toThrow();
});
it.each([
  "0.0.0.0",
  "172.16.0.1",
  "192.0.2.1",
  "::",
  "fc00::1",
  "fe80::1",
  "ff02::1",
  "2001:db8::1",
  "2002:7f00:1::",
  "64:ff9b::7f00:1",
])("blocks non-public address %s", (ip) =>
  expect(publicAddress(ip)).toBe(false),
);
it("rejects mixed DNS and private CNAME resolution", async () => {
  mock.lookup.mockResolvedValue([
    { address: "8.8.8.8", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ]);
  await expect(pinnedAddress(new URL("https://example.com"))).rejects.toThrow();
  expect(mock.request).not.toHaveBeenCalled();
});
function response(
  status = 200,
  headers: Record<string, string> = { "content-type": "text/html" },
  chunks: Buffer[] = [Buffer.from("<html>ok</html>")],
  remote = "8.8.8.8",
) {
  mock.request.mockImplementationOnce((_url, options, callback) => {
    const req = new EventEmitter() as EventEmitter & { end: () => void };
    req.end = () =>
      queueMicrotask(() => {
        const res = new EventEmitter() as EventEmitter & {
          statusCode: number;
          headers: unknown;
          socket: unknown;
          destroy: (e?: Error) => void;
        };
        res.statusCode = status;
        res.headers = headers;
        res.socket = { remoteAddress: remote };
        res.destroy = (e) => {
          if (e) res.emit("error", e);
        };
        callback(res);
        queueMicrotask(() => {
          if (status === 200) {
            for (const b of chunks) res.emit("data", b);
            res.emit("end");
          }
        });
      });
    options.signal.addEventListener(
      "abort",
      () => req.emit("error", Error("timeout")),
      { once: true },
    );
    return req;
  });
}
it("pins actual lookup and revalidates redirects before a second connection", async () => {
  response(302, { location: "http://rebind.example.com" });
  mock.lookup
    .mockResolvedValueOnce([{ address: "8.8.8.8", family: 4 }])
    .mockResolvedValueOnce([{ address: "10.0.0.1", family: 4 }]);
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
  expect(mock.request).toHaveBeenCalledTimes(1);
  const options = mock.request.mock.calls[0][1];
  const cb = vi.fn();
  options.lookup("example.com", {}, cb);
  expect(cb).toHaveBeenCalledWith(null, "8.8.8.8", 4);
  expect(options.headers.Cookie).toBeUndefined();
  expect(options.headers.Authorization).toBeUndefined();
  expect(options.agent).toBe(false);
});
it("rejects mismatched actual peer and wrong MIME", async () => {
  response(200, { "content-type": "text/html" }, [], "127.0.0.1");
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
  response(200, { "content-type": "image/png" });
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
});
it("enforces streamed and declared byte limits and valid HTML", async () => {
  response(
    200,
    { "content-type": "text/html", "content-length": String(MAX_HTML + 1) },
    [],
  );
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
  response(200, { "content-type": "text/html" }, [Buffer.alloc(MAX_HTML + 1)]);
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
  response();
  expect((await fetchRecipePage("https://example.com")).html).toContain("ok");
});
it("bounds redirects and rejects blocked responses", async () => {
  for (let i = 0; i < 4; i++)
    response(302, { location: "https://example.com/next" });
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
  expect(mock.request).toHaveBeenCalledTimes(4);
  response(403);
  await expect(fetchRecipePage("https://example.com")).rejects.toThrow();
});
it("handles encoding failures explicitly", () => {
  expect(decodeHtml(Buffer.from("abc"), "text/html; charset=UTF-8")).toBe(
    "abc",
  );
  expect(() =>
    decodeHtml(Buffer.from([255]), "text/html; charset=utf-8"),
  ).toThrow();
  expect(() =>
    decodeHtml(Buffer.from("x"), "text/html; charset=unknown"),
  ).toThrow();
});
it("times out pending DNS without opening a socket", async () => {
  const c = new AbortController();
  const spy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(c.signal);
  mock.lookup.mockReturnValue(new Promise(() => {}));
  try {
    const r = fetchRecipePage("https://example.com");
    c.abort();
    await expect(r).rejects.toThrow("시간");
    expect(mock.request).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});
it.each([404, 429, 500])(
  "handles HTTP %s without returning response internals",
  async (status) => {
    response(status);
    await expect(fetchRecipePage("https://example.com")).rejects.toThrow(
      /페이지|사이트/,
    );
  },
);

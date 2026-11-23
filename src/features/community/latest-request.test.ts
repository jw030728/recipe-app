import { expect, it, vi } from "vitest";
import { LatestRequest } from "./latest-request";
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
it("coalesces focus bursts and ignores an old read after write/page/identity invalidation", async () => {
  const old = deferred<number>(),
    fresh = deferred<number>(),
    commit = vi.fn(),
    fail = vi.fn();
  const read = vi
    .fn()
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(fresh.promise);
  const r = new LatestRequest<number>(read, commit, fail);
  const first = r.refresh();
  expect(r.refresh()).toBe(first);
  expect(read).toHaveBeenCalledTimes(1);
  r.invalidate();
  expect(read.mock.calls[0][0].aborted).toBe(true);
  const next = r.refresh();
  fresh.resolve(2);
  await next;
  old.resolve(1);
  await first;
  expect(commit.mock.calls).toEqual([[2]]);
  expect(fail).not.toHaveBeenCalled();
});
it("ignores stale failures but allows retry after a current error", async () => {
  const old = deferred<number>(),
    read = vi
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockRejectedValueOnce(Error())
      .mockResolvedValueOnce(3),
    commit = vi.fn(),
    fail = vi.fn();
  const r = new LatestRequest<number>(read, commit, fail);
  const first = r.refresh();
  r.invalidate();
  await r.refresh();
  expect(fail).toHaveBeenCalledTimes(1);
  old.reject(Error());
  await first;
  expect(fail).toHaveBeenCalledTimes(1);
  await r.refresh();
  expect(commit).toHaveBeenCalledWith(3);
});

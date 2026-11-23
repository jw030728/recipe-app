import { expect, it, vi } from "vitest";
import { IntentLane } from "./intent-lane";
const deferred = () => {
  let resolve!: () => void, reject!: () => void;
  const promise = new Promise<void>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));
it("like/unlike/like collapses to the final intent while first write is pending", async () => {
  const gate = deferred(),
    send = vi.fn(() => gate.promise),
    done = vi.fn();
  const lane = new IntentLane(send, vi.fn(), done);
  lane.set(true);
  lane.set(false);
  lane.set(true);
  expect(send).toHaveBeenCalledTimes(1);
  gate.resolve();
  await tick();
  expect(send).toHaveBeenCalledTimes(1);
  expect(done).toHaveBeenCalledWith(false);
});
it("does not cancel an in-flight save and serializes the final unsave", async () => {
  const a = deferred(),
    b = deferred(),
    send = vi
      .fn()
      .mockReturnValueOnce(a.promise)
      .mockReturnValueOnce(b.promise),
    done = vi.fn();
  const lane = new IntentLane(send, vi.fn(), done);
  lane.set(true);
  lane.set(false);
  expect(send.mock.calls).toEqual([[true]]);
  a.resolve();
  await tick();
  expect(send.mock.calls).toEqual([[true], [false]]);
  b.resolve();
  await tick();
  expect(done).toHaveBeenCalledWith(false);
});
it("reconciles newer intent after ambiguous failure; reports final failure", async () => {
  const a = deferred(),
    send = vi
      .fn()
      .mockReturnValueOnce(a.promise)
      .mockRejectedValueOnce(Error()),
    done = vi.fn();
  const lane = new IntentLane(send, vi.fn(), done);
  lane.set(true);
  lane.set(false);
  a.reject();
  await tick();
  expect(send.mock.calls).toEqual([[true], [false]]);
  expect(done).toHaveBeenCalledWith(true);
});
it("account disposal stops queued writes and callbacks without assuming cancellation", async () => {
  const a = deferred(),
    send = vi.fn(() => a.promise),
    done = vi.fn();
  const lane = new IntentLane(send, vi.fn(), done);
  lane.set(true);
  lane.set(false);
  lane.dispose();
  a.resolve();
  await tick();
  expect(send).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
});
it("like and save progress independently despite reordered success/failure", async () => {
  const a = deferred(),
    b = deferred(),
    doneA = vi.fn(),
    doneB = vi.fn();
  const like = new IntentLane(() => a.promise, vi.fn(), doneA),
    save = new IntentLane(() => b.promise, vi.fn(), doneB);
  like.set(true);
  save.set(true);
  b.resolve();
  await tick();
  expect(doneB).toHaveBeenCalledWith(false);
  expect(doneA).not.toHaveBeenCalled();
  a.reject();
  await tick();
  expect(doneA).toHaveBeenCalledWith(true);
});

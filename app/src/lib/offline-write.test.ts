import { describe, expect, it, vi } from "vitest";
import { sendOrQueue } from "./offline-write";

// A Firestore write made offline resolves only once the connection is back: the screen must not wait for it.
const never = () => new Promise<void>(() => {});

describe("sendOrQueue (offline customer writes)", () => {
  it("online: waits for the write and reports it sent", async () => {
    await expect(sendOrQueue(Promise.resolve(), () => {}, true)).resolves.toBe("sent");
  });
  it("online: a refused write throws (the screen shows its error)", async () => {
    const onRefused = vi.fn();
    await expect(sendOrQueue(Promise.reject(new Error("permission-denied")), onRefused, true)).rejects.toThrow("permission-denied");
    expect(onRefused).not.toHaveBeenCalled();
  });
  it("offline: returns at once without waiting for a write that has not reached the server", async () => {
    await expect(sendOrQueue(never(), () => {}, false)).resolves.toBe("queued");
  });
  it("offline: a write refused later (cutoff passed before sync) calls onRefused, with no unhandled rejection", async () => {
    const onRefused = vi.fn();
    let reject!: (e: Error) => void;
    const write = new Promise<void>((_, r) => (reject = r));
    await expect(sendOrQueue(write, onRefused, false)).resolves.toBe("queued");
    reject(new Error("permission-denied"));
    await new Promise((r) => setTimeout(r, 0));
    expect(onRefused).toHaveBeenCalledOnce();
  });
});

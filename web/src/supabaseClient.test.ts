import { describe, expect, it, vi } from "vitest";
import { lazyService } from "./supabaseClient";

type Service = { ping(value: string): Promise<string>; onChange(listener: (value: string) => void): () => void };

describe("lazyService", () => {
  it("erzeugt den Dienst erst beim ersten Aufruf und nur einmal", async () => {
    const create = vi.fn((): Service => ({ ping: async (value) => `pong ${value}`, onChange: () => () => undefined }));
    const service = lazyService<Service>(create, ["onChange"]);
    expect(create).not.toHaveBeenCalled();
    await expect(service.ping("a")).resolves.toBe("pong a");
    await expect(service.ping("b")).resolves.toBe("pong b");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("Abmelden wirkt auch, wenn der Dienst erst später da ist", async () => {
    const stop = vi.fn();
    const listeners: Array<(value: string) => void> = [];
    const service = lazyService<Service>(() => ({
      ping: async () => "",
      onChange: (listener) => {
        listeners.push(listener);
        return stop;
      }
    }), ["onChange"]);
    const unsubscribe = service.onChange(() => undefined);
    expect(typeof unsubscribe).toBe("function");
    await service.ping("x");
    expect(listeners).toHaveLength(1);
    unsubscribe();
    expect(stop).toHaveBeenCalledTimes(1);

    const early = service.onChange(() => undefined);
    early();
    await service.ping("y");
    expect(listeners).toHaveLength(1);
  });
});

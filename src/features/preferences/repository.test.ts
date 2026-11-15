import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { emptyPreferences } from "./domain";
vi.mock("server-only", () => ({}));
import { readPreferences, writePreferences } from "./repository";
const mocks = {
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  single: vi.fn(),
  upsert: vi.fn(),
  remove: vi.fn(),
};
const client = { from: mocks.from } as unknown as SupabaseClient<Database>;
beforeEach(() => {
  vi.clearAllMocks();
  const chain = {
    select: mocks.select,
    eq: mocks.eq,
    maybeSingle: mocks.single,
    upsert: mocks.upsert,
    delete: mocks.remove,
  };
  mocks.from.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
  mocks.eq.mockReturnValue(chain);
  mocks.remove.mockReturnValue(chain);
  mocks.single.mockResolvedValue({ data: null, error: null });
  mocks.upsert.mockResolvedValue({ error: null });
});
describe("optional preference repository", () => {
  it("treats a missing row as incomplete, while keeping existing features available", async () => {
    expect(await readPreferences(client, "owner-a")).toEqual({
      preferences: null,
      preferencesAvailable: true,
    });
    expect(mocks.eq).toHaveBeenCalledWith("user_id", "owner-a");
  });
  it("does not break the account when migration is absent or settings are unavailable", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { code: "PGRST205" } });
    expect(await readPreferences(client, "owner-a")).toEqual({
      preferences: null,
      preferencesAvailable: false,
    });
    mocks.single.mockRejectedValue(new Error("network error"));
    expect(await readPreferences(client, "owner-a")).toEqual({
      preferences: null,
      preferencesAvailable: false,
    });
  });
  it("does not expose unexpected future or unconsented settings", async () => {
    mocks.single.mockResolvedValue({
      data: { schema_version: 999 },
      error: null,
    });
    expect(
      (await readPreferences(client, "owner-a")).preferencesAvailable,
    ).toBe(false);
  });
  it("uses only verified owner ID and explicitly whitelisted fields for a save", async () => {
    await writePreferences(client, "owner-a", {
      action: "save-preferences",
      preferences: {
        ...emptyPreferences(),
        allergies: ["계란"],
        allergyConsent: true,
        onboardingStatus: "completed",
      },
    });
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "owner-a",
        allergies: ["달걀"],
        allergy_consent: true,
        allergy_notice_version: 1,
        onboarding_status: "completed",
      }),
    );
    const written = mocks.upsert.mock.calls[0][0];
    expect(written).not.toHaveProperty("default_servings");
    expect(written).not.toHaveProperty("allergy_consent_at");
  });
  it("skip stores no allergy data and no unsaved wizard payload", async () => {
    await writePreferences(client, "owner-a", { action: "skip-onboarding" });
    expect(mocks.upsert).toHaveBeenCalledWith({
      user_id: "owner-a",
      onboarding_status: "skipped",
      allergies: [],
      allergy_consent: false,
      allergy_notice_version: null,
    });
  });
  it("physically deletes own row including metadata and surfaces write failures", async () => {
    mocks.eq.mockResolvedValue({ error: null });
    await writePreferences(client, "owner-a", { action: "delete-preferences" });
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.eq).toHaveBeenCalledWith("user_id", "owner-a");
    mocks.upsert.mockResolvedValue({ error: { code: "PGRST205" } });
    await expect(
      writePreferences(client, "owner-a", { action: "skip-onboarding" }),
    ).rejects.toEqual({ code: "PGRST205" });
  });
});

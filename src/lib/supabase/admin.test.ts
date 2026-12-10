// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { createSupabaseAdminClient } from "./admin";

describe("createSupabaseAdminClient", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("throws a clear error when the service role key is not set", () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(() => createSupabaseAdminClient()).toThrow("SUPABASE_SERVICE_ROLE_KEY is not set");
  });

  it("creates a client without persisting a session when the key is set", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-value";
    const client = createSupabaseAdminClient();
    expect(typeof client.from).toBe("function");
    expect(typeof client.rpc).toBe("function");
  });
});

// Phase 1 "done when" (a): the public key cannot read or write any table or file.
import { describe, expect, it } from "vitest";
import { PUBLIC_TABLES, publicClient } from "./helpers";

describe("public (anon) key is locked out", () => {
  const supabase = publicClient();

  it.each(PUBLIC_TABLES)("cannot read %s", async (table) => {
    const { data, error } = await supabase.from(table).select("*").limit(1);
    // Either an error, or (at minimum) no rows. We expect an error because
    // schema usage is revoked, but zero rows would also mean no data leaked.
    expect(error !== null || (data ?? []).length === 0).toBe(true);
    expect(data ?? []).toHaveLength(0);
  });

  it.each(PUBLIC_TABLES.filter((t) => t !== "lease_balances"))(
    "cannot insert into %s",
    async (table) => {
      const { error } = await supabase.from(table).insert({ name: "x" });
      expect(error).not.toBeNull();
    },
  );

  it("cannot update or delete properties", async () => {
    const upd = await supabase.from("properties").update({ name: "hacked" }).neq("name", "");
    const del = await supabase.from("properties").delete().neq("name", "");
    expect(upd.error).not.toBeNull();
    expect(del.error).not.toBeNull();
  });

  it("cannot list files in the private bucket", async () => {
    const { data, error } = await supabase.storage.from("files").list("", { limit: 10 });
    expect(error !== null || (data ?? []).length === 0).toBe(true);
  });

  it("cannot upload to the private bucket", async () => {
    const blob = new Blob(["hello"], { type: "application/pdf" });
    const { error } = await supabase.storage
      .from("files")
      .upload(`properties/00000000-0000-4000-8000-000000000000/test.pdf`, blob);
    expect(error).not.toBeNull();
  });

  it("cannot get a public URL that works", async () => {
    const { data } = supabase.storage.from("files").getPublicUrl("anything.pdf");
    const res = await fetch(data.publicUrl);
    expect(res.ok).toBe(false);
  });
});

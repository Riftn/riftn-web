import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { singleFragment, reserveText } from "./sms-controls.ts";

Deno.test("accepts one fragment, including extension and UTF-16 boundaries", () => {
  assertEquals(singleFragment("a".repeat(160)), true);
  assertEquals(singleFragment("a".repeat(161)), false);
  assertEquals(singleFragment("€".repeat(80)), true);
  assertEquals(singleFragment("^".repeat(81)), false);
  assertEquals(singleFragment("🙂".repeat(35)), true);
  assertEquals(singleFragment("🙂".repeat(36)), false);
  assertEquals(singleFragment("a".repeat(70) + "—"), false);
  assertEquals(singleFragment(""), false);
});

Deno.test("sends cannot proceed without an explicit budget reservation", async () => {
  for (const result of [{ error: {} }, { data: null }, { data: "reserved", error: {} }]) {
    const db = { rpc: () => Promise.resolve(result) } as unknown as Parameters<typeof reserveText>[0];
    assertEquals(await reserveText(db, "notification", "+12025550144"), "unavailable");
  }
  const offline = { rpc: () => Promise.reject(new Error("offline")) } as unknown as Parameters<typeof reserveText>[0];
  assertEquals(await reserveText(offline, "login", "+12025550144"), "unavailable");
});

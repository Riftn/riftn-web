import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { replyWindow } from "./reply-window.ts";

const row = (id: string, request = "a") => ({ id, parent_id: null, feature_request_id: request });
const question = { ...row("question"), parent_id: "parent" };

Deno.test("an older parent replaces only the oldest context entry", () => {
  const recent = Array.from({ length: 20 }, (_, i) => row(String(i)));
  const result = replyWindow(question, [...recent, row("parent")], 20);
  assertEquals(result, [...recent.slice(0, 19), row("parent")]);
});

Deno.test("an in-window parent stays in order and the question is sent only once", () => {
  const recent = [row("new"), row("parent"), row("old")];
  assertEquals(replyWindow(question, [row("question"), ...recent], 20), recent);
});

Deno.test("a missing or unrelated parent never supplies context", () => {
  assertEquals(replyWindow(question, [row("new"), row("parent", "b")], 1), [row("new")]);
  assertEquals(replyWindow(question, [], 20), []);
  assertEquals(replyWindow(row("top"), [row("old")], 20), [row("old")]);
});

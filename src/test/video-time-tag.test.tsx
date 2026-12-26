import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { tagVideoTime, useVideoTimeTag } from "@/lib/video-time-tag";

function Composer({ id, insert }: { id: string; insert: (seconds: number) => void }) {
  useVideoTimeTag(id, insert);
  return null;
}

it("hands a tapped video time to the open reply box for that post only", () => {
  const insert = vi.fn();
  const other = vi.fn();
  render(<><Composer id="7" insert={insert} /><Composer id="8" insert={other} /></>);
  act(() => tagVideoTime("7", 18.6));
  expect(insert).toHaveBeenCalledWith(18.6);
  expect(other).not.toHaveBeenCalled();
});

it("keeps a tap for a reply box that opens right after it", () => {
  const insert = vi.fn();
  tagVideoTime("9", 42);
  render(<Composer id="9" insert={insert} />);
  expect(insert).toHaveBeenCalledWith(42);
});

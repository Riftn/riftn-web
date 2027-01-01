import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (_key: string, o?: { defaultValue?: string }) => o?.defaultValue ?? _key }) }));

import { SoundBar } from "./sound-bar";

describe("SoundBar", () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  });

  it("plays and pauses the sound it holds, and tells its page", () => {
    const onPlay = vi.fn();
    const { container } = render(<SoundBar src="note.mp3" preload="none" onPlay={onPlay} />);
    const audio = container.querySelector("audio")!;
    expect(audio.hasAttribute("controls")).toBe(false);
    const play = vi.spyOn(audio, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(audio, "pause").mockImplementation(() => {});

    fireEvent.click(screen.getByLabelText("Play audio"));
    expect(play).toHaveBeenCalledOnce();

    fireEvent.play(audio);
    expect(onPlay).toHaveBeenCalledOnce();
    Object.defineProperty(audio, "paused", { value: false });
    fireEvent.click(screen.getByLabelText("Pause audio"));
    expect(pause).toHaveBeenCalledOnce();
  });

  it("shows no time until the length is known", () => {
    const { container } = render(<SoundBar src="note.mp3" />);
    expect(container.textContent).toBe("");
    const audio = container.querySelector("audio")!;
    Object.defineProperty(audio, "duration", { value: 75 });
    fireEvent.durationChange(audio);
    expect(container.textContent).toBe("1:15");
  });
});

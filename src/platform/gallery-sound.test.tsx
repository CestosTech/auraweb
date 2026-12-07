// Gallery videos start with sound, and fall back to muted only when the browser refuses sound.
import { describe, expect, it, vi } from "vitest";
import { playWithSound } from "./Gallery";

const fakeVideo = (refuseSound: boolean) => {
  const video: any = { muted: false };
  video.play = vi.fn(() => (refuseSound && !video.muted ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve()));
  return video as HTMLVideoElement;
};

describe("gallery video sound", () => {
  it("plays with sound when the browser allows it", async () => {
    const video = fakeVideo(false), onMuted = vi.fn();
    await playWithSound(video, onMuted);
    expect(video.muted).toBe(false);
    expect(onMuted).toHaveBeenLastCalledWith(false);
  });

  it("falls back to muted playback when sound is refused", async () => {
    const video = fakeVideo(true), onMuted = vi.fn();
    await playWithSound(video, onMuted);
    expect(video.muted).toBe(true);
    expect(video.play).toHaveBeenCalledTimes(2);
    expect(onMuted).toHaveBeenLastCalledWith(true);
  });
});

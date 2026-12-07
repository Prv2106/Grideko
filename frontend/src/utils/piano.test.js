import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPiano, nextMelodyNote } from "./piano.js";

function fakeContext() {
  const param = () => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
  const node = () => ({ connect: vi.fn((next) => next), gain: param(), frequency: param(), start: vi.fn(), stop: vi.fn() });
  const ctx = {
    currentTime: 0, sampleRate: 10, destination: {}, resume: vi.fn(), suspend: vi.fn(), oscillators: [],
    createBiquadFilter: node, createGain: node, createConvolver: node,
    createOscillator: () => { const osc = node(); ctx.oscillators.push(osc); return osc; },
    createBuffer: (channels, length) => ({ getChannelData: () => new Float32Array(length) }),
  };
  return ctx;
}

describe("piano", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("schedules notes while playing and stops scheduling once stopped", () => {
    const ctx = fakeContext();
    const create = vi.fn(() => ctx);
    const piano = createPiano(create, () => 0.5);
    piano.start();
    vi.advanceTimersByTime(50);
    // Downbeat: bass, arpeggio and a melody note, four partials each.
    expect(ctx.oscillators).toHaveLength(12);
    piano.stop();
    ctx.currentTime = 10;
    vi.advanceTimersByTime(500);
    expect(ctx.oscillators).toHaveLength(12);
    piano.start();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("releases the audio device after the fade-out, unless playing again first", () => {
    const ctx = fakeContext();
    const piano = createPiano(() => ctx, () => 0.5);
    piano.start();
    piano.stop();
    vi.advanceTimersByTime(500);
    piano.start();
    vi.advanceTimersByTime(2000);
    expect(ctx.suspend).not.toHaveBeenCalled();
    piano.stop();
    vi.advanceTimersByTime(900);
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
  });

  it("moves the melody by small steps, never repeating a note", () => {
    expect(nextMelodyNote(76, () => 0)).toBe(71);
    expect(nextMelodyNote(76, () => 0.99)).toBe(81);
  });
});

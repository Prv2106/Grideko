// Background music: an endless, original piano lullaby in A minor, synthesized live with Web Audio.
// Nothing sampled, nothing copyrighted: additive partials through a closing lowpass, in a generated reverb.

const EIGHTH = 60 / 64 / 2; // 64 BPM
const CHORDS = [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [36, 48, 55, 59, 64], [43, 50, 55, 59, 62]]; // Am, F, C, G
const ARPEGGIO = [1, 3, 2, 4, 3, 2, 4, 3];
const MELODY = [69, 71, 72, 74, 76, 79, 81, 83, 84];
const PARTIALS = [[1, 1, "triangle"], [2, 0.32, "sine"], [3, 0.1, "sine"], [4.01, 0.05, "sine"]];
const FADE_OUT = 0.8; // seconds
const mtof = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Next melody note: a small step (at most a fourth) from the last one, never a repeat. */
export function nextMelodyNote(last, random) {
  const near = MELODY.filter((midi) => Math.abs(midi - last) <= 5 && midi !== last);
  return near[Math.floor(random() * near.length)];
}

export function createPiano(createContext = () => new AudioContext(), random = Math.random) {
  let ctx, master, timer, sleep;
  let step = 0, next = 0, last = 76;

  function strike(midi, at, velocity) {
    const frequency = mtof(midi);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.setValueAtTime(Math.min(9000, frequency * 9), at);
    tone.frequency.exponentialRampToValueAtTime(Math.max(250, frequency * 1.6), at + 1.8);
    tone.connect(master);
    for (const [multiple, amplitude, type] of PARTIALS) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const decay = (midi < 55 ? 5 : 3.6) / Math.sqrt(multiple);
      osc.type = type;
      osc.frequency.value = frequency * multiple;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(velocity * amplitude, at + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      osc.connect(gain).connect(tone);
      osc.start(at);
      osc.stop(at + decay + 0.05);
    }
  }

  // One eighth note: bass on the downbeat, a rolling arpeggio, and now and then a melody note.
  function play(at) {
    const beat = step % 8;
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    if (beat === 0) strike(chord[0], at, 0.28);
    strike(chord[ARPEGGIO[beat]], at, beat === 0 ? 0.14 : 0.1);
    if ([0, 3, 5, 6].includes(beat) && random() < (beat === 0 ? 0.8 : 0.4)) {
      last = nextMelodyNote(last, random);
      strike(last, at + (random() < 0.2 ? EIGHTH / 2 : 0), 0.13 + random() * 0.06);
    }
    step++;
  }

  function build() {
    ctx = createContext();
    const length = ctx.sampleRate * 3.2;
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (random() * 2 - 1) * (1 - i / length) ** 3.2;
    }
    const room = ctx.createConvolver();
    room.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    master = ctx.createGain();
    master.connect(ctx.destination);
    master.connect(room).connect(wet).connect(ctx.destination);
  }

  return {
    /** Fades in over two seconds; notes are scheduled a quarter second ahead so timer jitter never shows. */
    start() {
      if (!ctx) build();
      clearTimeout(sleep);
      ctx.resume();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 2);
      next = ctx.currentTime + 0.1;
      clearInterval(timer);
      timer = setInterval(() => {
        while (next < ctx.currentTime + 0.25) { play(next); next += EIGHTH; }
      }, 50);
    },
    /** Fades out; notes already ringing die away under the fade, then the audio device is released. */
    stop() {
      clearInterval(timer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + FADE_OUT);
      sleep = setTimeout(() => ctx.suspend(), FADE_OUT * 1000 + 100);
    },
  };
}

export const piano = createPiano();

// A synthesized drum-motor sound (no samples): towers differ a lot, so this is a plausible
// whirr rather than a recording. Three layers: a low rumble, a faint gear whine with a slow
// wobble, and band-passed noise for the mechanical hiss. The nodes run continuously; the caller
// gates them by ramping the gain of `out`.

export const MOTOR = {
  rumbleHz: 52,
  rumbleCutoffHz: 240,
  whineHz: 330,
  whineWobbleHz: 6.5,
  whineWobbleDepthHz: 9,
  noiseCenterHz: 1100,
};

export function createMotorSound(ctx: BaseAudioContext, out: AudioNode): AudioScheduledSourceNode[] {
  const sources: AudioScheduledSourceNode[] = [];

  const rumble = ctx.createOscillator();
  rumble.type = 'sawtooth';
  rumble.frequency.value = MOTOR.rumbleHz;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = MOTOR.rumbleCutoffHz;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.55;
  rumble.connect(rumbleFilter).connect(rumbleGain).connect(out);
  sources.push(rumble);

  const whine = ctx.createOscillator();
  whine.type = 'triangle';
  whine.frequency.value = MOTOR.whineHz;
  const wobble = ctx.createOscillator();
  wobble.frequency.value = MOTOR.whineWobbleHz;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = MOTOR.whineWobbleDepthHz;
  wobble.connect(wobbleDepth).connect(whine.frequency);
  const whineGain = ctx.createGain();
  whineGain.gain.value = 0.05;
  whine.connect(whineGain).connect(out);
  sources.push(whine, wobble);

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; // deterministic noise
    data[i] = seed / 0x80000000 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.value = MOTOR.noiseCenterHz;
  noiseFilter.Q.value = 0.7;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.06;
  noise.connect(noiseFilter).connect(noiseGain).connect(out);
  sources.push(noise);

  for (const s of sources) s.start();
  return sources;
}

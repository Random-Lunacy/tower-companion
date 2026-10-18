// AudioWorklet shell around SquareRenderer. Receives { times, levels } messages: speaker level
// changes at absolute audio-context times (seconds). A { clear: true } message drops queued edges.

import { SquareRenderer } from './square.ts';

declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

class SpeakerProcessor extends AudioWorkletProcessor {
  private readonly renderer = new SquareRenderer();

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<{ clear?: boolean; times?: Float64Array; levels?: Uint8Array }>) => {
      const m = e.data;
      if (m.clear) this.renderer.clear();
      if (m.times && m.levels) this.renderer.push(Array.from(m.times, (t) => Math.round(t * sampleRate)), m.levels);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0]?.[0];
    if (out) this.renderer.render(out, currentFrame);
    return true;
  }
}

registerProcessor('speaker', SpeakerProcessor);

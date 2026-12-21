interface SoundGraph {
  context: AudioContext;
  master: GainNode;
  buzzGain: GainNode;
  saw: OscillatorNode;
  triangle: OscillatorNode;
  rotorGain: GainNode;
  noise: AudioBuffer;
}

export class SoundEngine {
  private graph?: SoundGraph;
  private unlocking?: Promise<void>;
  private masterVolume = 1;

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    const graph = this.graph;
    if (graph) graph.master.gain.setTargetAtTime(this.masterVolume * 0.55, graph.context.currentTime, 0.02);
  }

  async unlock(): Promise<void> {
    if (this.unlocking) return this.unlocking;
    this.unlocking = this.activate();
    try {
      await this.unlocking;
    } finally {
      this.unlocking = undefined;
    }
  }

  private async activate(): Promise<void> {
    if (!this.graph) {
      const context = new AudioContext();
      const master = new GainNode(context, { gain: this.masterVolume * 0.55 });
      master.connect(context.destination);
      const buzzGain = new GainNode(context, { gain: 0 });
      const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1250, Q: 1.1 });
      const saw = new OscillatorNode(context, { type: 'sawtooth', frequency: 234 });
      const triangle = new OscillatorNode(context, { type: 'triangle', frequency: 241 });
      const triangleGain = new GainNode(context, { gain: 0.53 });
      saw.connect(filter);
      triangle.connect(triangleGain).connect(filter);
      filter.connect(buzzGain).connect(master);

      const rotor = new OscillatorNode(context, { type: 'triangle', frequency: 57 });
      const pulse = new OscillatorNode(context, { type: 'square', frequency: 12 });
      const pulseDepth = new GainNode(context, { gain: 0.42 });
      const rotorGate = new GainNode(context, { gain: 0.52 });
      const rotorGain = new GainNode(context, { gain: 0 });
      pulse.connect(pulseDepth).connect(rotorGate.gain);
      rotor.connect(rotorGate).connect(rotorGain).connect(master);

      const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.14), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      for (const oscillator of [saw, triangle, rotor, pulse]) oscillator.start();
      this.graph = { context, master, buzzGain, saw, triangle, rotorGain, noise };
    }
    if (this.graph.context.state !== 'running') await this.graph.context.resume();
  }

  update(volume: number, time: number, rotorVolume: number): void {
    const graph = this.graph;
    if (!graph || graph.context.state !== 'running') return;
    const now = graph.context.currentTime;
    graph.buzzGain.gain.setTargetAtTime(volume * 0.105, now, 0.045);
    const pitch = 234 + volume * 24 + Math.sin(time * 17) * 5;
    graph.saw.frequency.setTargetAtTime(pitch, now, 0.035);
    graph.triangle.frequency.setTargetAtTime(pitch + 7, now, 0.035);
    graph.rotorGain.gain.setTargetAtTime(rotorVolume * 0.33, now, 0.085);
  }

  slap(hit: boolean): void {
    const graph = this.graph;
    if (!graph || graph.context.state !== 'running') return;
    const { context, master, noise } = graph;
    const now = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const filter = new BiquadFilterNode(context, {
      type: 'bandpass', frequency: hit ? 1250 : 2150, Q: 0.72,
    });
    const envelope = new GainNode(context, { gain: 0.0001 });
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.linearRampToValueAtTime(hit ? 0.47 : 0.23, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    source.connect(filter).connect(envelope).connect(master);
    source.start(now);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }
}

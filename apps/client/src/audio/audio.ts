export class AudioEngine {
  ctx: AudioContext | null = null;
  engineOsc: OscillatorNode | null = null;
  engineGain: GainNode | null = null;
  ambientSrc: AudioBufferSourceNode | null = null;
  ambientGain: GainNode | null = null;
  started = false;

  start() {
    if (this.started) return;
    try {
      this.ctx = new AudioContext();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 60;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.02;
      this.engineOsc.connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
      // ambient noise
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.02;
      this.ambientSrc = this.ctx.createBufferSource();
      this.ambientSrc.buffer = buf;
      this.ambientSrc.loop = true;
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.05;
      this.ambientSrc.connect(this.ambientGain).connect(this.ctx.destination);
      this.ambientSrc.start();
      this.started = true;
    } catch (e) {
      console.warn("audio start failed", e);
    }
  }

  playCollision() {
    if (!this.started || !this.ctx) return;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.2, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.3;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }

  update(speed: number) {
    if (!this.started || !this.engineOsc || !this.engineGain) return;
    const freq = 60 + Math.abs(speed) * 4;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx!.currentTime, 0.1);
    this.engineGain.gain.setTargetAtTime(0.02 + Math.abs(speed) * 0.001, this.ctx!.currentTime, 0.1);
  }

  stop() {
    try { this.engineOsc?.stop(); this.ambientSrc?.stop(); } catch {}
    this.ctx?.close();
    this.started = false;
  }
}

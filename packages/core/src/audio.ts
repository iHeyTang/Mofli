export type AudioSource = MediaStream | HTMLMediaElement | AudioNode;

export interface AudioReactivityOptions {
  /** Envelope smoothing factor in [0, 0.95]. Higher = smoother. Default 0.72. */
  smoothing?: number;
  /** Input gain multiplier for RMS normalization. Default 3.4. */
  gain?: number;
  /** FFT size (power of 2). Default 256. */
  fftSize?: number;
}

export interface AudioReactivityController {
  connect(source: AudioSource, audioContext?: AudioContext): Promise<void>;
  connectMicrophone(): Promise<void>;
  disconnect(): void;
  destroy(): void;
  isActive(): boolean;
}

/**
 * Browser Web Audio envelope + vocal-pulse tracker that feeds real-time normalized
 * audio levels (0..1) into Mofli's `pet.setAudio(level, pulse)`.
 */
export function createAudioReactivity(
  onSample: (level: number, pulse: number) => void,
  options: AudioReactivityOptions = {},
): AudioReactivityController {
  const smoothing = Math.max(0, Math.min(0.95, options.smoothing ?? 0.72));
  const gain = Math.max(0.5, Math.min(12, options.gain ?? 3.4));
  const fftSize = options.fftSize ?? 256;

  let ctx: AudioContext | null = null;
  let ownsContext = false;
  let analyser: AnalyserNode | null = null;
  let sourceNode: AudioNode | null = null;
  let ownedStream: MediaStream | null = null;
  let elementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  let raf = 0;
  let smoothLevel = 0;
  let prevLevel = 0;
  let dead = false;
  let data: Uint8Array<ArrayBuffer> | null = null;

  const stopLoop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const disconnect = () => {
    stopLoop();
    try {
      sourceNode?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    try {
      analyser?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    sourceNode = null;
    analyser = null;
    if (ownedStream) {
      for (const track of ownedStream.getTracks()) track.stop();
      ownedStream = null;
    }
    if (ownsContext && ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      ownsContext = false;
    }
    smoothLevel = 0;
    prevLevel = 0;
    onSample(0, 0);
  };

  const pump = () => {
    if (dead || !analyser || !data) return;
    analyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i]! - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / data.length);
    const raw = Math.max(0, Math.min(1, rms * gain));
    smoothLevel = smoothLevel * smoothing + raw * (1 - smoothing);
    const rise = Math.max(0, raw - prevLevel);
    const pulse = Math.max(0, Math.min(1, rise * 3.8));
    prevLevel = smoothLevel;
    onSample(smoothLevel < 0.015 ? 0 : smoothLevel, pulse < 0.02 ? 0 : pulse);
    raf = requestAnimationFrame(pump);
  };

  const ensureContext = (provided?: AudioContext): AudioContext => {
    if (provided) {
      ctx = provided;
      ownsContext = false;
      return ctx;
    }
    if (ctx) return ctx;
    const AudioCtx =
      typeof window !== "undefined"
        ? (window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext)
        : undefined;
    if (!AudioCtx) {
      throw new Error("Web Audio API is not available in this environment");
    }
    ctx = new AudioCtx();
    ownsContext = true;
    return ctx;
  };

  const connect = async (source: AudioSource, audioContext?: AudioContext) => {
    if (dead) return;
    disconnect();
    const audioCtx = ensureContext(audioContext);
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.smoothingTimeConstant = 0.5;
    data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    if (typeof MediaStream !== "undefined" && source instanceof MediaStream) {
      sourceNode = audioCtx.createMediaStreamSource(source);
      sourceNode.connect(analyser);
    } else if (
      typeof HTMLMediaElement !== "undefined" &&
      source instanceof HTMLMediaElement
    ) {
      let elNode = elementSources.get(source);
      if (!elNode) {
        elNode = audioCtx.createMediaElementSource(source);
        elementSources.set(source, elNode);
      }
      sourceNode = elNode;
      sourceNode.connect(analyser);
      // Keep audio audible to speakers when observing an <audio>/<video> element
      sourceNode.connect(audioCtx.destination);
    } else {
      sourceNode = source as AudioNode;
      sourceNode.connect(analyser);
    }
    raf = requestAnimationFrame(pump);
  };

  const connectMicrophone = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error("Microphone access (mediaDevices.getUserMedia) is unavailable");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (dead) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    await connect(stream);
    ownedStream = stream;
  };

  return {
    connect,
    connectMicrophone,
    disconnect,
    destroy() {
      dead = true;
      disconnect();
    },
    isActive: () => Boolean(analyser && !dead),
  };
}

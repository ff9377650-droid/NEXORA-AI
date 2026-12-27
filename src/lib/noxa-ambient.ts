export function startAmbient(name: string): () => void {
  const context = new AudioContext();
  const gain = context.createGain();
  const filter = context.createBiquadFilter();

  const settings: Record<string, { type: BiquadFilterType; frequency: number; volume: number }> = {
    Rain: { type: "lowpass", frequency: 1800, volume: 0.35 },
    Ocean: { type: "lowpass", frequency: 550, volume: 0.55 },
    Forest: { type: "bandpass", frequency: 1200, volume: 0.25 },
    Night: { type: "highpass", frequency: 2200, volume: 0.18 },
    Wind: { type: "lowpass", frequency: 350, volume: 0.5 },
    Fireplace: { type: "bandpass", frequency: 750, volume: 0.3 }
  };

  const setting = settings[name] ?? settings.Rain;
  const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  filter.type = setting.type;
  filter.frequency.value = setting.frequency;
  gain.gain.value = setting.volume;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);

  source.start();

  if (name === "Night") {
    const tone = context.createOscillator();
    const toneGain = context.createGain();
    tone.type = "sine";
    tone.frequency.value = 4200;
    toneGain.gain.value = 0.025;
    tone.connect(toneGain);
    toneGain.connect(context.destination);
    tone.start();

    return () => {
      source.stop();
      tone.stop();
      void context.close();
    };
  }

  return () => {
    source.stop();
    void context.close();
  };
}

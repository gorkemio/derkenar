const peaksCache = new Map<string, number[]>();

export function buildFallbackPeaks(seedKey: string, barCount = 72): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const offset = (hash >>> 0) % 100;

  return Array.from({ length: barCount }, (_, i) => {
    const t = i / (barCount - 1);
    const envelope = Math.sin(t * Math.PI) * 0.35 + 0.65;
    const wave =
      0.38 +
      0.28 * Math.sin((i + offset) * 0.48) +
      0.18 * Math.cos((i + offset) * 0.21) +
      0.12 * Math.sin(i * 0.87);
    return Math.min(1, Math.max(0.14, Math.abs(wave) * envelope));
  });
}

/**
 * Decodes a real WAV/audio URL via Web Audio API into normalized amplitude peaks (0.1..1.0)
 * so the studio waveform reflects actual speech cadence and pauses.
 */
export async function extractAudioPeaks(
  audioUrl: string,
  barCount = 72,
  signal?: AbortSignal,
): Promise<number[]> {
  const cacheKey = `${audioUrl}#${barCount}`;
  const cached = peaksCache.get(cacheKey);
  if (cached) return cached;

  const response = await fetch(audioUrl, { signal });
  if (!response.ok) {
    throw new Error(`Ses dalgası okunamadı (${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return buildFallbackPeaks(audioUrl, barCount);
  }

  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const rawPeaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      // RMS gives a more natural voice envelope than absolute single-sample spikes
      let sumSquares = 0;
      const step = Math.max(1, Math.floor((end - start) / 200));
      let count = 0;
      for (let j = start; j < end; j += step) {
        const sample = channelData[j];
        sumSquares += sample * sample;
        count += 1;
      }
      const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
      rawPeaks.push(rms);
    }

    const maxPeak = Math.max(...rawPeaks, 0.001);
    const normalized = rawPeaks.map((v) =>
      Math.min(1, Math.max(0.1, Math.pow(v / maxPeak, 0.72))),
    );
    peaksCache.set(cacheKey, normalized);
    return normalized;
  } finally {
    await ctx.close().catch(() => {});
  }
}

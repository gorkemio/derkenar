import type { PodcastLine, VoiceId } from '../shared/types.js';

export const PCM_SAMPLE_RATE = 48_000;
export const PCM_CHANNELS = 1;
export const PCM_BITS_PER_SAMPLE = 16;
export const PCM_BYTES_PER_SAMPLE = PCM_BITS_PER_SAMPLE / 8;
export const PCM_BYTES_PER_SECOND = PCM_SAMPLE_RATE * PCM_CHANNELS * PCM_BYTES_PER_SAMPLE;

export interface RawSpeechSegment {
  speaker: string;
  voice: VoiceId;
  text: string;
  pcm: Buffer;
}

export interface BuiltWavAudio {
  wavBuffer: Buffer;
  durationSec: number;
  timeline: PodcastLine[];
}

function roundSec(seconds: number): number {
  return Math.round(seconds * 100) / 100;
}

export function createWavHeader(dataByteLength: number): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataByteLength, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (linear PCM)
  header.writeUInt16LE(PCM_CHANNELS, 22);
  header.writeUInt32LE(PCM_SAMPLE_RATE, 24);
  header.writeUInt32LE(PCM_BYTES_PER_SECOND, 28);
  header.writeUInt16LE(PCM_CHANNELS * PCM_BYTES_PER_SAMPLE, 32); // BlockAlign
  header.writeUInt16LE(PCM_BITS_PER_SAMPLE, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataByteLength, 40);
  return header;
}

export function buildWavFromSegments(
  segments: readonly RawSpeechSegment[],
  gapMs = 350,
): BuiltWavAudio {
  const gapFrames = Math.max(0, Math.round((PCM_SAMPLE_RATE * gapMs) / 1000));
  const gapByteLength = gapFrames * PCM_CHANNELS * PCM_BYTES_PER_SAMPLE;
  const gapBuffer = gapByteLength > 0 ? Buffer.alloc(gapByteLength) : Buffer.alloc(0);

  const chunks: Buffer[] = [];
  const timeline: PodcastLine[] = [];
  let cursorBytes = 0;

  segments.forEach((segment, idx) => {
    // Guarantee sample alignment (2 bytes per 16-bit mono frame)
    const alignedLength = segment.pcm.byteLength - (segment.pcm.byteLength % PCM_BYTES_PER_SAMPLE);
    const pcmAligned =
      alignedLength === segment.pcm.byteLength
        ? segment.pcm
        : segment.pcm.subarray(0, alignedLength);

    const startSec = roundSec(cursorBytes / PCM_BYTES_PER_SECOND);
    cursorBytes += pcmAligned.byteLength;
    const endSec = roundSec(cursorBytes / PCM_BYTES_PER_SECOND);

    chunks.push(pcmAligned);
    timeline.push({
      index: idx,
      speaker: segment.speaker,
      voice: segment.voice,
      text: segment.text,
      startSec,
      endSec,
    });

    if (idx < segments.length - 1 && gapBuffer.byteLength > 0) {
      chunks.push(gapBuffer);
      cursorBytes += gapBuffer.byteLength;
    }
  });

  const header = createWavHeader(cursorBytes);
  const wavBuffer = Buffer.concat([header, ...chunks], 44 + cursorBytes);

  return {
    wavBuffer,
    durationSec: roundSec(cursorBytes / PCM_BYTES_PER_SECOND),
    timeline,
  };
}

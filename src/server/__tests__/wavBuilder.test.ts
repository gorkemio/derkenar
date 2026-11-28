import { describe, expect, it } from 'vitest';
import {
  buildWavFromSegments,
  PCM_BYTES_PER_SECOND,
  PCM_SAMPLE_RATE,
} from '../wavBuilder.js';

describe('wavBuilder', () => {
  it('stitches 48kHz mono PCM segments with silence gaps and exact timestamps', () => {
    // 1.0 sec of audio for first segment, 0.5 sec for second segment
    const seg1Pcm = Buffer.alloc(PCM_BYTES_PER_SECOND, 0x11);
    const seg2Pcm = Buffer.alloc(PCM_BYTES_PER_SECOND / 2, 0x22);

    const built = buildWavFromSegments(
      [
        { speaker: 'Deniz', voice: 'deniz', text: 'Merhaba!', pcm: seg1Pcm },
        { speaker: 'Emre', voice: 'emre', text: 'Hoş bulduk.', pcm: seg2Pcm },
      ],
      500,
    );

    // RIFF/WAVE header verification
    expect(built.wavBuffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(built.wavBuffer.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(built.wavBuffer.readUInt16LE(20)).toBe(1); // PCM
    expect(built.wavBuffer.readUInt16LE(22)).toBe(1); // mono
    expect(built.wavBuffer.readUInt32LE(24)).toBe(PCM_SAMPLE_RATE);
    expect(built.wavBuffer.readUInt16LE(34)).toBe(16); // 16-bit

    const expectedDataBytes = PCM_BYTES_PER_SECOND + PCM_BYTES_PER_SECOND / 2 + PCM_BYTES_PER_SECOND / 2;
    expect(built.wavBuffer.readUInt32LE(40)).toBe(expectedDataBytes);
    expect(built.wavBuffer.byteLength).toBe(44 + expectedDataBytes);
    expect(built.durationSec).toBe(2);

    expect(built.timeline).toEqual([
      { index: 0, speaker: 'Deniz', voice: 'deniz', text: 'Merhaba!', startSec: 0, endSec: 1 },
      { index: 1, speaker: 'Emre', voice: 'emre', text: 'Hoş bulduk.', startSec: 1.5, endSec: 2 },
    ]);
  });

  it('aligns odd-length PCM buffers safely without throwing', () => {
    const oddPcm = Buffer.alloc(101, 0x05);
    const built = buildWavFromSegments([
      { speaker: 'Ece', voice: 'ece', text: 'Test', pcm: oddPcm },
    ]);
    expect(built.wavBuffer.readUInt32LE(40)).toBe(100);
    expect(built.wavBuffer.byteLength).toBe(144);
  });
});

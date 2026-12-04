import { describe, expect, it } from 'vitest';
import { pickRecorderMime } from './engine';

describe('pickRecorderMime', () => {
  it('returns a string and never throws, with or without MediaRecorder', () => {
    expect(typeof pickRecorderMime()).toBe('string');
    // in a node test env MediaRecorder is undefined -> graceful ''
    if (typeof MediaRecorder === 'undefined') expect(pickRecorderMime()).toBe('');
  });

  it('only claims codecs MediaRecorder actually supports', () => {
    const mime = pickRecorderMime();
    if (typeof MediaRecorder !== 'undefined' && mime) {
      expect(MediaRecorder.isTypeSupported(mime)).toBe(true);
      expect(mime.startsWith('video/webm')).toBe(true);
    }
  });
});

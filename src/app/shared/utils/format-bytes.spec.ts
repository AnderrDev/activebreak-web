import { formatBytes } from './format-bytes';

describe('formatBytes', () => {
  it('formats sizes with the right unit', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB');
    expect(formatBytes(18.4 * 1024 * 1024)).toBe('18,4 MB');
  });
});

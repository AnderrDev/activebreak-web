import { parseAccept, validateFile } from './file-rules';

const MB = 1024 * 1024;

describe('file rules', () => {
  it('parseAccept splits and trims mime types', () => {
    expect(parseAccept('video/mp4, video/webm')).toEqual(['video/mp4', 'video/webm']);
    expect(parseAccept('')).toEqual([]);
  });

  it('accepts a file of an allowed type within the limit', () => {
    expect(
      validateFile({ type: 'video/mp4', size: 50 * MB }, ['video/mp4', 'video/webm'], 50 * MB),
    ).toBeNull();
  });

  it('rejects other types naming the allowed ones in Spanish', () => {
    const message = validateFile(
      { type: 'video/quicktime', size: MB },
      ['video/mp4', 'video/webm'],
      50 * MB,
    );
    expect(message).toBe('Formato no permitido: el archivo debe ser MP4 o WebM.');
  });

  it('rejects files over the limit', () => {
    const message = validateFile(
      { type: 'video/webm', size: 50 * MB + 1 },
      ['video/webm'],
      50 * MB,
    );
    expect(message).toBe('El archivo debe pesar como máximo 50 MB.');
  });
});

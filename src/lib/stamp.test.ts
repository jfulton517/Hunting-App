import { describe, expect, it } from 'vitest';
import { parseFilenameTime, parseStamp } from './stamp';

const NOW = Date.UTC(2026, 10, 26, 18);

describe('trail-cam info strip parsing', () => {
  it('reads a typical Browning strip', () => {
    const r = parseStamp('BROWNING  31°F -1°C  11/24/2026  06:52:13 AM', NOW)!;
    expect(r.local).toBe('2026-11-24T06:52');
    expect(r.tempF).toBe(31);
  });

  it('handles PM, two-digit years and noon/midnight', () => {
    expect(parseStamp('45F 11/20/26 4:37 PM', NOW)!.local).toBe('2026-11-20T16:37');
    expect(parseStamp('11/20/2026 12:05 AM', NOW)!.local).toBe('2026-11-20T00:05');
    expect(parseStamp('11/20/2026 12:05 PM', NOW)!.local).toBe('2026-11-20T12:05');
  });

  it('handles 24-hour and ISO formats and Celsius only', () => {
    const r = parseStamp('2026-11-19 17:44:02  -3°C', NOW)!;
    expect(r.local).toBe('2026-11-19T17:44');
    expect(r.tempF).toBe(27);
  });

  it('repairs common OCR digit mistakes', () => {
    const r = parseStamp('3lF  1l/2O/2O26  O6:5S:13 AM', NOW)!;
    expect(r.local).toBe('2026-11-20T06:55');
  });

  it('rejects junk and impossible dates', () => {
    expect(parseStamp('BROWNING STRIKE FORCE', NOW)).toBeNull();
    expect(parseStamp('13/45/2026 06:00', NOW)).toBeNull();
    expect(parseStamp('11/24/2031 06:52 AM', NOW)).toBeNull(); // future
    expect(parseStamp('11/24/2026', NOW)).toBeNull(); // no time
  });

  it('reads other brands and layouts', () => {
    // Moultrie-style
    expect(parseStamp('MOULTRIE 42°F 6°C  ●  11/23/2026 05:14 PM  CAM 2', NOW)!.local).toBe('2026-11-23T17:14');
    // Bushnell-style dashes, 24-hour
    expect(parseStamp('52F 11C  11-21-2026 17:03:44', NOW)!.local).toBe('2026-11-21T17:03');
    // SPYPOINT-style with temp first
    const sp = parseStamp('-4°C  2026/11/22  06:41', NOW)!;
    expect(sp.local).toBe('2026-11-22T06:41');
    expect(sp.tempF).toBe(25);
    // Reconyx-style with event counter
    expect(parseStamp('RECONYX  M 3/10  11/18/2026 21:07:55  38°F', NOW)!.local).toBe('2026-11-18T21:07');
    // Month names
    expect(parseStamp('NOV 24 2026 06:52 AM 31F', NOW)!.local).toBe('2026-11-24T06:52');
    expect(parseStamp('24 Nov 2026 18:30', NOW)!.local).toBe('2026-11-24T18:30');
  });

  it("follows the camera's date format", () => {
    // 03/11/2026 is March 11 (MDY) or 3 November (DMY)
    expect(parseStamp('03/11/2026 06:00', NOW, 'MDY')!.local).toBe('2026-03-11T06:00');
    expect(parseStamp('03/11/2026 06:00', NOW, 'DMY')!.local).toBe('2026-11-03T06:00');
    expect(parseStamp('03/11/2026 06:00', NOW, 'auto')!.local).toBe('2026-03-11T06:00');
    // Day-first stamps are caught automatically when the day is over 12
    expect(parseStamp('24/11/2026 06:00', NOW)!.local).toBe('2026-11-24T06:00');
  });

  it('reads times from file names', () => {
    expect(parseFilenameTime('IMG_20261124_065213.jpg', NOW)).toBe('2026-11-24T06:52');
    expect(parseFilenameTime('2026-11-24 06-52-13.JPG', NOW)).toBe('2026-11-24T06:52');
    expect(parseFilenameTime('Ridge cam 2026-11-24T18.05.jpg', NOW)).toBe('2026-11-24T18:05');
    expect(parseFilenameTime('PICT0001.JPG', NOW)).toBeNull();
    expect(parseFilenameTime('IMG_0533.png', NOW)).toBeNull();
    expect(parseFilenameTime('20291124_065213.jpg', NOW)).toBeNull(); // future
  });
});

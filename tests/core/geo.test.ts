import { describe, expect, it } from 'vitest';
import { haversineMeters, parseTimelineLatLng } from '../../src/core/geo';

describe('parseTimelineLatLng (SRC-02)', () => {
  it('parses the degree-sign format used by Google Timeline', () => {
    expect(parseTimelineLatLng('12.3456789°, -45.6789012°')).toEqual({ lat: 12.3456789, lng: -45.6789012 });
  });

  it('rejects malformed or out-of-range input', () => {
    expect(parseTimelineLatLng('12.34, abc')).toBeNull();
    expect(parseTimelineLatLng('95.0°, 10.0°')).toBeNull();
  });
});

describe('haversineMeters', () => {
  it('measures one degree of latitude as about 111.2 km', () => {
    expect(haversineMeters({ lat: 10, lng: 20 }, { lat: 11, lng: 20 })).toBeCloseTo(111_195, -1);
  });
});

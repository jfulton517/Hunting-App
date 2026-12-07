import { afterEach, describe, expect, it, vi } from 'vitest';
import { assessorLink, fromTnFeature, landUseLabel, parcelAt } from './parcels';

// A real Maury County parcel as the Comptroller returns it (outline trimmed).
const feature = {
  attributes: {
    GISLINK: '060099    04104',
    LU_ACRES: 709.89364611,
    LU_CLASSIFICATION: '31',
    ADDRESS: '922 IRON BRIDGE RD',
    COUNTY: 'MAURY',
    LINK: 'https://www.assessment.cot.tn.gov/TPAD/Parcel/GIS?GISlink=060099    04104',
    APPRAISAL: 1250000,
  },
  geometry: { rings: [[[-87.0, 35.6], [-87.01, 35.6], [-87.01, 35.61], [-87.0, 35.6]]] },
};

afterEach(() => vi.restoreAllMocks());

describe('parcels', () => {
  it('labels land-use codes', () => {
    expect(landUseLabel('62')).toBe('Agricultural tract');
    expect(landUseLabel('73')).toBe('Timber tract');
    expect(landUseLabel('2')).toBe('Home on 5+ acres');
    expect(landUseLabel('99')).toBe('');
    expect(landUseLabel(null)).toBe('');
  });

  it('reads a Comptroller parcel', () => {
    const p = fromTnFeature(feature);
    expect(p).toMatchObject({ address: '922 Iron Bridge Rd', county: 'Maury', acres: 709.9, landUse: 'Public use', appraisal: 1250000, parcelId: '060099 04104' });
    expect(p.recordUrl).toBe('https://www.assessment.cot.tn.gov/TPAD/Parcel/GIS?GISlink=060099%20%20%20%2004104');
    // GeoJSON-style [lon, lat] flipped to Leaflet [lat, lon]
    expect(p.rings[0][1]).toEqual([35.6, -87.01]);
  });

  it('ignores record links to other sites', () => {
    expect(fromTnFeature({ ...feature, attributes: { ...feature.attributes, LINK: 'https://evil.example/x' } }).recordUrl).toBeNull();
  });

  it('links to the right county property search', () => {
    expect(assessorLink('Rutherford County')).toEqual({ url: 'https://secured.rutherfordcountytn.gov/OFS/WP/Home', label: 'Rutherford County property search' });
    expect(assessorLink('Davidson')).toMatchObject({ label: 'Davidson County property search' });
    // A county we don't have a direct page for falls back to the state portal.
    expect(assessorLink('Hickman County')).toEqual({ url: 'https://assessment.cot.tn.gov/TPAD', label: 'Tennessee property search' });
    expect(assessorLink(null)).toMatchObject({ url: 'https://assessment.cot.tn.gov/TPAD' });
  });

  it('looks up Tennessee only, and handles counties the state lacks', async () => {
    expect(await parcelAt(40, -100)).toEqual({ kind: 'none', reason: 'not-covered' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ features: [feature] })));
    const hit = await parcelAt(35.6, -87.0);
    expect(hit.kind).toBe('found');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ features: [] })));
    expect(await parcelAt(35.95, -86.2)).toEqual({ kind: 'none', reason: 'no-parcel' });
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('offline'));
    expect(await parcelAt(35.95, -86.2)).toEqual({ kind: 'error' });
  });
});

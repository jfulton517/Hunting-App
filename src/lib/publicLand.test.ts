import { describe, expect, it } from 'vitest';
import { classify, CLASS_SQL } from './publicLand';

const fee = { Category: 'Fee', Pub_Access: 'OA' };

describe('public hunting land classes', () => {
  it('WMAs and state game lands', () => {
    // Real PAD-US record: Catoosa WMA (TWRA)
    expect(classify({ ...fee, Pub_Access: 'RA', Mang_Name: 'SFW', Mang_Type: 'STAT', Des_Tp: 'SCA', Loc_Ds: 'Wildlife Management Area', Loc_Nm: 'Catoosa Wildlife Management Area' })).toBe('wma');
    expect(classify({ ...fee, Mang_Name: 'SFW', Mang_Type: 'STAT', Des_Tp: 'SCA', Loc_Ds: 'State Game Land' })).toBe('wma');
    // A WMA on Corps or TVA land, named as a WMA, still counts as a WMA
    expect(classify({ ...fee, Mang_Name: 'USACE', Mang_Type: 'FED', Des_Tp: 'REC', Loc_Nm: 'Percy Priest Wildlife Management Area' })).toBe('wma');
  });

  it('refuges, sanctuaries and preserves are never WMAs', () => {
    expect(classify({ ...fee, Mang_Name: 'FWS', Mang_Type: 'FED', Des_Tp: 'NWR', Loc_Nm: 'Reelfoot National Wildlife Refuge' })).toBe('check');
    expect(classify({ ...fee, Mang_Name: 'SFW', Mang_Type: 'STAT', Loc_Ds: 'Wildlife Refuge Area', Loc_Nm: 'Smith State Game Refuge' })).toBe('check');
    expect(classify({ ...fee, Mang_Name: 'SFW', Mang_Type: 'STAT', Loc_Ds: 'Fish Hatchery', Loc_Nm: 'Erwin Hatchery' })).toBe('nohunt');
    // State nature preserves and sanctuaries aren't hunting land
    expect(classify({ ...fee, Mang_Name: 'SDNR', Mang_Type: 'STAT', Des_Tp: 'SCA', Loc_Nm: 'Bouteloua Barrens State Nature Preserve' })).toBe('nohunt');
  });

  it('map tile URLs stay under the server limit', () => {
    const dl = JSON.stringify(Object.values(CLASS_SQL).map((sql, i) => ({ id: i, source: { type: 'mapLayer', mapLayerId: 0 }, definitionExpression: sql, drawingInfo: { renderer: { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSSolid', color: [52, 199, 89, 105], outline: { type: 'esriSLS', style: 'esriSLSDash', color: [52, 199, 89, 240], width: 1.8 } } } } })));
    expect(encodeURIComponent(dl).length + 600).toBeLessThan(8000);
  });

  it('national forests, grasslands and BLM are open to hunting', () => {
    expect(classify({ ...fee, Mang_Name: 'USFS', Mang_Type: 'FED', Des_Tp: 'NF', Loc_Ds: 'NF' })).toBe('open');
    expect(classify({ ...fee, Mang_Name: 'BLM', Mang_Type: 'FED', Des_Tp: 'PUB' })).toBe('open');
  });

  it('refuges, Corps, TVA and military need a rules check', () => {
    expect(classify({ ...fee, Mang_Name: 'USACE', Mang_Type: 'FED', Des_Tp: 'REC', Loc_Ds: 'Recreation Area', Loc_Nm: 'J. PERCY PRIEST' })).toBe('check');
    expect(classify({ ...fee, Mang_Name: 'FWS', Mang_Type: 'FED', Des_Tp: 'NWR' })).toBe('check');
    expect(classify({ ...fee, Mang_Name: 'DOD', Mang_Type: 'FED', Des_Tp: 'MIL' })).toBe('check');
  });

  it('parks, preserves and fishing sites are not hunting land', () => {
    expect(classify({ ...fee, Mang_Name: 'NPS', Mang_Type: 'FED', Des_Tp: 'NP', Loc_Ds: 'National Park' })).toBe('nohunt');
    expect(classify({ ...fee, Mang_Name: 'SPR', Mang_Type: 'STAT', Des_Tp: 'SP' })).toBe('nohunt');
    expect(classify({ ...fee, Mang_Name: 'CITY', Mang_Type: 'LOC', Des_Tp: 'LP' })).toBe('nohunt');
    expect(classify({ ...fee, Mang_Name: 'NGO', Mang_Type: 'NGO', Des_Tp: 'PCON', Loc_Nm: 'Smith Wildlife Area Preserve' })).toBe('nohunt');
    expect(classify({ ...fee, Mang_Name: 'SFW', Mang_Type: 'STAT', Des_Tp: 'ACC', Loc_Ds: 'Fishing Access Site' })).toBe('nohunt');
  });

  it('private easements and closed land are never shown as public', () => {
    expect(classify({ Category: 'Easement', Pub_Access: 'XA', Mang_Name: 'NGO', Mang_Type: 'NGO', Des_Tp: 'CONE' })).toBe('private');
    expect(classify({ ...fee, Pub_Access: 'XA', Mang_Name: 'SFW', Mang_Type: 'STAT', Loc_Ds: 'Wildlife Management Area' })).toBe('private');
  });

  it('map filters only draw public (Fee) land the public can enter', () => {
    for (const sql of Object.values(CLASS_SQL)) {
      expect(sql).toContain("Category = 'Fee'");
      expect(sql).toContain("Pub_Access IN ('OA','RA','UK')");
    }
    expect(CLASS_SQL.wma).toContain("Mang_Name NOT IN ('NPS','SPR','CITY','CNTY')");
    // A WMA is drawn only as a WMA, never also as "open" or "check rules"
    expect(CLASS_SQL.open).toContain('AND NOT (');
    expect(CLASS_SQL.check).toContain('AND NOT (');
  });
});

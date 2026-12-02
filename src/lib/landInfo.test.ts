import { describe, expect, it } from 'vitest';
import { REFUGE_RULES_URL, regLinks } from './huntRegs';
import { fromPadus, fromTwra, landPopupHtml } from './landInfo';
import { minAcres } from './publicLand';

describe('public land info', () => {
  it('a state WMA (PAD-US) is labeled a WMA with state rules and a search link', () => {
    const i = fromPadus({ Category: 'Fee', Pub_Access: 'OA', Mang_Name: 'SFW', Mang_Type: 'STAT', Des_Tp: 'SCA', Loc_Ds: 'Wildlife Management Area', Loc_Nm: 'Mill Creek Wildlife Management Area', Loc_Mang: 'Kentucky Department of Fish and Wildlife Resources', GIS_Acres: 2200.4, State_Nm: 'KY' });
    expect(i.isWma).toBe(true);
    expect(i.type).toBe('Wildlife Management Area');
    expect(i.manager).toContain('Kentucky');
    expect(i.acres).toBe(2200);
    expect(i.links.map((l) => l.url)).toEqual(['https://fw.ky.gov/', expect.stringContaining('google.com/search?q=Mill%20Creek%20Wildlife%20Management%20Area%20Kentucky%20hunting%20regulations')]);
  });

  it('national forest and refuge get the right type and rules', () => {
    const nf = fromPadus({ Category: 'Fee', Pub_Access: 'OA', Mang_Name: 'USFS', Mang_Type: 'FED', Des_Tp: 'NF', Loc_Ds: 'NF', Loc_Nm: 'Daniel Boone National Forest', State_Nm: 'KY' });
    expect(nf.isWma).toBe(false);
    expect(nf.type).toBe('National Forest');
    expect(nf.status).toMatch(/Open to hunting/);
    const nwr = fromPadus({ Category: 'Fee', Pub_Access: 'RA', Mang_Name: 'FWS', Mang_Type: 'FED', Des_Tp: 'NWR', Loc_Nm: 'Reelfoot National Wildlife Refuge', State_Nm: 'KY' });
    expect(nwr.type).toBe('National Wildlife Refuge');
    expect(nwr.links[0].url).toBe(REFUGE_RULES_URL);
  });

  it('parks get no hunting links', () => {
    const np = fromPadus({ Category: 'Fee', Pub_Access: 'OA', Mang_Name: 'NPS', Mang_Type: 'FED', Des_Tp: 'NP', Loc_Nm: 'Mammoth Cave National Park', State_Nm: 'KY' });
    expect(np.huntable).toBe(false);
    expect(np.links).toEqual([]);
  });

  it('TWRA areas link to TWRA’s page for that area', () => {
    const i = fromTwra({ kind: 'hunt', name: 'Catoosa WMA', type: 'WMA', manager: 'TWRA', acres: 77518, region: 3, link: 'https://www.tn.gov/content/tn/twra/wildlife-management-areas/cumberland-plateau-r3/catoosa-wma.html', advice: 'Open to hunting.' });
    expect(i.isWma).toBe(true);
    expect(i.type).toBe('Wildlife Management Area');
    expect(i.links[0]).toEqual({ label: 'TWRA page for this area', url: expect.stringContaining('catoosa-wma.html') });
  });

  it('popup text is escaped', () => {
    const html = landPopupHtml([{ ...fromTwra({ kind: 'hunt', name: '<b>x</b>', type: 'WMA', manager: '', acres: null, region: null, link: null, advice: '' }) }]);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<b>x</b>');
    expect(landPopupHtml([])).toContain('Treat it as private');
  });

  it('every state has an agency link, and small parcels hide when zoomed out', () => {
    expect(regLinks({ name: 'X', state: 'WY' })[0].url).toBe('https://wgfd.wyo.gov/');
    expect(minAcres(7)).toBeGreaterThan(minAcres(9));
    expect(minAcres(12)).toBe(0);
  });
});

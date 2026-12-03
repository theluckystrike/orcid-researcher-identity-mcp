import { describe, expect, it } from 'vitest';
import {
  getResearcherEmployments,
  getResearcherFunding,
  getResearcherProfile,
  getResearcherWorks,
  InputError,
  normalizeOrcid,
  searchResearchers,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const SEARCH_JSON = JSON.stringify({
  'num-found': 1,
  result: [{ 'orcid-identifier': { uri: 'https://orcid.org/0000-0002-1825-0097', path: '0000-0002-1825-0097' } }],
});

const PERSON_JSON = JSON.stringify({
  name: { 'given-names': { value: 'Josiah' }, 'family-name': { value: 'Carberry' }, 'credit-name': null },
  biography: { content: 'Professor of Psychoceramics.' },
  keywords: { keyword: [{ content: 'psychoceramics' }] },
  'researcher-urls': { 'researcher-url': [{ 'url-name': 'Homepage', url: { value: 'https://example.edu/carberry' } }] },
  emails: { email: [] },
  'external-identifiers': { 'external-identifier': [{ 'external-id-type': 'Scopus Author ID', 'external-id-value': '123456' }] },
  addresses: { address: [{ country: { value: 'US' } }] },
});

const WORKS_JSON = JSON.stringify({
  group: [
    {
      'external-ids': { 'external-id': [{ 'external-id-type': 'doi', 'external-id-value': '10.5555/12345680' }] },
      'work-summary': [
        {
          title: { title: { value: 'Toward a Unified Theory of High-Energy Metaphysics' } },
          type: 'journal-article',
          'journal-title': { value: 'Journal of Psychoceramics' },
          'publication-date': { year: { value: '2008' }, month: { value: '11' } },
          url: { value: 'https://doi.org/10.5555/12345680' },
        },
      ],
    },
  ],
});

const EMPLOYMENTS_JSON = JSON.stringify({
  'affiliation-group': [
    {
      summaries: [
        {
          'employment-summary': {
            organization: { name: 'Brown University', address: { city: 'Providence', region: 'RI', country: 'US' } },
            'department-name': 'Psychoceramics',
            'role-title': 'Professor',
            'start-date': { year: { value: '1929' } },
            'end-date': null,
          },
        },
      ],
    },
  ],
});

const FUNDINGS_JSON = JSON.stringify({
  group: [
    {
      'external-ids': { 'external-id': [{ 'external-id-type': 'grant_number', 'external-id-value': 'NSF-2026-001' }] },
      'funding-summary': [
        {
          title: { title: { value: 'Cracked Pots Research Initiative' } },
          type: 'grant',
          organization: { name: 'National Science Foundation', address: { country: 'US' } },
          'start-date': { year: { value: '2025' } },
          'end-date': { year: { value: '2028' } },
        },
      ],
    },
  ],
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('/search/?')) return SEARCH_JSON;
  if (url.endsWith('/person')) return PERSON_JSON;
  if (url.endsWith('/works')) return WORKS_JSON;
  if (url.endsWith('/employments')) return EMPLOYMENTS_JSON;
  if (url.endsWith('/fundings')) return FUNDINGS_JSON;
  throw new Error(`Unexpected URL: ${url}`);
};

describe('orcid-researcher-identity-mcp', () => {
  it('registers all 5 expected tools', () => {
    expect(TOOL_INFO.map((t) => t.name)).toEqual([
      'search_researchers',
      'get_researcher_profile',
      'get_researcher_works',
      'get_researcher_employments',
      'get_researcher_funding',
    ]);
  });

  it('normalizeOrcid strips URL prefix and validates checksum format', () => {
    expect(normalizeOrcid('https://orcid.org/0000-0002-1825-0097')).toBe('0000-0002-1825-0097');
    expect(() => normalizeOrcid('not-an-orcid')).toThrow(InputError);
  });

  it('searchResearchers builds structured Lucene query and parses hits', async () => {
    const res = await searchResearchers(mockFetch, { family_name: 'Carberry', given_names: 'Josiah', rows: 5 });
    expect(res.num_found).toBe(1);
    expect(res.results[0].orcid_id).toBe('0000-0002-1825-0097');
    expect(res.query).toContain('family-name:Carberry');
  });

  it('searchResearchers rejects empty filter input', async () => {
    await expect(searchResearchers(mockFetch, {})).rejects.toThrow(InputError);
  });

  it('getResearcherProfile returns biography, keywords, and external IDs', async () => {
    const res = await getResearcherProfile(mockFetch, { orcid: '0000-0002-1825-0097' });
    expect(res.display_name).toBe('Josiah Carberry');
    expect(res.keywords).toEqual(['psychoceramics']);
    expect(res.countries).toEqual(['US']);
  });

  it('getResearcherWorks extracts DOI, journal, and publication date', async () => {
    const res = await getResearcherWorks(mockFetch, { orcid: '0000-0002-1825-0097', limit: 10 });
    expect(res.total_works).toBe(1);
    expect(res.works[0].doi).toBe('10.5555/12345680');
    expect(res.works[0].publication_date).toBe('2008-11');
  });

  it('getResearcherEmployments parses affiliation organization and role', async () => {
    const res = await getResearcherEmployments(mockFetch, { orcid: '0000-0002-1825-0097' });
    expect(res.total_employments).toBe(1);
    expect(res.employments[0].organization).toBe('Brown University');
    expect(res.employments[0].role_title).toBe('Professor');
  });

  it('getResearcherFunding parses grant title, funder, and grant number', async () => {
    const res = await getResearcherFunding(mockFetch, { orcid: '0000-0002-1825-0097' });
    expect(res.total_fundings).toBe(1);
    expect(res.fundings[0].organization).toBe('National Science Foundation');
    expect(res.fundings[0].grant_ids[0].value).toBe('NSF-2026-001');
  });

  it('getResearcherWorks rejects invalid ORCID', async () => {
    await expect(getResearcherWorks(mockFetch, { orcid: '12345' })).rejects.toThrow(InputError);
  });

  it('getResearcherFunding rejects out-of-range limit', async () => {
    await expect(getResearcherFunding(mockFetch, { orcid: '0000-0002-1825-0097', limit: 200 })).rejects.toThrow(InputError);
  });

  it('normalizeProtocolVersion clamps 2026-07-28 to SDK version', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const norm = normalizeProtocolVersion(req);
    expect(norm.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});

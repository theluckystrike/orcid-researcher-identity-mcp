// Pure domain logic for ORCID Public API v3.0 (https://pub.orcid.org/v3.0/).
import type { FetchText } from './types.js';

export const REPO = 'orcid-researcher-identity-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const ORCID_BASE = 'https://pub.orcid.org/v3.0';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

export function normalizeOrcid(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/orcid\.org\//i, '')
    .toUpperCase();
  if (!ORCID_RE.test(cleaned)) {
    throw new InputError(`Invalid ORCID iD "${raw}". Expected format XXXX-XXXX-XXXX-XXXX (e.g. "0000-0002-1825-0097").`);
  }
  return cleaned;
}

function formatOrcidDate(d: any): string | null {
  if (!d || typeof d !== 'object') return null;
  const y = d?.year?.value;
  if (!y) return null;
  const m = d?.month?.value;
  const day = d?.day?.value;
  return [y, m, day].filter(Boolean).join('-');
}

export async function searchResearchers(
  fetchText: FetchText,
  args: { query?: string; family_name?: string; given_names?: string; affiliation?: string; rows?: number; start?: number }
) {
  const clauses: string[] = [];
  if (args.query?.trim()) clauses.push(args.query.trim());
  if (args.family_name?.trim()) clauses.push(`family-name:${args.family_name.trim()}`);
  if (args.given_names?.trim()) clauses.push(`given-names:${args.given_names.trim()}`);
  if (args.affiliation?.trim()) clauses.push(`affiliation-org-name:"${args.affiliation.trim()}"`);
  if (clauses.length === 0) {
    throw new InputError('Provide at least one search filter: query, family_name, given_names, or affiliation.');
  }
  const rows = args.rows ?? 10;
  const start = args.start ?? 0;
  if (!Number.isInteger(rows) || rows < 1 || rows > 50) {
    throw new InputError('rows must be an integer between 1 and 50.');
  }
  if (!Number.isInteger(start) || start < 0) {
    throw new InputError('start must be a non-negative integer.');
  }
  const q = clauses.join(' AND ');
  const qs = new URLSearchParams({ q, rows: String(rows), start: String(start) });
  const url = `${ORCID_BASE}/search/?${qs.toString()}`;
  const data = JSON.parse(await fetchText(url, { accept: 'application/json', cacheTtl: 300 }));
  const results = (Array.isArray(data?.result) ? data.result : []).map((r: any) => ({
    orcid_id: r?.['orcid-identifier']?.path ?? '',
    uri: r?.['orcid-identifier']?.uri ?? '',
  }));
  const numFound = Number(data?.['num-found'] ?? results.length);
  return {
    query: q,
    num_found: numFound,
    returned: results.length,
    results,
    source_url: url,
    summary: `ORCID search for "${q}" found ${numFound} researcher(s), returning ${results.length}.`,
  };
}

export async function getResearcherProfile(fetchText: FetchText, args: { orcid: string }) {
  const orcid = normalizeOrcid(args.orcid);
  const url = `${ORCID_BASE}/${orcid}/person`;
  const data = JSON.parse(await fetchText(url, { accept: 'application/json', cacheTtl: 600 }));
  const givenName = data?.name?.['given-names']?.value ?? null;
  const familyName = data?.name?.['family-name']?.value ?? null;
  const creditName = data?.name?.['credit-name']?.value ?? null;
  const displayName = creditName || [givenName, familyName].filter(Boolean).join(' ') || orcid;
  const biography = data?.biography?.content ?? null;
  const keywords = (data?.keywords?.keyword ?? []).map((k: any) => k?.content).filter(Boolean);
  const urls = (data?.['researcher-urls']?.['researcher-url'] ?? []).map((u: any) => ({
    name: u?.['url-name'] ?? null,
    url: u?.url?.value ?? null,
  }));
  const emails = (data?.emails?.email ?? []).map((e: any) => e?.email).filter(Boolean);
  const externalIds = (data?.['external-identifiers']?.['external-identifier'] ?? []).map((x: any) => ({
    type: x?.['external-id-type'] ?? null,
    value: x?.['external-id-value'] ?? null,
    url: x?.['external-id-url']?.value ?? null,
  }));
  const countries = (data?.addresses?.address ?? []).map((a: any) => a?.country?.value).filter(Boolean);
  return {
    orcid_id: orcid,
    uri: `https://orcid.org/${orcid}`,
    display_name: displayName,
    given_names: givenName,
    family_name: familyName,
    biography,
    keywords,
    countries,
    emails,
    researcher_urls: urls,
    external_identifiers: externalIds,
    source_url: url,
    summary: `ORCID profile for ${displayName} (${orcid}): ${keywords.length} keyword(s), ${urls.length} URL(s), ${externalIds.length} external identifier(s).`,
  };
}

export async function getResearcherWorks(fetchText: FetchText, args: { orcid: string; limit?: number }) {
  const orcid = normalizeOrcid(args.orcid);
  const limit = args.limit ?? 25;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new InputError('limit must be an integer between 1 and 100.');
  }
  const url = `${ORCID_BASE}/${orcid}/works`;
  const data = JSON.parse(await fetchText(url, { accept: 'application/json', cacheTtl: 600 }));
  const groups = Array.isArray(data?.group) ? data.group : [];
  const works = groups.slice(0, limit).map((g: any) => {
    const s = g?.['work-summary']?.[0] ?? {};
    const extIds = (g?.['external-ids']?.['external-id'] ?? []).map((e: any) => ({
      type: e?.['external-id-type'] ?? null,
      value: e?.['external-id-value'] ?? null,
    }));
    const doi = extIds.find((e: any) => e.type === 'doi')?.value ?? null;
    return {
      title: s?.title?.title?.value ?? '(untitled)',
      type: s?.type ?? null,
      journal: s?.['journal-title']?.value ?? null,
      publication_date: formatOrcidDate(s?.['publication-date']),
      doi,
      url: s?.url?.value ?? null,
      external_ids: extIds,
    };
  });
  return {
    orcid_id: orcid,
    total_works: groups.length,
    returned: works.length,
    works,
    source_url: url,
    summary: `ORCID ${orcid} has ${groups.length} public work group(s); returning ${works.length}.`,
  };
}

export async function getResearcherEmployments(fetchText: FetchText, args: { orcid: string; limit?: number }) {
  const orcid = normalizeOrcid(args.orcid);
  const limit = args.limit ?? 25;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new InputError('limit must be an integer between 1 and 100.');
  }
  const url = `${ORCID_BASE}/${orcid}/employments`;
  const data = JSON.parse(await fetchText(url, { accept: 'application/json', cacheTtl: 600 }));
  const groups = Array.isArray(data?.['affiliation-group']) ? data['affiliation-group'] : [];
  const employments = groups.slice(0, limit).map((g: any) => {
    const s = g?.summaries?.[0]?.['employment-summary'] ?? {};
    return {
      organization: s?.organization?.name ?? null,
      city: s?.organization?.address?.city ?? null,
      region: s?.organization?.address?.region ?? null,
      country: s?.organization?.address?.country ?? null,
      department: s?.['department-name'] ?? null,
      role_title: s?.['role-title'] ?? null,
      start_date: formatOrcidDate(s?.['start-date']),
      end_date: formatOrcidDate(s?.['end-date']),
    };
  });
  return {
    orcid_id: orcid,
    total_employments: groups.length,
    returned: employments.length,
    employments,
    source_url: url,
    summary: `ORCID ${orcid} lists ${groups.length} public employment affiliation(s); returning ${employments.length}.`,
  };
}

export async function getResearcherFunding(fetchText: FetchText, args: { orcid: string; limit?: number }) {
  const orcid = normalizeOrcid(args.orcid);
  const limit = args.limit ?? 25;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new InputError('limit must be an integer between 1 and 100.');
  }
  const url = `${ORCID_BASE}/${orcid}/fundings`;
  const data = JSON.parse(await fetchText(url, { accept: 'application/json', cacheTtl: 600 }));
  const groups = Array.isArray(data?.group) ? data.group : [];
  const fundings = groups.slice(0, limit).map((g: any) => {
    const s = g?.['funding-summary']?.[0] ?? {};
    const grantIds = (g?.['external-ids']?.['external-id'] ?? []).map((e: any) => ({
      type: e?.['external-id-type'] ?? null,
      value: e?.['external-id-value'] ?? null,
    }));
    return {
      title: s?.title?.title?.value ?? '(untitled grant)',
      type: s?.type ?? null,
      organization: s?.organization?.name ?? null,
      country: s?.organization?.address?.country ?? null,
      start_date: formatOrcidDate(s?.['start-date']),
      end_date: formatOrcidDate(s?.['end-date']),
      grant_ids: grantIds,
    };
  });
  return {
    orcid_id: orcid,
    total_fundings: groups.length,
    returned: fundings.length,
    fundings,
    source_url: url,
    summary: `ORCID ${orcid} lists ${groups.length} public funding record(s); returning ${fundings.length}.`,
  };
}

// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getResearcherEmployments,
  getResearcherFunding,
  getResearcherProfile,
  getResearcherWorks,
  InputError,
  REPO,
  searchResearchers,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'orcid-researcher-identity',
  metaDescription:
    'Live ORCID v3.0 public researcher search, verified profiles, scholarly works, employment affiliations, and grant funding over MCP.',
  intro:
    'Live ORCID v3.0 public researcher identity search, profiles, scholarly publications, employment affiliations, and grant funding.',
};

export const TOOL_INFO = [
  {
    name: 'search_researchers',
    blurb: 'Search the ORCID public registry by query, family name, given name, or institutional affiliation.',
  },
  {
    name: 'get_researcher_profile',
    blurb: 'Retrieve researcher name, biography, keywords, URLs, countries, and external identifiers by ORCID iD.',
  },
  {
    name: 'get_researcher_works',
    blurb: 'Fetch scholarly publications, DOIs, journals, work types, and publication dates for an ORCID iD.',
  },
  {
    name: 'get_researcher_employments',
    blurb: 'Pull institutional employment affiliations, departments, roles, and dates for an ORCID iD.',
  },
  {
    name: 'get_researcher_funding',
    blurb: 'List public research grants, funding agencies, grant numbers, and funding dates for an ORCID iD.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream ORCID API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_researchers',
    {
      title: 'Search ORCID public researchers',
      description:
        'Search the ORCID v3.0 public registry by Lucene query, family name, given name, or institutional affiliation to discover verified researcher ORCID iDs.',
      inputSchema: {
        query: z.string().optional().describe('Free-text or ORCID Lucene query (e.g. "quantum computing" or "doi-self:10.1038/*").'),
        family_name: z.string().optional().describe('Researcher family/last name (e.g. "Hinton").'),
        given_names: z.string().optional().describe('Researcher given/first name (e.g. "Geoffrey").'),
        affiliation: z.string().optional().describe('Institutional affiliation name (e.g. "University of Toronto").'),
        rows: z.number().int().min(1).max(50).optional().describe('Maximum ORCID iDs to return (1-50, default 10).'),
        start: z.number().int().min(0).optional().describe('Pagination offset (default 0).'),
      },
      annotations: { title: 'Search ORCID public researchers', ...RO },
    },
    wrap((a: any) => searchResearchers(fetchText, a))
  );

  server.registerTool(
    'get_researcher_profile',
    {
      title: 'Get ORCID researcher profile',
      description:
        'Retrieve a researcher public profile from ORCID v3.0 including display name, biography, research keywords, public URLs, countries, and external identifiers.',
      inputSchema: {
        orcid: z.string().min(16).describe('ORCID identifier (e.g. "0000-0002-1825-0097" or full https://orcid.org/ URL).'),
      },
      annotations: { title: 'Get ORCID researcher profile', ...RO },
    },
    wrap((a: any) => getResearcherProfile(fetchText, a))
  );

  server.registerTool(
    'get_researcher_works',
    {
      title: 'Get ORCID researcher scholarly works',
      description:
        'Fetch public scholarly works and publications (titles, journals, DOIs, work types, and publication dates) for a given ORCID iD.',
      inputSchema: {
        orcid: z.string().min(16).describe('ORCID identifier (e.g. "0000-0002-1825-0097").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum works to return (1-100, default 25).'),
      },
      annotations: { title: 'Get ORCID researcher scholarly works', ...RO },
    },
    wrap((a: any) => getResearcherWorks(fetchText, a))
  );

  server.registerTool(
    'get_researcher_employments',
    {
      title: 'Get ORCID researcher employments',
      description:
        'Retrieve public employment history (institutions, departments, role titles, countries, start and end dates) for a given ORCID iD.',
      inputSchema: {
        orcid: z.string().min(16).describe('ORCID identifier (e.g. "0000-0002-1825-0097").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum employment records to return (1-100, default 25).'),
      },
      annotations: { title: 'Get ORCID researcher employments', ...RO },
    },
    wrap((a: any) => getResearcherEmployments(fetchText, a))
  );

  server.registerTool(
    'get_researcher_funding',
    {
      title: 'Get ORCID researcher funding records',
      description:
        'Retrieve public research funding and grant records (titles, funding agencies, grant types, external grant numbers, and dates) for a given ORCID iD.',
      inputSchema: {
        orcid: z.string().min(16).describe('ORCID identifier (e.g. "0000-0002-1825-0097").'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum funding records to return (1-100, default 25).'),
      },
      annotations: { title: 'Get ORCID researcher funding records', ...RO },
    },
    wrap((a: any) => getResearcherFunding(fetchText, a))
  );

  return server;
}

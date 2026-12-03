# orcid-researcher-identity-mcp

Live ORCID v3.0 public researcher search, verified profiles, scholarly publications, employment affiliations, and grant funding records over Model Context Protocol (MCP). R&D teams, biotech recruiters, and grant analysts can verify academic credentials and publication histories with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://orcid-researcher-identity-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_researchers` | Search the ORCID public registry by query, family name, given name, or institutional affiliation |
| `get_researcher_profile` | Retrieve researcher display name, biography, keywords, URLs, countries, and external identifiers |
| `get_researcher_works` | Fetch scholarly publications, DOIs, journals, work types, and publication dates for an ORCID iD |
| `get_researcher_employments` | Pull institutional employment affiliations, departments, roles, and dates for an ORCID iD |
| `get_researcher_funding` | List public research grants, funding agencies, grant numbers, and funding dates for an ORCID iD |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "orcid-researcher-identity": {
      "url": "https://orcid-researcher-identity-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `pub.orcid.org/v3.0/` with `Accept: application/json`, a polite `User-Agent` header (`mcpstamp-orcid/1.0 (hello@mcpstamp.com)`), and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.orcid-researcher-identity-mcp) with hosted commercial servers and priority endpoints.

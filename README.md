# aeo-check

Zero-dependency CLI to check if a website is readable by AI answer engines (ChatGPT Search, Perplexity, Claude, Gemini).

Checks 8 AI crawler rules in `/robots.txt`, validates `/llms.txt` (catching single-page apps that return `text/html` fallback shells with `HTTP 200`), extracts homepage Schema.org JSON-LD entities, and checks raw SSR word count without JavaScript execution.

## Quick run (no install needed)

Requires Node.js 18+:

```bash
npx github:yishan-wang0313/aeo-check stripe.com
```

Example output:

```text
AEO Readiness Check: cal.com  100/100 (A+) (218ms)
------------------------------------------------------------
  /llms.txt       : valid markdown (+ /llms-full.txt)
  /sitemap.xml    : found
  JSON-LD entities: Organization, ContactPoint, SoftwareApplication, Offer, WebSite, FAQPage
  SSR word count  : 942 words

AI Crawlers (/robots.txt):
  ALLOW    OAI-SearchBot       ChatGPT Search
  ALLOW    PerplexityBot       Perplexity Search
  ALLOW    ChatGPT-User        ChatGPT Live Browse
  OPEN     ClaudeBot           Claude Search
  OPEN     Google-Extended     Gemini Grounding
  ALLOW    GPTBot              OpenAI Training
  OPEN     Applebot-Extended   Apple Intelligence
  OPEN     CCBot               Common Crawl
------------------------------------------------------------
Generate /llms.txt & JSON-LD fixes + test live ChatGPT/Perplexity citations:
https://aeogauge.com/?url=cal.com
```

## CI / GitHub Actions threshold check

Fail a CI step if a deployment drops your AEO score below a threshold (for example, if someone accidentally blocks `OAI-SearchBot` or breaks `/llms.txt` routing):

```bash
npx github:yishan-wang0313/aeo-check yourdomain.com --min-score 80
```

Output raw JSON for scripts:

```bash
npx github:yishan-wang0313/aeo-check yourdomain.com --json
```

## Related

- Web scanner + copy-paste `/llms.txt` & JSON-LD fix generator: [aeogauge.com](https://aeogauge.com)
- [2026 SaaS AEO Readiness Benchmark (50 sites + CSV)](https://aeogauge.com/benchmarks/saas-aeo-2026)

## License

MIT

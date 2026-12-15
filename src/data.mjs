import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../..');
const DEFAULT_BASE_URL =
  process.env.FRAMESFIELD_API_BASE ||
  process.env.FRAMESFIELD_BASE_URL ||
  'https://framesfield.com';
const CACHE_TTL_MS = 10 * 60 * 1000;

const PKG_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;
const cache = new Map();

function classifyLicense(id, deployment, license, commercialRights, watermarkPolicy) {
  const combined = `${license} ${commercialRights}`;
  const nonCommercialOnly =
    /non-commercial only|ntu s-lab license/i.test(license) ||
    (/cc-by-nc/i.test(license) && !/apache-?2\.0/i.test(license));
  const hasPartialNc =
    !nonCommercialOnly &&
    (/cc-by-nc|non-commercial.*local|dev non-commercial|flux non-commercial/i.test(license) ||
      /free tier.*non-commercial/i.test(commercialRights));

  let revenueCapUsd = null;
  const midjourneyPlanRule = /midjourney/i.test(id) || /pro\/mega/i.test(license);
  if (/\$500k|\$500,000/i.test(combined)) revenueCapUsd = 500_000;
  else if (!midjourneyPlanRule && /<\$1m|under \$1,000,000|under \$1m/i.test(combined)) revenueCapUsd = 1_000_000;
  else if (/<\$10m|under \$10m|\$10m.*cap/i.test(combined)) revenueCapUsd = 10_000_000;

  const permissiveOpen =
    deployment !== 'hosted' &&
    !nonCommercialOnly &&
    !hasPartialNc &&
    revenueCapUsd === null &&
    /\b(apache[\s-]*2\.0|mit\b|bsd\b)/i.test(license) &&
    !/community license|gated|non-commercial|kommunity|eula/i.test(license);

  const ipIndemnified = /ip indemnif/i.test(combined);
  const localOffline = deployment === 'open-weight' || (deployment === 'hybrid' && !nonCommercialOnly);
  const noApiResell =
    deployment === 'hosted' ||
    /no hosted api|no api resell|resell.*api|community license|gated|eula|proprietary/i.test(combined);
  const invisibleProvenance = /synthid|c2pa/i.test(watermarkPolicy || '');

  return {
    commercialSafe: !nonCommercialOnly,
    permissiveOpen,
    nonCommercialOnly,
    hasPartialNc,
    revenueCapUsd,
    midjourneyPlanRule,
    ipIndemnified,
    localOffline,
    noApiResell,
    invisibleProvenance,
  };
}

function loadLocalSpecs() {
  const builtPath = join(REPO_ROOT, '.vercel/output/static/api/v1/specs.json');
  if (existsSync(builtPath)) {
    return JSON.parse(readFileSync(builtPath, 'utf8'));
  }
  const specsDir = join(REPO_ROOT, 'src/content/specs');
  if (!existsSync(specsDir)) return null;

  const items = readdirSync(specsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const id = f.replace(/\.json$/, '');
      const d = JSON.parse(readFileSync(join(specsDir, f), 'utf8'));
      const status = d.status || 'current';
      const comp = classifyLicense(
        id,
        d.deployment,
        d.specs?.license || '',
        d.specs?.commercialRights || '',
        d.specs?.watermarkPolicy || ''
      );
      return {
        id,
        name: d.name,
        shortName: d.shortName,
        maker: d.maker,
        version: d.version,
        category: d.category,
        compareGroup: d.compareGroup,
        compareGroupLabel: d.compareGroup,
        deployment: d.deployment,
        pricingTier: d.pricingTier,
        status,
        statusNote: d.statusNote ?? null,
        replacedBy: d.replacedBy ?? null,
        releaseDate: d.releaseDate,
        lastVerified: d.lastVerified,
        quickVerdict: d.quickVerdict,
        exampleProjectCost: d.exampleProjectCost,
        apiPricing: d.apiPricing,
        specs: d.specs,
        compliance: comp,
        urls: {
          specPage: `${DEFAULT_BASE_URL}/specs/${id}`,
          markdown: `${DEFAULT_BASE_URL}/specs/${id}.md`,
          official: d.officialUrl,
          docs: d.docsUrl,
          pricing: d.pricingUrl,
        },
      };
    });

  return {
    schemaVersion: '1.0',
    source: 'FramesField (local workspace)',
    count: items.length,
    currentCount: items.filter((i) => i.status === 'current').length,
    items,
  };
}

function loadLocalSkills() {
  const builtPath = join(REPO_ROOT, '.vercel/output/static/api/v1/skills.json');
  if (existsSync(builtPath)) {
    return JSON.parse(readFileSync(builtPath, 'utf8'));
  }
  const skillsDir = join(REPO_ROOT, 'src/content/skills');
  if (!existsSync(skillsDir)) return null;

  const items = readdirSync(skillsDir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => {
      const slug = f.replace(/\.mdx$/, '');
      const raw = readFileSync(join(skillsDir, f), 'utf8');
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || '';
      const readField = (key) => {
        const m = fm.match(new RegExp(`^${key}:\\s*["']?([^"'\\n]+)["']?`, 'm'));
        return m ? m[1].trim() : '';
      };
      return {
        slug,
        indexCode: readField('indexCode'),
        name: readField('name') || slug,
        assetType: readField('assetType') || 'SKILL.md',
        targetTool: readField('targetTool'),
        filename: readField('skillFilename') || `${slug}.md`,
        language: readField('skillLanguage') || 'markdown',
        tldr: readField('tldr'),
        urls: {
          page: `${DEFAULT_BASE_URL}/skills/${slug}`,
          rawPayload: `${DEFAULT_BASE_URL}/raw/skills/${slug}`,
          markdown: `${DEFAULT_BASE_URL}/skills/${slug}.md`,
        },
      };
    });
  return { schemaVersion: '1.0', source: 'FramesField (local workspace)', count: items.length, items };
}

async function fetchJsonWithFallback(key, endpointPath, localLoader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;

  const preferLocal = process.env.FRAMESFIELD_LOCAL === '1' || process.argv.includes('--local');
  if (preferLocal) {
    const local = localLoader();
    if (local) {
      cache.set(key, { at: Date.now(), data: local });
      return local;
    }
  }

  try {
    const res = await fetch(`${DEFAULT_BASE_URL}${endpointPath}`, {
      headers: { Accept: 'application/json', 'User-Agent': `framesfield-mcp/${PKG_VERSION}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) {
      const data = await res.json();
      cache.set(key, { at: Date.now(), data });
      return data;
    }
  } catch (_) {}

  const fallback = localLoader();
  if (fallback) {
    cache.set(key, { at: Date.now(), data: fallback });
    return fallback;
  }
  throw new Error(`Unable to load FramesField dataset from ${DEFAULT_BASE_URL}${endpointPath} or local workspace.`);
}

export async function getSpecsCatalog() {
  return fetchJsonWithFallback('specs', '/api/v1/specs.json', loadLocalSpecs);
}

export async function getSkillsCatalog() {
  return fetchJsonWithFallback('skills', '/api/v1/skills.json', loadLocalSkills);
}

export async function getRawSkillPayload(slug) {
  const preferLocal = process.env.FRAMESFIELD_LOCAL === '1' || process.argv.includes('--local');
  const builtRaw = join(REPO_ROOT, '.vercel/output/static/raw/skills', slug);
  if (preferLocal && existsSync(builtRaw)) {
    return readFileSync(builtRaw, 'utf8');
  }
  try {
    const res = await fetch(`${DEFAULT_BASE_URL}/raw/skills/${encodeURIComponent(slug)}`, {
      headers: { 'User-Agent': `framesfield-mcp/${PKG_VERSION}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) return await res.text();
  } catch (_) {}

  if (existsSync(builtRaw)) return readFileSync(builtRaw, 'utf8');
  throw new Error(`Raw skill payload not found for slug "${slug}".`);
}

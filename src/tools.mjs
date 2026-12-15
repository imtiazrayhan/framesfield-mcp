import { getRawSkillPayload, getSkillsCatalog, getSpecsCatalog } from './data.mjs';

export const TOOL_DEFINITIONS = [
  {
    name: 'search_models',
    description:
      'Search and filter FramesField audited AI creative models (video, image, audio, 3D, CAD, MCP) by modality, cloud vs local GPU deployment, native audio, commercial license safety, unit cost ceiling, or keyword. Use this whenever recommending an AI media model or checking verified API prices.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        category: {
          type: 'string',
          enum: ['video', 'image', 'audio', 'design'],
          description: 'Filter by top-level modality category.',
        },
        deployment: {
          type: 'string',
          enum: ['hosted', 'open-weight', 'hybrid'],
          description: 'Filter by execution mode: hosted cloud API, local open-weight GPU, or hybrid.',
        },
        native_audio: {
          type: 'boolean',
          description: 'When true, return only models with synchronized native audio/speech/sound.',
        },
        commercial_safe: {
          type: 'boolean',
          description: 'When true, exclude strictly non-commercial or research-only weights.',
        },
        permissive_open: {
          type: 'boolean',
          description: 'When true, return only permissive Apache 2.0 / MIT / BSD local open-weight models.',
        },
        include_archived: {
          type: 'boolean',
          description: 'Include legacy or discontinued models (defaults to false: current models only).',
        },
        max_unit_cost_usd: {
          type: 'number',
          minimum: 0,
          description: 'Maximum verified API unit cost in USD (e.g., 0.15).',
        },
        query: {
          type: 'string',
          description: 'Optional keyword matched against model name, maker, license, resolution, or verdict.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 25,
          description: 'Maximum models to return (default 8, max 25).',
        },
      },
    },
  },
  {
    name: 'compare_models',
    description:
      'Compare any two FramesField audited AI creative models side by side across verified API pricing, resolution ceiling, native audio, deployment, commercial license, and quick verdicts. Returns structured comparison data and canonical FramesField links.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['model_a', 'model_b'],
      properties: {
        model_a: {
          type: 'string',
          minLength: 1,
          description: 'Slug or name of the first model (e.g., "kling-4" or "ltx-2").',
        },
        model_b: {
          type: 'string',
          minLength: 1,
          description: 'Slug or name of the second model (e.g., "runway-gen-4-5" or "veo-3-1").',
        },
      },
    },
  },
  {
    name: 'check_commercial_license',
    description:
      'Audit whether a specific AI creative model clears commercial client delivery given organization annual revenue, strict NDA/offline custody requirements, or hosted SaaS embedding rules. Returns PASS, CONDITIONAL, or BLOCKED with exact policy clauses.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['model_id'],
      properties: {
        model_id: {
          type: 'string',
          minLength: 1,
          description: 'Model slug or name to audit (e.g., "ideogram-4-6-dev", "wan-2-2", "kling-4").',
        },
        annual_revenue_usd: {
          type: 'number',
          minimum: 0,
          description: 'Organization annual gross revenue in USD (default 250000). Used to check $500K / $1M / $10M community license caps.',
        },
        require_nda_offline: {
          type: 'boolean',
          description: 'When true, require local air-gapped offline execution (blocks cloud-only hosted APIs).',
        },
        require_saas_embedding: {
          type: 'boolean',
          description: 'When true, check whether redistributing or reselling inference inside a commercial SaaS is allowed.',
        },
      },
    },
  },
  {
    name: 'estimate_video_budget',
    description:
      'Calculate realistic multi-shot AI video production costs across current verified video models using shot count, clip duration, realistic take ratio, optional opening still keyframes, and native-audio filter.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['shots', 'seconds_per_shot'],
      properties: {
        shots: {
          type: 'integer',
          minimum: 1,
          maximum: 200,
          description: 'Number of finished video shots in the edit.',
        },
        seconds_per_shot: {
          type: 'number',
          minimum: 2,
          maximum: 30,
          description: 'Duration in seconds per finished shot (typically 5–10s).',
        },
        take_ratio: {
          type: 'number',
          minimum: 1,
          maximum: 10,
          description: 'Average retries per keeper shot (default 2.2 for keyframe-first I2V; 4.5 for pure T2V).',
        },
        include_opening_stills: {
          type: 'boolean',
          description: 'Include 3 opening reference stills per shot at $0.04/still (default true).',
        },
        require_audio: {
          type: 'boolean',
          description: 'Only include video models with built-in native audio (default false).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 15,
          description: 'Maximum ranked models to return (default 8).',
        },
      },
    },
  },
  {
    name: 'get_skill_payload',
    description:
      'Search FramesField raw copy-paste agent assets (SKILL.md rulebooks, subagents, MCP configs, ComfyUI JSON graphs, prompt builders) or fetch the exact raw payload file for a specific slug.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: {
          type: 'string',
          description: 'Exact skill slug to fetch its full raw payload (e.g., "ffmpeg-safari-quicktime-master-skill").',
        },
        query: {
          type: 'string',
          description: 'Keyword to search available skills when slug is not yet known (e.g., "ffmpeg", "blender", "comfyui").',
        },
        asset_type: {
          type: 'string',
          enum: ['SKILL.md', 'Subagent', 'MCP Server', 'ComfyUI JSON', 'Prompt Framework'],
          description: 'Optional filter when listing/searching skills.',
        },
      },
    },
  },
];

function findModel(items, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  return (
    items.find((m) => m.id.toLowerCase() === q) ||
    items.find((m) => m.name.toLowerCase() === q || m.shortName.toLowerCase() === q) ||
    items.find((m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)) ||
    null
  );
}

export async function executeTool(name, args = {}) {
  if (name === 'search_models') {
    const catalog = await getSpecsCatalog();
    const limit = Math.min(25, Math.max(1, Number(args.limit) || 8));
    const includeArchived = Boolean(args.include_archived);
    const terms = String(args.query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);

    const matches = catalog.items
      .filter((m) => {
        if (!includeArchived && m.status !== 'current') return false;
        if (args.category && m.category !== args.category) return false;
        if (args.deployment && m.deployment !== args.deployment) return false;
        if (args.native_audio === true && !m.specs?.nativeAudio) return false;
        if (args.commercial_safe === true && !m.compliance?.commercialSafe) return false;
        if (args.permissive_open === true && !m.compliance?.permissiveOpen) return false;
        if (typeof args.max_unit_cost_usd === 'number' && (m.apiPricing?.unitCostUsd ?? Infinity) > args.max_unit_cost_usd) {
          return false;
        }
        if (terms.length) {
          const hay = `${m.id} ${m.name} ${m.maker} ${m.compareGroup} ${m.specs?.license} ${m.specs?.maxResolution} ${m.quickVerdict}`.toLowerCase();
          if (!terms.every((t) => hay.includes(t))) return false;
        }
        return true;
      })
      .sort((a, b) => (a.apiPricing?.unitCostUsd ?? 0) - (b.apiPricing?.unitCostUsd ?? 0) || a.name.localeCompare(b.name));

    return {
      totalMatches: matches.length,
      returned: Math.min(limit, matches.length),
      lastVerified: catalog.lastVerified || null,
      models: matches.slice(0, limit).map((m) => ({
        id: m.id,
        name: m.name,
        maker: m.maker,
        category: m.category,
        status: m.status,
        deployment: m.deployment,
        displayPrice: m.apiPricing?.displayPrice,
        unitCostUsd: m.apiPricing?.unitCostUsd,
        unitLabel: m.apiPricing?.unitLabel,
        exampleProjectCost: m.exampleProjectCost,
        maxResolution: m.specs?.maxResolution,
        nativeAudio: Boolean(m.specs?.nativeAudio),
        license: m.specs?.license,
        commercialSafe: Boolean(m.compliance?.commercialSafe),
        quickVerdict: m.quickVerdict,
        url: m.urls?.specPage,
      })),
    };
  }

  if (name === 'compare_models') {
    if (!args.model_a || !args.model_b) {
      throw new Error('Both model_a and model_b are required.');
    }
    const catalog = await getSpecsCatalog();
    const a = findModel(catalog.items, args.model_a);
    const b = findModel(catalog.items, args.model_b);
    if (!a) throw new Error(`Model not found for model_a: "${args.model_a}"`);
    if (!b) throw new Error(`Model not found for model_b: "${args.model_b}"`);

    const summarize = (m) => ({
      id: m.id,
      name: m.name,
      maker: m.maker,
      category: m.category,
      compareGroup: m.compareGroup,
      status: m.status,
      deployment: m.deployment,
      displayPrice: m.apiPricing?.displayPrice,
      unitCostUsd: m.apiPricing?.unitCostUsd,
      unitLabel: m.apiPricing?.unitLabel,
      exampleProjectCost: m.exampleProjectCost,
      maxResolution: m.specs?.maxResolution,
      maxClipLength: m.specs?.maxClipLength,
      nativeAudio: Boolean(m.specs?.nativeAudio),
      license: m.specs?.license,
      commercialRights: m.specs?.commercialRights,
      watermarkPolicy: m.specs?.watermarkPolicy,
      quickVerdict: m.quickVerdict,
      url: m.urls?.specPage,
    });

    return {
      sameRole: a.compareGroup === b.compareGroup,
      compareLabUrl: `https://framesfield.com/specs/compare?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b.id)}`,
      modelA: summarize(a),
      modelB: summarize(b),
    };
  }

  if (name === 'check_commercial_license') {
    if (!args.model_id) throw new Error('model_id is required.');
    const catalog = await getSpecsCatalog();
    const m = findModel(catalog.items, args.model_id);
    if (!m) throw new Error(`Model not found: "${args.model_id}"`);

    const rev = typeof args.annual_revenue_usd === 'number' ? args.annual_revenue_usd : 250_000;
    const needOffline = Boolean(args.require_nda_offline);
    const needSaas = Boolean(args.require_saas_embedding);
    const c = m.compliance || {};

    const reasons = [];
    let verdict = 'PASS';

    if (c.nonCommercialOnly || c.commercialSafe === false) {
      verdict = 'BLOCKED';
      reasons.push(`License "${m.specs?.license}" prohibits commercial client deliverables.`);
    }
    if (needOffline && !c.localOffline) {
      verdict = 'BLOCKED';
      reasons.push(`Model is hosted cloud-only (${m.deployment}); cannot satisfy air-gapped local NDA custody.`);
    }
    if (c.revenueCapUsd && rev >= c.revenueCapUsd) {
      verdict = 'BLOCKED';
      reasons.push(`Annual revenue ($${rev.toLocaleString()}) meets or exceeds community license cap ($${c.revenueCapUsd.toLocaleString()}).`);
    } else if (c.revenueCapUsd) {
      if (verdict === 'PASS') verdict = 'CONDITIONAL';
      reasons.push(`Free commercial use applies strictly under $${c.revenueCapUsd.toLocaleString()} annual revenue.`);
    }
    if (c.midjourneyPlanRule && rev >= 1_000_000) {
      if (verdict === 'PASS') verdict = 'CONDITIONAL';
      reasons.push('Organizations with >= $1M annual revenue require Midjourney Pro or Mega plan.');
    }
    if (needSaas && c.noApiResell) {
      verdict = 'BLOCKED';
      reasons.push('License restricts hosted API reselling or commercial SaaS embedding without a separate enterprise agreement.');
    }
    if (reasons.length === 0) {
      reasons.push('Cleared for standard commercial production deliverables under verified vendor terms.');
    }

    return {
      modelId: m.id,
      modelName: m.name,
      verdict,
      license: m.specs?.license,
      commercialRights: m.specs?.commercialRights,
      watermarkPolicy: m.specs?.watermarkPolicy,
      deployment: m.deployment,
      reasons,
      primarySourceUrl: m.urls?.pricing,
      checkerUrl: 'https://framesfield.com/tools/license-checker',
    };
  }

  if (name === 'estimate_video_budget') {
    const shots = Number(args.shots);
    const sec = Number(args.seconds_per_shot);
    if (!Number.isFinite(shots) || shots < 1) throw new Error('shots must be >= 1');
    if (!Number.isFinite(sec) || sec < 2) throw new Error('seconds_per_shot must be >= 2');

    const takeRatio = typeof args.take_ratio === 'number' && args.take_ratio >= 1 ? args.take_ratio : 2.2;
    const includeStills = args.include_opening_stills !== false;
    const requireAudio = Boolean(args.require_audio);
    const limit = Math.min(15, Math.max(1, Number(args.limit) || 8));

    const catalog = await getSpecsCatalog();
    const rawSec = shots * sec * takeRatio;
    const stillsUsd = includeStills ? Number((shots * 3 * 0.04).toFixed(2)) : 0;

    const videoModels = catalog.items
      .filter((m) => m.status === 'current' && m.compareGroup === 'video-gen')
      .filter((m) => !requireAudio || Boolean(m.specs?.nativeAudio))
      .map((m) => {
        const perSec = m.apiPricing?.unitCostUsd ?? 0;
        const singlePassUsd = Number((shots * sec * perSec + stillsUsd).toFixed(2));
        const realisticTotalUsd = Number((rawSec * perSec + stillsUsd).toFixed(2));
        return {
          id: m.id,
          name: m.name,
          deployment: m.deployment,
          perSecondUsd: perSec,
          displayPrice: m.apiPricing?.displayPrice,
          nativeAudio: Boolean(m.specs?.nativeAudio),
          singlePassUsd,
          realisticTotalUsd,
          url: m.urls?.specPage,
        };
      })
      .sort((a, b) => a.realisticTotalUsd - b.realisticTotalUsd);

    return {
      assumptions: {
        shots,
        secondsPerShot: sec,
        finishedSeconds: Number((shots * sec).toFixed(1)),
        takeRatio,
        rawGeneratedSeconds: Number(rawSec.toFixed(1)),
        openingStillsUsd: stillsUsd,
        requireAudio,
      },
      models: videoModels.slice(0, limit),
    };
  }

  if (name === 'get_skill_payload') {
    const catalog = await getSkillsCatalog();
    if (args.slug) {
      const hit = catalog.items.find((s) => s.slug === args.slug);
      if (!hit) throw new Error(`Skill slug not found: "${args.slug}"`);
      const payload = await getRawSkillPayload(hit.slug);
      return {
        slug: hit.slug,
        name: hit.name,
        assetType: hit.assetType,
        filename: hit.filename,
        rawUrl: hit.urls?.rawPayload,
        pageUrl: hit.urls?.page,
        payload,
      };
    }

    const terms = String(args.query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    const list = catalog.items.filter((s) => {
      if (args.asset_type && s.assetType !== args.asset_type) return false;
      if (terms.length) {
        const hay = `${s.slug} ${s.name} ${s.assetType} ${s.targetTool} ${s.tldr}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    return {
      totalMatches: list.length,
      skills: list.slice(0, 15).map((s) => ({
        slug: s.slug,
        name: s.name,
        assetType: s.assetType,
        filename: s.filename,
        rawUrl: s.urls?.rawPayload,
        pageUrl: s.urls?.page,
      })),
    };
  }

  throw new Error(`Unknown tool: "${name}"`);
}

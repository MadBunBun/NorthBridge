// NorthBridge: Gemini Explanation Service
// Connects to Supabase Edge Function 'gemini-explain' (production)
// with direct client-side fallback via VITE_GEMINI_API_KEY (local dev)
// and strict parameterized caching (zero-token replay on repeated requests).
// Supports dedicated structured JSON explanation APIs for:
// 1. Component of Builder (full build + individual components)
// 2. Performance Calculator (Geometric Mean + Bottleneck Analysis)
// 3. Wattage Calculator (TDP, 20% Headroom, PSU Sizing)
// 4. Component Comparison (Side-by-side spec & price-to-performance tradeoffs)

import { supabase } from './supabaseClient';
import type { Product } from '../models/ProductModel';
import { formatPeso } from './formatters';
import { getL1Cache, setL1Cache, isValidAiPayload } from './aiCacheStorage';

// ---------------------------------------------------------------------------
// Typed Payload & Response Interfaces for the 4 Core Modules
// ---------------------------------------------------------------------------

export interface BuilderExplanationParams {
  useCase: string;
  budget: number;
  tier?: string;
  components: Record<string, Product | null | undefined>;
  issues?: string[];
  useCaseConfig?: {
    name?: string;
    gpuWeight?: number;
    cpuWeight?: number;
    balanceFactor?: number;
    budgetBonusWeight?: number;
    equation?: string;
  };
}

export interface BuilderExplanationResponse {
  overallSummary: string;
  componentExplanations: Record<string, string>;
  synergyNotes?: string;
  upgradePathAdvice?: string;
  isFallback?: boolean;
}

// 2. Performance Calculator Module
export interface PerformanceExplanationParams {
  cpuName: string;
  cpuScore: number;
  gpuName: string;
  gpuScore: number;
  performanceScore: number;
  balanceRatio: number;
  tierLabel: string;
  weakerComponent?: string;
  isImbalanced?: boolean;
}

export interface PerformanceExplanationResponse {
  performanceSummary: string;
  tierAssessment: string;
  bottleneckAnalysis: string;
  recommendation: string;
  isFallback?: boolean;
}

// 3. Wattage Calculator Module
export interface WattageExplanationParams {
  cpuWattage: number;
  gpuWattage: number;
  systemWattage: number;
  totalRawWattage: number;
  calculatedTDPWithHeadroom: number;
  recommendedPsu?: {
    name: string;
    capacity: number;
    efficiencyRating?: string;
  } | null;
}

export interface WattageExplanationResponse {
  wattageSummary: string;
  headroomExplanation: string;
  psuRecommendation: string;
  efficiencyAdvice: string;
  isFallback?: boolean;
}

// 4. Parts Comparison Module
export interface ComparisonExplanationParams {
  category: string;
  partA: Product;
  partB: Product;
  useCase?: string;
}

export interface ComparisonExplanationResponse {
  comparisonSummary: string;
  specTradeoffs: string;
  pricePerformanceVerdict: string;
  recommendation: string;
  isFallback?: boolean;
}

// Legacy single-item interfaces for backwards compatibility
export interface ComponentChoiceParams {
  category: string;
  part: Product;
  useCase: string;
  budget: number;
  tier?: string;
  pairedWith?: {
    cpu?: string;
    gpu?: string;
    mobo?: string;
  };
}

export interface AlternativeTradeoffParams {
  category: string;
  chosenPart: Product;
  altPart: Product;
  useCase: string;
}

export interface SuggestedFixParams {
  category: string;
  currentPart: Product;
  fixPart: Product;
}

const SYSTEM_INSTRUCTION = `You are the NorthBridge hardware explanation specialist for Gilmore IT in the Philippines.
Your mission is to deliver concise, punchy, real-world hardware evaluations tailored precisely to the user's selected workload (Gaming, Video/Photo Editing, Office, Personal, or 3D Rendering).

STRICT OPERATING RULES:
1. Ground your response ONLY in the provided hardware specifications, prices, and metrics.
2. DO NOT hallucinate or recommend components not mentioned in the input.
3. BAN GENERIC FILLER: Never use vague phrases like "balanced performance within budget", "satisfies your needs", or "good choice".
4. WORKLOAD-SPECIFIC BENCHMARKS:
   - For EDITING / CONTENT CREATION: Always cite real creative apps (Premiere Pro, DaVinci Resolve, Photoshop, Lightroom, After Effects, CapCut), real-time 1080p/4K timeline scrubbing, hardware-accelerated NVENC/VCE export speeds, and RAM caching headroom for multi-layer projects.
   - For GAMING: Always cite popular esports titles (Valorant, CS2, Dota 2, Apex Legends) and heavy AAA games (Cyberpunk 2077, GTA V, Black Myth: Wukong), stating target resolution and estimated FPS (e.g. "1080p Competitive 140+ FPS", "1440p High 60-80 FPS").
   - For 3D RENDERING: Cite Blender Cycles viewport rendering, OptiX/CUDA compute, and VRAM capacity for complex geometry.
   - For OFFICE / PERSONAL: Cite 30+ browser tabs, Zoom/Teams calls, fast spreadsheet calculations, and silent, low-power efficiency.
5. BE PUNCHY & DIRECT: Keep every sentence dense with actionable capability information. Speak like an experienced, sharp Gilmore IT technician.
6. When structured JSON output is requested, respond strictly with valid JSON conforming to the requested schema.`;

// ---------------------------------------------------------------------------
// Low-Level Direct API Callers
// ---------------------------------------------------------------------------

async function callDirectGeminiText(promptText: string): Promise<string | null> {
  const directKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!directKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${directKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: promptText }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 300,
        topP: 0.8,
      },
    }),
  });

  if (!response.ok) {
    console.warn('[geminiService] Direct API error:', response.status);
    return null;
  }

  const json = await response.json();
  return json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

async function callDirectGeminiJson<T>(promptText: string, maxOutputTokens = 1600): Promise<T | null> {
  const directKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!directKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${directKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: promptText }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens,
        topP: 0.8,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    console.warn('[geminiService] Direct JSON API error:', response.status);
    return null;
  }

  const json = await response.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) return null;

  try {
    return JSON.parse(rawText) as T;
  } catch (err) {
    console.warn('[geminiService] Failed to parse Gemini JSON output:', err, rawText);
    return null;
  }
}

// ---------------------------------------------------------------------------
// 1. Builder Module: Full Build Structured JSON Explanation
// ---------------------------------------------------------------------------

function seedChoiceCaches(
  components: Record<string, Product | null | undefined>,
  componentExplanations: Record<string, string>,
  useCase: string,
  budget: number,
  tier?: string
): void {
  if (!componentExplanations) return;
  const budgetBucket = Math.round(budget / 10000);
  for (const [cat, part] of Object.entries(components)) {
    if (!part) continue;
    const text = componentExplanations[cat];
    if (!isValidAiPayload('text', text)) continue;
    const primaryKey = `choice:${cat}:${part.id}:${useCase}:${tier || 'auto'}:${budgetBucket}`;
    setL1Cache(primaryKey, text);
    if (tier && tier !== 'auto') {
      const autoTierKey = `choice:${cat}:${part.id}:${useCase}:auto:${budgetBucket}`;
      setL1Cache(autoTierKey, text);
    }
  }
}

export async function explainFullBuild(params: BuilderExplanationParams): Promise<BuilderExplanationResponse> {
  const { useCase, budget, tier, components, issues, useCaseConfig } = params;
  const partIds = Object.entries(components)
    .filter(([_, p]) => Boolean(p))
    .map(([cat, p]) => `${cat}:${p!.id}`)
    .sort()
    .join('|');

  const cacheKey = `full_build:${useCase}:${tier || 'auto'}:${Math.round(budget / 10000)}:${partIds}`;
  const cached = getL1Cache(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as BuilderExplanationResponse;
      if (isValidAiPayload('builder', parsed)) {
        if (parsed.componentExplanations) {
          seedChoiceCaches(components, parsed.componentExplanations, useCase, budget, tier);
        }
        return parsed;
      }
    } catch {
      // Fall through to query
    }
  }

  const partsFormatted = Object.entries(components)
    .filter(([_, part]) => Boolean(part))
    .map(([cat, part]) => `- ${cat}: ${part!.name} (${formatPeso(part!.price)}) | Specs: ${JSON.stringify(part!.specs || {})}`)
    .join('\n');

  const weightsClause = useCaseConfig
    ? `\n- Optimizer Parameters: GPU Weight: ${Math.round((useCaseConfig.gpuWeight ?? 0.5) * 100)}%, CPU Weight: ${Math.round((useCaseConfig.cpuWeight ?? 0.5) * 100)}%, Balance Factor: ${Math.round((useCaseConfig.balanceFactor ?? 0.2) * 100)}%, Objective Equation: ${useCaseConfig.equation || 'N/A'}`
    : '';

  const promptText = `TASK: Provide a structured JSON review of this complete PC build for Gilmore IT in the Philippines.

CONTEXT:
- Workload / Target Use: ${useCase}${weightsClause}
- Total Budget Ceiling: ${formatPeso(budget)} (${tier || 'Custom'} tier)
- Active Components:
${partsFormatted}
${issues && issues.length > 0 ? `- Compatibility Notices: ${issues.join('; ')}` : '- Compatibility: Fully compatible'}

Respond ONLY with valid JSON matching this exact JSON schema:
{
  "overallSummary": "2-3 educational sentences evaluating overall build balance, gaming/workload performance expectations, and budget allocation.",
  "componentExplanations": {
    "<CategoryName>": "2 clear sentences translating this part's specifications into real-world benefits (gaming FPS/resolution, multitasking headroom, thermal stability) and explaining its value for this budget."
  },
  "synergyNotes": "1-2 sentences explaining how the CPU, GPU, and RAM complement each other to avoid bottlenecks.",
  "upgradePathAdvice": "1-2 sentences on practical future upgrade opportunities (extra RAM slots, M.2 SSD expansion, GPU headroom)."
}`;

  // 1. Supabase Edge Function
  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { module: 'builder', data: params },
    });
    if (!error && data?.result && isValidAiPayload('builder', data.result)) {
      setL1Cache(cacheKey, JSON.stringify(data.result));
      if (data.result.componentExplanations) {
        seedChoiceCaches(components, data.result.componentExplanations, useCase, budget, tier);
      }
      return data.result;
    }
  } catch {
    // Fall through
  }

  // 2. Direct Gemini Fallback
  try {
    const directResult = await callDirectGeminiJson<BuilderExplanationResponse>(promptText, 1600);
    if (directResult && isValidAiPayload('builder', directResult)) {
      setL1Cache(cacheKey, JSON.stringify(directResult));
      if (directResult.componentExplanations) {
        seedChoiceCaches(components, directResult.componentExplanations, useCase, budget, tier);
      }
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Full Build JSON fallback failed:', e);
  }

  // 3. Dynamic Punchy Benchmark Fallback with Workload Differentiation
  const gpuPart = components.GPU;
  const cpuPart = components.CPU;
  const gpuScore = gpuPart?.benchmarkScore ?? 30;
  const cpuScore = cpuPart?.benchmarkScore ?? 30;

  const isEditing = useCase.toLowerCase().includes('edit') || useCase.toLowerCase().includes('content') || useCase.toLowerCase().includes('creator');
  const is3D = useCase.toLowerCase().includes('render') || useCase.toLowerCase().includes('3d') || useCase.toLowerCase().includes('blender');
  const isOffice = useCase.toLowerCase().includes('office') || useCase.toLowerCase().includes('personal') || useCase.toLowerCase().includes('work');

  let targetHeadline = '';
  let mainMetric = '';
  let secondaryMetric = '';

  if (isEditing) {
    if (gpuScore >= 55 || cpuScore >= 55) {
      targetHeadline = 'Smooth 4K & Multi-Cam Video Editing';
      mainMetric = 'real-time 4K 60fps timeline scrubbing in Premiere Pro and DaVinci Resolve with zero dropped frames';
      secondaryMetric = 'hardware-accelerated NVENC video rendering that exports 10-minute 4K videos in under 3 minutes, plus instant RAW photo batch exports in Lightroom';
    } else {
      targetHeadline = 'Fast 1080p & 1440p Content Creation';
      mainMetric = 'fluid 1080p timeline playback in Premiere Pro, CapCut, and DaVinci Resolve';
      secondaryMetric = 'snappy multi-layer editing in Photoshop and fast video clip exports';
    }
  } else if (is3D) {
    targetHeadline = '3D Modeling & Viewport Rendering';
    mainMetric = 'real-time OptiX/CUDA Cycles viewport rendering in Blender with responsive 3D viewport navigation';
    secondaryMetric = 'stable multi-core CPU rendering for complex asset geometry';
  } else if (isOffice) {
    targetHeadline = 'Fast Everyday Multitasking & Productivity';
    mainMetric = 'seamless handling of 30+ browser tabs, video conference calls with background blur, and heavy spreadsheets';
    secondaryMetric = 'snappy OS responsiveness with minimal electrical power draw and cool, quiet operation';
  } else {
    // Default / Gaming
    if (gpuScore >= 65) {
      targetHeadline = '1440p High / Ultra Gaming';
      mainMetric = '240+ FPS in competitive esports (Valorant, Apex Legends, CS2)';
      secondaryMetric = '80–110+ FPS in demanding AAA titles like Cyberpunk 2077 and Black Myth: Wukong';
    } else if (gpuScore >= 45) {
      targetHeadline = '1080p Ultra / 1440p Balanced Gaming';
      mainMetric = '165+ FPS in competitive esports (Valorant, CS2, Dota 2)';
      secondaryMetric = '65–85+ FPS in heavy modern titles like Cyberpunk 2077 and GTA V';
    } else {
      targetHeadline = '1080p High Esports Gaming';
      mainMetric = '120–144+ FPS in Valorant, CS2, and Dota 2';
      secondaryMetric = '55–70 FPS in medium-to-high settings across modern titles';
    }
  }

  const fallbackExplanations: Record<string, string> = {};
  for (const [cat, part] of Object.entries(components)) {
    if (!part) continue;
    switch (cat) {
      case 'CPU':
        fallbackExplanations[cat] = isEditing
          ? `${part.name} delivers fast multi-threaded compute, cutting video export times in Premiere Pro and accelerating timeline effects rendering.`
          : is3D
          ? `${part.name} provides high multi-core performance for fast CPU scene compilation and particle physics calculations.`
          : `${part.name} delivers steady multi-threaded throughput, handling high-framerate gaming while streaming to Discord and keeping 30+ browser tabs open without micro-stutters.`;
        break;
      case 'GPU':
        fallbackExplanations[cat] = isEditing
          ? `${part.name} provides dedicated VRAM and hardware video encoding, enabling real-time timeline effects scrubbing and ultra-fast video exports in DaVinci Resolve and Premiere Pro.`
          : is3D
          ? `${part.name} accelerates Blender OptiX/CUDA viewport ray tracing, rendering complex 3D scenes without viewport lag.`
          : `${part.name} targets ${targetHeadline} with ${mainMetric}, providing dedicated hardware video encoding for fast timeline rendering.`;
        break;
      case 'Motherboard':
        fallbackExplanations[cat] = `${part.name} provides clean VRM power delivery and PCIe expansion slots, ensuring sustained CPU clock speeds under prolonged ${useCase.toLowerCase()} sessions.`;
        break;
      case 'RAM':
        fallbackExplanations[cat] = isEditing
          ? `${part.name} provides ample memory capacity for After Effects RAM previews, multi-track 4K video timelines, and multi-layer Photoshop projects without disk cache lag.`
          : `${part.name} supplies high-bandwidth memory headroom, preventing system paging in asset-heavy open-world games and multi-app productivity.`;
        break;
      case 'Storage':
        fallbackExplanations[cat] = isEditing
          ? `${part.name} leverages ultra-fast NVMe read speeds, eliminating playback stutter when scrubbing high-bitrate 4K B-roll and large video project files.`
          : `${part.name} leverages high-speed NVMe PCIe bandwidth for sub-5-second Windows boot times and instant game map loading screens.`;
        break;
      case 'PSU':
        fallbackExplanations[cat] = `${part.name} delivers stable continuous wattage with a 20% transient headroom buffer, preventing sudden system shutdowns during peak ${isEditing ? 'render' : 'gaming'} power spikes.`;
        break;
      case 'Case':
        fallbackExplanations[cat] = `${part.name} promotes optimal airflow intake to exhaust GPU and CPU heat effectively in Philippine room temperatures.`;
        break;
      case 'Cooler':
        fallbackExplanations[cat] = `${part.name} tames processor thermal spikes, keeping CPU temperatures well below thermal throttling limits during sustained ${useCase.toLowerCase()} rendering.`;
        break;
      default:
        fallbackExplanations[cat] = `${part.name} balances capability and price efficiency within your ${formatPeso(budget)} budget.`;
    }
  }

  const fallbackResponse: BuilderExplanationResponse = {
    overallSummary: `Configured for ${targetHeadline}, this setup powers ${mainMetric} alongside ${secondaryMetric}. Hardware resources are carefully balanced to eliminate bottlenecks in your creative and gaming workflows.`,
    componentExplanations: fallbackExplanations,
    synergyNotes: `CPU and GPU compute capabilities are well-synchronized, preventing hardware bottlenecks across ${useCase.toLowerCase()} tasks.`,
    upgradePathAdvice: `Expansion headroom allows simple future drop-in upgrades (extra RAM kit or secondary NVMe SSD) without rebuilding the platform.`,
    isFallback: true,
  };
  return fallbackResponse;
}

// ---------------------------------------------------------------------------
// 2. Performance Calculator Module: Structured JSON Explanation
// ---------------------------------------------------------------------------

export async function explainPerformance(params: PerformanceExplanationParams): Promise<PerformanceExplanationResponse> {
  const { cpuName, cpuScore, gpuName, gpuScore, performanceScore, balanceRatio, tierLabel, weakerComponent, isImbalanced } = params;
  const cacheKey = `perf:${cpuName}:${gpuName}:${cpuScore}:${gpuScore}`;

  const cached = getL1Cache(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as PerformanceExplanationResponse;
      if (isValidAiPayload('performance', parsed)) {
        return parsed;
      }
    } catch {
      // Fall through
    }
  }

  const promptText = `TASK: Provide a structured JSON explanation of this PC hardware performance calculation.

CONTEXT:
- Processor: ${cpuName} (Benchmark Score: ${cpuScore}/100)
- Graphics Card: ${gpuName} (Benchmark Score: ${gpuScore}/100)
- Geometric Mean Performance Score: ${performanceScore}/100 (${tierLabel} Tier)
- Balance Ratio: ${balanceRatio.toFixed(2)} (${isImbalanced ? 'Bottleneck detected (< 0.60)' : 'Well-balanced (>= 0.60)'})
- Weaker Component: ${weakerComponent || (cpuScore < gpuScore ? 'CPU' : 'GPU')}

Respond ONLY with valid JSON matching this schema:
{
  "performanceSummary": "2 clear, jargon-free sentences explaining the combined computing throughput and real-world gaming capabilities.",
  "tierAssessment": "1-2 sentences describing what the ${tierLabel} tier achieves in gaming (target resolutions like 1080p Esports or 1440p/4K AAA) and productivity.",
  "bottleneckAnalysis": "1-2 relatable sentences explaining CPU vs GPU balance, using practical examples to show if one part is holding back the other.",
  "recommendation": "1-2 actionable sentences suggesting how to optimize or balance this hardware pairing for the best value."
}`;

  // 1. Supabase Edge Function
  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { module: 'performance', data: params },
    });
    if (!error && data?.result && isValidAiPayload('performance', data.result)) {
      setL1Cache(cacheKey, JSON.stringify(data.result));
      return data.result;
    }
  } catch {
    // Fall through
  }

  // 2. Direct Gemini Fallback
  try {
    const directResult = await callDirectGeminiJson<PerformanceExplanationResponse>(promptText, 750);
    if (directResult && isValidAiPayload('performance', directResult)) {
      setL1Cache(cacheKey, JSON.stringify(directResult));
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Performance JSON fallback failed:', e);
  }

  // 3. Deterministic offline fallback
  const fallbackResponse: PerformanceExplanationResponse = {
    performanceSummary: `Scoring ${performanceScore}/100, this setup uses geometric mean aggregation (√(${cpuScore} × ${gpuScore})) to reflect balanced compute throughput without artificially masking weaker parts.`,
    tierAssessment: `Classified in the ${tierLabel} tier, suitable for everyday computing, multimedia, and targeted workloads.`,
    bottleneckAnalysis: isImbalanced
      ? `A balance ratio of ${balanceRatio.toFixed(2)} indicates that the ${weakerComponent || 'weaker component'} limits overall system throughput during intensive tasks.`
      : `With a balance ratio of ${balanceRatio.toFixed(2)}, the processor and graphics card are well-matched with minimal bottlenecking.`,
    recommendation: isImbalanced
      ? `Consider pairing a more closely matched ${weakerComponent || 'component'} to maximize performance return on investment.`
      : 'This pairing achieves balanced efficiency across gaming and productive applications.',
    isFallback: true,
  };
  return fallbackResponse;
}

// ---------------------------------------------------------------------------
// 3. Wattage Calculator Module: Structured JSON Explanation
// ---------------------------------------------------------------------------

export async function explainWattage(params: WattageExplanationParams): Promise<WattageExplanationResponse> {
  const { cpuWattage, gpuWattage, systemWattage, totalRawWattage, calculatedTDPWithHeadroom, recommendedPsu } = params;
  const cacheKey = `wattage:${cpuWattage}:${gpuWattage}:${systemWattage}:${calculatedTDPWithHeadroom}:${recommendedPsu?.name || 'none'}`;

  const cached = getL1Cache(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as WattageExplanationResponse;
      if (isValidAiPayload('wattage', parsed)) {
        return parsed;
      }
    } catch {
      // Fall through
    }
  }

  const promptText = `TASK: Provide a structured JSON explanation of this PC power supply and wattage calculation.

CONTEXT:
- CPU Rated TDP: ${cpuWattage}W
- GPU Estimated Draw: ${gpuWattage}W
- Auxiliary / Motherboard / RAM / Fans Baseline: ${systemWattage}W
- Total Continuous Raw Power: ${totalRawWattage}W
- Calculated System TDP with 20% Headroom (rounded to 50W increment): ${calculatedTDPWithHeadroom}W
- Recommended Power Supply from Store Inventory: ${recommendedPsu ? `${recommendedPsu.name} (${recommendedPsu.capacity}W, ${recommendedPsu.efficiencyRating || '80 PLUS'})` : 'No in-stock PSU meets calculated TDP'}

Respond ONLY with valid JSON matching this schema:
{
  "wattageSummary": "2 clear sentences breaking down the system's continuous power draw and explaining why real-world components need more than raw wattage.",
  "headroomExplanation": "1-2 sentences explaining transient power spikes during intense gaming scenes or render loads, and why 20% headroom acts as a safety shock absorber to prevent shutdowns.",
  "psuRecommendation": "1-2 sentences explaining why the selected power supply is the optimal electrical match from store inventory.",
  "efficiencyAdvice": "1 sentence on 80 PLUS certification and energy efficiency, helping save on Philippine electricity bills."
}`;

  // 1. Supabase Edge Function
  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { module: 'wattage', data: params },
    });
    if (!error && data?.result && isValidAiPayload('wattage', data.result)) {
      setL1Cache(cacheKey, JSON.stringify(data.result));
      return data.result;
    }
  } catch {
    // Fall through
  }

  // 2. Direct Gemini Fallback
  try {
    const directResult = await callDirectGeminiJson<WattageExplanationResponse>(promptText, 700);
    if (directResult && isValidAiPayload('wattage', directResult)) {
      setL1Cache(cacheKey, JSON.stringify(directResult));
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Wattage JSON fallback failed:', e);
  }

  // 3. Deterministic offline fallback
  const fallbackResponse: WattageExplanationResponse = {
    wattageSummary: `Your system draws ${totalRawWattage}W under normal load. Adding a 20% safety headroom rounds up to a recommended ${calculatedTDPWithHeadroom}W threshold.`,
    headroomExplanation: 'The 20% safety buffer absorbs sudden transient voltage spikes during peak gaming or rendering to prevent unexpected shutdowns.',
    psuRecommendation: recommendedPsu
      ? `The ${recommendedPsu.name} (${recommendedPsu.capacity}W) satisfies your continuous power requirement with stable operating overhead.`
      : `An in-stock power supply with at least ${calculatedTDPWithHeadroom}W is recommended to safely power this configuration.`,
    efficiencyAdvice: 'Look for an 80 PLUS certified power supply to maintain electrical efficiency and lower electricity consumption.',
    isFallback: true,
  };
  return fallbackResponse;
}

// ---------------------------------------------------------------------------
// 4. Parts Comparison Module: Structured JSON Explanation
// ---------------------------------------------------------------------------

export async function explainComparison(params: ComparisonExplanationParams): Promise<ComparisonExplanationResponse> {
  const { category, partA, partB, useCase = 'Gaming and General Productivity' } = params;
  const normalizedUseCase = (useCase.trim() || 'Gaming and General Productivity').replace(/\s+/g, ' ').toLowerCase();
  const cacheKey = `comp:${category}:${partA.id}:${partB.id}:${normalizedUseCase}`;

  const cached = getL1Cache(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as ComparisonExplanationResponse;
      if (isValidAiPayload('comparison', parsed)) {
        return parsed;
      }
    } catch {
      // Fall through
    }
  }

  const priceDiff = (partB.price || 0) - (partA.price || 0);
  const promptText = `TASK: Provide a structured JSON side-by-side comparison between two ${category} options for Gilmore IT.

CONTEXT:
- Category: ${category}
- Workload Focus: ${useCase}
- Part A: ${partA.name} (${formatPeso(partA.price)}) | Benchmark: ${partA.benchmarkScore ?? 'N/A'} | Specs: ${JSON.stringify(partA.specs || {})}
- Part B: ${partB.name} (${formatPeso(partB.price)}) [Price Delta: ${formatPeso(Math.abs(priceDiff))} ${priceDiff > 0 ? 'more expensive' : 'cheaper'}] | Benchmark: ${partB.benchmarkScore ?? 'N/A'} | Specs: ${JSON.stringify(partB.specs || {})}

Respond ONLY with valid JSON matching this schema:
{
  "comparisonSummary": "2 plain-language sentences comparing core architectural specs, clock speeds, or VRAM/memory capacities in everyday terms.",
  "specTradeoffs": "1-2 sentences describing tangible real-world features or performance gains versus sacrifices between the two parts.",
  "pricePerformanceVerdict": "1-2 sentences evaluating if the price difference delivers a meaningful real-world speed boost or if the cheaper option is the smarter buy.",
  "recommendation": "1-2 sentences giving a definitive verdict on which type of builder or student profile should choose Part A versus Part B."
}`;

  // 1. Supabase Edge Function
  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { module: 'comparison', data: params },
    });
    if (!error && data?.result && isValidAiPayload('comparison', data.result)) {
      setL1Cache(cacheKey, JSON.stringify(data.result));
      return data.result;
    }
  } catch {
    // Fall through
  }

  // 2. Direct Gemini Fallback
  try {
    const directResult = await callDirectGeminiJson<ComparisonExplanationResponse>(promptText, 750);
    if (directResult && isValidAiPayload('comparison', directResult)) {
      setL1Cache(cacheKey, JSON.stringify(directResult));
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Comparison JSON fallback failed:', e);
  }

  // 3. Deterministic offline fallback
  const fallbackResponse: ComparisonExplanationResponse = {
    comparisonSummary: `Comparing ${partA.name} against ${partB.name} for ${category.toLowerCase()} workloads.`,
    specTradeoffs: priceDiff > 0
      ? `Upgrading to ${partB.name} costs ${formatPeso(Math.abs(priceDiff))} more for higher clock speeds and capability.`
      : `Choosing ${partB.name} saves ${formatPeso(Math.abs(priceDiff))} with practical performance for everyday tasks.`,
    pricePerformanceVerdict: priceDiff > 0
      ? 'The price increase delivers proportional performance gains for heavy workloads.'
      : 'Cost savings make Part B a budget-conscious selection with solid baseline specs.',
    recommendation: `Choose ${partB.name} if prioritizing ${priceDiff > 0 ? 'higher performance ceiling' : 'cost savings'}, or stick with ${partA.name} for balanced utility.`,
    isFallback: true,
  };
  return fallbackResponse;
}

// ---------------------------------------------------------------------------
// Legacy Single-Item Functions (Preserved for compatibility)
// ---------------------------------------------------------------------------

export async function explainComponentChoice(params: ComponentChoiceParams): Promise<string> {
  const { category, part, useCase, budget, tier } = params;
  const cacheKey = `choice:${category}:${part.id}:${useCase}:${tier || 'auto'}:${Math.round(budget / 10000)}`;

  const cached = getL1Cache(cacheKey);
  if (cached && isValidAiPayload('text', cached)) return cached;

  const promptText = `TASK: Explain why this ${category} was selected for this PC build.

CONTEXT:
- Workload / Use Case: ${useCase}
- Total Budget: ${formatPeso(budget)} (${tier || 'Balanced'} tier)
- Selected Component: ${part.name} (${formatPeso(part.price)})
- Specs: ${JSON.stringify(part.specs || {})}

Explain in 2-3 clear, educational sentences why this part fits this ${useCase} build, translating its specs into real-world benefits for a Filipino student or builder.`;

  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { type: 'choice', data: params },
    });
    if (!error && typeof data?.explanation === 'string' && isValidAiPayload('text', data.explanation)) {
      setL1Cache(cacheKey, data.explanation);
      return data.explanation;
    }
  } catch {
    // Fall through
  }

  try {
    const directResult = await callDirectGeminiText(promptText);
    if (directResult && isValidAiPayload('text', directResult)) {
      setL1Cache(cacheKey, directResult);
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Gemini fallback failed:', e);
  }

  const specDetails = Object.entries(part.specs || {})
    .slice(0, 2)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  const fallback = `${part.name} was selected for this ${useCase.toLowerCase()} build for balanced performance within your ${formatPeso(budget)} budget${specDetails ? ` (${specDetails})` : ''}.`;
  return fallback;
}

export async function explainAlternativeTradeoff(params: AlternativeTradeoffParams): Promise<string> {
  const { category, chosenPart, altPart, useCase } = params;
  const cacheKey = `alt:${category}:${chosenPart.id}:${altPart.id}:${useCase}`;

  const cached = getL1Cache(cacheKey);
  if (cached && isValidAiPayload('text', cached)) return cached;

  const priceDiff = altPart.price - chosenPart.price;
  const comparison = priceDiff > 0
    ? `${formatPeso(Math.abs(priceDiff))} higher price`
    : `${formatPeso(Math.abs(priceDiff))} lower price`;

  const promptText = `TASK: Explain the practical trade-off of choosing this alternative ${category} instead of the primary pick.

CONTEXT:
- Category: ${category}
- Workload / Use Case: ${useCase}
- Primary Pick: ${chosenPart.name} (${formatPeso(chosenPart.price)})
- Alternative Pick: ${altPart.name} (${formatPeso(altPart.price)}) [${comparison}]
- Alternative Specs: ${JSON.stringify(altPart.specs || {})}

Explain in 2-3 plain sentences what the builder gains or sacrifices (real-world speed, future-proofing, or cost savings) by switching to this alternative.`;

  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { type: 'alternative', data: params },
    });
    if (!error && typeof data?.explanation === 'string' && isValidAiPayload('text', data.explanation)) {
      setL1Cache(cacheKey, data.explanation);
      return data.explanation;
    }
  } catch {
    // Fall through
  }

  try {
    const directResult = await callDirectGeminiText(promptText);
    if (directResult && isValidAiPayload('text', directResult)) {
      setL1Cache(cacheKey, directResult);
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Gemini fallback failed:', e);
  }

  const fallback = priceDiff < 0
    ? `Choosing ${altPart.name} saves ${formatPeso(Math.abs(priceDiff))} while keeping your build compatible for ${useCase.toLowerCase()} tasks.`
    : `Upgrading to ${altPart.name} costs ${formatPeso(priceDiff)} more, offering higher specifications for more demanding ${useCase.toLowerCase()} workloads.`;
  return fallback;
}

export async function explainSuggestedFix(params: SuggestedFixParams): Promise<string> {
  const { category, currentPart, fixPart } = params;
  const cacheKey = `fix:${category}:${currentPart.id}:${fixPart.id}`;

  const cached = getL1Cache(cacheKey);
  if (cached && isValidAiPayload('text', cached)) return cached;

  const promptText = `TASK: Explain why swapping to this replacement ${category} resolves a hardware compatibility conflict.

CONTEXT:
- Current Pick: ${currentPart.name} (${formatPeso(currentPart.price)})
- Suggested Fix: ${fixPart.name} (${formatPeso(fixPart.price)})
- Fix Specs: ${JSON.stringify(fixPart.specs || {})}

Explain in 2-3 clear sentences why this replacement fixes the physical or electrical compatibility conflict while maintaining balanced performance with the rest of the build.`;

  try {
    const { data, error } = await supabase.functions.invoke('gemini-explain', {
      body: { type: 'conflict', data: params },
    });
    if (!error && typeof data?.explanation === 'string' && isValidAiPayload('text', data.explanation)) {
      setL1Cache(cacheKey, data.explanation);
      return data.explanation;
    }
  } catch {
    // Fall through
  }

  try {
    const directResult = await callDirectGeminiText(promptText);
    if (directResult && isValidAiPayload('text', directResult)) {
      setL1Cache(cacheKey, directResult);
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Direct Gemini fallback failed:', e);
  }

  const fallback = `Swapping to ${fixPart.name} (${formatPeso(fixPart.price)}) resolves the constraint conflict and provides full hardware compatibility with your other selected parts.`;
  return fallback;
}

// ---------------------------------------------------------------------------
// 5. Admin Filter Editor: AI Weight Optimization & Equation Verification
// ---------------------------------------------------------------------------

export interface UseCaseAiRecommendation {
  gpuWeight: number;
  cpuWeight: number;
  balanceFactor: number;
  budgetBonusWeight: number;
  equation: string;
  rationale: string;
}

export interface EquationSanityReview {
  isBalanced: boolean;
  scoreSummary: string;
  warnings: string[];
  suggestions: string[];
}

export async function optimizeUseCaseWeightsWithGemini(
  useCaseName: string,
  description?: string
): Promise<UseCaseAiRecommendation> {
  const promptText = `TASK: Recommend optimal PC Builder objective function weights for the following workload:
Workload Name: "${useCaseName}"
Workload Description: "${description || 'General PC computing'}"

Analyze computational demands across:
1. gpuWeight (0.0 to 1.0): graphics compute & VRAM priority
2. cpuWeight (0.0 to 1.0): processor core & single-thread priority
3. balanceFactor (0.0 to 1.0): geometric mean bottleneck protection factor
4. budgetBonusWeight (0.0 to 1.0): cost savings incentive (higher for budget/office profiles)

Respond strictly with valid JSON conforming to this schema:
{
  "gpuWeight": 0.65,
  "cpuWeight": 0.35,
  "balanceFactor": 0.25,
  "budgetBonusWeight": 0.0,
  "equation": "(gpu * 0.65 + cpu * 0.35) * min(1, sqrt(cpu * gpu) / 40)",
  "rationale": "2 concise sentences explaining why these specific weights match this workload."
}`;

  try {
    const directResult = await callDirectGeminiJson<UseCaseAiRecommendation>(promptText, 600);
    if (directResult && typeof directResult.gpuWeight === 'number') {
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Gemini use case recommendation failed:', e);
  }

  // Fallback heuristic if API key is not present or offline
  const lower = (useCaseName + ' ' + (description || '')).toLowerCase();
  let gpu = 0.5;
  let cpu = 0.5;
  let balance = 0.2;
  let savings = 0.1;
  let rationale = `Balanced hardware weights calibrated for ${useCaseName}.`;

  if (lower.includes('game') || lower.includes('fps') || lower.includes('esport')) {
    gpu = 0.70;
    cpu = 0.30;
    balance = 0.30;
    savings = 0.0;
    rationale = 'High GPU weight for 3D rasterization and framerates, with moderate CPU balance to prevent bottlenecks.';
  } else if (lower.includes('render') || lower.includes('blender') || lower.includes('3d') || lower.includes('cad')) {
    gpu = 0.65;
    cpu = 0.35;
    balance = 0.25;
    savings = 0.0;
    rationale = 'Heavy GPU VRAM and compute priority for rendering pipelines, supported by adequate multi-threading.';
  } else if (lower.includes('edit') || lower.includes('video') || lower.includes('stream') || lower.includes('music')) {
    cpu = 0.60;
    gpu = 0.40;
    balance = 0.20;
    savings = 0.0;
    rationale = 'Higher CPU core allocation for video encoding and multitasking, with dedicated GPU acceleration.';
  } else if (lower.includes('office') || lower.includes('school') || lower.includes('student') || lower.includes('budget')) {
    cpu = 1.0;
    gpu = 0.0;
    balance = 0.0;
    savings = 1.0;
    rationale = 'Focused on responsive CPU processing and everyday office productivity with integrated graphics and 0% discrete GPU cost.';
  }

  return {
    gpuWeight: gpu,
    cpuWeight: cpu,
    balanceFactor: balance,
    budgetBonusWeight: savings,
    equation: gpu > 0
      ? `(gpu * ${gpu.toFixed(2)} + cpu * ${cpu.toFixed(2)}) * min(1, sqrt(cpu * gpu) / 40)${savings > 0 ? ` + savings * ${savings.toFixed(2)}` : ''}`
      : `cpu * ${cpu.toFixed(2)}${savings > 0 ? ` + savings * ${savings.toFixed(2)}` : ''}`,
    rationale,
  };
}

export async function verifyEquationWithGemini(
  useCaseName: string,
  gpuWeight: number,
  cpuWeight: number,
  balanceFactor: number,
  budgetBonusWeight: number,
  equation: string
): Promise<EquationSanityReview> {
  const promptText = `TASK: Review the mathematical sanity and hardware optimization balance of this PC Builder objective function:
Workload: "${useCaseName}"
GPU Weight: ${gpuWeight} (${Math.round(gpuWeight * 100)}%)
CPU Weight: ${cpuWeight} (${Math.round(cpuWeight * 100)}%)
Geometric Balance Factor: ${balanceFactor} (${Math.round(balanceFactor * 100)}%)
Budget Savings Bonus: ${budgetBonusWeight} (${Math.round(budgetBonusWeight * 100)}%)
Equation: "${equation}"

Respond strictly with valid JSON conforming to this schema:
{
  "isBalanced": true,
  "scoreSummary": "1-2 sentences summarizing the profile's characteristics and hardware preference.",
  "warnings": ["Array of any specific mathematical or hardware bottleneck warnings, or empty array if none"],
  "suggestions": ["Array of 1-2 actionable tips to optimize the weights, or empty array if optimal"]
}`;

  try {
    const directResult = await callDirectGeminiJson<EquationSanityReview>(promptText, 600);
    if (directResult && typeof directResult.isBalanced === 'boolean') {
      return directResult;
    }
  } catch (e) {
    console.warn('[geminiService] Gemini equation verification failed:', e);
  }

  const warnings: string[] = [];
  const suggestions: string[] = [];
  const sumWeights = gpuWeight + cpuWeight;

  if (Math.abs(sumWeights - 1.0) > 0.05) {
    warnings.push(`CPU weight (${Math.round(cpuWeight * 100)}%) + GPU weight (${Math.round(gpuWeight * 100)}%) sums to ${Math.round(sumWeights * 100)}% instead of 100%.`);
    suggestions.push('Click "Auto-Balance CPU + GPU to 100%" to normalize core weights.');
  }
  if (gpuWeight > 0.85 && balanceFactor < 0.1) {
    warnings.push('Extremely high GPU weight with low bottleneck factor may select weak processors for fast graphics cards.');
    suggestions.push('Consider raising Bottleneck Protection to at least 20%.');
  }

  return {
    isBalanced: warnings.length === 0,
    scoreSummary: `Mathematical profile configured for ${useCaseName}: prioritizing ${Math.round(gpuWeight * 100)}% GPU, ${Math.round(cpuWeight * 100)}% CPU, and ${Math.round(budgetBonusWeight * 100)}% budget retention.`,
    warnings,
    suggestions,
  };
}


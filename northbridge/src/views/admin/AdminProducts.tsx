import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { supabase } from '../../lib/supabaseClient';
import { uploadImageToR2, resolveStorageUrl } from '../../lib/storageService';
import { AdminLayout } from './AdminShared';
import { ImageCropModal } from '../components/ImageCropModal';
import bgImage from '../../assets/main bg.png';
import { findMatches } from '../../shared/matchName';
import { extractChipsetCode, extractCpuSocket } from '../../shared/chipsetCode';

interface AdminProductsProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

interface ProductSpec {
  label: string;
  value: string;
}

interface Product {
  id: string;
  code: string;
  name: string;
  category: string;
  brand: string;
  price: number;
  stock: number;
  warranty: string;
  features?: string[];
  imageUrl?: string;
  specs: ProductSpec[];
  isPublished: boolean;
  benchmarkScore?: number;
}

const PART_CATEGORIES = ['CPU', 'Motherboard', 'GPU', 'RAM', 'Storage', 'PSU', 'Case', 'Cooler', 'Other'];

const PAGE_SIZE = 10;

// Flexible warranty: a number paired with a unit, or a fixed option like
// "No Warranty" / "Lifetime" that doesn't need a number.
const WARRANTY_UNITS = ['No Warranty', 'Days', 'Months', 'Years', 'Lifetime'];

// Which spec fields matter to a buyer, per part category. Drives the dynamic
// fields in the add/edit modal and the spec rows shown on the user-facing side.
// Users can also add extra specs beyond this list from the modal (and "Other"
// has no preset fields at all — it's fully manual).
const CATEGORY_SPEC_FIELDS: Record<string, string[]> = {
  CPU: ['Socket', 'Cores', 'Threads', 'Base Clock', 'Boost Clock', 'Cache', 'TDP', 'Integrated Graphics', 'Architecture'],
  Motherboard: [
    'Socket',
    'Chipset',
    'Form Factor',
    'Memory Type',
    'Memory Slots',
    'Max Memory',
    'PCIe Slots',
    'M.2 Slots',
    'SATA Ports',
    'Wi-Fi / Bluetooth',
  ],
  GPU: [
    'VRAM',
    'Memory Type',
    'Length',
    'Power Connector',
    'Core Clock',
    'Boost Clock',
    'CUDA / Stream Cores',
    'Outputs',
    'TDP',
    'Recommended PSU',
  ],
  RAM: ['Capacity', 'Speed', 'Memory Type', 'Modules', 'CAS Latency', 'Voltage', 'RGB'],
  Storage: ['Capacity', 'Type', 'Interface', 'Form Factor', 'Read Speed', 'Write Speed', 'Endurance (TBW)'],
  PSU: ['Wattage', 'Efficiency Rating', 'Modular', 'Form Factor', 'Protections', 'Fan Size'],
  Case: [
    'Type',
    'Color',
    'Side Panel',
    'Fan Support',
    'Motherboard Support',
    'Supported Form Factors',
    'Max GPU Length (mm)',
    'Included Fans',
    'Radiator Support',
    'Front I/O',
  ],
  Cooler: ['Type', 'Size', 'Socket Support', 'Fan Speed', 'RGB', 'Noise Level', 'TDP Rating'],
  Other: [],
};

type SortOption =
  | 'newest'
  | 'name-asc'
  | 'name-desc'
  | 'category-asc'
  | 'category-desc'
  | 'status-asc'
  | 'status-desc'
  | 'price-asc'
  | 'price-desc'
  | 'stock-asc'
  | 'stock-desc';

const SORT_LABELS: Record<SortOption, string> = {
  newest: 'Newest',
  'name-asc': 'Name (A–Z)',
  'name-desc': 'Name (Z–A)',
  'category-asc': 'Product Type (A–Z)',
  'category-desc': 'Product Type (Z–A)',
  'status-asc': 'Status (Published first)',
  'status-desc': 'Status (Draft first)',
  'price-asc': 'Price (Low to High)',
  'price-desc': 'Price (High to Low)',
  'stock-asc': 'Stock (Low to High)',
  'stock-desc': 'Stock (High to Low)',
};

const formatPrice = (value: number): string => `₱${value.toLocaleString('en-PH')}`;

function formatSyncDate(iso: string | null): string {
  if (!iso) return 'Never synced';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Button label uses whichever of the two cache tables is older/emptier -
// that's the one that actually limits how current the auto-match data is.
function formatSyncLabel(sync: { benchmarks: string | null; chipsets: string | null } | null): string {
  if (!sync) return 'Sync data: …';
  if (!sync.benchmarks || !sync.chipsets) return 'Sync data: never synced';
  const oldest = sync.benchmarks < sync.chipsets ? sync.benchmarks : sync.chipsets;
  return `Sync data: ${formatSyncDate(oldest)}`;
}

interface CustomSpecRow {
  id: string;
  label: string;
  value: string;
}

interface CustomFeatureRow {
  id: string;
  value: string;
}
//tite
const emptyForm = {
  name: '',
  category: '',
  brand: '',
  price: '',
  stock: '',
  warrantyValue: '',
  warrantyUnit: '',
  imageUrl: null as string | null,
};

// "6 Months" / "2 Years" / "No Warranty" / "Lifetime" -> { value, unit }
const parseWarranty = (warranty: string): { value: string; unit: string } => {
  if (!warranty) return { value: '', unit: '' };
  if (warranty === 'No Warranty' || warranty === 'Lifetime') return { value: '', unit: warranty };
  const match = warranty.match(/^(\d+)\s*(day|days|month|months|year|years)$/i);
  if (match) {
    const rawUnit = match[2].toLowerCase();
    const unit = rawUnit.startsWith('day') ? 'Days' : rawUnit.startsWith('month') ? 'Months' : 'Years';
    return { value: match[1], unit };
  }
  return { value: '', unit: '' };
};

// { value, unit } -> "6 Months" / "No Warranty" / "Lifetime"
const composeWarranty = (value: string, unit: string): string => {
  if (unit === 'No Warranty' || unit === 'Lifetime') return unit;
  if (unit && value.trim() !== '') return `${value.trim()} ${unit}`;
  return '';
};

// Distributor price-list section headers (from the client's P&L xlsx) mapped
// to the categories this build tool actually tracks. Sections not listed here
// (accessories, laptops, printers, etc.) are intentionally skipped on import -
// they're not PC-build components.
const CATEGORY_SECTION_MAP: Record<string, string> = {
  'AMD - BOX CPU': 'CPU',
  'AMD TRAY- CPU': 'CPU',
  'INTEL BOX-CPU': 'CPU',
  'INTEL TRAY-CPU': 'CPU',
  'AMD BOARD': 'Motherboard',
  'INTEL BOARD': 'Motherboard',
  'DDR3 MEMORY': 'RAM',
  'DDR4 MEMORY': 'RAM',
  'DDR5 MEMORY': 'RAM',
  CASE: 'Case',
  'HIGHEND CASE': 'Case',
  'SLIM CASE': 'Case',
  'COOLER/FAN': 'Cooler',
  'POWER SUPPLY': 'PSU',
  'SSD/M.2': 'Storage',
  'SSD/SATA': 'Storage',
  'HARD DISK DESK': 'Storage',
  'HDD DESKTOP': 'Storage',
  VGA: 'GPU',
};

// CPU rows never name a manufacturer in the description ("Ryzen 5 8500G BOX
// Processor" - no "AMD"), so brand comes from the section instead. Every
// other category does name its brand in the description text.
function deriveBrand(category: string, sectionName: string, description: string): string {
  if (category === 'CPU') {
    return sectionName.includes('INTEL') ? 'Intel' : 'AMD';
  }
  let text = description.replace(/^\([^)]*\)\s*/, '');
  text = text.replace(/^\d+(\.\d+)?\s*(GB|TB|Watts?|W)\b\s*/i, '');
  const match = text.match(/^[A-Za-z][A-Za-z0-9.-]*/);
  return match ? match[0] : '';
}

// e.g. "... (1Year Warranty)" / "... (3Months Warranty)" -> "1 Years" / "3 Months"
function extractWarranty(description: string): string {
  const match = description.match(/\((\d+)\s*(day|days|month|months|year|years)\s*warranty\)/i);
  if (match) {
    const unitRaw = match[2].toLowerCase();
    const unit = unitRaw.startsWith('day') ? 'Days' : unitRaw.startsWith('month') ? 'Months' : 'Years';
    return composeWarranty(match[1], unit);
  }
  if (/no\s*warranty/i.test(description)) return 'No Warranty';
  return '';
}

// Pulls whatever spec values are plainly stated in the price-list description
// text (capacity, wattage, memory speed, etc). Fields that need an external
// reference to resolve - e.g. a motherboard's socket from its chipset code -
// are left for a later enrichment pass, not guessed here.
function extractSpecsForCategory(category: string, description: string, sectionName: string): ProductSpec[] {
  const specs: ProductSpec[] = [];
  const push = (label: string, value: string | undefined | null) => {
    if (value) specs.push({ label, value });
  };

  switch (category) {
    case 'PSU': {
      const wattage = description.match(/(\d{3,4})\s*Watts?/i);
      push('Wattage', wattage ? `${wattage[1]}W` : null);
      const efficiency = description.match(/80\s*\+?\s*Plus\s*(Bronze|Gold|Silver|Platinum|Titanium|White)/i);
      push('Efficiency Rating', efficiency ? `80+ ${efficiency[1]}` : null);
      break;
    }
    case 'RAM': {
      const capacity = description.match(/(\d+GB)/i);
      push('Capacity', capacity ? capacity[1] : null);
      const speed = description.match(/(DDR[345])[\s-]?(\d{3,5})\s*Mhz/i);
      if (speed) {
        push('Memory Type', speed[1].toUpperCase());
        push('Speed', `${speed[1].toUpperCase()}-${speed[2]}`);
      }
      break;
    }
    case 'GPU': {
      const vram = description.match(/(\d+GB)/i);
      push('VRAM', vram ? vram[1] : null);
      const memType = description.match(/(GDDR\d[A-Z]?X?)/i);
      push('Memory Type', memType ? memType[1].toUpperCase() : null);
      break;
    }
    case 'Storage': {
      const capacity = description.match(/(\d+\s*(?:GB|TB))/i);
      push('Capacity', capacity ? capacity[1].replace(/\s+/, '') : null);
      if (sectionName.includes('M.2')) push('Interface', 'M.2 NVMe');
      else if (sectionName.includes('SATA')) push('Interface', 'SATA');
      break;
    }
    default:
      break;
  }

  return specs;
}

interface ParsedImportRow {
  stockCode: string;
  descLines: string[];
  price: number;
  qty: number;
}

interface ImportResult {
  products: Product[];
  importedCount: number;
  skippedCount: number;
}

// Walks the raw xlsx rows (as arrays-of-cells) and reconstructs products from
// the price list's layout: a section-header row switches the active category,
// a row with both a stock code and a price starts a new product, and a row
// with only a description continues the previous product's wrapped text.
function parsePriceListRows(rows: unknown[][]): ImportResult {
  const headerIdx = rows.findIndex(
    (r) => typeof r[0] === 'string' && r[0].trim().toLowerCase() === 'stock code'
  );
  const dataRows = headerIdx >= 0 ? rows.slice(headerIdx + 1) : rows;

  const products: Product[] = [];
  let skippedCount = 0;
  let currentSection = '';
  let currentCategory: string | null = null;
  let current: ParsedImportRow | null = null;

  const flush = () => {
    if (!current) return;
    if (currentCategory) {
      const description = current.descLines.join(' ').replace(/\s+/g, ' ').trim();
      products.push({
        id: `import-${current.stockCode}`,
        code: current.stockCode,
        name: description,
        category: currentCategory,
        brand: deriveBrand(currentCategory, currentSection, description),
        price: current.price,
        stock: current.qty,
        warranty: extractWarranty(description),
        specs: extractSpecsForCategory(currentCategory, description, currentSection),
        isPublished: false,
      });
    } else {
      skippedCount += 1;
    }
    current = null;
  };

  for (const row of dataRows) {
    const [a, b, c, d] = row;
    const isSectionHeader = a != null && b == null && c == null && d == null;
    if (isSectionHeader) {
      flush();
      currentSection = String(a).trim().toUpperCase();
      currentCategory = CATEGORY_SECTION_MAP[currentSection] ?? null;
      continue;
    }
    const isProductStart = a != null && c != null;
    if (isProductStart) {
      flush();
      current = {
        stockCode: String(a).trim(),
        descLines: [String(b ?? '').trim()],
        price: Number(c) || 0,
        qty: Number(d) || 0,
      };
      continue;
    }
    const isContinuation = a == null && b != null;
    if (isContinuation && current) {
      current.descLines.push(String(b).trim());
      continue;
    }
    // Blank or unrecognized row - close out whatever product was in progress.
    flush();
  }
  flush();

  return { products, importedCount: products.length, skippedCount };
}

// nb_pcparts row shape (Supabase). pcpart_specs is a plain text column, not
// jsonb - the app-level convention is to JSON-serialize an envelope of
// { specs, features } into it, since the ERD has no dedicated features
// column either and this avoids asking for yet another schema change for one
// optional field.
interface PcPartRow {
  pcpart_id: string;
  pcpart_name: string;
  pcpart_brand: string | null;
  pcpart_specs: string | null;
  pcpart_price: number;
  pcpart_stock: number;
  pcpart_category: string | null;
  pcpart_code: string | null;
  pcpart_warranty: string | null;
  pcpart_image_url: string | null;
  pcpart_is_published: boolean;
  pcpart_benchmark_score: number | null;
}

function rowToProduct(row: PcPartRow): Product {
  let specs: ProductSpec[] = [];
  let features: string[] | undefined;
  try {
    const parsed = row.pcpart_specs ? JSON.parse(row.pcpart_specs) : null;
    if (Array.isArray(parsed)) {
      // Defensive fallback for a bare specs array with no features envelope.
      specs = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.specs)) specs = parsed.specs;
      if (Array.isArray(parsed.features) && parsed.features.length > 0) features = parsed.features;
    }
  } catch {
    specs = [];
  }

  return {
    id: row.pcpart_id,
    code: row.pcpart_code ?? '',
    name: row.pcpart_name,
    category: row.pcpart_category ?? '',
    brand: row.pcpart_brand ?? '',
    price: row.pcpart_price,
    stock: row.pcpart_stock,
    warranty: row.pcpart_warranty ?? '',
    features,
    imageUrl: resolveStorageUrl(row.pcpart_image_url),
    specs,
    isPublished: row.pcpart_is_published,
    benchmarkScore: row.pcpart_benchmark_score ?? undefined,
  };
}

// Product -> upsert/insert payload. Omits pcpart_id - the database assigns
// one on insert; edits target an existing row separately via .eq('pcpart_id', ...).
//
// Deliberately omits pcpart_is_published always, and pcpart_benchmark_score
// unless a value is known: Supabase's upsert/update only touches columns
// present in the payload, so leaving these out means a new row gets the
// column's DB default while re-importing an EXISTING row (upsert-by-code)
// leaves its current publish status / benchmark score untouched instead of
// clobbering it just because this run didn't find a fresh match.
function productToRow(product: Omit<Product, 'id' | 'isPublished'>): Omit<PcPartRow, 'pcpart_id' | 'pcpart_is_published' | 'pcpart_benchmark_score'> & { pcpart_benchmark_score?: number } {
  return {
    pcpart_name: product.name,
    pcpart_brand: product.brand,
    pcpart_specs: JSON.stringify({ specs: product.specs, features: product.features ?? [] }),
    pcpart_price: product.price,
    pcpart_stock: product.stock,
    pcpart_category: product.category,
    pcpart_code: product.code,
    pcpart_warranty: product.warranty,
    pcpart_image_url: product.imageUrl ?? null,
    ...(product.benchmarkScore !== undefined ? { pcpart_benchmark_score: product.benchmarkScore } : {}),
  };
}

// Which fields a product needs before it's allowed to publish, per category.
// Only gates on what the pipeline can actually populate today: CPU/GPU need
// a benchmark score (from nb_benchmark_cache / the weekly scrape); CPU also
// needs Socket (derived from the model number by extractCpuSocket, no
// external source needed); Motherboard needs Socket + Memory Type (from
// nb_chipset_ontology_cache). Everything else has no external enrichment
// step yet, so there's nothing to gate on.
function isProductComplete(product: Product): { complete: boolean; missing: string[] } {
  const missing: string[] = [];
  if (product.category === 'CPU' || product.category === 'GPU') {
    if (product.benchmarkScore === undefined) missing.push('benchmark score');
    if (product.category === 'CPU') {
      const hasSocket = product.specs.some((s) => s.label === 'Socket' && s.value.trim() !== '');
      if (!hasSocket) missing.push('Socket');
    }
  } else if (product.category === 'Motherboard') {
    const hasSocket = product.specs.some((s) => s.label === 'Socket' && s.value.trim() !== '');
    const hasMemoryType = product.specs.some((s) => s.label === 'Memory Type' && s.value.trim() !== '');
    if (!hasSocket) missing.push('Socket');
    if (!hasMemoryType) missing.push('Memory Type');
  }
  return { complete: missing.length === 0, missing };
}

interface BenchmarkCacheRow {
  category: 'CPU' | 'GPU';
  entry_name: string;
  score: number;
}

interface ChipsetCacheRow {
  chipset_code: string;
  socket: string;
  memory_type: string;
}

// Matches freshly-imported products against the last weekly scrape snapshot
// (cached in nb_benchmark_cache / nb_chipset_ontology_cache) so a product
// can arrive with its benchmark score / socket+memory already filled in,
// instead of waiting up to a week for the next scheduled scrape run to
// reach it. Same precision-over-recall matching rule as the scrape scripts:
// an ambiguous or missing match is left blank, never guessed.
async function enrichFromCache(parsed: Product[]): Promise<{ products: Product[]; matchedCount: number }> {
  const needsBenchmark = parsed.some((p) => p.category === 'CPU' || p.category === 'GPU');
  const needsChipset = parsed.some((p) => p.category === 'Motherboard');

  const [benchmarkResult, chipsetResult] = await Promise.all([
    needsBenchmark
      ? supabase.from('nb_benchmark_cache').select('category, entry_name, score').in('category', ['CPU', 'GPU'])
      : Promise.resolve({ data: [] as BenchmarkCacheRow[], error: null }),
    needsChipset
      ? supabase.from('nb_chipset_ontology_cache').select('chipset_code, socket, memory_type')
      : Promise.resolve({ data: [] as ChipsetCacheRow[], error: null }),
  ]);

  const benchmarkByCategory: Record<'CPU' | 'GPU', BenchmarkCacheRow[]> = { CPU: [], GPU: [] };
  ((benchmarkResult.data as BenchmarkCacheRow[] | null) ?? []).forEach((row) => {
    benchmarkByCategory[row.category]?.push(row);
  });

  const chipsetLookup = new Map(
    ((chipsetResult.data as ChipsetCacheRow[] | null) ?? []).map((row) => [row.chipset_code, row])
  );

  let matchedCount = 0;

  const products = parsed.map((product): Product => {
    if (product.category === 'CPU' || product.category === 'GPU') {
      let next = product;

      const candidates = benchmarkByCategory[product.category];
      const matches = findMatches(product.name, candidates, (c) => c.entry_name);
      if (matches.length === 1) {
        matchedCount += 1;
        next = { ...next, benchmarkScore: matches[0].score };
      }

      if (product.category === 'CPU') {
        const socket = extractCpuSocket(product.name);
        if (socket) {
          matchedCount += 1;
          next = {
            ...next,
            specs: [...next.specs.filter((s) => s.label !== 'Socket'), { label: 'Socket', value: socket }],
          };
        }
      }

      return next;
    }
    if (product.category === 'Motherboard') {
      const code = extractChipsetCode(product.name);
      const fact = code ? chipsetLookup.get(code) : undefined;
      if (!fact) return product;
      matchedCount += 1;
      const specs = [
        ...product.specs.filter((s) => s.label !== 'Socket' && s.label !== 'Memory Type'),
        { label: 'Socket', value: fact.socket },
        { label: 'Memory Type', value: fact.memory_type },
      ];
      return { ...product, specs };
    }
    return product;
  });

  return { products, matchedCount };
}

let customSpecIdCounter = 1;
const nextCustomSpecId = () => `custom-spec-${customSpecIdCounter++}`;

let customFeatureIdCounter = 1;
const nextCustomFeatureId = () => `custom-feature-${customFeatureIdCounter++}`;

// Image upload constraints for product photos.
const MAX_IMAGE_SIZE_BYTES = 25 * 1024 * 1024;

export const AdminProducts: React.FC<AdminProductsProps> = ({ navigateTo, authVM }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [specValues, setSpecValues] = useState<Record<string, string>>({});
  const [customSpecs, setCustomSpecs] = useState<CustomSpecRow[]>([]);
  const [customFeatures, setCustomFeatures] = useState<CustomFeatureRow[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [recroppingLoading, setRecroppingLoading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [showCropModal, setShowCropModal] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [importing, setImporting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [scrapeSync, setScrapeSync] = useState<{ benchmarks: string | null; chipsets: string | null } | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);

  const todayLabel = useMemo(
    () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    []
  );

  const refresh = useCallback(async () => {
    setLoadingProducts(true);
    const { data, error } = await supabase.from('nb_pcparts').select('*').order('pcpart_id', { ascending: false });
    if (error) {
      console.error('[AdminProducts] load products failed:', error);
      setStatusBanner({ text: `Could not load products: ${error.message}`, tone: 'error' });
    } else {
      setProducts((data ?? []).map((row) => rowToProduct(row as PcPartRow)));
    }
    setLoadingProducts(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    // Not a live trigger - the scrape only runs from a machine on a normal
    // residential connection (see scripts/scrape/README.md), which the
    // browser can't do. This just surfaces when it last ran, read from the
    // cache tables' own scraped_at, so the admin knows whether to go run
    // run-weekly.ps1 before trusting an import's auto-match results.
    (async () => {
      const [benchmarkResult, chipsetResult] = await Promise.all([
        supabase.from('nb_benchmark_cache').select('scraped_at').order('scraped_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('nb_chipset_ontology_cache').select('scraped_at').order('scraped_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      setScrapeSync({
        benchmarks: (benchmarkResult.data as { scraped_at: string } | null)?.scraped_at ?? null,
        chipsets: (chipsetResult.data as { scraped_at: string } | null)?.scraped_at ?? null,
      });
    })();
  }, []);

  const filteredProducts = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (term === '') return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.category.toLowerCase().includes(term) ||
        p.brand.toLowerCase().includes(term) ||
        p.code.toLowerCase().includes(term)
      );
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case 'name-asc':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'name-desc':
        sorted.sort((a, b) => b.name.localeCompare(a.name));
        break;
      case 'category-asc':
        sorted.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
        break;
      case 'category-desc':
        sorted.sort((a, b) => b.category.localeCompare(a.category) || a.name.localeCompare(b.name));
        break;
      case 'status-asc':
        sorted.sort((a, b) => (Number(b.isPublished) - Number(a.isPublished)) || a.name.localeCompare(b.name));
        break;
      case 'status-desc':
        sorted.sort((a, b) => (Number(a.isPublished) - Number(b.isPublished)) || a.name.localeCompare(b.name));
        break;
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'stock-asc':
        sorted.sort((a, b) => a.stock - b.stock);
        break;
      case 'stock-desc':
        sorted.sort((a, b) => b.stock - a.stock);
        break;
      case 'newest':
      default:
        sorted.reverse();
        break;
    }
    return sorted;
  }, [products, query, sortBy]);

  const handleSortClick = (field: 'name' | 'category' | 'status' | 'price' | 'stock') => {
    switch (field) {
      case 'category':
        setSortBy((prev) => (prev === 'category-asc' ? 'category-desc' : 'category-asc'));
        break;
      case 'status':
        setSortBy((prev) => (prev === 'status-asc' ? 'status-desc' : 'status-asc'));
        break;
      case 'name':
        setSortBy((prev) => (prev === 'name-asc' ? 'name-desc' : 'name-asc'));
        break;
      case 'price':
        setSortBy((prev) => (prev === 'price-asc' ? 'price-desc' : 'price-asc'));
        break;
      case 'stock':
        setSortBy((prev) => (prev === 'stock-asc' ? 'stock-desc' : 'stock-asc'));
        break;
    }
  };

  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));

  // Any change to the filtered set (search/sort/data reload) can leave `page`
  // pointing past the new last page - snap it back in range instead of
  // rendering an empty table with working pagination controls stuck on a
  // dead page.
  useEffect(() => {
    setPage((prev) => Math.min(prev, totalPages));
  }, [totalPages]);

  const pagedProducts = useMemo(
    () => filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredProducts, page]
  );

  const specFieldsForCategory = form.category ? CATEGORY_SPEC_FIELDS[form.category] ?? [] : [];

  const resetForm = () => {
    setForm(emptyForm);
    setSpecValues({});
    setCustomSpecs([]);
    setCustomFeatures([]);
    setImageError(null);
    setUploadingImage(false);
    setRecroppingLoading(false);
    setCropFile(null);
    setShowCropModal(false);
    setSubmitError(null);
    setEditingId(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    const { value: warrantyValue, unit: warrantyUnit } = parseWarranty(product.warranty);
    setForm({
      name: product.name,
      category: product.category,
      brand: product.brand,
      price: String(product.price),
      stock: String(product.stock),
      warrantyValue,
      warrantyUnit,
      imageUrl: product.imageUrl ?? null,
    });

    // Split saved specs into ones that match the category's preset fields
    // (go back into specValues) vs everything else (go back into the
    // free-form custom spec rows).
    const presetFields = new Set(CATEGORY_SPEC_FIELDS[product.category] ?? []);
    const specMap: Record<string, string> = {};
    const customRows: CustomSpecRow[] = [];
    product.specs.forEach((s) => {
      if (presetFields.has(s.label)) {
        specMap[s.label] = s.value;
      } else {
        customRows.push({ id: nextCustomSpecId(), label: s.label, value: s.value });
      }
    });
    setSpecValues(specMap);
    setCustomSpecs(customRows);

    setCustomFeatures(
      (product.features ?? []).map((value) => ({ id: nextCustomFeatureId(), value }))
    );
    setImageError(null);
    setUploadingImage(false);
    setRecroppingLoading(false);
    setCropFile(null);
    setShowCropModal(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    resetForm();
  };

  const handleCategoryChange = (category: string) => {
    setForm((prev) => ({ ...prev, category }));
    setSpecValues({});
    setCustomSpecs([]);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError(null);

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setImageError('Image must be 25MB or smaller.');
      e.target.value = '';
      return;
    }

    setCropFile(file);
    setShowCropModal(true);
    e.target.value = '';
  };

  const handleCropConfirmed = async (croppedFile: File, localPreviewUrl: string) => {
    setImageError(null);
    setUploadingImage(true);
    setForm((prev) => ({ ...prev, imageUrl: localPreviewUrl }));

    try {
      const result = await uploadImageToR2(croppedFile, 'products', { skipCrop: true });
      setForm((prev) => ({ ...prev, imageUrl: result.publicUrl }));
      setShowCropModal(false);
      setCropFile(croppedFile);
    } catch (err: any) {
      console.error('[AdminProducts] Image upload failed:', err);
      setImageError(err.message || 'Failed to upload image to Cloudflare R2.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCloseCropModal = () => {
    if (uploadingImage) return;
    setShowCropModal(false);
  };

  const handleRecropClick = async () => {
    if (!form.imageUrl || uploadingImage || recroppingLoading) return;

    if (cropFile) {
      setShowCropModal(true);
      return;
    }

    try {
      setRecroppingLoading(true);
      setImageError(null);

      const targetUrl = resolveStorageUrl(form.imageUrl) || form.imageUrl;
      const res = await fetch(targetUrl);
      if (!res.ok) {
        throw new Error(`Failed to load image (${res.status} ${res.statusText})`);
      }
      const blob = await res.blob();

      let filename = 'product-image.webp';
      try {
        const urlObj = new URL(targetUrl, window.location.href);
        const keyParam = urlObj.searchParams.get('key');
        if (keyParam) {
          filename = keyParam.split('/').pop() || filename;
        } else {
          filename = urlObj.pathname.split('/').pop() || filename;
        }
      } catch {
        // fallback
      }
      if (!filename.includes('.')) {
        filename += '.webp';
      }

      const file = new File([blob], filename, { type: blob.type || 'image/webp' });
      setCropFile(file);
      setShowCropModal(true);
    } catch (err: any) {
      console.error('[AdminProducts] Failed to load image for recrop:', err);
      setImageError('Could not load the current image for recropping. You can upload a new image instead.');
    } finally {
      setRecroppingLoading(false);
    }
  };

  const addCustomSpecRow = () => {
    setCustomSpecs((prev) => [...prev, { id: nextCustomSpecId(), label: '', value: '' }]);
  };

  const updateCustomSpecRow = (id: string, field: 'label' | 'value', value: string) => {
    setCustomSpecs((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const removeCustomSpecRow = (id: string) => {
    setCustomSpecs((prev) => prev.filter((row) => row.id !== id));
  };

  const addCustomFeatureRow = () => {
    setCustomFeatures((prev) => [...prev, { id: nextCustomFeatureId(), value: '' }]);
  };

  const updateCustomFeatureRow = (id: string, value: string) => {
    setCustomFeatures((prev) => prev.map((row) => (row.id === id ? { ...row, value } : row)));
  };

  const removeCustomFeatureRow = (id: string) => {
    setCustomFeatures((prev) => prev.filter((row) => row.id !== id));
  };

  const canSubmit = form.name.trim() !== '' && form.category !== '' && form.brand.trim() !== '';

  const handleSubmit = async () => {
    if (!canSubmit) return;

    const presetSpecs: ProductSpec[] = specFieldsForCategory
      .map((label) => ({ label, value: (specValues[label] ?? '').trim() }))
      .filter((s) => s.value !== '');

    const customSpecsClean: ProductSpec[] = customSpecs
      .map((row) => ({ label: row.label.trim(), value: row.value.trim() }))
      .filter((s) => s.label !== '' && s.value !== '');

    const specs = [...presetSpecs, ...customSpecsClean];
    const warranty = composeWarranty(form.warrantyValue, form.warrantyUnit);

    const featuresClean = customFeatures
      .map((row) => row.value.trim())
      .filter((v) => v !== '');
    const features = featuresClean.length > 0 ? featuresClean : undefined;

    const editingProduct = editingId ? products.find((p) => p.id === editingId) : null;
    // Manually-added products get a distinguishable code (distinct from the
    // distributor's numeric stock codes from xlsx import) - generated
    // client-side since pcpart_code is unique and there's no session-safe way
    // to guess the next free number without a round trip.
    const code = editingProduct ? editingProduct.code : `MANUAL-${Date.now().toString(36).toUpperCase()}`;

    const payload = productToRow({
      code,
      name: form.name.trim(),
      category: form.category,
      brand: form.brand.trim(),
      price: Number(form.price) || 0,
      stock: Number(form.stock) || 0,
      warranty,
      features,
      imageUrl: form.imageUrl ?? undefined,
      specs,
    });

    setSubmitting(true);
    setSubmitError(null);
    const { error } = editingId
      ? await supabase.from('nb_pcparts').update(payload).eq('pcpart_id', editingId)
      : await supabase.from('nb_pcparts').insert(payload);
    setSubmitting(false);

    if (error) {
      console.error('[AdminProducts] save product failed:', error);
      setSubmitError(error.message);
      return;
    }

    await refresh();
    closeModal();
  };

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setStatusBanner(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null });

      const { products: parsed, importedCount, skippedCount } = parsePriceListRows(rows);
      if (importedCount === 0) {
        setStatusBanner({ text: 'No matching products found - check that this is the distributor price list file.', tone: 'error' });
      } else {
        // Match against the last weekly scrape snapshot before writing, so
        // new CPU/GPU/Motherboard rows can land with a benchmark score /
        // socket+memory already filled in.
        const { products: enriched, matchedCount } = await enrichFromCache(parsed);

        // Upsert-by-code: re-importing an updated price list updates existing
        // rows in place (matched on the pcpart_code unique constraint)
        // instead of creating duplicates.
        const { error } = await supabase
          .from('nb_pcparts')
          .upsert(
            enriched.map((p) => productToRow(p)),
            { onConflict: 'pcpart_code' }
          );
        if (error) {
          console.error('[AdminProducts] import failed:', error);
          setStatusBanner({ text: `Import failed: ${error.message}`, tone: 'error' });
        } else {
          await refresh();
          setStatusBanner({
            text:
              `Imported ${importedCount} product${importedCount === 1 ? '' : 's'}` +
              (skippedCount > 0 ? ` (${skippedCount} row${skippedCount === 1 ? '' : 's'} skipped - not a tracked build category)` : '') +
              (matchedCount > 0 ? `. Auto-matched ${matchedCount} against last week's scrape.` : '.'),
            tone: 'info',
          });
        }
      }
    } catch {
      setStatusBanner({ text: 'Could not read that file - make sure it’s a valid .xlsx price list.', tone: 'error' });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this product? This cannot be undone.')) return;
    const { error } = await supabase.from('nb_pcparts').delete().eq('pcpart_id', id);
    if (error) {
      console.error('[AdminProducts] delete failed:', error);
      setStatusBanner({ text: `Could not delete product: ${error.message}`, tone: 'error' });
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handlePublishToggle = async (product: Product) => {
    const nextValue = !product.isPublished;
    const { error } = await supabase
      .from('nb_pcparts')
      .update({ pcpart_is_published: nextValue })
      .eq('pcpart_id', product.id);
    if (error) {
      console.error('[AdminProducts] publish toggle failed:', error);
      setStatusBanner({ text: `Could not update publish status: ${error.message}`, tone: 'error' });
      return;
    }
    await refresh();
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) =>
      pagedProducts.length > 0 && pagedProducts.every((p) => prev.has(p.id))
        ? new Set()
        : new Set(pagedProducts.map((p) => p.id))
    );
  };

  const showsNumberField = form.warrantyUnit !== '' && form.warrantyUnit !== 'No Warranty' && form.warrantyUnit !== 'Lifetime';

  return (
    <AdminLayout
      title="Products"
      subtitle={todayLabel}
      currentPage="admin-products"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="admin-products">
        <div className="toolbar-row">
          <div className="search-field">
            <input
              type="text"
              placeholder="Search by builder, part, or name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="sort-field">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)}>
              {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                <option key={key} value={key}>
                  Sort by {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <input
            type="file"
            accept=".xlsx,.xls"
            ref={importInputRef}
            onChange={handleImportFile}
            hidden
          />
          <button type="button" className="btn-import" onClick={handleImportClick} disabled={importing}>
            <UploadIcon />
            {importing ? 'Importing…' : 'Import Product File'}
          </button>

          <button type="button" className="btn-sync-status" onClick={() => setShowSyncModal(true)}>
            {formatSyncLabel(scrapeSync)}
          </button>

          <button type="button" className="btn-add" onClick={openAddModal}>
            + Add Products
          </button>
        </div>

        {showSyncModal && (
          <div className="modal-overlay" onClick={() => setShowSyncModal(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2 className="modal-title">Compatibility data sync</h2>
                <button type="button" className="modal-close" onClick={() => setShowSyncModal(false)} aria-label="Close">
                  ×
                </button>
              </div>
              <p className="sync-modal-text">
                Benchmark scores and socket/memory data come from a weekly scrape that runs locally,
                not from this website - nanoreview.net blocks requests from cloud/datacenter IPs, so
                it has to run from a machine on a normal home or office connection.
              </p>
              <p className="sync-modal-row">
                <span>CPU/GPU benchmark scores</span>
                <strong>{formatSyncDate(scrapeSync?.benchmarks ?? null)}</strong>
              </p>
              <p className="sync-modal-row">
                <span>Motherboard socket/memory data</span>
                <strong>{formatSyncDate(scrapeSync?.chipsets ?? null)}</strong>
              </p>
              <p className="sync-modal-text">
                To refresh, run this on a PC with the project's <code>.env.local</code> set up
                (see <code>scripts/scrape/README.md</code>):
              </p>
              <code className="sync-modal-code">scripts\scrape\run-weekly.ps1</code>
              <p className="sync-modal-text">
                If it's already on a weekly Scheduled Task, this just tells you the last time it ran -
                nothing to do here.
              </p>
            </div>
          </div>
        )}

        {statusBanner && (
          <div className={`import-summary${statusBanner.tone === 'error' ? ' import-summary-error' : ''}`} role="status">
            <span>{statusBanner.text}</span>
            <button type="button" className="import-summary-close" onClick={() => setStatusBanner(null)} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        <div className="products-table">
          <div className="products-table-head">
            <span className="col-check">
              <input
                type="checkbox"
                checked={pagedProducts.length > 0 && pagedProducts.every((p) => selectedIds.has(p.id))}
                onChange={toggleSelectAll}
                aria-label="Select all products"
              />
            </span>
            <span className="col-code">CODE</span>
            <span
              className={`col-name col-sortable${sortBy === 'name-asc' || sortBy === 'name-desc' ? ' active' : ''}`}
              onClick={() => handleSortClick('name')}
              title="Sort by Name"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSortClick('name')}
            >
              NAME
              {sortBy === 'name-asc' && <SortArrowIcon direction="asc" />}
              {sortBy === 'name-desc' && <SortArrowIcon direction="desc" />}
            </span>
            <span
              className={`col-category col-sortable${sortBy === 'category-asc' || sortBy === 'category-desc' ? ' active' : ''}`}
              onClick={() => handleSortClick('category')}
              title="Sort by Product Type / Category"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSortClick('category')}
            >
              CATEGORY
              {sortBy === 'category-asc' && <SortArrowIcon direction="asc" />}
              {sortBy === 'category-desc' && <SortArrowIcon direction="desc" />}
            </span>
            <span className="col-brand">BRAND</span>
            <span
              className={`col-price col-sortable${sortBy === 'price-asc' || sortBy === 'price-desc' ? ' active' : ''}`}
              onClick={() => handleSortClick('price')}
              title="Sort by Price"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSortClick('price')}
            >
              PRICE
              {sortBy === 'price-asc' && <SortArrowIcon direction="asc" />}
              {sortBy === 'price-desc' && <SortArrowIcon direction="desc" />}
            </span>
            <span
              className={`col-stock col-sortable${sortBy === 'stock-asc' || sortBy === 'stock-desc' ? ' active' : ''}`}
              onClick={() => handleSortClick('stock')}
              title="Sort by Stock"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSortClick('stock')}
            >
              STOCK
              {sortBy === 'stock-asc' && <SortArrowIcon direction="asc" />}
              {sortBy === 'stock-desc' && <SortArrowIcon direction="desc" />}
            </span>
            <span
              className={`col-status col-sortable${sortBy === 'status-asc' || sortBy === 'status-desc' ? ' active' : ''}`}
              onClick={() => handleSortClick('status')}
              title="Sort by Status (Published / Draft)"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleSortClick('status')}
            >
              STATUS
              {sortBy === 'status-asc' && <SortArrowIcon direction="asc" />}
              {sortBy === 'status-desc' && <SortArrowIcon direction="desc" />}
            </span>
            <span className="col-actions">ACTIONS</span>
          </div>

          {pagedProducts.map((product) => {
            const completeness = isProductComplete(product);
            return (
            <div className="products-table-row" key={product.id}>
              <span className="col-check">
                <input
                  type="checkbox"
                  checked={selectedIds.has(product.id)}
                  onChange={() => toggleSelected(product.id)}
                  aria-label={`Select ${product.name}`}
                />
              </span>

              <span className="col-code">
                <span className="row-thumb">
                  {product.imageUrl ? <img src={product.imageUrl} alt={product.name} /> : null}
                </span>
                <span className="code-text">{product.code}</span>
              </span>

              <span className="col-name">{product.name}</span>
              <span className="col-category">{product.category}</span>
              <span className="col-brand">{product.brand}</span>
              <span className="col-price">{formatPrice(product.price)}</span>
              <span className="col-stock">{product.stock}</span>

              <span className="col-status">
                <span className={`status-pill ${product.isPublished ? 'status-published' : 'status-draft'}`}>
                  {product.isPublished ? 'Published' : 'Draft'}
                </span>
              </span>

              <span className="col-actions">
                <button type="button" className="btn-pill btn-edit" onClick={() => openEditModal(product)}>
                  Edit
                </button>
                {product.isPublished ? (
                  <button type="button" className="btn-pill btn-unpublish" onClick={() => handlePublishToggle(product)}>
                    Unpublish
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-pill btn-publish"
                    disabled={!completeness.complete}
                    title={completeness.complete ? '' : `Missing: ${completeness.missing.join(', ')}`}
                    onClick={() => handlePublishToggle(product)}
                  >
                    Publish
                  </button>
                )}
                <button type="button" className="btn-pill btn-delete" onClick={() => handleDelete(product.id)}>
                  Delete
                </button>
              </span>
            </div>
            );
          })}

          {loadingProducts && <p className="empty-state">Loading products…</p>}

          {!loadingProducts && filteredProducts.length === 0 && products.length === 0 && (
            <p className="empty-state">No products yet. Add your first product to get started.</p>
          )}

          {!loadingProducts && filteredProducts.length === 0 && products.length > 0 && (
            <p className="empty-state">No products match that search.</p>
          )}
        </div>

        {!loadingProducts && filteredProducts.length > 0 && (
          <div className="pagination-row">
            <span className="pagination-summary">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length}
            </span>
            <div className="pagination-controls">
              <button type="button" className="btn-page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              <span className="pagination-page-label">
                Page {page} of {totalPages}
              </span>
              <button type="button" className="btn-page" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          </div>
        )}

        {showModal && (
          <div className="modal-overlay" onClick={closeModal}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2 className="modal-title">{editingId ? 'Edit product' : 'Add a new product'}</h2>
                <button type="button" className="modal-close" onClick={closeModal} aria-label="Close">
                  ×
                </button>
              </div>

              <div className="upload-image-wrapper">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  hidden
                  disabled={uploadingImage || recroppingLoading}
                />

                {form.imageUrl ? (
                  <div className="upload-image-preview-container">
                    <div
                      className={`upload-image-box has-image${uploadingImage ? ' uploading' : ''}`}
                      onClick={handleRecropClick}
                      role="button"
                      tabIndex={0}
                      title="Click to re-crop this image"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleRecropClick();
                        }
                      }}
                    >
                      <img src={form.imageUrl} alt="Product preview" className="upload-image-preview" />
                      <div className="upload-image-overlay">
                        <span className="overlay-badge">
                          <CropIcon /> Click to Re-crop
                        </span>
                      </div>
                      {uploadingImage && (
                        <div className="upload-image-loading-overlay">
                          <span className="btn-spinner" />
                          <span>Uploading to R2…</span>
                        </div>
                      )}
                    </div>

                    <div className="upload-image-actions">
                      <button
                        type="button"
                        className="btn-image-action btn-recrop"
                        onClick={handleRecropClick}
                        disabled={uploadingImage || recroppingLoading}
                        title="Adjust framing, pan, or zoom of this image"
                      >
                        {recroppingLoading ? (
                          <>
                            <span className="btn-spinner" /> Loading…
                          </>
                        ) : (
                          <>
                            <CropIcon /> Re-crop Image
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn-image-action btn-change"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={uploadingImage || recroppingLoading}
                        title="Upload a different image file"
                      >
                        <ReplaceImageIcon /> Change Image
                      </button>

                      <button
                        type="button"
                        className="btn-image-action btn-remove"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, imageUrl: null }));
                          setCropFile(null);
                          if (imageInputRef.current) imageInputRef.current.value = '';
                        }}
                        disabled={uploadingImage || recroppingLoading}
                        title="Remove product image"
                      >
                        <TrashIcon /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`upload-image-box empty${uploadingImage ? ' uploading' : ''}`}
                    onClick={() => !uploadingImage && imageInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    title="Click to select an image"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        imageInputRef.current?.click();
                      }
                    }}
                  >
                    {uploadingImage ? (
                      <span className="upload-image-btn">
                        <span className="btn-spinner" style={{ marginRight: 6 }} /> Uploading to R2…
                      </span>
                    ) : (
                      <span className="upload-image-btn">
                        <UploadPhotoIcon /> Upload Image
                      </span>
                    )}
                  </div>
                )}
              </div>
              <p className="upload-image-hint">JPG, PNG, or WebP (max 25MB). Choose an image to manually crop to 16:9.</p>
              {imageError && <p className="upload-image-error">{imageError}</p>}

              <div className="form-grid">
                <div>
                  <label className="form-label">Product Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="form-label">Category</label>
                  <select
                    className="form-select-block"
                    value={form.category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                  >
                    <option value="">Select Category</option>
                    {PART_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Brand</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.brand}
                    onChange={(e) => setForm((prev) => ({ ...prev, brand: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="form-label">Warranty</label>
                  <div className="warranty-input-wrap">
                    {showsNumberField && (
                      <input
                        type="number"
                        min={0}
                        className="form-input warranty-number"
                        placeholder="e.g. 6"
                        value={form.warrantyValue}
                        onChange={(e) => setForm((prev) => ({ ...prev, warrantyValue: e.target.value }))}
                      />
                    )}
                    <select
                      className="form-select-block warranty-unit"
                      value={form.warrantyUnit}
                      onChange={(e) => setForm((prev) => ({ ...prev, warrantyUnit: e.target.value, warrantyValue: '' }))}
                    >
                      <option value="">Select Warranty</option>
                      {WARRANTY_UNITS.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label">Price</label>
                  <div className="price-input-wrap">
                    <span className="price-input-prefix">₱</span>
                    <input
                      type="number"
                      min={0}
                      className="form-input price-input"
                      value={form.price}
                      onChange={(e) => setForm((prev) => ({ ...prev, price: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label">Stock</label>
                  <input
                    type="number"
                    min={0}
                    className="form-input"
                    value={form.stock}
                    onChange={(e) => setForm((prev) => ({ ...prev, stock: e.target.value }))}
                  />
                </div>
              </div>

              <p className="specs-label">SPECIFICATIONS</p>

              {specFieldsForCategory.length > 0 && (
                <div className="form-grid">
                  {specFieldsForCategory.map((field) => (
                    <div key={field}>
                      <label className="form-label">{field}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={specValues[field] ?? ''}
                        onChange={(e) => setSpecValues((prev) => ({ ...prev, [field]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              )}

              {customSpecs.length > 0 && (
                <div className="custom-specs-list">
                  {customSpecs.map((row) => (
                    <div className="custom-spec-row" key={row.id}>
                      <input
                        type="text"
                        className="form-input custom-spec-label"
                        placeholder="Spec name (e.g. Weight)"
                        value={row.label}
                        onChange={(e) => updateCustomSpecRow(row.id, 'label', e.target.value)}
                      />
                      <input
                        type="text"
                        className="form-input custom-spec-value"
                        placeholder="Value (e.g. 1.2 kg)"
                        value={row.value}
                        onChange={(e) => updateCustomSpecRow(row.id, 'value', e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-remove-spec"
                        onClick={() => removeCustomSpecRow(row.id)}
                        aria-label="Remove specification"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button type="button" className="btn-add-spec" onClick={addCustomSpecRow}>
                + Add Specification
              </button>

              <div className="features-block">
                <p className="specs-label">FEATURES (OPTIONAL)</p>

                {customFeatures.length > 0 && (
                  <div className="custom-specs-list">
                    {customFeatures.map((row) => (
                      <div className="custom-feature-row" key={row.id}>
                        <input
                          type="text"
                          className="form-input custom-feature-value"
                          placeholder="Describe a standout feature..."
                          value={row.value}
                          onChange={(e) => updateCustomFeatureRow(row.id, e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn-remove-spec"
                          onClick={() => removeCustomFeatureRow(row.id)}
                          aria-label="Remove feature"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button type="button" className="btn-add-spec" onClick={addCustomFeatureRow}>
                  + Add Feature
                </button>
              </div>

              {submitError && <p className="form-error">{submitError}</p>}

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={!canSubmit || submitting || uploadingImage}>
                  {submitting ? 'Saving…' : uploadingImage ? 'Uploading Image…' : editingId ? 'Save changes' : 'Add Product'}
                </button>
              </div>
            </div>
          </div>
        )}

        <ImageCropModal
          isOpen={showCropModal}
          file={cropFile}
          onClose={handleCloseCropModal}
          onCropConfirmed={handleCropConfirmed}
          isUploading={uploadingImage}
        />
      </div>

      <style>{adminProductsStyles}</style>
    </AdminLayout>
  );
};

const UploadIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3v12" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 8l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CropIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.13 1L6 16a2 2 0 0 0 2 2h15" />
    <path d="M1 6.13L16 6a2 2 0 0 1 2 2v15" />
  </svg>
);

const ReplaceImageIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
    <line x1="16" y1="5" x2="22" y2="5" />
    <line x1="19" y1="2" x2="19" y2="8" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </svg>
);

const TrashIcon: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const UploadPhotoIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </svg>
);

const SortArrowIcon: React.FC<{ direction: 'asc' | 'desc' }> = ({ direction }) => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="sort-arrow-icon"
  >
    {direction === 'asc' ? <path d="M18 15l-6-6-6 6" /> : <path d="M6 9l6 6 6-6" />}
  </svg>
);

const adminProductsStyles = `
  .admin-products {
    position: relative;
    color: #FFFFFF;
  }

  .admin-products::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    background-image: url(${bgImage});
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
  }

  .btn-import {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
    padding: 10px 18px;
    border-radius: 999px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .btn-import:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .btn-import:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .btn-sync-status {
    display: flex;
    align-items: center;
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: rgba(255, 255, 255, 0.5);
    padding: 10px 16px;
    border-radius: 999px;
    font-family: inherit;
    font-size: 12px;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .btn-sync-status:hover {
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.8);
  }

  .sync-modal-text {
    font-size: 13px;
    color: rgba(255, 255, 255, 0.6);
    line-height: 1.5;
    margin: 0 0 16px;
  }

  .sync-modal-text code,
  .sync-modal-code {
    background: rgba(255, 255, 255, 0.08);
    border-radius: 4px;
    padding: 2px 6px;
    font-size: 12px;
    color: #6FB8FF;
  }

  .sync-modal-code {
    display: block;
    padding: 10px 14px;
    margin: 0 0 16px;
    font-size: 13px;
    overflow-x: auto;
  }

  .sync-modal-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.8);
    padding: 10px 0;
    margin: 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .import-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: rgba(111, 184, 255, 0.1);
    border: 1px solid rgba(111, 184, 255, 0.35);
    color: #6FB8FF;
    border-radius: 12px;
    padding: 12px 18px;
    font-size: 13px;
    margin-bottom: 20px;
  }

  .import-summary-error {
    background: rgba(255, 107, 107, 0.1);
    border-color: rgba(255, 107, 107, 0.35);
    color: #FF6B6B;
  }

  .import-summary-close {
    background: transparent;
    border: none;
    color: inherit;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    flex-shrink: 0;
  }

  .form-error {
    color: #FF6B6B;
    font-size: 13px;
    margin: 4px 0 0;
  }

  .toolbar-row {
    display: flex;
    gap: 16px;
    margin-bottom: 24px;
    flex-wrap: wrap;
  }

  .search-field {
    flex: 1;
    min-width: 240px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.15);
    background: rgba(255, 255, 255, 0.03);
    padding: 12px 20px;
  }

  .search-field input {
    width: 100%;
    background: transparent;
    border: none;
    outline: none;
    color: #FFFFFF;
    font-size: 13px;
    font-family: inherit;
  }

  .search-field input::placeholder {
    color: rgba(255, 255, 255, 0.4);
  }

  .sort-field {
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.15);
    background: rgba(255, 255, 255, 0.03);
    padding: 0 20px;
    display: flex;
    align-items: center;
  }

  .sort-field select {
    background: transparent;
    border: none;
    outline: none;
    color: rgba(255, 255, 255, 0.8);
    font-size: 13px;
    font-family: inherit;
    padding: 12px 4px;
    cursor: pointer;
  }

  .sort-field select option {
    background: #0B0714;
    color: #FFFFFF;
  }

  .btn-add {
    flex-shrink: 0;
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    color: #FFFFFF;
    border: none;
    padding: 12px 26px;
    border-radius: 999px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: opacity 0.2s ease;
  }

  .btn-add:hover {
    opacity: 0.88;
  }

  .products-table {
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 16px;
    overflow-x: auto;
    background: rgba(255, 255, 255, 0.02);
  }

  .pagination-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-top: 16px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
  }

  .pagination-controls {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .pagination-page-label {
    white-space: nowrap;
  }

  .btn-page {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #FFFFFF;
    padding: 8px 18px;
    border-radius: 999px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .btn-page:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
  }

  .btn-page:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .products-table-head,
  .products-table-row {
    display: grid;
    grid-template-columns: 40px 90px 1fr 110px 110px 100px 80px 90px 230px;
    align-items: center;
    gap: 12px;
    padding: 14px 20px;
  }

  .products-table-head {
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: rgba(255, 255, 255, 0.4);
  }

  .products-table-head .col-sortable {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    user-select: none;
    transition: color 0.15s ease;
  }

  .products-table-head .col-sortable:hover {
    color: rgba(255, 255, 255, 0.85);
  }

  .products-table-head .col-sortable.active {
    color: #6FB8FF;
  }

  .sort-arrow-icon {
    display: inline-block;
    flex-shrink: 0;
  }

  .products-table-row {
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    font-size: 13px;
  }

  .products-table-row:last-child {
    border-bottom: none;
  }

  .col-check input {
    accent-color: #1200B7;
    cursor: pointer;
  }

  .col-code {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    color: rgba(255, 255, 255, 0.5);
    font-weight: 500;
  }

  .code-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .row-thumb {
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background: #3A3A42;
    flex-shrink: 0;
    overflow: hidden;
  }

  .row-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .col-name {
    font-weight: 600;
    color: #FFFFFF;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .col-category,
  .col-brand {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: rgba(255, 255, 255, 0.7);
  }

  .col-price {
    font-weight: 700;
  }

  .col-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .btn-pill {
    border: none;
    border-radius: 999px;
    padding: 6px 12px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .btn-edit {
    background: rgba(255, 255, 255, 0.08);
    color: #FFFFFF;
  }

  .btn-edit:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .btn-delete {
    background: rgba(248, 113, 113, 0.15);
    color: #f87171;
  }

  .btn-delete:hover {
    background: rgba(248, 113, 113, 0.25);
  }

  .status-pill {
    display: inline-block;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .status-draft {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.6);
  }

  .status-published {
    background: rgba(74, 222, 128, 0.15);
    color: #4ade80;
  }

  .btn-publish {
    background: rgba(74, 222, 128, 0.15);
    color: #4ade80;
  }

  .btn-publish:hover:not(:disabled) {
    background: rgba(74, 222, 128, 0.25);
  }

  .btn-publish:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-unpublish {
    background: rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.7);
  }

  .btn-unpublish:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .empty-state {
    text-align: center;
    color: rgba(255, 255, 255, 0.4);
    padding: 48px 0;
    margin: 0;
  }

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 9999;
  }

  .modal-card {
    width: 100%;
    max-width: 640px;
    max-height: 90vh;
    overflow-y: auto;
    background: #0B0714;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 20px;
    padding: 28px;
  }

  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
  }

  .modal-title {
    font-size: 18px;
    font-weight: 700;
    margin: 0;
  }

  .modal-close {
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    font-size: 24px;
    line-height: 1;
    cursor: pointer;
  }

  .modal-close:hover {
    color: #FFFFFF;
  }

  .upload-image-wrapper {
    margin-bottom: 8px;
  }

  .upload-image-box {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 14px;
    background: #181522;
    overflow: hidden;
    cursor: pointer;
    position: relative;
    user-select: none;
  }

  .upload-image-box.empty {
    border: 1px dashed rgba(255, 255, 255, 0.25);
    background: rgba(255, 255, 255, 0.03);
    transition: all 0.2s ease;
  }

  .upload-image-box.empty:hover:not(.uploading) {
    border-color: #6366f1;
    background: rgba(99, 102, 241, 0.06);
  }

  .upload-image-box.has-image {
    border: 1px solid rgba(255, 255, 255, 0.16);
  }

  .upload-image-preview-container {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .upload-image-preview {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .upload-image-overlay {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.52);
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .upload-image-box:hover .upload-image-overlay {
    opacity: 1;
  }

  .overlay-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: rgba(11, 7, 20, 0.88);
    border: 1px solid rgba(255, 255, 255, 0.25);
    padding: 8px 18px;
    border-radius: 999px;
    backdrop-filter: blur(6px);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
    font-size: 13px;
    font-weight: 600;
    color: #FFFFFF;
    pointer-events: none;
  }

  .upload-image-loading-overlay {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.72);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: #FFFFFF;
    font-size: 13px;
    font-weight: 600;
  }

  .upload-image-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btn-image-action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    border-radius: 8px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.18s ease;
    border: 1px solid transparent;
  }

  .btn-recrop {
    background: rgba(99, 102, 241, 0.16);
    border-color: rgba(99, 102, 241, 0.45);
    color: #a5b4fc;
  }

  .btn-recrop:hover:not(:disabled) {
    background: rgba(99, 102, 241, 0.3);
    border-color: rgba(99, 102, 241, 0.7);
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(99, 102, 241, 0.25);
  }

  .btn-change {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.16);
    color: rgba(255, 255, 255, 0.85);
  }

  .btn-change:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.12);
    border-color: rgba(255, 255, 255, 0.28);
    color: #ffffff;
  }

  .btn-remove {
    background: rgba(248, 113, 113, 0.08);
    border-color: rgba(248, 113, 113, 0.25);
    color: #f87171;
    margin-left: auto;
  }

  .btn-remove:hover:not(:disabled) {
    background: rgba(248, 113, 113, 0.18);
    border-color: rgba(248, 113, 113, 0.45);
    color: #fca5a5;
  }

  .btn-image-action:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .upload-image-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: rgba(255, 255, 255, 0.85);
    color: #111;
    font-size: 13px;
    font-weight: 600;
    padding: 10px 22px;
    border-radius: 8px;
    cursor: pointer;
  }

  .btn-spinner {
    width: 13px;
    height: 13px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    display: inline-block;
  }

  .upload-image-hint {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.4);
    margin: 0 0 14px;
  }

  .upload-image-error {
    font-size: 12px;
    color: #f87171;
    margin: 0 0 16px;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 16px;
  }

  .form-label {
    display: block;
    font-size: 12px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.6);
    margin: 0 0 8px;
  }

  .form-input,
  .form-select-block {
    width: 100%;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 10px;
    padding: 12px 14px;
    color: #FFFFFF;
    font-family: inherit;
    font-size: 14px;
    margin-bottom: 18px;
    box-sizing: border-box;
  }

  .form-select-block {
    cursor: pointer;
  }

  .form-select-block option {
    background: #0B0714;
  }

  .price-input-wrap {
    position: relative;
    margin-bottom: 18px;
  }

  .price-input-prefix {
    position: absolute;
    left: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: rgba(255, 255, 255, 0.5);
    font-size: 14px;
  }

  .price-input {
    margin-bottom: 0;
    padding-left: 28px;
  }

  .warranty-input-wrap {
    display: flex;
    gap: 8px;
  }

  .warranty-number {
    flex: 0 0 90px;
  }

  .warranty-unit {
    flex: 1;
  }

  .specs-label {
    font-size: 12px;
    font-weight: 500;
    color: #6FB8FF;
    letter-spacing: 0.04em;
    margin: 4px 0 14px;
  }

  .custom-specs-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 10px;
  }

  .custom-spec-row {
    display: grid;
    grid-template-columns: 1fr 1fr 32px;
    gap: 10px;
    align-items: center;
  }

  .custom-feature-row {
    display: grid;
    grid-template-columns: 1fr 32px;
    gap: 10px;
    align-items: center;
  }

  .custom-spec-row .form-input,
  .custom-feature-row .form-input {
    margin-bottom: 0;
  }

  .btn-remove-spec {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    border: 1px solid rgba(248, 113, 113, 0.4);
    background: rgba(248, 113, 113, 0.12);
    color: #f87171;
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
  }

  .btn-remove-spec:hover {
    background: rgba(248, 113, 113, 0.22);
  }

  .btn-add-spec {
    background: rgba(111, 184, 255, 0.1);
    border: 1px dashed rgba(111, 184, 255, 0.5);
    color: #6FB8FF;
    padding: 10px 16px;
    border-radius: 10px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    margin-bottom: 20px;
  }

  .btn-add-spec:hover {
    background: rgba(111, 184, 255, 0.18);
  }

  .features-block {
    margin-bottom: 4px;
  }

  .modal-actions {
    display: flex;
    gap: 12px;
    margin-top: 8px;
  }

  .btn {
    flex: 1;
    font-size: 16px;
    font-weight: 500;
    padding: 12px 20px;
    text-align: center;
    border-radius: 999px;
    border: none;
    cursor: pointer;
  }

  .btn-primary {
    background: linear-gradient(135deg, #1200B7, #5E2B4F);
    color: #FFFFFF;
  }

  .btn-primary:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-ghost {
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.3);
    color: #FFFFFF;
  }

  @media (max-width: 900px) {
    .products-table-head,
    .products-table-row {
      grid-template-columns: 32px 70px 1fr 100px 90px 220px;
    }
    .col-brand,
    .col-stock,
    .col-status {
      display: none;
    }
  }

  @media (max-width: 560px) {
    .form-grid {
      grid-template-columns: 1fr;
    }
    .custom-spec-row {
      grid-template-columns: 1fr 1fr;
    }
    .custom-spec-row .btn-remove-spec {
      grid-column: 1 / -1;
      justify-self: end;
    }
  }
`;
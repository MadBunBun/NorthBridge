import type { Product } from './ProductModel';

export interface SavedBuild {
  id: string;
  name: string;
  parts: Record<string, Product | null>;
  totalPrice: number;
  createdAt: string;
  notes?: string;
}

// Builds shared to the Community page - a separate concept from SavedBuild
// above (which is a private build saved from the Builder tool). Moved here
// (out of BuildsView.tsx) so the Profile page's "Saved builds" tab can look
// up the full card data for a bookmarked community build id.
export interface CommunityBuildPart {
  category: string;
  name: string;
  specs: string;
  price: number;
}

export interface CommunityBuild {
  id: string;
  author: string;
  title: string;
  description: string;
  imageUrl?: string;
  price: number;
  likes: number;
  parts: CommunityBuildPart[];
}

export const INITIAL_COMMUNITY_BUILDS: CommunityBuild[] = [
  {
    id: 'build-1',
    author: 'jeon_wonwoo',
    title: 'Workstation + stream',
    description:
      'A quiet daily driver built for editing and streaming at the same time, without the fan noise getting picked up by the mic.',
    price: 160500,
    likes: 17,
    parts: [
      { category: 'CPU', name: 'Intel Core i5-14600K', specs: '5.3GHz 14-Core · Socket LGA1700', price: 14500 },
      { category: 'Motherboard', name: 'MSI PRO Z790-A', specs: 'Socket LGA1700 · DDR5 · ATX', price: 11500 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4070 Super', specs: '12GB GDDR6X', price: 39900 },
      { category: 'RAM', name: 'Corsair Vengeance DDR5', specs: '32GB (2x16) 6000MHz', price: 6200 },
      { category: 'Storage', name: 'Samsung 980 Pro NVMe', specs: '1TB PCIe 4.0 SSD', price: 5800 },
      { category: 'PSU', name: 'Corsair RM750e', specs: '750W 80+ Gold Fully Modular', price: 5900 },
      { category: 'Case', name: 'NZXT H5 Flow', specs: 'Mid Tower · High Airflow', price: 4300 },
      { category: 'Cooler', name: 'Arctic Liquid Freezer III 240', specs: '240mm AIO Liquid Cooler', price: 5600 },
    ],
  },
  {
    id: 'build-2',
    author: 'shin_junghwan',
    title: '1440p budget gaming',
    description: 'Sweet spot build for 1440p at high refresh rates without blowing the whole budget on the GPU alone.',
    price: 60500,
    likes: 42,
    parts: [
      { category: 'CPU', name: 'Intel Core i5-14600K', specs: '5.3GHz 14-Core · Socket LGA1700', price: 16800 },
      { category: 'Motherboard', name: 'Gigabyte B760M', specs: 'Socket LGA1700 · DDR5 · mATX', price: 7200 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4060', specs: '8GB GDDR6', price: 18900 },
      { category: 'RAM', name: 'Kingston Fury Beast', specs: '16GB (2x8) 6000MHz', price: 3400 },
      { category: 'Storage', name: 'Crucial P3 NVMe', specs: '1TB PCIe 3.0 SSD', price: 3200 },
      { category: 'PSU', name: 'Cooler Master MWE 650', specs: '650W 80+ Bronze', price: 3600 },
      { category: 'Case', name: 'Montech Air 100', specs: 'Mini Tower · High Airflow', price: 2400 },
      { category: 'Cooler', name: 'Stock Cooler', specs: 'Included with CPU', price: 0 },
    ],
  },
  {
    id: 'build-3',
    author: 'kim_mingyu',
    title: 'Silent editing rig',
    description: 'Built around a big core count for timeline scrubbing and exports, tuned to stay near-silent under load.',
    price: 135300,
    likes: 6,
    parts: [
      { category: 'CPU', name: 'AMD Ryzen 9 9950X3D', specs: '5.7GHz 16-Core · Socket AM5', price: 42900 },
      { category: 'Motherboard', name: 'ASUS ProArt X870', specs: 'Socket AM5 · DDR5 · ATX', price: 18500 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4070 Ti', specs: '12GB GDDR6X', price: 48900 },
      { category: 'RAM', name: 'G.Skill Trident Z5', specs: '64GB (2x32) 6000MHz', price: 11200 },
      { category: 'Storage', name: 'Samsung 990 Pro NVMe', specs: '2TB PCIe 4.0 SSD', price: 8900 },
      { category: 'PSU', name: 'Corsair RM1000e', specs: '1000W 80+ Gold Fully Modular', price: 8600 },
      { category: 'Case', name: 'Fractal Define 7', specs: 'Mid Tower · Noise-Dampened', price: 7800 },
      { category: 'Cooler', name: 'Noctua NH-D15', specs: 'Dual-Tower Air Cooler', price: 6500 },
    ],
  },
  {
    id: 'build-4',
    author: 'kim_dohoon',
    title: 'Entry esports build',
    description: 'Cheapest reasonable path into competitive shooters at high frame rates on a 1080p monitor.',
    price: 55000,
    likes: 1,
    parts: [
      { category: 'CPU', name: 'AMD Ryzen 3 3200G', specs: '4.0GHz 4-Core · Socket AM4', price: 4200 },
      { category: 'Motherboard', name: 'Gigabyte A520M-S2H', specs: 'Socket AM4 · DDR4 · mATX', price: 3600 },
      { category: 'GPU', name: 'NVIDIA GeForce GTX 1660 Super', specs: '6GB GDDR6', price: 9800 },
      { category: 'RAM', name: 'Kingston Fury Beast', specs: '16GB (2x8) 3200MHz', price: 2100 },
      { category: 'Storage', name: 'WD Blue NVMe', specs: '500GB PCIe 3.0 SSD', price: 1800 },
      { category: 'PSU', name: 'Antec NE550', specs: '550W 80+ Bronze', price: 2400 },
      { category: 'Case', name: 'Ant Esports ICE-100', specs: 'Mid Tower · Airflow', price: 1900 },
      { category: 'Cooler', name: 'Stock Cooler', specs: 'Included with CPU', price: 0 },
    ],
  },
  {
    id: 'build-5',
    author: 'jang_wonpil',
    title: 'Compact ITX gaming',
    description: 'Small-form-factor build for a desk setup with no room to spare, without sacrificing 1440p gaming performance.',
    price: 98700,
    likes: 23,
    parts: [
      { category: 'CPU', name: 'AMD Ryzen 7 7700', specs: '5.3GHz 8-Core · Socket AM5', price: 19800 },
      { category: 'Motherboard', name: 'ASUS ROG STRIX B650E-I', specs: 'Socket AM5 · DDR5 · Mini-ITX', price: 16500 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4070', specs: '12GB GDDR6X', price: 36900 },
      { category: 'RAM', name: 'Corsair Vengeance DDR5', specs: '32GB (2x16) 6000MHz', price: 6200 },
      { category: 'Storage', name: 'Samsung 990 Pro NVMe', specs: '1TB PCIe 4.0 SSD', price: 6400 },
      { category: 'PSU', name: 'Corsair SF750', specs: '750W 80+ Platinum SFX', price: 8200 },
      { category: 'Case', name: 'NZXT H1 V2', specs: 'Mini-ITX · Integrated Cooling', price: 3900 },
      { category: 'Cooler', name: 'Integrated AIO', specs: 'Included with case', price: 0 },
    ],
  },
  {
    id: 'build-6',
    author: 'lee_seokmin',
    title: 'AI/ML dev box',
    description: 'Local model training and inference rig, prioritizing VRAM headroom over raw clock speed.',
    price: 210400,
    likes: 9,
    parts: [
      { category: 'CPU', name: 'AMD Ryzen 9 7950X', specs: '5.7GHz 16-Core · Socket AM5', price: 32900 },
      { category: 'Motherboard', name: 'ASUS ProArt X670E', specs: 'Socket AM5 · DDR5 · ATX', price: 21500 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4090', specs: '24GB GDDR6X', price: 98900 },
      { category: 'RAM', name: 'G.Skill Trident Z5', specs: '64GB (2x32) 6000MHz', price: 12800 },
      { category: 'Storage', name: 'Samsung 990 Pro NVMe', specs: '2TB PCIe 4.0 SSD', price: 8900 },
      { category: 'PSU', name: 'Corsair HX1200i', specs: '1200W 80+ Platinum', price: 14200 },
      { category: 'Case', name: 'Fractal Torrent', specs: 'Mid Tower · High Airflow', price: 9800 },
      { category: 'Cooler', name: 'Arctic Liquid Freezer III 360', specs: '360mm AIO Liquid Cooler', price: 6900 },
    ],
  },
  {
    id: 'build-7',
    author: 'choi_seungcheol',
    title: 'Budget office PC',
    description: 'No-frills build for spreadsheets, browser tabs, and video calls — quiet, cheap, and reliable.',
    price: 28500,
    likes: 31,
    parts: [
      { category: 'CPU', name: 'Intel Core i3-14100', specs: '4.7GHz 4-Core · Socket LGA1700', price: 7900 },
      { category: 'Motherboard', name: 'ASRock H610M', specs: 'Socket LGA1700 · DDR4 · mATX', price: 4200 },
      { category: 'GPU', name: 'Integrated (UHD 730)', specs: 'On-CPU Graphics', price: 0 },
      { category: 'RAM', name: 'Kingston ValueRAM', specs: '16GB (2x8) 3200MHz', price: 1900 },
      { category: 'Storage', name: 'Crucial BX500', specs: '500GB SATA SSD', price: 1500 },
      { category: 'PSU', name: 'Antec NE450', specs: '450W 80+ Bronze', price: 1900 },
      { category: 'Case', name: 'Cooler Master MasterBox Q300L', specs: 'Micro Tower · Compact', price: 1800 },
      { category: 'Cooler', name: 'Stock Cooler', specs: 'Included with CPU', price: 0 },
    ],
  },
  {
    id: 'build-8',
    author: 'yoon_jeonghan',
    title: 'Dual-purpose 4K rig',
    description: 'Handles 4K gaming and color-accurate photo editing in the same box without compromising on either.',
    price: 178200,
    likes: 14,
    parts: [
      { category: 'CPU', name: 'Intel Core i7-14700K', specs: '5.6GHz 20-Core · Socket LGA1700', price: 26900 },
      { category: 'Motherboard', name: 'MSI MPG Z790 Carbon', specs: 'Socket LGA1700 · DDR5 · ATX', price: 19800 },
      { category: 'GPU', name: 'NVIDIA GeForce RTX 4080 Super', specs: '16GB GDDR6X', price: 76900 },
      { category: 'RAM', name: 'Corsair Dominator DDR5', specs: '32GB (2x16) 6200MHz', price: 9800 },
      { category: 'Storage', name: 'WD Black SN850X', specs: '2TB PCIe 4.0 SSD', price: 9200 },
      { category: 'PSU', name: 'Seasonic Prime TX-1000', specs: '1000W 80+ Titanium', price: 13400 },
      { category: 'Case', name: 'Lian Li O11 Dynamic', specs: 'Mid Tower · Dual Chamber', price: 8900 },
      { category: 'Cooler', name: 'NZXT Kraken 280', specs: '280mm AIO Liquid Cooler', price: 7600 },
    ],
  },
];

export function getAllCommunityBuilds(): CommunityBuild[] {
  try {
    const raw = localStorage.getItem('nb_community_builds');
    if (raw) {
      const parsed: CommunityBuild[] = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const customIds = new Set(parsed.map((b) => b.id));
        const initialFiltered = INITIAL_COMMUNITY_BUILDS.filter((b) => !customIds.has(b.id));
        return [...parsed, ...initialFiltered];
      }
    }
  } catch (err) {
    console.warn('Failed to parse nb_community_builds from localStorage', err);
  }
  return INITIAL_COMMUNITY_BUILDS;
}

export function saveCommunityBuild(build: CommunityBuild): CommunityBuild[] {
  try {
    const raw = localStorage.getItem('nb_community_builds');
    const existing: CommunityBuild[] = raw ? JSON.parse(raw) : [];
    const updated = [build, ...existing.filter((b) => b.id !== build.id)];
    localStorage.setItem('nb_community_builds', JSON.stringify(updated));
    return getAllCommunityBuilds();
  } catch (err) {
    console.warn('Failed to save community build', err);
    return getAllCommunityBuilds();
  }
}

export interface CalculatorInput {
  baseCost: number;
  deliveryFee: number;
  taxRate: number; // percentage, e.g. 8.25
  customDiscount: number; // value or percentage
  discountType: 'fixed' | 'percentage';
  assemblyFee: number;
}

export interface CalculatorResult {
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
}

export interface ReceiptItem {
  category: string;
  name: string;
  specs?: string;
  price: number;
}

export interface BuildReceiptData {
  receiptNumber: string;
  date: string;
  customerName: string;
  customerEmail?: string;
  useCase: string;
  items: ReceiptItem[];
  totalPrice: number;
}

export function encodeReceiptData(data: BuildReceiptData): string {
  try {
    const jsonStr = JSON.stringify(data);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch (err) {
    console.error('Failed to encode receipt data:', err);
    return encodeURIComponent(JSON.stringify(data));
  }
}

export function decodeReceiptData(encoded: string): BuildReceiptData | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonStr = new TextDecoder().decode(bytes);
    return JSON.parse(jsonStr);
  } catch (err) {
    try {
      return JSON.parse(decodeURIComponent(encoded));
    } catch {
      return null;
    }
  }
}

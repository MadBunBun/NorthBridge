export const PART_CATEGORIES = ['CPU', 'GPU', 'Motherboard', 'RAM', 'Storage', 'PSU', 'Case', 'Cooler'] as const;
export type Category = (typeof PART_CATEGORIES)[number];

export interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  specs: Record<string, string>;
  rating: number;
  imageUrl?: string;
  benchmarkScore?: number;
  stock?: number;
  brand?: string;
}

export const MOCK_PRODUCTS: Product[] = [
  // CPUs
  {
    id: 'cpu-1',
    name: 'Intel Core i9-14900K',
    category: 'CPU',
    price: 529.99,
    specs: { Cores: '24 (8P + 16E)', Threads: '32', 'Base Clock': '3.2 GHz', 'Boost Clock': '6.0 GHz', Socket: 'LGA1700' },
    rating: 4.8
  },
  {
    id: 'cpu-2',
    name: 'AMD Ryzen 7 7800X3D',
    category: 'CPU',
    price: 369.00,
    specs: { Cores: '8', Threads: '16', 'Base Clock': '4.2 GHz', 'Boost Clock': '5.0 GHz', Socket: 'AM5' },
    rating: 4.9
  },
  {
    id: 'cpu-3',
    name: 'AMD Ryzen 5 7600X',
    category: 'CPU',
    price: 219.00,
    specs: { Cores: '6', Threads: '12', 'Base Clock': '4.7 GHz', 'Boost Clock': '5.3 GHz', Socket: 'AM5' },
    rating: 4.6
  },
  // GPUs
  {
    id: 'gpu-1',
    name: 'NVIDIA GeForce RTX 4090 24GB',
    category: 'GPU',
    price: 1599.99,
    specs: { Memory: '24GB GDDR6X', 'TDP': '450W', Interface: 'PCIe 4.0 x16', RecommendedPSU: '850W' },
    rating: 4.9
  },
  {
    id: 'gpu-2',
    name: 'NVIDIA GeForce RTX 4070 Super 12GB',
    category: 'GPU',
    price: 599.00,
    specs: { Memory: '12GB GDDR6X', 'TDP': '220W', Interface: 'PCIe 4.0 x16', RecommendedPSU: '650W' },
    rating: 4.7
  },
  {
    id: 'gpu-3',
    name: 'AMD Radeon RX 7800 XT 16GB',
    category: 'GPU',
    price: 499.00,
    specs: { Memory: '16GB GDDR6', 'TDP': '263W', Interface: 'PCIe 4.0 x16', RecommendedPSU: '700W' },
    rating: 4.6
  },
  // Motherboards
  {
    id: 'mobo-1',
    name: 'ASUS ROG Strix Z790-E Gaming Wifi',
    category: 'Motherboard',
    price: 379.99,
    specs: { Socket: 'LGA1700', FormFactor: 'ATX', Chipset: 'Intel Z790', MemoryType: 'DDR5' },
    rating: 4.5
  },
  {
    id: 'mobo-2',
    name: 'MSI MAG B650 Tomahawk Wifi',
    category: 'Motherboard',
    price: 199.99,
    specs: { Socket: 'AM5', FormFactor: 'ATX', Chipset: 'AMD B650', MemoryType: 'DDR5' },
    rating: 4.7
  },
  // RAM
  {
    id: 'ram-1',
    name: 'Corsair Vengeance RGB 32GB (2x16GB)',
    category: 'RAM',
    price: 119.99,
    specs: { Capacity: '32GB (2x16GB)', Speed: 'DDR5-6000', CASLatency: 'CL30' },
    rating: 4.8
  },
  {
    id: 'ram-2',
    name: 'G.Skill Ripjaws S5 32GB (2x16GB)',
    category: 'RAM',
    price: 99.99,
    specs: { Capacity: '32GB (2x16GB)', Speed: 'DDR5-5600', CASLatency: 'CL36' },
    rating: 4.6
  },
  // Storage
  {
    id: 'ssd-1',
    name: 'Samsung 990 Pro 2TB M.2 NVMe',
    category: 'Storage',
    price: 169.99,
    specs: { Capacity: '2TB', Interface: 'PCIe 4.0 x4', ReadSpeed: 'Up to 7450 MB/s', WriteSpeed: 'Up to 6900 MB/s' },
    rating: 4.9
  },
  {
    id: 'ssd-2',
    name: 'Crucial P3 Plus 1TB M.2 NVMe',
    category: 'Storage',
    price: 69.99,
    specs: { Capacity: '1TB', Interface: 'PCIe 4.0 x4', ReadSpeed: 'Up to 5000 MB/s' },
    rating: 4.5
  },
  // PSUs
  {
    id: 'psu-1',
    name: 'Corsair RM850x 850W Gold',
    category: 'PSU',
    price: 129.99,
    specs: { Wattage: '850W', Efficiency: '80+ Gold', Modularity: 'Fully Modular' },
    rating: 4.8
  },
  {
    id: 'psu-2',
    name: 'EVGA SuperNOVA 750 GT 750W Gold',
    category: 'PSU',
    price: 99.99,
    specs: { Wattage: '750W', Efficiency: '80+ Gold', Modularity: 'Fully Modular' },
    rating: 4.5
  },
  // Cases
  {
    id: 'case-1',
    name: 'Lian Li PC-O11 Dynamic EVO',
    category: 'Case',
    price: 159.99,
    specs: { Type: 'ATX Mid Tower', Color: 'Black', SidePanel: 'Tempered Glass' },
    rating: 4.9
  },
  {
    id: 'case-2',
    name: 'NZXT H5 Flow',
    category: 'Case',
    price: 94.99,
    specs: { Type: 'ATX Mid Tower', Color: 'White', SidePanel: 'Tempered Glass' },
    rating: 4.7
  },
  // Coolers
  {
    id: 'cooler-1',
    name: 'NZXT Kraken Elite 360 RGB',
    category: 'Cooler',
    price: 279.99,
    specs: { Type: 'Liquid (360mm AIO)', FanRPM: '500-1800 RPM', Color: 'Black' },
    rating: 4.8
  },
  {
    id: 'cooler-2',
    name: 'Thermalright Peerless Assassin 120 SE',
    category: 'Cooler',
    price: 33.90,
    specs: { Type: 'Air Cooler', Color: 'Black', Fans: 'Dual 120mm' },
    rating: 4.8
  }
];

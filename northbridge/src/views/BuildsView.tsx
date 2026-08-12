import React, { useState } from 'react';
import type { PageId } from '../models/NavigationModel';
import bgImage from '../assets/main bg.png';
import heartIcon from '../assets/heart.svg';

interface BuildPart {
  category: string;
  name: string;
  specs: string;
  price: number;
}

interface Build {
  id: string;
  author: string;
  title: string;
  description: string;
  imageUrl?: string;
  price: number;
  likes: number;
  parts: BuildPart[];
}

const INITIAL_BUILDS: Build[] = [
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

const PART_CATEGORIES = ['CPU', 'Motherboard', 'GPU', 'RAM', 'Storage', 'PSU', 'Case', 'Cooler'];

const SAMPLE_PART_CATALOG: Record<string, { name: string; specs: string; price: number }[]> = {
  CPU: [
    { name: 'AMD Ryzen 5 7600X', specs: '4.7GHz 6-Core · Socket AM5', price: 14500 },
    { name: 'Intel Core i5-14600K', specs: '5.3GHz 14-Core · Socket LGA1700', price: 16800 },
  ],
  Motherboard: [
    { name: 'Gigabyte A520M-S2H', specs: 'Socket AM4 · DDR4 · mATX', price: 3600 },
    { name: 'ASUS ROG STRIX B650E-F', specs: 'Socket AM5 · DDR5 · ATX', price: 13900 },
  ],
  GPU: [
    { name: 'NVIDIA GeForce RTX 4060', specs: '8GB GDDR6', price: 18900 },
    { name: 'NVIDIA GeForce RTX 4070 Super', specs: '12GB GDDR6X', price: 39900 },
  ],
  RAM: [
    { name: 'Corsair Vengeance DDR5', specs: '32GB (2x16) 6000MHz', price: 6200 },
    { name: 'Kingston Fury Beast DDR4', specs: '16GB (2x8) 3200MHz', price: 2450 },
  ],
  Storage: [
    { name: 'Samsung 980 Pro NVMe', specs: '1TB PCIe 4.0 SSD', price: 5800 },
    { name: 'WD Blue SN570', specs: '500GB PCIe 3.0 SSD', price: 2100 },
  ],
  PSU: [
    { name: 'Corsair RM750e', specs: '750W 80+ Gold Fully Modular', price: 5900 },
    { name: 'Seasonic Focus GX-650', specs: '650W 80+ Gold Fully Modular', price: 5200 },
  ],
  Case: [
    { name: 'NZXT H5 Flow', specs: 'Mid Tower · High Airflow', price: 4300 },
    { name: 'Lian Li Lancool 216', specs: 'Mid Tower · Mesh Front', price: 4800 },
  ],
  Cooler: [
    { name: 'Arctic Liquid Freezer III 240', specs: '240mm AIO Liquid Cooler', price: 5600 },
    { name: 'Deepcool AK620', specs: 'Dual Tower Air Cooler', price: 3200 },
  ],
};

interface BuildsViewProps {
  navigateTo: (page: PageId) => void;
  onRefreshBuilderState?: () => void;
}

const formatPrice = (value: number): string => `₱${value.toLocaleString('en-PH')}`;

const avatarColor = (seed: string): string => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return `hsl(${hash}, 55%, 45%)`;
};

export const BuildsView: React.FC<BuildsViewProps> = ({ navigateTo, onRefreshBuilderState }) => {
  const [builds, setBuilds] = useState<Build[]>(INITIAL_BUILDS);
  const [query, setQuery] = useState('');
  const [sortMostPopular, setSortMostPopular] = useState(true);
  const [selectedBuild, setSelectedBuild] = useState<Build | null>(null);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadImage, setUploadImage] = useState<string | null>(null);
  const [uploadPrice, setUploadPrice] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadParts, setUploadParts] = useState<BuildPart[]>([]);
  const [pickCategory, setPickCategory] = useState('');
  const [pickProductName, setPickProductName] = useState('');

  const filteredBuilds = builds
    .filter((build) => {
      const term = query.trim().toLowerCase();
      if (term === '') return true;
      return (
        build.title.toLowerCase().includes(term) ||
        build.author.toLowerCase().includes(term) ||
        build.parts.some((part) => part.name.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => (sortMostPopular ? b.likes - a.likes : a.likes - b.likes));

  const openBuild = (build: Build) => setSelectedBuild(build);
  const closeModal = () => setSelectedBuild(null);

  const handleCopyToBuilder = () => {
    onRefreshBuilderState?.();
    closeModal();
    navigateTo('builder');
  };

  const handleHeartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const resetUploadForm = () => {
    setUploadImage(null);
    setUploadPrice('');
    setUploadTitle('');
    setUploadDescription('');
    setUploadParts([]);
    setPickCategory('');
    setPickProductName('');
  };

  const openUploadModal = () => setShowUploadModal(true);
  const closeUploadModal = () => {
    setShowUploadModal(false);
    resetUploadForm();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setUploadImage(reader.result as string);
    reader.readAsDataURL(file);
  };

  const productsForCategory = pickCategory ? SAMPLE_PART_CATALOG[pickCategory] ?? [] : [];

  const handleAddPart = () => {
    if (!pickCategory || !pickProductName) return;
    const product = productsForCategory.find((p) => p.name === pickProductName);
    if (!product) return;
    setUploadParts((prev) => [...prev, { category: pickCategory, ...product }]);
    setPickCategory('');
    setPickProductName('');
  };

  const handleRemovePart = (index: number) => {
    setUploadParts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitUpload = () => {
    if (!uploadTitle.trim()) return;

    const newBuild: Build = {
      id: `build-${Date.now()}`,
      author: 'Wonwoo',
      title: uploadTitle.trim(),
      description: uploadDescription.trim(),
      imageUrl: uploadImage ?? undefined,
      price: Number(uploadPrice) || 0,
      likes: 0,
      parts: uploadParts,
    };

    setBuilds((prev) => [newBuild, ...prev]);
    closeUploadModal();
  };

  return (
    <div className="builds-view">
      <section className="builds-head">
        <div className="builds-head-text">
          <h1 className="page-title">Complete Builds</h1>
          <p className="page-desc">Full parts lists other builders have finished and published.</p>
        </div>
        <button type="button" className="btn-upload" onClick={openUploadModal}>
          + Upload your build
        </button>
      </section>

      <div className="toolbar-row">
        <div className="search-field">
          <input
            type="text"
            placeholder="Search by builder, part, or name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="sort-field" onClick={() => setSortMostPopular((prev) => !prev)}>
          Sort by {sortMostPopular ? 'Most Popular' : 'Least Popular'}
          <span className="sort-caret">⌄</span>
        </button>
      </div>

      <div className="builds-grid">
        {filteredBuilds.map((build) => (
          <button key={build.id} type="button" className="build-card" onClick={() => openBuild(build)}>
            <div className="build-image">
              {build.imageUrl ? <img src={build.imageUrl} alt={build.title} /> : null}
            </div>

            <div className="build-author-row">
              <span className="avatar" style={{ background: avatarColor(build.author) }} />
              <span className="author-name">{build.author}</span>
            </div>

            <h3 className="build-title">{build.title}</h3>
            <p className="build-subtitle">{build.parts[0]?.name}</p>

            <div className="build-footer">
              <span className="build-price">{formatPrice(build.price)}</span>
              <button
                type="button"
                className="heart-btn"
                onClick={handleHeartClick}
                aria-label="Like this build"
              >
                <img src={heartIcon} alt="" className="heart-svg" />
                <span className="heart-count">{build.likes}</span>
              </button>
            </div>
          </button>
        ))}

        {filteredBuilds.length === 0 && (
          <p className="empty-state">No builds match that search yet.</p>
        )}
      </div>

      {selectedBuild && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="modal-head-author">
                <span className="avatar" style={{ background: avatarColor(selectedBuild.author) }} />
                <span className="modal-eyebrow">{selectedBuild.author}</span>
              </div>
              <button type="button" className="modal-close" onClick={closeModal} aria-label="Close">
                ×
              </button>
            </div>

            <h2 className="modal-title">{selectedBuild.title}</h2>
            <p className="modal-description">{selectedBuild.description}</p>

            <div className="modal-image">
              {selectedBuild.imageUrl ? (
                <img src={selectedBuild.imageUrl} alt={selectedBuild.title} />
              ) : null}
            </div>

            <div className="modal-price-row">
              <span className="modal-price">{formatPrice(selectedBuild.price)}</span>
              <button
                type="button"
                className="heart-btn"
                onClick={handleHeartClick}
                aria-label="Like this build"
              >
                <img src={heartIcon} alt="" className="heart-svg" />
                <span className="heart-count">{selectedBuild.likes}</span>
              </button>
            </div>

            <p className="modal-parts-label">PART LIST</p>
            <div className="modal-parts">
              {selectedBuild.parts.map((part) => (
                <div className="modal-part-row" key={`${selectedBuild.id}-${part.category}`}>
                  <div>
                    <span className="modal-part-category">{part.category}</span>
                    <p className="modal-part-name">{part.name}</p>
                    <p className="modal-part-specs">{part.specs}</p>
                  </div>
                  <span className="modal-part-price">{formatPrice(part.price)}</span>
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeModal}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCopyToBuilder}>
                Copy parts to Builder
              </button>
            </div>
          </div>
        </div>
      )}

      {showUploadModal && (
        <div className="modal-overlay" onClick={closeUploadModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="upload-modal-title">Upload your own build</h2>
              <button type="button" className="modal-close" onClick={closeUploadModal} aria-label="Close">
                ×
              </button>
            </div>

            <div className="modal-head-author" style={{ marginBottom: 20 }}>
              <span className="avatar" style={{ background: avatarColor('Wonwoo') }} />
              <span className="modal-eyebrow">Wonwoo</span>
            </div>

            <label className="upload-image-box">
              <input type="file" accept="image/*" onChange={handleImageUpload} hidden />
              {uploadImage ? (
                <img src={uploadImage} alt="Build preview" className="upload-image-preview" />
              ) : (
                <span className="upload-image-btn">Upload Image</span>
              )}
            </label>

            <label className="form-label">Total Price</label>
            <div className="price-input-wrap">
              <span className="price-input-prefix">₱</span>
              <input
                type="number"
                min={0}
                className="form-input price-input"
                value={uploadPrice}
                onChange={(e) => setUploadPrice(e.target.value)}
              />
            </div>

            <label className="form-label">Build Title</label>
            <input
              type="text"
              className="form-input"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />

            <label className="form-label">Description</label>
            <input
              type="text"
              className="form-input"
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
            />

            <label className="form-label">Parts</label>
            <div className="parts-picker-row">
              <select
                className="form-select"
                value={pickCategory}
                onChange={(e) => {
                  setPickCategory(e.target.value);
                  setPickProductName('');
                }}
              >
                <option value="">Select Part</option>
                {PART_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <select
                className="form-select"
                value={pickProductName}
                onChange={(e) => setPickProductName(e.target.value)}
                disabled={!pickCategory}
              >
                <option value="">Select Product</option>
                {productsForCategory.map((p) => (
                  <option key={p.name} value={p.name}>{p.name} — {formatPrice(p.price)}</option>
                ))}
              </select>
            </div>

            {uploadParts.length > 0 && (
              <div className="added-parts-list">
                {uploadParts.map((part, i) => (
                  <div className="added-part-row" key={`${part.category}-${i}`}>
                    <div>
                      <span className="modal-part-category">{part.category}</span>
                      <p className="modal-part-name">{part.name}</p>
                    </div>
                    <div className="added-part-right">
                      <span className="modal-part-price">{formatPrice(part.price)}</span>
                      <button
                        type="button"
                        className="remove-part-btn"
                        onClick={() => handleRemovePart(i)}
                        aria-label="Remove part"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className="btn-add-part" onClick={handleAddPart} disabled={!pickCategory || !pickProductName}>
              + Add Part
            </button>

            <div className="modal-actions" style={{ marginTop: 24 }}>
              <button type="button" className="btn btn-ghost" onClick={closeUploadModal}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSubmitUpload}>
                Upload Build
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .builds-view {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .builds-view::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        .builds-head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
          flex-wrap: wrap;
          margin-bottom: 32px;
        }

        .page-title {
          font-size: 64px;
          font-weight: 700;
          margin: 30px 0 12px;
        }

        .page-desc {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        .btn-upload {
          flex-shrink: 0;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
          border: none;
          padding: 14px 28px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.2s ease;
        }

        .btn-upload:hover {
          opacity: 0.88;
        }

        .toolbar-row {
          display: flex;
          gap: 16px;
          margin-bottom: 32px;
          flex-wrap: wrap;
        }

        .search-field {
          flex: 1;
          min-width: 260px;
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
          font-size: 12px;
        }

        .search-field input::placeholder {
          color: rgba(255, 255, 255, 0.4);
        }

        .sort-field {
          display: flex;
          align-items: center;
          gap: 12px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          background: rgba(255, 255, 255, 0.03);
          padding: 12px 20px;
          color: rgba(255, 255, 255, 0.7);
          font-size: 12px;
          cursor: pointer;
          white-space: nowrap;
        }

        .sort-caret {
          color: rgba(255, 255, 255, 0.5);
        }

        .builds-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }

        .build-card {
          display: flex;
          flex-direction: column;
          text-align: left;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 16px;
          cursor: pointer;
          color: #FFFFFF;
        }

        .build-card:hover {
          border-color: rgba(255, 255, 255, 0.3);
        }

        .build-image {
          width: 100%;
          aspect-ratio: 16 / 9;
          border-radius: 12px;
          background: #3A3A42;
          margin-bottom: 16px;
          overflow: hidden;
        }

        .build-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .build-author-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }

        .avatar {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .author-name {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .build-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 4px;
        }

        .build-subtitle {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 0 0 8px;
        }

        .build-footer {
          margin-top: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .build-price {
          font-size: 18px;
          font-weight: 700;
        }

        .heart-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          border: none;
          background: transparent;
          border-radius: 8px;
          padding: 6px 10px;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease;
        }

        .heart-btn:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .heart-svg {
          width: 20px;
          height: 20px;
        }

        .heart-count {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
        }

        .empty-state {
          grid-column: 1 / -1;
          text-align: center;
          color: rgba(255, 255, 255, 0.4);
          padding: 48px 0;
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
          max-width: 680px;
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
          margin-bottom: 12px;
        }

        .modal-head-author {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .modal-eyebrow {
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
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

        .modal-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 8px;
        }

        .modal-description {
          font-size: 13px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.5);
          line-height: 1.5;
          margin: 0 0 20px;
        }

        .modal-image {
          width: 100%;
          aspect-ratio: 16 / 11;
          border-radius: 14px;
          background: #3A3A42;
          margin-bottom: 20px;
          overflow: hidden;
        }

        .modal-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .modal-price-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 20px;
        }

        .modal-price {
          font-size: 18px;
          font-weight: 700;
        }

        .modal-parts-label {
          font-size: 12px;
          font-weight: 500;
          color: #6FB8FF;
          letter-spacing: 0.04em;
          margin: 0 0 12px;
        }

        .modal-parts {
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          overflow: hidden;
          margin-bottom: 28px;
        }

        .modal-part-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 18px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }

        .modal-part-row:last-child {
          border-bottom: none;
        }

        .modal-part-category {
          font-size: 11px;
          font-weight: 500;
          color: #6FB8FF;
          text-transform: uppercase;
        }

        .modal-part-name {
          font-size: 15px;
          font-weight: 600;
          margin: 2px 0;
        }

        .modal-part-specs {
          font-size: 12px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.4);
          margin: 0;
        }

        .modal-part-price {
          font-size: 15px;
          font-weight: 700;
          white-space: nowrap;
        }

        .modal-actions {
          display: flex;
          gap: 12px;
        }

        .btn {
          flex: 1;
          font-size: 18px;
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

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #FFFFFF;
        }

        .upload-modal-title {
          font-size: 18px;
          font-weight: 700;
          margin: 0;
        }

        .upload-image-box {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          aspect-ratio: 16 / 10;
          border-radius: 14px;
          background: #3A3A42;
          margin-bottom: 20px;
          overflow: hidden;
          cursor: pointer;
        }

        .upload-image-preview {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .upload-image-btn {
          background: rgba(255, 255, 255, 0.85);
          color: #111;
          font-size: 13px;
          font-weight: 600;
          padding: 10px 22px;
          border-radius: 8px;
        }

        .form-label {
          display: block;
          font-size: 12px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 8px;
        }

        .form-input,
        .form-select {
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

        .form-select {
          margin-bottom: 0;
          cursor: pointer;
        }

        .form-select:disabled {
          opacity: 0.5;
          cursor: not-allowed;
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

        .parts-picker-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 16px;
        }

        .added-parts-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-bottom: 16px;
        }

        .added-part-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 14px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.02);
        }

        .added-part-right {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .remove-part-btn {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.5);
          font-size: 18px;
          line-height: 1;
          cursor: pointer;
        }

        .remove-part-btn:hover {
          color: #f87171;
        }

        .btn-add-part {
          width: 100%;
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
          border: none;
          padding: 14px;
          border-radius: 999px;
          font-family: inherit;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
        }

        .btn-add-part:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        @media (max-width: 640px) {
          .builds-view {
            padding: 40px 20px 64px;
          }
          .parts-picker-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
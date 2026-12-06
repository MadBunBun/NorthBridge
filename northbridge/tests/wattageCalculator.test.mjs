import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateRecommendedPsuWattage,
  extractPsuCapacity,
  extractGpuRecommendedPsu,
  estimateComponentWattage,
  calculateBuildWattage,
  DEFAULT_COMPONENT_WATTS,
} from '../src/shared/wattageCalculator.ts';

function makeProduct(overrides) {
  return {
    id: overrides.id ?? 'part-1',
    name: overrides.name ?? 'Generic Part',
    category: overrides.category ?? 'CPU',
    price: overrides.price ?? 1000,
    specs: overrides.specs ?? {},
    rating: overrides.rating ?? 4.5,
    brand: overrides.brand,
  };
}

function makePorts(entries) {
  const map = new Map();
  for (const [partId, kinds] of Object.entries(entries)) {
    const byKind = new Map();
    for (const [kindName, records] of Object.entries(kinds)) {
      byKind.set(kindName, records);
    }
    map.set(partId, byKind);
  }
  return map;
}

test('calculateRecommendedPsuWattage applies 20% headroom rounded up to 50W increments', () => {
  assert.equal(calculateRecommendedPsuWattage(0), 0);
  assert.equal(calculateRecommendedPsuWattage(-50), 0);
  assert.equal(calculateRecommendedPsuWattage(300), 400); // 360 -> 400
  assert.equal(calculateRecommendedPsuWattage(350), 450); // 420 -> 450
  assert.equal(calculateRecommendedPsuWattage(417), 550); // 500.4 -> 550
  assert.equal(calculateRecommendedPsuWattage(250), 300); // 300 exact -> 300
});

test('extractPsuCapacity prioritizes portsByPart, then specs, then product name', () => {
  const psu = makeProduct({
    id: 'psu-1',
    category: 'PSU',
    name: 'Corsair RM750e 750W 80+ Gold',
    specs: { Wattage: '750W', Efficiency: '80+ Gold' },
  });
  const ports = makePorts({
    'psu-1': { Wattage: [{ value: '850W', numeric: 850, role: 'supply' }] },
  });

  assert.equal(extractPsuCapacity(psu, ports), 850);
  assert.equal(extractPsuCapacity(psu), 750);

  const nameOnlyPsu = makeProduct({
    id: 'psu-2',
    category: 'PSU',
    name: 'Seasonic Focus GX-650 650 Watts Modular',
    specs: { Efficiency: '80+ Gold' },
  });
  assert.equal(extractPsuCapacity(nameOnlyPsu), 650);

  const unknownPsu = makeProduct({
    id: 'psu-3',
    category: 'PSU',
    name: 'Mystery 80+ Bronze Power Supply',
    specs: { Efficiency: '80+ Bronze' },
  });
  assert.equal(extractPsuCapacity(unknownPsu), null);
  assert.equal(extractPsuCapacity(null), null);

  // Compact model codes, multi-rail specs, and range strings
  assert.equal(
    extractPsuCapacity(makeProduct({ id: 'psu-4', category: 'PSU', name: 'Corsair CX750W Bronze' })),
    750
  );
  assert.equal(
    extractPsuCapacity(
      makeProduct({
        id: 'psu-5',
        category: 'PSU',
        name: 'Multi-rail PSU',
        specs: { Wattage: '120W (+3.3V/+5V) / 750W Total' },
      })
    ),
    750
  );
  assert.equal(
    extractGpuRecommendedPsu(
      makeProduct({
        id: 'gpu-range',
        category: 'GPU',
        specs: { 'Recommended PSU': '650W - 750W' },
      })
    ),
    750
  );
});

test('estimateComponentWattage parses CPU TDP specs including ranges and falls back when missing or invalid', () => {
  const cpuSpec = estimateComponentWattage(
    'CPU',
    makeProduct({ category: 'CPU', name: 'AMD Ryzen 7 7700X', specs: { TDP: '105W' } })
  );
  assert.equal(cpuSpec.watts, 105);
  assert.equal(cpuSpec.source, 'spec');

  const cpuRange = estimateComponentWattage(
    'CPU',
    makeProduct({ category: 'CPU', name: 'Intel Core i5-14600K', specs: { TDP: '65W - 125 W' } })
  );
  assert.equal(cpuRange.watts, 125);
  assert.equal(cpuRange.source, 'spec');

  const cpuInvalid = estimateComponentWattage(
    'CPU',
    makeProduct({ category: 'CPU', name: 'Intel Core i5-12400', specs: { TDP: 'N/A' } })
  );
  assert.equal(cpuInvalid.watts, DEFAULT_COMPONENT_WATTS.CPU);
  assert.equal(cpuInvalid.watts, 65);
  assert.equal(cpuInvalid.source, 'assumed');

  const cpuZero = estimateComponentWattage(
    'CPU',
    makeProduct({ category: 'CPU', name: 'Unknown CPU', specs: { TDP: '0W' } })
  );
  assert.equal(cpuZero.watts, 65);
  assert.equal(cpuZero.source, 'assumed');
});

test('estimateComponentWattage parses GPU TDP and ignores Recommended PSU as component draw', () => {
  const gpuSpec = estimateComponentWattage(
    'GPU',
    makeProduct({
      category: 'GPU',
      name: 'RTX 4070 Super',
      specs: { TDP: '220W', 'Recommended PSU': '650W' },
    })
  );
  assert.equal(gpuSpec.watts, 220);
  assert.equal(gpuSpec.source, 'spec');

  const gpuDecimal = estimateComponentWattage(
    'GPU',
    makeProduct({ category: 'GPU', name: 'RX 7800 XT', specs: { 'Power Draw': '250.5 W' } })
  );
  assert.equal(gpuDecimal.watts, 251);
  assert.equal(gpuDecimal.source, 'spec');

  const gpuNoTdp = estimateComponentWattage(
    'GPU',
    makeProduct({
      category: 'GPU',
      name: 'RTX 4070 Ti',
      specs: { 'Recommended PSU': '750W' },
    })
  );
  assert.equal(gpuNoTdp.watts, 150);
  assert.equal(gpuNoTdp.source, 'assumed');
  assert.equal(
    extractGpuRecommendedPsu(
      makeProduct({ id: 'g1', category: 'GPU', specs: { 'Recommended PSU': '750W' } })
    ),
    750
  );
});

test('estimateComponentWattage handles Motherboard, RAM, Storage, Cooler (ignoring TDP Rating), and Case defaults', () => {
  const mobo = estimateComponentWattage(
    'Motherboard',
    makeProduct({ category: 'Motherboard', name: 'MSI B650 Tomahawk' })
  );
  assert.equal(mobo.watts, 50);
  assert.equal(mobo.source, 'assumed');

  assert.equal(
    estimateComponentWattage(
      'RAM',
      makeProduct({ category: 'RAM', name: 'Corsair 32GB (2x16GB)', specs: { Capacity: '32GB (2x16GB)' } })
    ).watts,
    8
  );
  assert.equal(
    estimateComponentWattage(
      'RAM',
      makeProduct({ category: 'RAM', name: 'G.Skill 64GB', specs: { Modules: '4 x 16GB' } })
    ).watts,
    16
  );
  assert.equal(
    estimateComponentWattage(
      'RAM',
      makeProduct({ category: 'RAM', name: 'Single Stick 16GB', specs: { Modules: '1x16GB' } })
    ).watts,
    4
  );
  assert.equal(
    estimateComponentWattage(
      'RAM',
      makeProduct({ category: 'RAM', name: 'Malformed RAM', specs: { Modules: '0x16GB' } })
    ).watts,
    8
  );
  assert.equal(
    estimateComponentWattage(
      'RAM',
      makeProduct({ category: 'RAM', name: 'Generic DDR5 16GB' })
    ).watts,
    8
  );

  assert.equal(
    estimateComponentWattage(
      'Storage',
      makeProduct({ category: 'Storage', name: 'Samsung 990 Pro 2TB M.2 NVMe', specs: { Interface: 'PCIe 4.0 NVMe' } })
    ).watts,
    9
  );
  assert.equal(
    estimateComponentWattage(
      'Storage',
      makeProduct({ category: 'Storage', name: 'Seagate Barracuda 2TB 3.5" HDD', specs: { Type: 'HDD' } })
    ).watts,
    15
  );
  assert.equal(
    estimateComponentWattage(
      'Storage',
      makeProduct({ category: 'Storage', name: 'Crucial MX500 SATA SSD', specs: { Interface: 'SATA III' } })
    ).watts,
    5
  );

  // Cooler TDP Rating is thermal cooling capacity, NOT electrical draw
  const airCooler = estimateComponentWattage(
    'Cooler',
    makeProduct({
      category: 'Cooler',
      name: 'Thermalright Peerless Assassin 120',
      specs: { Type: 'Air Cooler', 'TDP Rating': '240W' },
    })
  );
  assert.equal(airCooler.watts, 10);
  assert.equal(airCooler.source, 'assumed');

  const aioCooler = estimateComponentWattage(
    'Cooler',
    makeProduct({
      category: 'Cooler',
      name: 'NZXT Kraken 360 AIO',
      specs: { Type: 'Liquid (360mm AIO)', 'TDP Rating': '300W' },
    })
  );
  assert.equal(aioCooler.watts, 15);
  assert.equal(aioCooler.source, 'assumed');

  const pcCase = estimateComponentWattage(
    'Case',
    makeProduct({ category: 'Case', name: 'NZXT H5 Flow' })
  );
  assert.equal(pcCase.watts, 12);
  assert.equal(pcCase.source, 'assumed');
});

test('calculateBuildWattage handles empty, PSU-only, no-PSU, GPU floor, and PSU headroom statuses', () => {
  const empty = calculateBuildWattage({});
  assert.equal(empty.psuStatus, 'empty');
  assert.equal(empty.estimatedLoadWatts, 0);
  assert.equal(empty.recommendedPsuWatts, 0);
  assert.equal(empty.items.length, 0);

  const psuOnly = calculateBuildWattage({
    PSU: makeProduct({ id: 'psu-750', category: 'PSU', name: 'RM750x 750W', specs: { Wattage: '750W' } }),
  });
  assert.equal(psuOnly.psuStatus, 'empty');
  assert.equal(psuOnly.estimatedLoadWatts, 0);
  assert.equal(psuOnly.psuCapacityWatts, 750);

  const baseParts = {
    CPU: makeProduct({ id: 'c1', category: 'CPU', name: 'Ryzen 5 7600', specs: { TDP: '65W' } }),
    GPU: makeProduct({ id: 'g1', category: 'GPU', name: 'RTX 4070', specs: { TDP: '200W', 'Recommended PSU': '650W' } }),
    Motherboard: makeProduct({ id: 'm1', category: 'Motherboard', name: 'B650M' }),
    RAM: makeProduct({ id: 'r1', category: 'RAM', name: '32GB (2x16GB)' }),
    Storage: makeProduct({ id: 's1', category: 'Storage', name: '1TB NVMe SSD' }),
    Cooler: makeProduct({ id: 'k1', category: 'Cooler', name: 'Air Cooler', specs: { 'TDP Rating': '220W' } }),
    Case: makeProduct({ id: 'x1', category: 'Case', name: 'Mid Tower' }),
  };
  // Total = 65 + 200 + 50 + 8 + 9 + 10 + 12 = 354W; headroom = ceil(354*1.2/50)*50 = ceil(424.8/50)*50 = 450W
  // GPU Recommended PSU floor = 650W -> recommendedPsuWatts = 650W
  const noPsu = calculateBuildWattage(baseParts);
  assert.equal(noPsu.estimatedLoadWatts, 354);
  assert.equal(noPsu.headroomPsuWatts, 450);
  assert.equal(noPsu.gpuRecommendedPsuWatts, 650);
  assert.equal(noPsu.recommendedPsuWatts, 650);
  assert.equal(noPsu.gpuFloorApplied, true);
  assert.equal(noPsu.psuStatus, 'no-psu');
  assert.equal(noPsu.specCount, 2);
  assert.equal(noPsu.assumedCount, 5);

  const sufficient = calculateBuildWattage({
    ...baseParts,
    PSU: makeProduct({ id: 'p1', category: 'PSU', name: '750W Gold', specs: { Wattage: '750W' } }),
  });
  assert.equal(sufficient.psuStatus, 'sufficient');
  assert.equal(sufficient.utilizationPercent, Math.round((354 / 750) * 100));

  // Below GPU recommended floor (650W) => underpowered (consistent with compatibility.ts)
  const belowGpuFloor = calculateBuildWattage({
    ...baseParts,
    PSU: makeProduct({ id: 'p2', category: 'PSU', name: '550W Bronze', specs: { Wattage: '550W' } }),
  });
  assert.equal(belowGpuFloor.psuStatus, 'underpowered');

  // Without GPU floor: load = 354W, recommended = 450W -> 400W PSU is tight, 300W PSU is underpowered
  const partsNoGpuFloor = {
    ...baseParts,
    GPU: makeProduct({ id: 'g2', category: 'GPU', name: 'RTX 4070', specs: { TDP: '200W' } }),
  };
  const tight = calculateBuildWattage({
    ...partsNoGpuFloor,
    PSU: makeProduct({ id: 'p3', category: 'PSU', name: '400W PSU', specs: { Wattage: '400W' } }),
  });
  assert.equal(tight.recommendedPsuWatts, 450);
  assert.equal(tight.gpuFloorApplied, false);
  assert.equal(tight.psuStatus, 'tight');

  const underpowered = calculateBuildWattage({
    ...partsNoGpuFloor,
    PSU: makeProduct({ id: 'p4', category: 'PSU', name: '300W PSU', specs: { Wattage: '300W' } }),
  });
  assert.equal(underpowered.psuStatus, 'underpowered');
});

test('BuilderView renders BuilderWattageCard inside builder-sidebar-col immediately below the filter sidebar', () => {
  const builderSrc = fs.readFileSync('src/views/BuilderView.tsx', 'utf8');
  assert.match(builderSrc, /import\s*\{\s*BuilderWattageCard\s*\}\s*from\s*'\.\/components\/BuilderWattageCard'/);
  assert.match(builderSrc, /<\/aside>\s*<BuilderWattageCard\b/);

  const cardSrc = fs.readFileSync('src/views/components/BuilderWattageCard.tsx', 'utf8');
  assert.match(cardSrc, /calculateBuildWattage/);
  assert.match(cardSrc, /role="progressbar"/);
  assert.match(cardSrc, /aria-expanded/);
});

test('CalculatorView shares wattage headroom formula and PSU capacity extraction from wattageCalculator', () => {
  const calcSrc = fs.readFileSync('src/views/CalculatorView.tsx', 'utf8');
  assert.match(
    calcSrc,
    /import\s*\{[^}]*calculateRecommendedPsuWattage[^}]*extractPsuCapacity[^}]*\}\s*from\s*'\.\.\/shared\/wattageCalculator'|import\s*\{[^}]*extractPsuCapacity[^}]*calculateRecommendedPsuWattage[^}]*\}\s*from\s*'\.\.\/shared\/wattageCalculator'/
  );
  assert.doesNotMatch(calcSrc, /Math\.ceil\(\(totalWattage \* 1\.2\) \/ 50\) \* 50/);
});

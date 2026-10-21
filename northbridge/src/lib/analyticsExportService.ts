import ExcelJS from 'exceljs';
import type {
  SynergyAnalyticsSummary,
  SearchAnalyticsSummary,
  UserGrowthAnalyticsSummary,
} from './analyticsService';
import type { AnalyticsTimeframe } from '../viewmodels/useAdminAnalyticsViewModel';
import {
  renderGrowthTrendChart,
  renderSynergyDuosChart,
  renderFunnelChart,
  renderBrandShareChart,
} from './chartCanvasRenderer';

/* ---------------------------------------------------------------------------
   Theme & Styling Constants
--------------------------------------------------------------------------- */

const FONT_FAMILY = 'Segoe UI';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F172A' }, // Slate 900
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: FONT_FAMILY,
  size: 10.5,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

const SECTION_TITLE_FONT: Partial<ExcelJS.Font> = {
  name: FONT_FAMILY,
  size: 14,
  bold: true,
  color: { argb: 'FF0F172A' },
};

const SECTION_SUBTITLE_FONT: Partial<ExcelJS.Font> = {
  name: FONT_FAMILY,
  size: 9.5,
  italic: true,
  color: { argb: 'FF64748B' },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};

function stripBase64Header(dataUrl: string): string {
  return dataUrl.replace(/^data:image\/[a-z]+;base64,/, '');
}

function autoFitColumns(worksheet: ExcelJS.Worksheet, minWidth = 14, maxWidth = 48): void {
  worksheet.columns.forEach((column) => {
    let longest = minWidth;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      if (cell.value !== null && cell.value !== undefined) {
        const str = typeof cell.value === 'object' ? JSON.stringify(cell.value) : String(cell.value);
        if (str.length > longest) {
          longest = Math.min(str.length + 3, maxWidth);
        }
      }
    });
    column.width = longest;
  });
}

/* ---------------------------------------------------------------------------
   Main Export Function
--------------------------------------------------------------------------- */

export interface ExportReportOptions {
  timeframe: AnalyticsTimeframe;
  synergyData: SynergyAnalyticsSummary | null;
  searchData: SearchAnalyticsSummary | null;
  userGrowthData: UserGrowthAnalyticsSummary | null;
}

export async function exportAnalyticsToXLSX({
  timeframe,
  synergyData,
  searchData,
  userGrowthData,
}: ExportReportOptions): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NorthBridge PC Builder - Gilmore IT Trading';
  workbook.lastModifiedBy = 'Admin Reports';
  workbook.created = new Date();
  workbook.modified = new Date();

  const timeframeLabel = timeframe === '7d' ? 'Past 7 Days' : timeframe === '30d' ? 'Past 30 Days' : 'All Time';
  const reportDateStr = new Date().toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Render high-resolution chart images in parallel via offscreen canvas
  const [growthChartImg, duoChartImg, funnelChartImg, brandShareImg] = await Promise.all([
    renderGrowthTrendChart(userGrowthData?.growthTrend || []),
    renderSynergyDuosChart(synergyData?.duos || []),
    renderFunnelChart(userGrowthData?.funnel || []),
    renderBrandShareChart(synergyData?.brandShares || []),
  ]);

  /* =========================================================================
     SHEET 1: Executive Summary
     ========================================================================= */
  const wsExec = workbook.addWorksheet('Executive Summary', {
    views: [{ showGridLines: true }],
  });

  wsExec.addRow(['GILMORE IT TRADING - NORTHBRIDGE PC BUILDER']);
  const titleCell = wsExec.getCell('A1');
  titleCell.font = { name: FONT_FAMILY, size: 16, bold: true, color: { argb: 'FF0F172A' } };

  wsExec.addRow(['EXECUTIVE INTELLIGENCE & PERFORMANCE SUMMARY REPORT']);
  wsExec.getCell('A2').font = SECTION_SUBTITLE_FONT;

  wsExec.addRow([]);
  wsExec.addRow(['Report Generation Date:', reportDateStr]);
  wsExec.addRow(['Reporting Period:', timeframeLabel]);
  wsExec.addRow(['Hardware Builds Analyzed:', synergyData?.totalBuildsAnalyzed ?? 0]);
  wsExec.addRow([]);

  // Style metadata rows
  for (let r = 4; r <= 6; r++) {
    wsExec.getCell(`A${r}`).font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: 'FF334155' } };
    wsExec.getCell(`B${r}`).font = { name: FONT_FAMILY, size: 10, color: { argb: 'FF0F172A' } };
  }

  // Key Metrics Table
  const kpiHeaderRow = wsExec.addRow(['Executive Metric Category', 'Key Metric Indicator', 'Value / Metric', 'Analytical Context']);
  kpiHeaderRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  const kpis = userGrowthData?.kpis;
  const topDuo = synergyData?.topDuo;

  const kpiRows = [
    ['User Growth', 'Total Registered Accounts', kpis?.totalUsers ?? 0, 'Total verified builders on platform'],
    ['User Growth', 'New Acquisitions', kpis?.newUsersInPeriod ?? 0, `New signups in ${timeframeLabel}`],
    ['Engagement', 'Active Builder Rate', `${kpis?.activeBuilderRate ?? 0}%`, 'Users who configured >= 1 custom build'],
    ['Conversion', 'In-Store Quotation Rate', `${kpis?.storeQuotationRate ?? 0}%`, 'Users downloading printable QR ticket'],
    ['Hardware Synergy', 'Leading CPU + GPU Pairing', topDuo ? `${duoLabel(topDuo)}` : 'N/A', `${topDuo?.percentage ?? 0}% of all builds`],
    ['Search Demand', 'Top Catalog Query', `"${searchData?.topQuery || 'N/A'}"`, 'Most queried hardware keyword'],
    ['Catalog Health', 'Zero-Result Missing Products', searchData?.zeroResultCount ?? 0, 'Customer search queries returning 0 results'],
  ];

  kpiRows.forEach((r, idx) => {
    const row = wsExec.addRow(r);
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  // Embed Brand Share Chart image in Executive Summary
  if (brandShareImg) {
    const brandImgId = workbook.addImage({
      base64: stripBase64Header(brandShareImg),
      extension: 'png',
    });
    wsExec.addImage(brandImgId, {
      tl: { col: 5, row: 3 },
      ext: { width: 560, height: 260 },
    });
  }

  autoFitColumns(wsExec, 16, 45);

  /* =========================================================================
     SHEET 2: Hardware Synergy
     ========================================================================= */
  const wsSyn = workbook.addWorksheet('Hardware Synergy', {
    views: [{ showGridLines: true }],
  });

  wsSyn.addRow(['HARDWARE SYNERGY & COMPONENT CO-OCCURRENCE INTELLIGENCE']);
  wsSyn.getCell('A1').font = SECTION_TITLE_FONT;
  wsSyn.addRow([`Analyzed combinations across ${synergyData?.totalBuildsAnalyzed ?? 0} saved builds (${timeframeLabel})`]);
  wsSyn.getCell('A2').font = SECTION_SUBTITLE_FONT;
  wsSyn.addRow([]);

  // Top Duos Table Header
  const duoHeader = wsSyn.addRow(['Rank', 'Processor (CPU)', 'Graphics Card (GPU)', 'Hardware Tier', 'Pairing Count', 'Market Share', 'Avg Combined Price']);
  duoHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (synergyData?.duos || []).forEach((duo, idx) => {
    const row = wsSyn.addRow([
      `#${idx + 1}`,
      duo.cpuName,
      duo.gpuName,
      duo.tier,
      duo.count,
      duo.percentage / 100, // Excel percent format
      duo.avgCombinedPrice,
    ]);

    row.getCell(5).alignment = { horizontal: 'right' };
    row.getCell(6).numFmt = '0.0%';
    row.getCell(6).alignment = { horizontal: 'right' };
    row.getCell(7).numFmt = '"₱"#,##0.00';
    row.getCell(7).alignment = { horizontal: 'right' };

    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  // Embed Duo Chart Image
  if (duoChartImg) {
    const duoImgId = workbook.addImage({
      base64: stripBase64Header(duoChartImg),
      extension: 'png',
    });
    wsSyn.addImage(duoImgId, {
      tl: { col: 8, row: 3 },
      ext: { width: 620, height: 320 },
    });
  }

  // Hardware Profile Summary Section
  const nextStartRow = wsSyn.rowCount + 4;
  wsSyn.getCell(`A${nextStartRow}`).value = 'HARDWARE PLATFORM PROFILE SUMMARY';
  wsSyn.getCell(`A${nextStartRow}`).font = SECTION_TITLE_FONT;

  const profHeader = wsSyn.addRow(['Profile Metric', 'Dominant Specification / Benchmark', 'Impact on Gilmore IT Inventory']);
  profHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
  });

  const hp = synergyData?.hardwareProfile;
  const profRows = [
    ['Most Popular RAM Capacity', hp?.mostCommonRamCapacity || '32GB', 'Ideal target stock for dual-channel memory kits'],
    ['Most Popular PSU Wattage', hp?.mostCommonPsuWattage || '750W', 'Mainstream requirement covering mid-to-high tier GPUs'],
    ['Median Target PC Budget', hp?.medianBuildBudget || 0, 'Target price sweet spot for packaged builder promotions'],
    ['White Aesthetic Selection Rate', `${hp?.whiteAestheticRatio || 0}%`, 'Percentage of builders requesting all-white components'],
  ];

  profRows.forEach((r, idx) => {
    const row = wsSyn.addRow(r);
    if (r[0] === 'Median Target PC Budget') {
      row.getCell(2).numFmt = '"₱"#,##0.00';
      row.getCell(2).alignment = { horizontal: 'right' };
    }
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  autoFitColumns(wsSyn, 15, 48);

  /* =========================================================================
     SHEET 3: Search Demand & Missing Stock
     ========================================================================= */
  const wsSrc = workbook.addWorksheet('Search Demand & Alerts', {
    views: [{ showGridLines: true }],
  });

  wsSrc.addRow(['CUSTOMER SEARCH DEMAND & ZERO-RESULT INVENTORY ALERTS']);
  wsSrc.getCell('A1').font = SECTION_TITLE_FONT;
  wsSrc.addRow(['Unmet customer searches indicating hardware models to procure for inventory']);
  wsSrc.getCell('A2').font = SECTION_SUBTITLE_FONT;
  wsSrc.addRow([]);

  // Table A: Zero Result Alerts
  wsSrc.addRow(['ZERO-RESULT SEARCH QUERIES (MISSING STOCK DEMAND)']);
  wsSrc.getCell(`A${wsSrc.rowCount}`).font = { name: FONT_FAMILY, size: 12, bold: true, color: { argb: 'FFDC2626' } };

  const zrHeader = wsSrc.addRow(['Search Query Keyword', 'Selected Category', 'Search Count', 'Suggested Component Category', 'Alert Priority']);
  zrHeader.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF991B1B' }, // Dark Red
    };
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (searchData?.zeroResultQueries || []).forEach((q, idx) => {
    const row = wsSrc.addRow([
      q.query,
      q.category || 'All Categories',
      q.count,
      q.potentialCategory || 'Unclassified',
      q.count > 10 ? 'HIGH PRIORITY' : 'MODERATE',
    ]);

    row.getCell(3).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  wsSrc.addRow([]);
  wsSrc.addRow([]);

  // Table B: Top Search Queries
  wsSrc.addRow(['TOP VOLUME CATALOG SEARCH QUERIES']);
  wsSrc.getCell(`A${wsSrc.rowCount}`).font = { name: FONT_FAMILY, size: 12, bold: true, color: { argb: 'FF0F172A' } };

  const topSrcHeader = wsSrc.addRow(['Keyword Query', 'Category Filter', 'Search Frequency', 'Average Results Returned', 'Last Searched']);
  topSrcHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (searchData?.topQueries || []).forEach((sq, idx) => {
    const row = wsSrc.addRow([
      sq.query,
      sq.category || 'Global',
      sq.count,
      sq.avgResults,
      sq.lastSearched || 'Recent',
    ]);

    row.getCell(3).alignment = { horizontal: 'right' };
    row.getCell(4).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  wsSrc.addRow([]);
  wsSrc.addRow([]);

  // Table C: Most Wishlisted / Saved Hardware
  wsSrc.addRow(['MOST BOOKMARKED / WISHLISTED HARDWARE PRODUCTS']);
  wsSrc.getCell(`A${wsSrc.rowCount}`).font = { name: FONT_FAMILY, size: 12, bold: true, color: { argb: 'FF0F172A' } };

  const wlHeader = wsSrc.addRow(['Product Name', 'Category', 'Brand', 'Price', 'Bookmarks / Wishlists', 'In-Stock Units']);
  wlHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (searchData?.topWishlisted || []).forEach((item, idx) => {
    const row = wsSrc.addRow([
      item.name,
      item.category,
      item.brand,
      item.price,
      item.bookmarkCount,
      item.stock,
    ]);

    row.getCell(4).numFmt = '"₱"#,##0.00';
    row.getCell(4).alignment = { horizontal: 'right' };
    row.getCell(5).alignment = { horizontal: 'right' };
    row.getCell(6).alignment = { horizontal: 'right' };

    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  autoFitColumns(wsSrc, 16, 50);

  /* =========================================================================
     SHEET 4: User Growth & Funnel
     ========================================================================= */
  const wsGrw = workbook.addWorksheet('User Growth & Funnel', {
    views: [{ showGridLines: true }],
  });

  wsGrw.addRow(['USER ACQUISITION VELOCITY & CONVERSION FUNNEL']);
  wsGrw.getCell('A1').font = SECTION_TITLE_FONT;
  wsGrw.addRow([`Customer acquisition trend and stage progression (${timeframeLabel})`]);
  wsGrw.getCell('A2').font = SECTION_SUBTITLE_FONT;
  wsGrw.addRow([]);

  // Acquisition Trend Table
  const trHeader = wsGrw.addRow(['Date / Period', 'New User Signups', 'Cumulative Registered Users']);
  trHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (userGrowthData?.growthTrend || []).forEach((pt, idx) => {
    const row = wsGrw.addRow([pt.fullDate || pt.date, pt.newUsers, pt.cumulativeUsers]);
    row.getCell(2).alignment = { horizontal: 'right' };
    row.getCell(3).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  // Embed Growth Chart Image
  if (growthChartImg) {
    const grwImgId = workbook.addImage({
      base64: stripBase64Header(growthChartImg),
      extension: 'png',
    });
    wsGrw.addImage(grwImgId, {
      tl: { col: 5, row: 3 },
      ext: { width: 620, height: 320 },
    });
  }

  // Conversion Funnel Table
  const funnelStartRow = Math.max(wsGrw.rowCount + 3, 22);
  wsGrw.getCell(`A${funnelStartRow}`).value = 'END-TO-END CONVERSION FUNNEL METRICS';
  wsGrw.getCell(`A${funnelStartRow}`).font = SECTION_TITLE_FONT;

  const fnHeader = wsGrw.addRow(['Funnel Stage', 'Users Count', 'Stage Retention %', 'Funnel Description']);
  fnHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (userGrowthData?.funnel || []).forEach((f, idx) => {
    const row = wsGrw.addRow([f.stage, f.count, f.percentage / 100, f.description]);
    row.getCell(2).alignment = { horizontal: 'right' };
    row.getCell(3).numFmt = '0.0%';
    row.getCell(3).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  // Embed Funnel Chart Image
  if (funnelChartImg) {
    const fnImgId = workbook.addImage({
      base64: stripBase64Header(funnelChartImg),
      extension: 'png',
    });
    wsGrw.addImage(fnImgId, {
      tl: { col: 5, row: funnelStartRow },
      ext: { width: 620, height: 310 },
    });
  }

  autoFitColumns(wsGrw, 16, 45);

  /* =========================================================================
     SHEET 5: User Directory
     ========================================================================= */
  const wsUsers = workbook.addWorksheet('User Directory', {
    views: [{ showGridLines: true }],
  });

  wsUsers.addRow(['REGISTERED COMMUNITY BUILDERS DIRECTORY']);
  wsUsers.getCell('A1').font = SECTION_TITLE_FONT;
  wsUsers.addRow([`Total Registered: ${userGrowthData?.kpis.totalUsers ?? userGrowthData?.recentUsers.length ?? 0} members recorded`]);
  wsUsers.getCell('A2').font = SECTION_SUBTITLE_FONT;
  wsUsers.addRow([]);

  const userHeader = wsUsers.addRow([
    'User Name',
    'Email Address',
    'Auth Provider',
    'Registration Date',
    'Builds Configured',
    'Quotations Generated',
    'Builder Segment Status',
  ]);
  userHeader.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  (userGrowthData?.recentUsers || []).forEach((u, idx) => {
    const row = wsUsers.addRow([
      u.name,
      u.email,
      u.authProvider.toUpperCase(),
      new Date(u.createdAt).toLocaleDateString('en-PH'),
      u.buildsCount,
      u.receiptsCount,
      formatUserStatus(u.status),
    ]);

    row.getCell(5).alignment = { horizontal: 'right' };
    row.getCell(6).alignment = { horizontal: 'right' };
    row.eachCell((cell) => {
      cell.font = { name: FONT_FAMILY, size: 10 };
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    });
  });

  autoFitColumns(wsUsers, 16, 40);

  /* =========================================================================
     GENERATE BUFFER & DOWNLOAD FILE
     ========================================================================= */
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const dateSlug = new Date().toISOString().slice(0, 10);
  const fileName = `NorthBridge_Analytics_Report_${timeframe}_${dateSlug}.xlsx`;

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(url);
}

/* ---------------------------------------------------------------------------
   Format Helpers
--------------------------------------------------------------------------- */

function duoLabel(duo: { cpuName: string; gpuName: string }): string {
  return `${duo.cpuName} + ${duo.gpuName}`;
}

function formatUserStatus(status: string): string {
  switch (status) {
    case 'power_builder':
      return 'Power Builder (5+ Builds)';
    case 'active_builder':
      return 'Active Builder';
    case 'in_store_shopper':
      return 'In-Store Shopper (Quotations)';
    case 'new_member':
    default:
      return 'New Member';
  }
}

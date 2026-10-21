import type { UserGrowthDataPoint, CpuGpuDuo, UserFunnelStep, BrandMarketShare } from './analyticsService';

/* ---------------------------------------------------------------------------
   High-DPI Offscreen Canvas Chart Generator for Excel Reports
   Generates crisp 2x retina PNG charts styled to match NorthBridge branding.
--------------------------------------------------------------------------- */

function createRetinaCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  const dpr = 2; // 2x Retina resolution
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

/**
 * 1. User Acquisition Velocity & Cumulative Growth Curve Chart
 */
export async function renderGrowthTrendChart(
  trend: UserGrowthDataPoint[],
  width = 900,
  height = 450
): Promise<string> {
  const { canvas, ctx } = createRetinaCanvas(width, height);

  // Background
  ctx.fillStyle = '#0f172a'; // Deep slate
  ctx.fillRect(0, 0, width, height);

  // Border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, width, height);

  // Chart Title & Subtitle
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px "Inter", -apple-system, sans-serif';
  ctx.fillText('User Acquisition & Cumulative Community Growth', 36, 42);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Inter", -apple-system, sans-serif';
  ctx.fillText('Signups per timeframe period (bars) alongside total cumulative accounts (line)', 36, 62);

  // Legend
  // Bar legend
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(width - 290, 36, 14, 14);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '12px "Inter", -apple-system, sans-serif';
  ctx.fillText('New Signups', width - 268, 48);

  // Line legend
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width - 160, 43);
  ctx.lineTo(width - 130, 43);
  ctx.stroke();
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(width - 145, 43, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('Cumulative', width - 120, 48);

  const padLeft = 60;
  const padRight = 60;
  const padTop = 95;
  const padBottom = 65;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  if (!trend || trend.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No user growth data recorded for this timeframe.', width / 2, height / 2);
    return canvas.toDataURL('image/png');
  }

  const maxVelocity = Math.max(...trend.map((t) => t.newUsers), 5);
  const maxCumulative = Math.max(...trend.map((t) => t.cumulativeUsers), 10);

  // Horizontal Grid Lines
  const gridSteps = 4;
  ctx.textAlign = 'right';
  ctx.font = '11px "Inter", sans-serif';

  for (let i = 0; i <= gridSteps; i++) {
    const y = padTop + (chartH / gridSteps) * i;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    // Left Y-axis (Velocity)
    const valVel = Math.round(maxVelocity - (maxVelocity / gridSteps) * i);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`${valVel}`, padLeft - 10, y + 4);

    // Right Y-axis (Cumulative)
    const valCum = Math.round(maxCumulative - (maxCumulative / gridSteps) * i);
    ctx.fillStyle = '#10b981';
    ctx.textAlign = 'left';
    ctx.fillText(`${valCum}`, width - padRight + 10, y + 4);
    ctx.textAlign = 'right';
  }

  // Draw Bars (Velocity)
  const barSlotW = chartW / trend.length;
  const barW = Math.max(6, Math.min(28, barSlotW * 0.55));

  trend.forEach((point, idx) => {
    const xCenter = padLeft + idx * barSlotW + barSlotW / 2;
    const barHeight = (point.newUsers / maxVelocity) * chartH;
    const barY = padTop + chartH - barHeight;

    // Bar Gradient
    const grad = ctx.createLinearGradient(0, barY, 0, padTop + chartH);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0.35)');
    ctx.fillStyle = grad;

    // Rounded top bar
    const radius = Math.min(4, barW / 2);
    ctx.beginPath();
    ctx.moveTo(xCenter - barW / 2, padTop + chartH);
    ctx.lineTo(xCenter - barW / 2, barY + radius);
    ctx.quadraticCurveTo(xCenter - barW / 2, barY, xCenter - barW / 2 + radius, barY);
    ctx.lineTo(xCenter + barW / 2 - radius, barY);
    ctx.quadraticCurveTo(xCenter + barW / 2, barY, xCenter + barW / 2, barY + radius);
    ctx.lineTo(xCenter + barW / 2, padTop + chartH);
    ctx.closePath();
    ctx.fill();

    // X-Axis Date Labels (sample evenly to avoid overlap)
    const labelInterval = Math.ceil(trend.length / 10);
    if (idx % labelInterval === 0 || idx === trend.length - 1) {
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      ctx.font = '10.5px "Inter", sans-serif';
      ctx.fillText(point.date, xCenter, padTop + chartH + 22);
    }
  });

  // Draw Line (Cumulative Curve)
  ctx.beginPath();
  trend.forEach((point, idx) => {
    const x = padLeft + idx * barSlotW + barSlotW / 2;
    const y = padTop + chartH - (point.cumulativeUsers / maxCumulative) * chartH;
    if (idx === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Draw Points on Cumulative Line
  trend.forEach((point, idx) => {
    const x = padLeft + idx * barSlotW + barSlotW / 2;
    const y = padTop + chartH - (point.cumulativeUsers / maxCumulative) * chartH;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  return canvas.toDataURL('image/png');
}

/**
 * 2. Top CPU + GPU Hardware Synergy Combinations Chart
 */
export async function renderSynergyDuosChart(
  duos: CpuGpuDuo[],
  width = 900,
  height = 460
): Promise<string> {
  const { canvas, ctx } = createRetinaCanvas(width, height);

  // Background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  // Border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, width, height);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px "Inter", -apple-system, sans-serif';
  ctx.fillText('Hardware Synergy: Top Processor + Graphics Combinations', 36, 42);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Inter", -apple-system, sans-serif';
  ctx.fillText('Co-occurrence market share across all analyzed complete PC builds', 36, 62);

  const topDuos = (duos || []).slice(0, 7);
  if (topDuos.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No hardware pairings data available.', width / 2, height / 2);
    return canvas.toDataURL('image/png');
  }

  const padLeft = 40;
  const padRight = 100;
  const startY = 90;
  const rowH = 48;
  const maxPct = Math.max(...topDuos.map((d) => d.percentage), 15);
  const barMaxW = width - padLeft - padRight - 360;

  topDuos.forEach((duo, idx) => {
    const y = startY + idx * rowH;

    // Rank badge
    ctx.fillStyle = idx === 0 ? '#38bdf8' : idx === 1 ? '#818cf8' : '#334155';
    ctx.beginPath();
    ctx.roundRect(padLeft, y, 28, 22, 6);
    ctx.fill();

    ctx.fillStyle = idx < 2 ? '#0f172a' : '#94a3b8';
    ctx.font = 'bold 11px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`#${idx + 1}`, padLeft + 14, y + 15);

    // Duo CPU & GPU Label
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 13px "Inter", sans-serif';
    const label = `${duo.cpuName}  +  ${duo.gpuName}`;
    const truncatedLabel = label.length > 46 ? label.substring(0, 44) + '...' : label;
    ctx.fillText(truncatedLabel, padLeft + 38, y + 16);

    // Bar Track
    const barX = padLeft + 360;
    const barW = Math.max(8, (duo.percentage / maxPct) * barMaxW);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.roundRect(barX, y + 4, barMaxW, 14, 7);
    ctx.fill();

    // Bar Fill Gradient
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(barX, y + 4, barW, 14, 7);
    ctx.fill();

    // Percentage & Count Label
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12.5px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${duo.percentage}%`, barX + barMaxW + 16, y + 16);

    ctx.fillStyle = '#64748b';
    ctx.font = '11px "Inter", sans-serif';
    ctx.fillText(`(${duo.count} builds)`, barX + barMaxW + 68, y + 16);
  });

  return canvas.toDataURL('image/png');
}

/**
 * 3. Conversion Funnel Chart (Visitor -> Account -> Build -> Quotation)
 */
export async function renderFunnelChart(
  funnel: UserFunnelStep[],
  width = 820,
  height = 420
): Promise<string> {
  const { canvas, ctx } = createRetinaCanvas(width, height);

  // Background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, width, height);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px "Inter", -apple-system, sans-serif';
  ctx.fillText('User Engagement & Conversion Funnel', 36, 42);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Inter", -apple-system, sans-serif';
  ctx.fillText('Retention rate from discovery through to in-store quotation ticket generation', 36, 62);

  const steps = funnel || [];
  if (steps.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No funnel tracking data available.', width / 2, height / 2);
    return canvas.toDataURL('image/png');
  }

  const padLeft = 40;
  const startY = 95;
  const rowH = 68;
  const maxW = width - padLeft - 180;

  const colors = ['#38bdf8', '#818cf8', '#a855f7', '#22c55e'];

  steps.forEach((step, idx) => {
    const y = startY + idx * rowH;
    const barW = Math.max(120, (step.percentage / 100) * maxW);
    const color = colors[idx % colors.length];

    // Stage Number
    ctx.fillStyle = color;
    ctx.font = 'bold 11px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`STAGE 0${idx + 1}`, padLeft, y);

    // Stage Name & Description
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px "Inter", sans-serif';
    ctx.fillText(step.stage, padLeft + 80, y);

    ctx.fillStyle = '#64748b';
    ctx.font = '11.5px "Inter", sans-serif';
    ctx.fillText(step.description, padLeft + 80, y + 17);

    // Bar Track
    const barY = y + 26;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.roundRect(padLeft, barY, maxW, 14, 7);
    ctx.fill();

    // Bar Fill
    const grad = ctx.createLinearGradient(padLeft, 0, padLeft + barW, 0);
    grad.addColorStop(0, color);
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(padLeft, barY, barW, 14, 7);
    ctx.fill();

    // Stat Badges
    ctx.fillStyle = color;
    ctx.font = 'bold 14px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${step.percentage}%`, width - 40, barY + 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '11.5px "Inter", sans-serif';
    ctx.fillText(`${step.count.toLocaleString()} users`, width - 100, barY + 12);
  });

  return canvas.toDataURL('image/png');
}

/**
 * 4. Brand Market Share Distribution Chart (CPU & GPU)
 */
export async function renderBrandShareChart(
  brandShares: BrandMarketShare[],
  width = 820,
  height = 360
): Promise<string> {
  const { canvas, ctx } = createRetinaCanvas(width, height);

  // Background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, width, height);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px "Inter", -apple-system, sans-serif';
  ctx.fillText('Hardware Brand Distribution (Market Share)', 36, 42);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Inter", -apple-system, sans-serif';
  ctx.fillText('Relative preference by brand for CPU and GPU categories in active builds', 36, 62);

  const cpuShare = brandShares.find((b) => b.category === 'CPU');
  const gpuShare = brandShares.find((b) => b.category === 'GPU');

  const renderShareCategory = (
    title: string,
    shares: BrandMarketShare | undefined,
    x: number,
    y: number,
    boxW: number
  ) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 14px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x, y);

    if (!shares || !shares.shares.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px "Inter", sans-serif';
      ctx.fillText('No brand data', x, y + 30);
      return;
    }

    let curY = y + 25;
    shares.shares.forEach((item) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 12.5px "Inter", sans-serif';
      ctx.fillText(item.brand, x, curY);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12.5px "Inter", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${item.percentage}%`, x + boxW, curY);
      ctx.textAlign = 'left';

      // Bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.roundRect(x, curY + 6, boxW, 10, 5);
      ctx.fill();

      const fillW = Math.max(4, (item.percentage / 100) * boxW);
      const isAmd = item.brand.toLowerCase().includes('amd');
      const isNvidia = item.brand.toLowerCase().includes('nvidia');
      ctx.fillStyle = isAmd ? '#ef4444' : isNvidia ? '#22c55e' : '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(x, curY + 6, fillW, 10, 5);
      ctx.fill();

      curY += 40;
    });
  };

  const colW = (width - 120) / 2;
  renderShareCategory('Processor (CPU) Brand Share', cpuShare, 40, 100, colW);
  renderShareCategory('Graphics Card (GPU) Brand Share', gpuShare, 60 + colW, 100, colW);

  return canvas.toDataURL('image/png');
}

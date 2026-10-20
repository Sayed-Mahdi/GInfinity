"use client";
import { useState } from "react";
import { usd } from "@/lib/format";
import type { MonthlyResponse } from "@/lib/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function MonthlyChart({ data, compact = false }: { data: MonthlyResponse; compact?: boolean }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxValue = Math.max(1, ...data.months.flatMap(m => [Number(m.income), Number(m.expenses)]));
  const W = 700, H = compact ? 220 : 300, top = 24, bottom = compact ? 42 : 54, chartH = H - top - bottom;
  const count = 12, group = (W - 42) / count, barWidth = Math.min(19, group * .27);
  return <div className="chart-container">
    <div className="chart-key"><span><i className="key-dot income-dot"/> Income</span><span><i className="key-dot expense-dot"/> Expenses</span></div>
    <svg className="monthly-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${data.year} monthly income and expenses chart`}>
      {[0, .25, .5, .75, 1].map(tick => <g key={tick}><line className="chart-gridline" x1="32" y1={top + chartH * (1-tick)} x2={W-10} y2={top + chartH * (1-tick)}/><text className="chart-axis" x="23" y={top + chartH * (1-tick) + 4} textAnchor="end">{Math.round(maxValue*tick).toLocaleString("en-US", { notation: "compact" })}</text></g>)}
      {data.months.map((m,i) => {
        const x = 32 + i*group + group*.5;
        const inc = Number(m.income), exp = Number(m.expenses);
        const ih = inc / maxValue * chartH, eh = exp / maxValue * chartH;
        return <g key={m.month} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
          <rect x={x-barWidth-2} y={top+chartH-ih} width={barWidth} height={Math.max(inc ? 2 : 0, ih)} rx="4" className="chart-income"/>
          <rect x={x+2} y={top+chartH-eh} width={barWidth} height={Math.max(exp ? 2 : 0, eh)} rx="4" className="chart-expense"/>
          <rect x={x-group*.48} y={top} width={group*.96} height={chartH} fill="transparent"/>
          <text className="chart-axis month-label" x={x} y={H-14} textAnchor="middle">{MONTHS[i]}</text>
          {hovered === i && <g><rect x={Math.min(W - 166, Math.max(34, x-75))} y="1" width="154" height="49" rx="8" className="chart-tooltip-bg"/><text x={Math.min(W-166, Math.max(34, x-75))+10} y="19" className="chart-tooltip-label">{MONTHS[i]} · Income {usd(inc)}</text><text x={Math.min(W-166, Math.max(34, x-75))+10} y="37" className="chart-tooltip-label">Expenses {usd(exp)}</text></g>}
        </g>;
      })}
    </svg>
    <div className="sr-only">{data.months.map(m => `${m.month}: income ${usd(m.income)}, expenses ${usd(m.expenses)}`).join("; ")}</div>
  </div>;
}

export function CategoryDonut({ categories }: { categories: { category: string; total: string }[] }) {
  const sorted = [...categories].filter(item => Number(item.total) > 0).sort((a,b) => Number(b.total)-Number(a.total));
  const total = sorted.reduce((sum, item) => sum + Number(item.total), 0);
  const palette = ["var(--donut-1)","var(--donut-2)","var(--donut-3)","var(--donut-4)","var(--donut-5)","var(--donut-6)"];
  let angle = 0;
  const segments = sorted.map((cat, i) => {
    const start = angle;
    angle += Number(cat.total)/total*100;
    return `${palette[i % palette.length]} ${start}% ${angle}%`;
  });
  if (!total) return <div className="empty-chart">No expenses for the selected period.</div>;
  return <div className="donut-layout">
    <div className="donut" style={{background:`conic-gradient(${segments.join(", ")})`}} role="img" aria-label={`Total category spending: ${usd(total)}`}>
      <div className="donut-hole"><strong>{usd(total)}</strong><span>Total spending</span></div>
    </div>
    <div className="category-list">
      {sorted.slice(0, 8).map((cat,i) => <div className="category-item" key={cat.category}>
        <div className="category-name"><span className="category-dot" style={{background:palette[i%palette.length]}}/>{cat.category}</div>
        <div className="category-stat"><strong>{usd(cat.total)}</strong><span>{Math.round(Number(cat.total)/total*100)}%</span></div>
      </div>)}
    </div>
  </div>;
}

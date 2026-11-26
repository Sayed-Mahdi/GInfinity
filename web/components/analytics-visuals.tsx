"use client";

import { useState } from "react";
import type { MonthlyResponse } from "@/lib/types";
import { usd } from "@/lib/format";
import { categoryIconFor } from "@/components/financial-identity";
import styles from "@/app/analytics/analytics.module.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function CompactMonthlyBars({ data, incomeColor, expenseColor }: {
  data: MonthlyResponse; incomeColor: string; expenseColor: string;
}) {
  const [focused, setFocused] = useState<number | null>(null);
  const rows = data.months;
  const max = Math.max(1, ...rows.flatMap(r => [Number(r.income), Number(r.expenses)]));
  const W = 680, H = 218, top = 22, bottom = 27;
  const chartH = H - top - bottom;
  const step = (W - 51) / 12;
  const barWidth = Math.min(16, step * .27);
  return <div className={styles.chartBox}>
    <div className={styles.legend}><span><i style={{backgroundColor: incomeColor}}/>Income</span><span><i style={{backgroundColor: expenseColor}}/>Expenses</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.chartSvg} role="img" aria-label={`${data.year} monthly income and expenses`}
      onMouseLeave={() => setFocused(null)}>
      {[0, .25, .5, .75, 1].map(t => {
        const y = top + chartH * (1-t);
        return <g key={t}><line x1="37" x2={W-5} y1={y} y2={y} stroke="var(--grid)" strokeDasharray="4 7" strokeWidth=".8"/>
          <text x="29" y={y+4} fontSize="11" fill="var(--muted-subtle)" textAnchor="end">{Intl.NumberFormat("en-US", {notation:"compact", maximumFractionDigits:1}).format(max*t)}</text></g>;
      })}
      {Array.from({length:12},(_,i)=>{
        const value = rows.find(r => Number(r.month.slice(-2)) === i+1) || rows[i];
        const inc = value ? Math.max(0,Number(value.income)||0) : 0;
        const exp = value ? Math.max(0,Number(value.expenses)||0) : 0;
        const cx = 37 + step*(i+.5);
        const ih = inc/max*chartH, eh = exp/max*chartH;
        return <g key={i} onMouseEnter={() => setFocused(i)} onFocus={()=>setFocused(i)} tabIndex={0} aria-label={`${MONTHS[i]}: income ${usd(inc)}, expenses ${usd(exp)}`}>
          {inc>0&&<rect x={cx-barWidth-1} y={top+chartH-ih} width={barWidth} height={Math.max(2,ih)} rx="3.5" fill={incomeColor}/>}
          {exp>0&&<rect x={cx+1} y={top+chartH-eh} width={barWidth} height={Math.max(2,eh)} rx="3.5" fill={expenseColor}/>}
          <rect x={cx-step*.47} y={top} width={step*.94} height={chartH} fill="transparent"/>
          <text x={cx} y={H-5} fontSize="11" textAnchor="middle" fill="var(--muted)">{MONTHS[i]}</text>
          {focused===i&&<rect x={cx-step*.47} y={top} width={step*.94} height={chartH} fill="var(--text)" opacity=".035" pointerEvents="none"/>}
        </g>;
      })}
    </svg>
    {focused!==null&&<div className={styles.chartTooltip} aria-live="polite">
      <strong>{MONTHS[focused]}</strong>
      <span>Income {usd(rows.find(r=>Number(r.month.slice(-2))===focused+1)?.income || rows[focused]?.income || 0)}</span>
      <span>Expenses {usd(rows.find(r=>Number(r.month.slice(-2))===focused+1)?.expenses || rows[focused]?.expenses || 0)}</span>
    </div>}
  </div>;
}

export function CompactCategoryDonut({ categories, colors }: {
  categories: { category: string; total: string }[];
  colors: readonly string[];
}) {
  const positive = categories.filter(c=>Number(c.total)>0).sort((a,b)=>Number(b.total)-Number(a.total));
  const total = positive.reduce((s,r)=>s+Number(r.total),0);
  if(!total)return <div className={styles.emptyChart}>No expenses recorded for this month.</div>;
  // Display every recorded category. The legend scrolls independently inside
  // its card instead of aggregating the remaining categories or growing the page.
  const rows = positive;
  let angle = 0;
  const stops = rows.map((c,i)=>{
    const start = angle;
    angle += Number(c.total)/total*100;
    return `${colors[i%colors.length]} ${start}% ${angle}%`;
  });
  return <div className={styles.donutRow}>
    <div className={styles.donut} role="img" aria-label={`Total spending ${usd(total)}`}
      style={{background:`conic-gradient(${stops.join(",")})`}}>
      <div className={styles.donutHole}><strong>{usd(total)}</strong><span>Total spending</span></div>
    </div>
    <div className={styles.categoryList} role="region" tabIndex={0} aria-label={`Spending categories (${rows.length}), scroll to see more`}>
      {rows.map((r,i)=>{
        const Icon = categoryIconFor(r.category);
        return <div className={styles.categoryRow} key={r.category}>
          <div className={styles.categoryName} title={r.category}>
            <span className={styles.categoryGlyph}><Icon size={14} strokeWidth={1.75}/></span>
            <span className={styles.categorySwatch} style={{backgroundColor:colors[i%colors.length]}}/>
            <span className={styles.categoryText}>{r.category}</span>
          </div>
          <div className={styles.categoryAmount}><b>{usd(r.total)}</b><span>{Math.round(Number(r.total)/total*100)}%</span></div>
        </div>;
      })}
    </div>
  </div>;
}

export function MonthlyBreakdown({ data }: { data: MonthlyResponse }) {
  return <div className={styles.breakdownScroll} tabIndex={0} aria-label="All twelve months, scroll for more">
    <table className={styles.breakdownTable}>
      <thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net cash flow</th></tr></thead>
      <tbody>{data.months.map((m,i)=>{
        const net = Number(m.income)-Number(m.expenses);
        const label = MONTHS[Number(m.month.slice(-2))-1] || MONTHS[i] || m.month;
        return <tr key={m.month}><td>{label}</td><td>{usd(m.income)}</td><td>{usd(m.expenses)}</td><td className={net<0?styles.negative:styles.positive}>{usd(net)}</td></tr>;
      })}</tbody>
    </table>
  </div>;
}

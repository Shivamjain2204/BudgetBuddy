import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Transaction } from './api';
import { formatINR, monthLabel, monthStart } from './format';

// Browser helpers (only used on web)
const browser = globalThis as any;

function fileSafeMonth(month: Date) {
  return monthStart(month).slice(0, 7); // 2026-12
}

// ---------- CSV (opens in Excel / Google Sheets) ----------

function csvCell(value: string | number) {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCSV(transactions: Transaction[]) {
  const header = ['Date', 'Type', 'Category', 'Note', 'Amount (INR)'];
  const rows = [...transactions]
    .sort((a, b) => a.spent_on.localeCompare(b.spent_on))
    .map((t) => [
      t.spent_on,
      t.kind === 'income' ? 'Income' : 'Expense',
      t.kind === 'income' ? '' : t.category?.name ?? 'Uncategorized',
      t.note ?? '',
      t.kind === 'income' ? t.amount : -t.amount,
    ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

export async function exportCSV(transactions: Transaction[], month: Date) {
  // "﻿" helps Excel read the file as UTF-8
  const csv = '﻿' + buildCSV(transactions);
  const name = `budget-${fileSafeMonth(month)}.csv`;

  if (Platform.OS === 'web') {
    const blob = new browser.Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = browser.URL.createObjectURL(blob);
    const a = browser.document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    browser.URL.revokeObjectURL(url);
    return;
  }

  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export expenses',
  });
}

// ---------- PDF report (dark theme) ----------

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function buildReportHTML(transactions: Transaction[], month: Date, budget: number | null) {
  const expenses = transactions.filter((t) => t.kind === 'expense');
  const spent = expenses.reduce((s, t) => s + t.amount, 0);
  const income = transactions.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);

  const byCat = new Map<string, { name: string; icon: string; total: number }>();
  for (const t of expenses) {
    const key = t.category?.name ?? 'Uncategorized';
    const row = byCat.get(key) ?? { name: key, icon: t.category?.icon ?? '❔', total: 0 };
    row.total += t.amount;
    byCat.set(key, row);
  }
  const catRows = [...byCat.values()]
    .sort((a, b) => b.total - a.total)
    .map(
      (c) => `<tr><td>${c.icon} ${escapeHtml(c.name)}</td><td class="num">${formatINR(c.total)}</td>
      <td class="num">${spent ? Math.round((c.total / spent) * 100) : 0}%</td></tr>`
    )
    .join('');

  const txRows = [...transactions]
    .sort((a, b) => a.spent_on.localeCompare(b.spent_on))
    .map(
      (t) => `<tr><td>${t.spent_on}</td><td>${t.kind === 'income' ? '💰 Income' : `${t.category?.icon ?? '📦'} ${escapeHtml(t.category?.name ?? 'Uncategorized')}`}</td>
      <td>${escapeHtml(t.note ?? '')}</td>
      <td class="num ${t.kind === 'income' ? 'in' : ''}">${t.kind === 'income' ? '+' : '-'}${formatINR(t.amount)}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  @page { margin: 0; }
  html, body { background: #0B0F14; }
  body { color: #E6EDF3; font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 32px;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { margin: 0; font-size: 26px; }
  .sub { color: #8B98A9; margin: 4px 0 24px; }
  .cards { display: flex; gap: 12px; margin-bottom: 24px; }
  .card { flex: 1; background: #151B23; border: 1px solid #263040; border-radius: 12px; padding: 14px; }
  .label { color: #8B98A9; font-size: 12px; }
  .value { font-size: 20px; font-weight: 800; margin-top: 4px; }
  h2 { font-size: 16px; margin: 24px 0 8px; }
  table { width: 100%; border-collapse: collapse; background: #151B23; border-radius: 12px; overflow: hidden; }
  th, td { padding: 9px 12px; border-bottom: 1px solid #263040; font-size: 13px; text-align: left; }
  th { color: #8B98A9; font-weight: 600; background: #1C242E; }
  .num { text-align: right; white-space: nowrap; }
  .in { color: #38BDF8; }
  .green { color: #4ADE80; } .red { color: #F87171; } .blue { color: #38BDF8; }
  .foot { color: #8B98A9; font-size: 11px; margin-top: 24px; }
</style></head><body>
  <h1>💰 Budget report</h1>
  <div class="sub">${monthLabel(month)}</div>
  <div class="cards">
    <div class="card"><div class="label">Budget</div><div class="value">${budget ? formatINR(budget) : '—'}</div></div>
    <div class="card"><div class="label">Spent</div><div class="value red">${formatINR(spent)}</div></div>
    <div class="card"><div class="label">Income</div><div class="value blue">${formatINR(income)}</div></div>
    <div class="card"><div class="label">Savings</div><div class="value ${income - spent >= 0 ? 'green' : 'red'}">${formatINR(income - spent)}</div></div>
  </div>
  <h2>Spending by category</h2>
  <table><tr><th>Category</th><th class="num">Amount</th><th class="num">Share</th></tr>${catRows || '<tr><td colspan="3">No expenses</td></tr>'}</table>
  <h2>All entries</h2>
  <table><tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th></tr>${txRows}</table>
  <div class="foot">Made with Budget Buddy</div>
</body></html>`;
}

export async function exportPDF(transactions: Transaction[], month: Date, budget: number | null) {
  const html = buildReportHTML(transactions, month, budget);

  if (Platform.OS === 'web') {
    // Open the report in a new tab and show the print dialog ("Save as PDF")
    const w = browser.open('', '_blank');
    if (!w) throw new Error('Please allow pop-ups to export the PDF.');
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 400);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Export PDF report' });
}

import { Types } from 'mongoose';
import type { Request } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import dayjs from 'dayjs';
import type {
  CategoryBreakdownDTO,
  DailyBreakdownDTO,
  EffectiveRole,
  ExportFormat,
  MemberContributionBreakdownDTO,
  ReportQueryInput,
  ReportSummaryDTO,
} from '@hostelmate/shared';
import { formatDate, formatMoney, fromMinor, humanizeEnum } from '@hostelmate/shared';
import { GroupMembership } from '../models/membership.model';
import { User } from '../models/user.model';
import { Transaction } from '../models/transaction.model';
import { Errors } from '../utils/errors';
import {
  dateKey,
  localEndOfMonth,
  localStartOfMonth,
  localStartOfWeek,
  monthLabel,
  parseRange,
  TIMEZONE,
} from '../utils/dates';
import {
  getCategoryBreakdown,
  getDailyFlows,
  getFlowTotals,
  getMemberContributionTotals,
  getOpeningBalance,
} from './analytics.service';
import { recordAudit } from './audit.service';
import { serializeCategoryBreakdown } from './serializers';

type AnyDoc = Record<string, any>;

interface ResolvedRange {
  from: Date;
  to: Date;
  label: string;
}

export function resolveReportRange(query: ReportQueryInput): ResolvedRange {
  const now = new Date();
  if (query.from || query.to) {
    const { from, to } = parseRange(query.from, query.to, {
      from: localStartOfMonth(now).toDate(),
      to: now,
    });
    return {
      from,
      to,
      label: `${formatDate(from)} – ${formatDate(to)}`,
    };
  }

  if (query.period === 'week') {
    const from = localStartOfWeek(now).toDate();
    return { from, to: now, label: 'This week' };
  }
  if (query.period === 'last_month') {
    const previous = dayjs(now).subtract(1, 'month').toDate();
    return {
      from: localStartOfMonth(previous).toDate(),
      to: localEndOfMonth(previous).toDate(),
      label: monthLabel(previous),
    };
  }
  const from = localStartOfMonth(now).toDate();
  return { from, to: now, label: monthLabel(now) };
}

async function memberContributionRows(groupId: string, from: Date, to: Date) {
  const [rows, memberships] = await Promise.all([
    getMemberContributionTotals(groupId, from, to),
    GroupMembership.find({ groupId: new Types.ObjectId(groupId), status: 'ACTIVE' }).lean(),
  ]);
  const userIds = new Set<string>([
    ...rows.map((row: AnyDoc) => String(row._id)),
    ...memberships.map((membership) => String(membership.userId)),
  ]);
  const users = await User.find({ _id: { $in: Array.from(userIds) } })
    .select('name username avatarUrl')
    .lean();
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  const amountMap = new Map(rows.map((row: AnyDoc) => [String(row._id), row]));

  return Array.from(userIds)
    .map((userId) => {
      const user = userMap.get(userId);
      const row = amountMap.get(userId) as AnyDoc | undefined;
      return {
        memberId: userId,
        name: user?.name ?? 'Member',
        avatarUrl: user?.avatarUrl ?? null,
        amountMinor: row?.amountMinor ?? 0,
        count: row?.count ?? 0,
      } satisfies MemberContributionBreakdownDTO;
    })
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

async function buildDailySeries(
  groupId: string,
  openingBalanceMinor: number,
  from: Date,
  to: Date,
  groupBy?: 'day' | 'week' | 'month',
): Promise<DailyBreakdownDTO[]> {
  const raw = await getDailyFlows(groupId, from, to);
  const rawMap = new Map(raw.map((row: AnyDoc) => [String(row._id), row]));
  const totalDays = dayjs(to).diff(dayjs(from), 'day') + 1;
  const grouping = groupBy ?? (totalDays <= 45 ? 'day' : totalDays <= 210 ? 'week' : 'month');

  const buckets = new Map<
    string,
    { contributionsMinor: number; expensesMinor: number; netMinor: number }
  >();

  let cursor = dayjs(from).tz(TIMEZONE).startOf('day');
  const end = dayjs(to).tz(TIMEZONE).startOf('day');
  while (cursor.valueOf() <= end.valueOf()) {
    const key = cursor.format('YYYY-MM-DD');
    const bucketKey =
      grouping === 'day'
        ? key
        : grouping === 'week'
          ? cursor.startOf('isoWeek').format('YYYY-MM-DD')
          : cursor.startOf('month').format('YYYY-MM-DD');
    const bucket = buckets.get(bucketKey) ?? {
      contributionsMinor: 0,
      expensesMinor: 0,
      netMinor: 0,
    };
    const row = rawMap.get(key) as AnyDoc | undefined;
    bucket.contributionsMinor += row?.contributionsMinor ?? 0;
    bucket.expensesMinor += row?.expensesMinor ?? 0;
    bucket.netMinor += row?.netMinor ?? 0;
    buckets.set(bucketKey, bucket);
    cursor = cursor.add(1, 'day');
  }

  let running = openingBalanceMinor;
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => {
      running += bucket.netMinor;
      return {
        date,
        contributionsMinor: bucket.contributionsMinor,
        expensesMinor: bucket.expensesMinor,
        balanceMinor: running,
      };
    });
}

function canExportReports(group: AnyDoc, role: EffectiveRole): boolean {
  if (role === 'OWNER') return true;
  if (role === 'ADMIN') return group.settings?.adminReportExport !== false;
  return group.settings?.memberReportExport !== false;
}

export async function buildReport(params: {
  group: AnyDoc;
  role: EffectiveRole;
  query: ReportQueryInput;
}): Promise<ReportSummaryDTO> {
  const { group, query } = params;
  const groupId = String(group._id);
  const range = resolveReportRange(query);

  const [flow, opening, categoryRows, members, daily, previousFlow] = await Promise.all([
    getFlowTotals(groupId, range.from, range.to),
    getOpeningBalance(groupId, range.from),
    getCategoryBreakdown(groupId, range.from, range.to),
    memberContributionRows(groupId, range.from, range.to),
    buildDailySeries(
      groupId,
      await getOpeningBalance(groupId, range.from),
      range.from,
      range.to,
      query.groupBy,
    ),
    previousPeriodTotals(groupId, params.query, range),
  ]);

  const totalExpense = flow.expensesMinor;
  const categoryBreakdown: CategoryBreakdownDTO[] = (categoryRows as AnyDoc[]).map((row) => {
    const percent = totalExpense
      ? Math.round((row.amountMinor / totalExpense) * 1000) / 10
      : 0;
    return serializeCategoryBreakdown({
      categoryId: row._id,
      name: row.name ?? 'Expense',
      color: row.color,
      icon: row.icon,
      amountMinor: row.amountMinor,
      count: Math.max(0, row.count ?? 0),
      percent,
    });
  });

  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString(), label: range.label },
    currency: group.currency,
    openingBalanceMinor: opening,
    totalContributionsMinor: flow.contributionsMinor,
    totalExpensesMinor: flow.expensesMinor,
    netAdjustmentsMinor: flow.adjustmentsMinor,
    closingBalanceMinor: opening + flow.netMinor,
    transactionCount: flow.transactionCount,
    contributionsByMember: members,
    expensesByCategory: categoryBreakdown,
    daily,
    highestSpendingCategory: categoryBreakdown[0] ?? null,
    previousPeriod: previousFlow,
    canExport: canExportReports(group, params.role),
    exportFormats: canExportReports(group, params.role) ? ['csv', 'xlsx', 'pdf'] : [],
  };
}

async function previousPeriodTotals(
  groupId: string,
  query: ReportQueryInput,
  range: ResolvedRange,
): Promise<{ totalContributionsMinor: number; totalExpensesMinor: number }> {
  let from: Date;
  let to: Date;

  if (query.period === 'month' || (!query.from && !query.to && query.period !== 'week')) {
    const previous = dayjs(range.from).subtract(1, 'month').toDate();
    from = localStartOfMonth(previous).toDate();
    to = localEndOfMonth(previous).toDate();
  } else if (query.period === 'last_month') {
    const previous = dayjs(range.from).subtract(1, 'month').toDate();
    from = localStartOfMonth(previous).toDate();
    to = localEndOfMonth(previous).toDate();
  } else if (query.period === 'week') {
    from = dayjs(range.from).subtract(7, 'day').toDate();
    to = dayjs(range.from).subtract(1, 'millisecond').toDate();
  } else {
    const duration = range.to.getTime() - range.from.getTime();
    to = new Date(range.from.getTime() - 1);
    from = new Date(to.getTime() - duration);
  }

  const flow = await getFlowTotals(groupId, from, to);
  return {
    totalContributionsMinor: flow.contributionsMinor,
    totalExpensesMinor: flow.expensesMinor,
  };
}

async function loadTransactionsForExport(groupId: string, from: Date, to: Date) {
  return Transaction.find({
    groupId: new Types.ObjectId(groupId),
    occurredAt: { $gte: from, $lte: to },
  })
    .sort({ occurredAt: -1, sequence: -1 })
    .limit(5000)
    .populate('memberId', 'name')
    .populate('recordedById', 'name')
    .lean();
}

function csvEscape(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function csvLine(values: unknown[]): string {
  return values.map(csvEscape).join(',');
}

function buildCsv(group: AnyDoc, report: ReportSummaryDTO, transactions: AnyDoc[]): Buffer {
  const lines: string[] = [];
  lines.push(csvLine(['HostelMate report', group.name]));
  lines.push(csvLine(['Period', report.range.label]));
  lines.push(csvLine(['Generated', new Date().toISOString()]));
  lines.push(csvLine(['Currency', report.currency]));
  lines.push('');
  lines.push(csvLine(['Summary']));
  lines.push(csvLine(['Opening balance', fromMinor(report.openingBalanceMinor, report.currency)]));
  lines.push(csvLine(['Contributions', fromMinor(report.totalContributionsMinor, report.currency)]));
  lines.push(csvLine(['Expenses', fromMinor(report.totalExpensesMinor, report.currency)]));
  lines.push(csvLine(['Adjustments', fromMinor(report.netAdjustmentsMinor, report.currency)]));
  lines.push(csvLine(['Closing balance', fromMinor(report.closingBalanceMinor, report.currency)]));
  lines.push('');
  lines.push(csvLine(['Expenses by category']));
  lines.push(csvLine(['Category', 'Amount', 'Count', 'Share %']));
  for (const category of report.expensesByCategory) {
    lines.push(
      csvLine([
        category.name,
        fromMinor(category.amountMinor, report.currency),
        category.count,
        category.percent,
      ]),
    );
  }
  lines.push('');
  lines.push(csvLine(['Contributions by member']));
  lines.push(csvLine(['Member', 'Amount', 'Count']));
  for (const member of report.contributionsByMember) {
    lines.push(
      csvLine([member.name, fromMinor(member.amountMinor, report.currency), member.count]),
    );
  }
  lines.push('');
  lines.push(csvLine(['Daily breakdown']));
  lines.push(csvLine(['Date', 'Contributions', 'Expenses', 'Balance']));
  for (const day of report.daily) {
    lines.push(
      csvLine([
        day.date,
        fromMinor(day.contributionsMinor, report.currency),
        fromMinor(day.expensesMinor, report.currency),
        fromMinor(day.balanceMinor, report.currency),
      ]),
    );
  }
  lines.push('');
  lines.push(csvLine(['Transaction ledger']));
  lines.push(
    csvLine([
      'Reference',
      'Date',
      'Type',
      'Direction',
      'Amount',
      'Member',
      'Category',
      'Description',
      'Status',
      'Recorded by',
    ]),
  );
  for (const transaction of transactions) {
    lines.push(
      csvLine([
        transaction.reference,
        dayjs(transaction.occurredAt).tz(TIMEZONE).format('YYYY-MM-DD HH:mm'),
        transaction.type,
        transaction.direction,
        fromMinor(transaction.amountMinor, report.currency),
        (transaction.memberId as AnyDoc | null)?.name ?? '',
        transaction.categoryName ?? '',
        transaction.description,
        transaction.status,
        (transaction.recordedById as AnyDoc | null)?.name ?? '',
      ]),
    );
  }
  return Buffer.from(`\ufeff${lines.join('\r\n')}`, 'utf8');
}

async function buildXlsx(
  group: AnyDoc,
  report: ReportSummaryDTO,
  transactions: AnyDoc[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HostelMate';
  workbook.created = new Date();
  const summary = workbook.addWorksheet('Summary', {
    properties: { defaultRowHeight: 20 },
  });
  summary.columns = [{ width: 28 }, { width: 22 }, { width: 16 }, { width: 16 }];

  summary.mergeCells('A1:D2');
  const titleCell = summary.getCell('A1');
  titleCell.value = `HostelMate - ${group.name}`;
  titleCell.font = { size: 20, bold: true, color: { argb: 'FF171A2B' } };
  titleCell.alignment = { vertical: 'middle' };
  summary.getCell('A3').value = `Report period: ${report.range.label}`;
  summary.getCell('A3').font = { color: { argb: 'FF83879B' } };
  summary.getCell('D3').value = `Currency: ${report.currency}`;
  summary.getCell('D3').alignment = { horizontal: 'right' };

  const summaryRows: Array<[string, number]> = [
    ['Opening balance', report.openingBalanceMinor],
    ['Total contributions', report.totalContributionsMinor],
    ['Total expenses', report.totalExpensesMinor],
    ['Net adjustments', report.netAdjustmentsMinor],
    ['Closing balance', report.closingBalanceMinor],
  ];
  let rowIndex = 5;
  for (const [label, amount] of summaryRows) {
    summary.getCell(`A${rowIndex}`).value = label;
    summary.getCell(`A${rowIndex}`).font = { bold: label === 'Closing balance' };
    const amountCell = summary.getCell(`B${rowIndex}`);
    amountCell.value = fromMinor(amount, report.currency);
    amountCell.numFmt = '#,##0.00';
    amountCell.alignment = { horizontal: 'right' };
    if (label === 'Closing balance') amountCell.font = { bold: true, color: { argb: 'FF16B364' } };
    rowIndex += 1;
  }

  rowIndex += 1;
  summary.getCell(`A${rowIndex}`).value = 'Expenses by category';
  summary.getCell(`A${rowIndex}`).font = { bold: true, size: 13 };
  rowIndex += 1;
  for (const heading of ['Category', 'Amount', 'Share %', 'Count']) {
    const cell = summary.getCell(`${String.fromCharCode(65 + ['Category', 'Amount', 'Share %', 'Count'].indexOf(heading))}${rowIndex}`);
    cell.value = heading;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6C4EF6' } };
  }
  rowIndex += 1;
  for (const category of report.expensesByCategory) {
    summary.getCell(`A${rowIndex}`).value = category.name;
    summary.getCell(`B${rowIndex}`).value = fromMinor(category.amountMinor, report.currency);
    summary.getCell(`B${rowIndex}`).numFmt = '#,##0.00';
    summary.getCell(`C${rowIndex}`).value = category.percent;
    summary.getCell(`D${rowIndex}`).value = category.count;
    rowIndex += 1;
  }

  rowIndex += 1;
  summary.getCell(`A${rowIndex}`).value = 'Contributions by member';
  summary.getCell(`A${rowIndex}`).font = { bold: true, size: 13 };
  rowIndex += 1;
  summary.getCell(`A${rowIndex}`).value = 'Member';
  summary.getCell(`B${rowIndex}`).value = 'Amount';
  summary.getCell(`C${rowIndex}`).value = 'Count';
  for (const col of ['A', 'B', 'C']) {
    const cell = summary.getCell(`${col}${rowIndex}`);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6C4EF6' } };
  }
  rowIndex += 1;
  for (const member of report.contributionsByMember) {
    summary.getCell(`A${rowIndex}`).value = member.name;
    summary.getCell(`B${rowIndex}`).value = fromMinor(member.amountMinor, report.currency);
    summary.getCell(`B${rowIndex}`).numFmt = '#,##0.00';
    summary.getCell(`C${rowIndex}`).value = member.count;
    rowIndex += 1;
  }

  const ledger = workbook.addWorksheet('Transactions');
  ledger.columns = [
    { header: 'Reference', key: 'reference', width: 20 },
    { header: 'Date', key: 'date', width: 20 },
    { header: 'Type', key: 'type', width: 16 },
    { header: 'Direction', key: 'direction', width: 12 },
    { header: 'Amount', key: 'amount', width: 16 },
    { header: 'Member', key: 'member', width: 22 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Description', key: 'description', width: 42 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Recorded by', key: 'recordedBy', width: 22 },
  ];
  ledger.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ledger.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6C4EF6' } };
  for (const transaction of transactions) {
    ledger.addRow({
      reference: transaction.reference,
      date: dayjs(transaction.occurredAt).tz(TIMEZONE).format('YYYY-MM-DD HH:mm'),
      type: humanizeEnum(transaction.type),
      direction: transaction.direction,
      amount: fromMinor(transaction.amountMinor, report.currency),
      member: (transaction.memberId as AnyDoc | null)?.name ?? '',
      category: transaction.categoryName ?? '',
      description: transaction.description,
      status: humanizeEnum(transaction.status),
      recordedBy: (transaction.recordedById as AnyDoc | null)?.name ?? '',
    });
  }
  ledger.getColumn('amount').numFmt = '#,##0.00';
  ledger.views = [{ state: 'frozen', ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function buildPdf(group: AnyDoc, report: ReportSummaryDTO, transactions: AnyDoc[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 84;
    doc.rect(0, 0, doc.page.width, 120).fill('#6C4EF6');
    doc.fillColor('#FFFFFF').fontSize(26).font('Helvetica-Bold').text('HostelMate', 42, 40);
    doc.fontSize(14).font('Helvetica').text(group.name, 42, 74);
    doc.fontSize(10).text(`Report period: ${report.range.label}`, 42, 94);
    doc.fillColor('#3B3F55');

    let y = 146;
    doc.fontSize(16).font('Helvetica-Bold').fillColor('#171A2B').text('Financial summary', 42, y);
    y += 28;

    const boxes: Array<[string, number, string]> = [
      ['Opening', report.openingBalanceMinor, '#83879B'],
      ['Contributions', report.totalContributionsMinor, '#16B364'],
      ['Expenses', report.totalExpensesMinor, '#EF4444'],
      ['Closing', report.closingBalanceMinor, '#6C4EF6'],
    ];
    const boxWidth = (pageWidth - 24) / 4;
    boxes.forEach(([label, amount, color], index) => {
      const x = 42 + index * (boxWidth + 8);
      doc.roundedRect(x, y, boxWidth, 66, 8).fill('#F7F5FB');
      doc.fillColor('#83879B').fontSize(8).font('Helvetica').text(label.toUpperCase(), x + 10, y + 10);
      doc.fillColor(color).fontSize(12).font('Helvetica-Bold').text(
        formatMoney(amount, report.currency),
        x + 10,
        y + 28,
        { width: boxWidth - 20 },
      );
    });
    y += 90;

    doc.fillColor('#171A2B').fontSize(13).font('Helvetica-Bold').text('Expenses by category', 42, y);
    y += 22;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#83879B');
    doc.text('Category', 42, y);
    doc.text('Share', 300, y, { width: 60, align: 'right' });
    doc.text('Amount', 380, y, { width: 120, align: 'right' });
    y += 16;

    const categorySlice = report.expensesByCategory.slice(0, 8);
    for (const category of categorySlice) {
      if (y > 690) break;
      doc.fillColor('#3B3F55').font('Helvetica').fontSize(10).text(category.name, 42, y, { width: 230 });
      doc.fillColor('#83879B').text(`${category.percent}%`, 300, y, { width: 60, align: 'right' });
      doc.fillColor('#171A2B').font('Helvetica-Bold').text(
        formatMoney(category.amountMinor, report.currency),
        380,
        y,
        { width: 120, align: 'right' },
      );
      y += 20;
    }
    if (!categorySlice.length) {
      doc.fillColor('#83879B').font('Helvetica').text('No expenses in this period.', 42, y);
      y += 20;
    }

    y += 14;
    doc.fillColor('#171A2B').fontSize(13).font('Helvetica-Bold').text('Contributions by member', 42, y);
    y += 22;
    for (const member of report.contributionsByMember.slice(0, 8)) {
      if (y > 740) break;
      doc.fillColor('#3B3F55').font('Helvetica').fontSize(10).text(member.name, 42, y, { width: 280 });
      doc.fillColor('#16B364').font('Helvetica-Bold').text(
        formatMoney(member.amountMinor, report.currency),
        380,
        y,
        { width: 120, align: 'right' },
      );
      y += 20;
    }

    doc.addPage();
    doc.fillColor('#171A2B').fontSize(16).font('Helvetica-Bold').text('Transaction ledger', 42, 48);
    doc.fontSize(9).font('Helvetica').fillColor('#83879B').text(
      `Showing up to 300 entries in ${report.range.label}`,
      42,
      72,
    );

    y = 96;
    for (const transaction of transactions.slice(0, 300)) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      doc.fillColor('#83879B').fontSize(8).font('Helvetica').text(
        dayjs(transaction.occurredAt).tz(TIMEZONE).format('DD MMM YYYY'),
        42,
        y,
        { width: 80 },
      );
      doc.fillColor('#171A2B').fontSize(9).font('Helvetica-Bold').text(transaction.reference, 120, y, {
        width: 90,
      });
      doc.fillColor('#3B3F55').fontSize(9).font('Helvetica').text(
        transaction.description,
        210,
        y,
        { width: 220 },
      );
      const positive = transaction.direction === 'IN';
      doc
        .fillColor(positive ? '#16B364' : '#EF4444')
        .font('Helvetica-Bold')
        .text(
          `${positive ? '+' : '-'}${formatMoney(transaction.amountMinor, report.currency)}`,
          430,
          y,
          { width: 120, align: 'right' },
        );
      y += 19;
    }

    doc.fillColor('#83879B').fontSize(8).font('Helvetica').text(
      'Generated by HostelMate · This is an internal accounting report, not a bank statement.',
      42,
      doc.page.height - 40,
      { align: 'center', width: pageWidth },
    );
    doc.end();
  });
}

export async function exportReport(params: {
  group: AnyDoc;
  role: EffectiveRole;
  actorId: string;
  query: ReportQueryInput & { format: ExportFormat };
  req: Request;
}): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  if (!canExportReports(params.group, params.role)) {
    throw Errors.forbidden('Report exports are disabled for your role in this hostel.');
  }
  const report = await buildReport({
    group: params.group,
    role: params.role,
    query: params.query,
  });
  const transactions = await loadTransactionsForExport(
    String(params.group._id),
    new Date(report.range.from),
    new Date(report.range.to),
  );

  let buffer: Buffer;
  let contentType: string;
  if (params.query.format === 'xlsx') {
    buffer = await buildXlsx(params.group, report, transactions);
    contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  } else if (params.query.format === 'pdf') {
    buffer = await buildPdf(params.group, report, transactions);
    contentType = 'application/pdf';
  } else {
    buffer = buildCsv(params.group, report, transactions);
    contentType = 'text/csv; charset=utf-8';
  }

  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'REPORT_EXPORTED',
    entityType: 'Report',
    metadata: {
      format: params.query.format,
      from: report.range.from,
      to: report.range.to,
      rangeLabel: report.range.label,
    },
    req: params.req,
  });

  const safeName = String(params.group.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return {
    buffer,
    filename: `${safeName || 'hostelmate'}-report-${dateKey(new Date())}.${params.query.format}`,
    contentType,
  };
}

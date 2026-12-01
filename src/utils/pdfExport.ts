import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ExpenseItem, User } from '../types';
import { formatRupiah, formatDateIndonesian, getTodayDateString } from './formatters';

export function exportExpensesToPdf(
  items: ExpenseItem[],
  user?: User | null,
  options?: { title?: string; period?: string }
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const totalNominal = items.reduce((sum, item) => sum + item.jumlah, 0);
  const todayStr = formatDateIndonesian(getTodayDateString());

  // Brand Header
  doc.setFillColor(15, 23, 42); // Deep slate/navy
  doc.rect(0, 0, pageWidth, 38, 'F');

  // Emerald accent strip
  doc.setFillColor(16, 185, 129); // Emerald 500
  doc.rect(0, 38, pageWidth, 2.5, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('LAPORAN PENGELUARAN KEUANGAN', 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text('CatatPengeluaran - Sistem Pencatat Keuangan Otomatis', 14, 23);
  doc.text(`Waktu Cetak: ${todayStr} • Oleh: ${user ? `${user.name} (${user.role.toUpperCase()})` : 'Pengguna'}`, 14, 29);

  // Summary Metrics Cards
  const startY = 48;
  const cardWidth = (pageWidth - 28 - 8) / 3;

  // Card 1: Total Pengeluaran
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, startY, cardWidth, 22, 2, 2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL PENGELUARAN', 18, startY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(totalNominal), 18, startY + 15);

  // Card 2: Jumlah Transaksi
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14 + cardWidth + 4, startY, cardWidth, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL TRANSAKSI', 18 + cardWidth + 4, startY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`${items.length} Item`, 18 + cardWidth + 4, startY + 15);

  // Card 3: Rata-Rata Transaksi
  const avg = items.length > 0 ? Math.round(totalNominal / items.length) : 0;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14 + (cardWidth + 4) * 2, startY, cardWidth, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('RATA-RATA TRANSAKSI', 18 + (cardWidth + 4) * 2, startY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(avg), 18 + (cardWidth + 4) * 2, startY + 15);

  // Category Breakdown Summary Mini-Table
  const categoryMap: Record<string, { total: number; count: number }> = {};
  for (const item of items) {
    if (!categoryMap[item.kategori]) {
      categoryMap[item.kategori] = { total: 0, count: 0 };
    }
    categoryMap[item.kategori].total += item.jumlah;
    categoryMap[item.kategori].count += 1;
  }

  const categoryRows = Object.entries(categoryMap)
    .sort((a, b) => b[1].total - a[1].total)
    .map(([cat, data], idx) => [
      `${idx + 1}`,
      cat,
      `${data.count} transaksi`,
      totalNominal > 0 ? `${((data.total / totalNominal) * 100).toFixed(1)}%` : '0%',
      formatRupiah(data.total),
    ]);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('Ringkasan Menurut Kategori', 14, startY + 30);

  autoTable(doc, {
    startY: startY + 33,
    head: [['No', 'Kategori', 'Volume', 'Persentase', 'Total Subkategori']],
    body: categoryRows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 55 },
      2: { cellWidth: 35, halign: 'center' },
      3: { cellWidth: 30, halign: 'center' },
      4: { cellWidth: 50, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const afterCategoryTableY = (doc as any).lastAutoTable.finalY + 10;

  // Detailed Expense List Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text('Daftar Rincian Pengeluaran Terstruktur', 14, afterCategoryTableY);

  const tableRows = items.map((item, index) => [
    `${index + 1}`,
    formatDateIndonesian(item.tanggal),
    item.kategori,
    item.keterangan + (item.rawInputSnippet ? ` (input: "${item.rawInputSnippet}")` : ''),
    formatRupiah(item.jumlah),
  ]);

  autoTable(doc, {
    startY: afterCategoryTableY + 4,
    head: [['No', 'Tanggal', 'Kategori', 'Keterangan Transaksi', 'Jumlah (IDR)']],
    body: tableRows,
    theme: 'striped',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
    },
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 32 },
      2: { cellWidth: 40 },
      3: { cellWidth: 60 },
      4: { cellWidth: 38, halign: 'right', fontStyle: 'bold' },
    },
    foot: [
      [
        '',
        '',
        '',
        'TOTAL AKUMULASI PENGELUARAN:',
        formatRupiah(totalNominal),
      ],
    ],
    footStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'right',
    },
    margin: { left: 14, right: 14 },
  });

  // Footer / Page Numbers
  const totalPages = (doc.internal as any).getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Dokumen dibuat secara otomatis oleh CatatPengeluaran • Halaman ${i} dari ${totalPages}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
    doc.text(
      'Rahasia & Khusus Penggunaan Internal',
      pageWidth - 14,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'right' }
    );
  }

  // Save the PDF
  const filename = `laporan-pengeluaran-${getTodayDateString()}.pdf`;
  doc.save(filename);
}

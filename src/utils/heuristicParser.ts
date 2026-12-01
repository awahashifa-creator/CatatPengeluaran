export interface ExtractedExpenseDraft {
  tanggal: string;
  kategori: string;
  keterangan: string;
  jumlah: number;
}

export function parseExpensesHeuristically(
  text: string,
  referenceDate: string,
  customCategories: string[] = []
): ExtractedExpenseDraft[] {
  const items: ExtractedExpenseDraft[] = [];

  const cleaned = text.replace(/(\r\n|\n|\r)/g, ', ');
  const clauses = cleaned.split(/,|\bdan\b|\bsama\b|\bterus\b|\blalu\b|;/gi);

  for (let clause of clauses) {
    clause = clause.trim();
    if (!clause) continue;

    let amount = 0;
    let matchedRaw = '';

    const slangMap: Record<string, number> = {
      goceng: 5000,
      ceban: 10000,
      noceng: 2000,
      gocap: 50000,
      cepek: 100000,
      seceng: 1000,
    };

    let foundSlang = false;
    for (const [slang, val] of Object.entries(slangMap)) {
      const slangRegex = new RegExp(`\\b${slang}\\b`, 'i');
      if (slangRegex.test(clause)) {
        amount = val;
        matchedRaw = slang;
        clause = clause.replace(slangRegex, '');
        foundSlang = true;
        break;
      }
    }

    if (!foundSlang) {
      const numMatch = clause.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|k|ribu|jt|juta)?\b/i);
      if (numMatch) {
        matchedRaw = numMatch[0];
        let baseNumStr = numMatch[1].replace(',', '.');
        let multiplier = 1;
        const unit = (numMatch[2] || '').toLowerCase();

        if (unit === 'rb' || unit === 'k' || unit === 'ribu') {
          multiplier = 1000;
        } else if (unit === 'jt' || unit === 'juta') {
          multiplier = 1000000;
        } else if (numMatch[1].includes('.') && numMatch[1].split('.')[1].length === 3) {
          baseNumStr = numMatch[1].replace(/\./g, '');
          multiplier = 1;
        }

        const parsed = parseFloat(baseNumStr) * multiplier;
        if (!isNaN(parsed) && parsed > 0) {
          amount = Math.round(parsed);
          clause = clause.replace(matchedRaw, '');
        }
      }
    }

    if (amount > 0) {
      let desc = clause
        .replace(/\b(tadi|beli|habis|bayar|buat|ongkos|biaya|ngopi|makan|pesan)\b/gi, '')
        .replace(/^[^\w\s]+|[^\w\s]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!desc) {
        desc = 'Pengeluaran';
      } else {
        desc = desc.charAt(0).toUpperCase() + desc.slice(1);
      }

      const lowerClause = (clause + ' ' + desc).toLowerCase();
      let category = 'Lainnya';

      for (const customCat of customCategories) {
        const catLower = customCat.toLowerCase();
        if (lowerClause.includes(catLower)) {
          category = customCat;
          break;
        }
      }

      if (category === 'Lainnya') {
        if (
          /kopi|makan|nasi|siang|malam|pagi|ayam|sarapan|es|minum|snack|camilan|bakso|mie|martabak|gofood|grabfood|shopeefood/i.test(
            lowerClause
          )
        ) {
          category = 'Makanan & Minuman';
        } else if (
          /bensin|pertalite|pertamax|parkir|ojol|gojek|grab|maxim|taksi|tol|kereta|krl|mrt|bus|angkot/i.test(
            lowerClause
          )
        ) {
          category = 'Transportasi';
        } else if (
          /pulsa|kuota|data|listrik|token|pdam|air|wifi|indihome|iuran|kos|kost|kontrakan/i.test(
            lowerClause
          )
        ) {
          category = 'Tagihan & Utilitas';
        } else if (
          /belanja|baju|celana|sepatu|tas|skincare|supermarket|pasar|indomaret|alfamart/i.test(
            lowerClause
          )
        ) {
          category = 'Belanja';
        } else if (/nonton|bioskop|game|steam|netflix|spotify|hiburan|jalan/i.test(lowerClause)) {
          category = 'Hiburan';
        } else if (/obat|dokter|apotek|vitamin|klinik|periksa|sakit/i.test(lowerClause)) {
          category = 'Kesehatan';
        } else if (/buku|kursus|les|spp|sekolah|kuliah/i.test(lowerClause)) {
          category = 'Pendidikan';
        }
      }

      items.push({
        tanggal: referenceDate,
        kategori: category,
        keterangan: desc,
        jumlah: amount,
      });
    }
  }

  return items;
}

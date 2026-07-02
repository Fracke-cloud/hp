// Frågebank för frågor från gamla högskoleprov.
// Du fyller själv banken genom att importera JSON — se README för hur du
// konverterar gamla prov (gratis på studera.nu) till detta format med Claude Code.
//
// FORMAT (en array av frågeobjekt):
// {
//   "section": "ORD",              // ORD | LÄS | MEK | ELF | XYZ | KVA | NOG | DTK
//   "source": "HP HT2023 pass 3",  // vilket prov frågan kommer från
//   "passage": null,                // text för LÄS/ELF, annars null
//   "chart": null,                  // diagramspec för DTK (samma format som AI-genererade), annars null
//   "question": "GEMEN",
//   "options": ["elak", "vanlig", "hemlig", "glad", "sällsynt"],
//   "correctIndex": 1,
//   "explanation": "gemen = vanlig, ordinär (jfr 'gemene man')"
// }

const KEY = "hp-questionbank-v1";
const PROGRESS_KEY = "hp-progress-v1";

export function loadBank() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function saveBank(bank) {
  localStorage.setItem(KEY, JSON.stringify(bank));
}

export function importQuestions(jsonText) {
  const parsed = JSON.parse(jsonText); // kastar vid ogiltig JSON
  const arr = Array.isArray(parsed) ? parsed : [parsed];
  const valid = arr.filter(
    (q) =>
      q &&
      typeof q.section === "string" &&
      typeof q.question === "string" &&
      Array.isArray(q.options) &&
      Number.isInteger(q.correctIndex) &&
      q.correctIndex >= 0 &&
      q.correctIndex < q.options.length
  );
  if (valid.length === 0) throw new Error("Inga giltiga frågor hittades i filen.");
  const bank = loadBank();
  // Enkel dedupe på section+question
  const seen = new Set(bank.map((q) => q.section + "||" + q.question));
  const fresh = valid.filter((q) => !seen.has(q.section + "||" + q.question));
  const merged = [...bank, ...fresh];
  saveBank(merged);
  return { imported: fresh.length, skipped: valid.length - fresh.length, total: merged.length };
}

export function pickFromBank(section, answeredIds) {
  const bank = loadBank();
  const pool = bank
    .map((q, i) => ({ ...q, bankId: i }))
    .filter((q) => q.section === section && !answeredIds.has(q.bankId));
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function bankCounts() {
  const bank = loadBank();
  const counts = {};
  bank.forEach((q) => {
    counts[q.section] = (counts[q.section] || 0) + 1;
  });
  return counts;
}

// ── Persistent statistik & repetitionskö ─────────────────────────
export function loadProgress() {
  try {
    return (
      JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {
        stats: {},
        missedWords: [],
        answeredBankIds: [],
      }
    );
  } catch {
    return { stats: {}, missedWords: [], answeredBankIds: [] };
  }
}

export function saveProgress(p) {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
}

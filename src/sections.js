// Alla 8 delprov på högskoleprovet, med promptspecar för AI-generering.
// Verbal: ORD, LÄS, MEK, ELF · Kvantitativ: XYZ, KVA, NOG, DTK

export const SECTIONS = {
  // ── VERBAL DEL ────────────────────────────────────────────────
  ORD: {
    part: "verbal",
    full: "Ordförståelse",
    desc: "Hitta ordet med samma betydelse",
    opts: 5,
    spec: `Ett svenskt huvudord eller uttryck på riktig HP-nivå (t.ex. "obsolet", "beskärma sig", "prekär", "gemen", "florera"). 5 svarsalternativ där exakt ett är korrekt synonym/betydelse. Distraktorerna ska vara lockande: liknande klang, närliggande men fel betydelse, vanliga felassociationer.`,
  },
  LÄS: {
    part: "verbal",
    full: "Läsförståelse",
    desc: "Svensk text + slutledningsfråga",
    opts: 4,
    spec: `En svensk sakprosatext på 80-120 ord (samhälle, vetenskap, kultur, historia) i fältet "passage", följd av EN fråga som kräver slutledning eller förståelse av huvudbudskap — inte bara ordletning. 4 alternativ där distraktorerna är delvis sanna men inte bäst besvarar frågan.`,
  },
  MEK: {
    part: "verbal",
    full: "Meningskomplettering",
    desc: "Fyll i luckorna",
    opts: 4,
    spec: `En eller två svenska meningar med 1-3 luckor markerade som ____. 4 alternativ (vid flera luckor: ordkombinationer separerade med " ... "). Exakt ett ger korrekt, idiomatisk svenska. Avancerade ord i sakprosa-kontext, riktig HP-nivå.`,
  },
  ELF: {
    part: "verbal",
    full: "Engelsk läsförståelse",
    desc: "English reading comprehension",
    opts: 4,
    spec: `An English non-fiction passage of 80-120 words (society, science, culture) in the "passage" field, followed by ONE question in English testing inference or main idea. 4 answer options in English where distractors are plausible but not the best answer. Real högskoleprovet ELF difficulty (upper-intermediate to advanced English). Question, options and explanation in English, but keep "explanation" pedagogical.`,
  },

  // ── KVANTITATIV DEL ───────────────────────────────────────────
  XYZ: {
    part: "kvant",
    full: "Matematisk problemlösning",
    desc: "Ekvationer, geometri, aritmetik",
    opts: 4,
    spec: `Ett matematiskt problem på riktig HP XYZ-nivå: ekvationer, funktioner, geometri, aritmetik, procent eller potenser. Skriv matematik i ren text (x^2 för potens, sqrt() för rot, / för division). 4 svarsalternativ där distraktorerna motsvarar vanliga räknefel. Problemet ska gå att lösa utan miniräknare på under 1 minut för en skicklig provskrivare.`,
  },
  KVA: {
    part: "kvant",
    full: "Kvantitativa jämförelser",
    desc: "Jämför kvantitet I och II",
    opts: 4,
    spec: `En KVA-uppgift: beskriv eventuell given information, sedan två kvantiteter: "Kvantitet I: ..." och "Kvantitet II: ..." i frågefältet (separera med radbrytning \\n). Svarsalternativen ska ALLTID vara exakt dessa fyra: ["I är större än II", "II är större än I", "I är lika med II", "informationen är otillräcklig"]. Riktig HP-nivå, matematik i ren text.`,
  },
  NOG: {
    part: "kvant",
    full: "Kvantitativa resonemang",
    desc: "Räcker informationen?",
    opts: 5,
    spec: `En NOG-uppgift: en fråga följd av två påståenden "(1) ..." och "(2) ..." i frågefältet (separera med radbrytningar \\n). Svarsalternativen ska ALLTID vara exakt dessa fem: ["(1) ensamt räcker, men inte (2) ensamt", "(2) ensamt räcker, men inte (1) ensamt", "(1) och (2) tillsammans räcker, men inget ensamt", "(1) och (2) räcker var för sig", "informationen är otillräcklig även tillsammans"]. Riktig HP-nivå.`,
  },
  DTK: {
    part: "kvant",
    full: "Diagram, tabeller & kartor",
    desc: "Läs av och tolka data",
    opts: 4,
    spec: `En DTK-uppgift med ett diagram. Fyll i fältet "chart" med: {"type": "bar" eller "line", "title": "diagramtitel", "unit": "enhet", "series": [{"name": "serienamn", "values": [tal]}], "labels": ["x-etikett per värde"]}. Max 2 serier, 4-7 datapunkter, realistiska svenska data (t.ex. kommunstatistik, export, energi). Frågan ska kräva beräkning eller jämförelse utifrån diagrammet (procentuell förändring, differens, kvot). 4 alternativ där distraktorer motsvarar vanliga avläsnings- eller räknefel.`,
  },
};

export const PART_LABEL = { verbal: "Verbal del", kvant: "Kvantitativ del" };

// Bygger prompten som skickas till serverfunktionen
export function buildPrompt(sectionKey, { difficulty, avoid, repeatWord }) {
  const s = SECTIONS[sectionKey];
  const isFixedOpts = sectionKey === "KVA" || sectionKey === "NOG";
  return `Du skapar en övningsuppgift för svenska högskoleprovet, delprov ${sectionKey} (${s.full}).

FORMAT: ${s.spec}
${repeatWord ? `ANVÄND HUVUDORDET: "${repeatWord}" (repetition av tidigare missat ord).` : ""}
Svårighetsgrad: ${difficulty}.
Undvik dessa nyligen använda huvudord/ämnen: ${avoid || "inga"}.

Svara ENDAST med ett JSON-objekt, ingen annan text, inga markdown-staket:
{
  "passage": ${sectionKey === "LÄS" || sectionKey === "ELF" ? '"texten här"' : "null"},
  "chart": ${sectionKey === "DTK" ? "{...enligt spec ovan}" : "null"},
  "question": "frågan",
  "options": [${Array.from({ length: s.opts }, (_, i) => `"alt ${i + 1}"`).join(", ")}],
  "correctIndex": 0,
  "explanation": "pedagogisk förklaring av rätt svar och varför distraktorerna är fel${s.part === "kvant" ? ", inklusive uträkningen steg för steg" : ""}",
  "keyword": "huvudord eller nyckelbegrepp"
}
${isFixedOpts ? "options MÅSTE vara exakt de fasta alternativen enligt spec." : `correctIndex ska vara slumpmässigt placerad (0-${s.opts - 1}).`}`;
}

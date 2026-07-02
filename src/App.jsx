import { useState, useEffect, useCallback, useRef } from "react";
import { SECTIONS, PART_LABEL, buildPrompt } from "./sections.js";
import {
  importQuestions, pickFromBank, bankCounts,
  loadProgress, saveProgress,
} from "./questionBank.js";

const LETTERS = ["A", "B", "C", "D", "E"];

// Grov mappning träffsäkerhet → normerat betyg per provdel
function estimateScore(correct, total) {
  if (total < 5) return null;
  const acc = correct / total;
  const pts = [[0.2, 0.3],[0.35, 0.6],[0.5, 0.9],[0.65, 1.3],[0.8, 1.7],[0.9, 1.9],[1.0, 2.0]];
  for (let i = 1; i < pts.length; i++) {
    if (acc <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + ((acc - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 2.0;
}

// ── Enkel SVG-diagramrenderare för DTK ──────────────────────────
function Chart({ chart }) {
  if (!chart || !chart.series?.length) return null;
  const W = 560, H = 300, PAD = { l: 52, r: 16, t: 36, b: 44 };
  const labels = chart.labels || chart.series[0].values.map((_, i) => String(i + 1));
  const allVals = chart.series.flatMap((s) => s.values);
  const maxV = Math.max(...allVals, 0) * 1.15 || 1;
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const colors = ["#27538f", "#e0a92e"];
  const n = labels.length;

  const yTicks = 4;
  const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
    const v = (maxV / yTicks) * i;
    const y = PAD.t + ih - (v / maxV) * ih;
    return { y, v };
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", background: "var(--card)" }} role="img" aria-label={chart.title}>
      <text x={PAD.l} y={20} fontSize="14" fontWeight="700" fill="var(--ink)">{chart.title}</text>
      <text x={W - PAD.r} y={20} fontSize="11" fill="var(--dim)" textAnchor="end">{chart.unit || ""}</text>
      {gridLines.map((g, i) => (
        <g key={i}>
          <line x1={PAD.l} x2={W - PAD.r} y1={g.y} y2={g.y} stroke="var(--line)" strokeWidth="1" />
          <text x={PAD.l - 6} y={g.y + 4} fontSize="10" fill="var(--dim)" textAnchor="end">
            {Math.round(g.v * 10) / 10}
          </text>
        </g>
      ))}
      {chart.type === "line"
        ? chart.series.map((s, si) => {
            const pts = s.values.map((v, i) => {
              const x = PAD.l + (iw / Math.max(n - 1, 1)) * i;
              const y = PAD.t + ih - (v / maxV) * ih;
              return `${x},${y}`;
            });
            return (
              <g key={si}>
                <polyline points={pts.join(" ")} fill="none" stroke={colors[si]} strokeWidth="2.5" />
                {s.values.map((v, i) => {
                  const x = PAD.l + (iw / Math.max(n - 1, 1)) * i;
                  const y = PAD.t + ih - (v / maxV) * ih;
                  return <circle key={i} cx={x} cy={y} r="3.5" fill={colors[si]} />;
                })}
              </g>
            );
          })
        : chart.series.map((s, si) => {
            const groupW = iw / n;
            const barW = Math.min(groupW / (chart.series.length + 0.6), 44);
            return s.values.map((v, i) => {
              const x = PAD.l + groupW * i + groupW / 2 - (barW * chart.series.length) / 2 + barW * si;
              const h = (v / maxV) * ih;
              return <rect key={i} x={x} y={PAD.t + ih - h} width={barW} height={h} fill={colors[si]} rx="2" />;
            });
          })}
      {labels.map((l, i) => {
        const x = chart.type === "line"
          ? PAD.l + (iw / Math.max(n - 1, 1)) * i
          : PAD.l + (iw / n) * i + iw / n / 2;
        return (
          <text key={i} x={x} y={H - PAD.b + 16} fontSize="10" fill="var(--dim)" textAnchor="middle">{l}</text>
        );
      })}
      {chart.series.length > 1 && chart.series.map((s, si) => (
        <g key={si}>
          <rect x={PAD.l + si * 130} y={H - 14} width="10" height="10" fill={colors[si]} rx="2" />
          <text x={PAD.l + si * 130 + 15} y={H - 5} fontSize="10" fill="var(--dim)">{s.name}</text>
        </g>
      ))}
    </svg>
  );
}

export default function App() {
  const [section, setSection] = useState("ORD");
  const [mode, setMode] = useState("ai"); // "ai" | "bank"
  const [question, setQuestion] = useState(null);
  const [selected, setSelected] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recentItems, setRecentItems] = useState([]);
  const [streak, setStreak] = useState(0);
  const [importMsg, setImportMsg] = useState(null);
  const [counts, setCounts] = useState(bankCounts());
  const fileRef = useRef(null);

  // Persistent progress (localStorage)
  const [progress, setProgress] = useState(loadProgress());
  useEffect(() => saveProgress(progress), [progress]);

  const stats = progress.stats;
  const missedWords = progress.missedWords;
  const answeredBankIds = new Set(progress.answeredBankIds);

  const partTotals = (part) =>
    Object.entries(SECTIONS)
      .filter(([, v]) => v.part === part)
      .reduce(
        (acc, [k]) => {
          const s = stats[k] || { correct: 0, total: 0 };
          return { correct: acc.correct + s.correct, total: acc.total + s.total };
        },
        { correct: 0, total: 0 }
      );

  const verbal = partTotals("verbal");
  const kvant = partTotals("kvant");
  const estV = estimateScore(verbal.correct, verbal.total);
  const estK = estimateScore(kvant.correct, kvant.total);
  const estTotal = estV !== null && estK !== null ? (estV + estK) / 2 : null;

  const fetchAI = useCallback(async (sec) => {
    const s = stats[sec] || { correct: 0, total: 0 };
    const acc = s.total > 0 ? s.correct / s.total : 0.5;
    const difficulty = acc > 0.75 ? "mycket svår" : acc > 0.55 ? "svår" : "medelsvår";
    const repeatWord =
      sec === "ORD" && missedWords.length > 0 && Math.random() < 0.3
        ? missedWords[Math.floor(Math.random() * missedWords.length)]
        : null;

    const prompt = buildPrompt(sec, {
      difficulty,
      avoid: recentItems.slice(-15).join(", "),
      repeatWord,
    });

    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) throw new Error("API-fel");
    const { text } = await res.json();
    const clean = text.replace(/```json|```/g, "").trim();
    const q = JSON.parse(clean);
    if (!q.question || !Array.isArray(q.options)) throw new Error("Ogiltigt format");
    setRecentItems((r) => [...r.slice(-20), q.keyword || q.question.slice(0, 30)]);
    return { ...q, section: sec, origin: "ai", wasRepeat: !!repeatWord };
  }, [stats, missedWords, recentItems]);

  const nextQuestion = useCallback(async (sec = section, m = mode) => {
    setLoading(true);
    setError(null);
    setSelected(null);
    setRevealed(false);
    setQuestion(null);
    try {
      if (m === "bank") {
        const q = pickFromBank(sec, answeredBankIds);
        if (!q) {
          setError(
            (counts[sec] || 0) === 0
              ? `Inga ${sec}-frågor i banken ännu. Importera gamla prov nedan, eller byt till AI-läget.`
              : `Du har svarat på alla ${sec}-frågor i banken! Importera fler prov eller byt till AI-läget.`
          );
          return;
        }
        setQuestion({ ...q, origin: "bank" });
      } else {
        const q = await fetchAI(sec);
        setQuestion(q);
      }
    } catch (e) {
      console.error(e);
      setError("Kunde inte hämta en fråga. Kontrollera anslutningen och prova igen.");
    } finally {
      setLoading(false);
    }
  }, [section, mode, fetchAI, counts]); // eslint-disable-line

  const answer = (i) => {
    if (revealed || loading || !question) return;
    setSelected(i);
    setRevealed(true);
    const correct = i === question.correctIndex;
    setStreak((s) => (correct ? s + 1 : 0));
    setProgress((p) => {
      const sec = question.section;
      const prev = p.stats[sec] || { correct: 0, total: 0 };
      let missed = p.missedWords;
      if (sec === "ORD" && question.keyword) {
        if (!correct && !missed.includes(question.keyword)) missed = [...missed, question.keyword];
        else if (correct && question.wasRepeat) missed = missed.filter((w) => w !== question.keyword);
      }
      return {
        stats: { ...p.stats, [sec]: { correct: prev.correct + (correct ? 1 : 0), total: prev.total + 1 } },
        missedWords: missed,
        answeredBankIds:
          question.origin === "bank" && question.bankId !== undefined
            ? [...p.answeredBankIds, question.bankId]
            : p.answeredBankIds,
      };
    });
  };

  const onImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const r = importQuestions(text);
      setCounts(bankCounts());
      setImportMsg(`✓ Importerade ${r.imported} frågor (${r.skipped} dubbletter hoppades över). Totalt i banken: ${r.total}.`);
    } catch (err) {
      setImportMsg(`✗ Import misslyckades: ${err.message}`);
    }
    e.target.value = "";
  };

  const switchSection = (k) => {
    setSection(k);
    setQuestion(null); setSelected(null); setRevealed(false); setError(null);
  };

  const q = question;
  const secDef = SECTIONS[section];

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "16px 16px 48px" }}>
      {/* Header */}
      <header style={{ marginBottom: 16 }}>
        <span className="mono" style={{ background: "var(--mark)", color: "var(--mark-ink)", padding: "2px 8px", fontSize: 11, fontWeight: 700, letterSpacing: 2 }}>
          HÖGSKOLEPROVET · ALLA 8 DELPROV
        </span>
        <h1 style={{ fontSize: 26, margin: "10px 0 2px" }}>HP-tränaren</h1>
        <p style={{ color: "var(--dim)", fontSize: 14, margin: 0 }}>
          AI-genererade frågor + gamla prov · Mål: 18 oktober 2026
        </p>
      </header>

      {/* Nivåpanel */}
      <section className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, textAlign: "center" }}>
          {[["Verbal", estV], ["Kvantitativ", estK], ["Totalt", estTotal]].map(([label, v]) => (
            <div key={label}>
              <div style={{ fontSize: 12, color: "var(--dim)" }}>{label}</div>
              <div className="mono" style={{ fontSize: 24, fontWeight: 700 }}>
                {v !== null ? v.toFixed(2) : "—"}
              </div>
            </div>
          ))}
        </div>
        <div style={{ position: "relative", height: 14, background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 99, overflow: "hidden", marginTop: 10 }}>
          {estTotal !== null && (
            <div style={{ height: "100%", width: `${(estTotal / 2) * 100}%`, background: "var(--mark)", transition: "width .4s" }} />
          )}
          <div style={{ position: "absolute", top: 0, left: "92.5%", width: 2, height: "100%", background: "var(--ink)" }} title="Mål 1.85" />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--dim)", marginTop: 3 }} className="mono">
          <span>0.0</span><span>mål 1.85 ▲</span><span>2.0</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", marginTop: 10, fontSize: 13, color: "var(--dim)" }}>
          <span>Svarade: <strong style={{ color: "var(--ink)" }}>{verbal.total + kvant.total}</strong></span>
          {streak >= 3 && <span style={{ color: "var(--green)", fontWeight: 700 }}>🔥 {streak} i rad</span>}
          {missedWords.length > 0 && <span>Repetitionskö: <strong style={{ color: "var(--ink)" }}>{missedWords.length} ord</strong></span>}
          <span>Frågebank: <strong style={{ color: "var(--ink)" }}>{Object.values(counts).reduce((a, b) => a + b, 0)} frågor</strong></span>
        </div>
      </section>

      {/* Käll-läge */}
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        {[["ai", "✨ AI-genererade"], ["bank", "📄 Gamla prov"]].map(([m, label]) => (
          <button
            key={m}
            onClick={() => { setMode(m); setQuestion(null); setError(null); setRevealed(false); }}
            style={{
              flex: 1, padding: "9px 0", borderRadius: 10, fontWeight: 700, fontSize: 14,
              background: mode === m ? "var(--ink)" : "var(--card)",
              color: mode === m ? "var(--paper)" : "var(--ink)",
              border: `1px solid ${mode === m ? "var(--ink)" : "var(--line)"}`,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Delprovsval, grupperat per provdel */}
      {["verbal", "kvant"].map((part) => (
        <div key={part} style={{ marginBottom: 8 }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: 2, color: "var(--dim)", marginBottom: 4 }}>
            {PART_LABEL[part].toUpperCase()}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {Object.entries(SECTIONS).filter(([, v]) => v.part === part).map(([k, v]) => {
              const s = stats[k] || { correct: 0, total: 0 };
              return (
                <button
                  key={k}
                  onClick={() => switchSection(k)}
                  title={v.full}
                  style={{
                    padding: "8px 2px", borderRadius: 10, textAlign: "center",
                    background: section === k ? "var(--ink)" : "var(--card)",
                    color: section === k ? "var(--paper)" : "var(--ink)",
                    border: `1px solid ${section === k ? "var(--ink)" : "var(--line)"}`,
                  }}
                >
                  <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>{k}</div>
                  <div className="mono" style={{ fontSize: 10, color: section === k ? "#b9c2cc" : "var(--dim)" }}>
                    {s.correct}/{s.total}{mode === "bank" ? ` · 📄${counts[k] || 0}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Frågekort */}
      <section className="card" style={{ marginTop: 12, marginBottom: 14 }}>
        {!q && !loading && !error && (
          <div style={{ textAlign: "center", padding: "28px 8px" }}>
            <p style={{ fontWeight: 600, margin: "0 0 2px" }}>{secDef.full}</p>
            <p style={{ color: "var(--dim)", fontSize: 14, margin: "0 0 18px" }}>{secDef.desc}</p>
            <button
              onClick={() => nextQuestion()}
              style={{ background: "var(--mark)", color: "var(--mark-ink)", fontWeight: 700, fontSize: 15, padding: "12px 26px", borderRadius: 10, border: "none" }}
            >
              Hämta fråga
            </button>
          </div>
        )}

        {loading && (
          <div style={{ textAlign: "center", padding: 40 }} className="mono">
            <span style={{ color: "var(--dim)", fontSize: 13 }}>Hämtar {section}-uppgift …</span>
          </div>
        )}

        {error && (
          <div style={{ textAlign: "center", padding: "24px 8px" }}>
            <p style={{ color: "var(--red)", marginBottom: 16 }}>{error}</p>
            <button onClick={() => nextQuestion()} style={{ background: "var(--ink)", color: "var(--paper)", fontWeight: 700, padding: "10px 20px", borderRadius: 10, border: "none" }}>
              Försök igen
            </button>
          </div>
        )}

        {q && (
          <div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              <span className="mono" style={{ fontSize: 11, fontWeight: 700, background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 6, padding: "2px 8px", color: "var(--dim)" }}>
                {q.origin === "bank" ? `📄 ${q.source || "Gammalt prov"}` : "✨ AI-genererad"}
              </span>
              {q.wasRepeat && (
                <span style={{ fontSize: 11, fontWeight: 700, background: "var(--mark)", color: "var(--mark-ink)", borderRadius: 6, padding: "2px 8px" }}>
                  REPETITION
                </span>
              )}
            </div>

            {q.passage && (
              <p style={{ fontSize: 15, lineHeight: 1.65, borderBottom: "1px solid var(--line)", paddingBottom: 14, marginTop: 0 }}>
                {q.passage}
              </p>
            )}
            {q.chart && (
              <div style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 8, marginBottom: 12 }}>
                <Chart chart={q.chart} />
              </div>
            )}
            <p style={{ fontSize: 17, fontWeight: 600, whiteSpace: "pre-line", marginTop: 0 }}>{q.question}</p>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {q.options.map((opt, i) => {
                const isC = revealed && i === q.correctIndex;
                const isW = revealed && selected === i && i !== q.correctIndex;
                return (
                  <button
                    key={i}
                    onClick={() => answer(i)}
                    disabled={revealed}
                    style={{
                      textAlign: "left", display: "flex", gap: 10, alignItems: "flex-start",
                      padding: "10px 12px", borderRadius: 10, fontSize: 15,
                      background: isC ? "var(--green-bg)" : isW ? "var(--red-bg)" : "var(--paper)",
                      border: `1.5px solid ${isC ? "var(--green)" : isW ? "var(--red)" : "var(--line)"}`,
                      color: "var(--ink)",
                    }}
                  >
                    <span className="mono" style={{ fontWeight: 700, color: isC ? "var(--green)" : isW ? "var(--red)" : "var(--blue)" }}>
                      {LETTERS[i]}
                    </span>
                    <span style={{ flex: 1 }}>{opt}</span>
                    {isC && <span style={{ color: "var(--green)" }}>✓</span>}
                    {isW && <span style={{ color: "var(--red)" }}>✗</span>}
                  </button>
                );
              })}
            </div>

            {revealed && (
              <div style={{ marginTop: 14, background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 10, padding: 12, fontSize: 14, lineHeight: 1.6 }}>
                <strong style={{ color: selected === q.correctIndex ? "var(--green)" : "var(--red)" }}>
                  {selected === q.correctIndex ? "Rätt! " : "Fel. "}
                </strong>
                {q.explanation}
              </div>
            )}

            {revealed && (
              <button
                onClick={() => nextQuestion()}
                style={{ width: "100%", marginTop: 14, background: "var(--ink)", color: "var(--paper)", fontWeight: 700, fontSize: 15, padding: "12px 0", borderRadius: 10, border: "none" }}
              >
                Nästa fråga →
              </button>
            )}
          </div>
        )}
      </section>

      {/* Import av gamla prov */}
      <section className="card" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 6px" }}>Importera gamla prov</h2>
        <p style={{ fontSize: 13, color: "var(--dim)", margin: "0 0 10px", lineHeight: 1.5 }}>
          Ladda ner gamla högskoleprov gratis från studera.nu, konvertera till JSON (se README — Claude Code gör det åt dig) och importera här. Frågorna sparas i din webbläsare.
        </p>
        <input ref={fileRef} type="file" accept=".json" onChange={onImportFile} style={{ display: "none" }} />
        <button
          onClick={() => fileRef.current?.click()}
          style={{ background: "var(--card)", border: "1.5px dashed var(--line)", color: "var(--blue)", fontWeight: 700, padding: "10px 18px", borderRadius: 10 }}
        >
          + Välj JSON-fil
        </button>
        {importMsg && <p style={{ fontSize: 13, marginTop: 10, color: importMsg.startsWith("✓") ? "var(--green)" : "var(--red)" }}>{importMsg}</p>}
      </section>

      {/* Missade ord */}
      {missedWords.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: 15, margin: "0 0 8px" }}>Ord att nöta ({missedWords.length})</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {missedWords.map((w) => (
              <span key={w} style={{ background: "var(--mark)", color: "var(--mark-ink)", fontSize: 13, padding: "2px 8px", borderRadius: 6 }}>{w}</span>
            ))}
          </div>
          <p style={{ fontSize: 12, color: "var(--dim)", marginTop: 8, marginBottom: 0 }}>
            Dyker upp igen som repetition i ORD. Klarar du ordet försvinner det ur kön.
          </p>
        </section>
      )}

      <footer style={{ fontSize: 12, color: "var(--dim)", marginTop: 16, lineHeight: 1.5 }}>
        Nivåuppskattningen är en grov indikation — riktig normering beror på provomgången.
        Statistik och frågebank sparas lokalt i din webbläsare.
      </footer>
    </div>
  );
}

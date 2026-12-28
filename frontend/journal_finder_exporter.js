// ============================================================================
// Pro AI Journal Finder — Submission Strategy Dossier & CSV Exporter (v370)
// Generates:
//   1. Printable HTML / Print-to-PDF Submission Strategy Dossier
//   2. Enriched Multi-Metric Journal Recommendations CSV
// ============================================================================

(function (global) {
  "use strict";

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function buildSubmissionDossierHtml(payload) {
    const {
      title = "Untitled Manuscript",
      abstract = "",
      rhetoric = null,
      tailorGuide = null,
      journals = [],
      liveEvidence = null,
      aiMeta = {}
    } = payload || {};

    const dateStr = new Date().toLocaleString();
    const topList = journals.slice(0, 12);

    const moveHtml = (rhetoric?.sentences || []).map(s => {
      const mm = s.moveMeta || { bg: "#f1f5f9", color: "#334155", short: "Move", border: "#cbd5e1" };
      return `<span style="background:${mm.bg}; color:${mm.color}; border-bottom:2px solid ${mm.border}; padding:2px 4px; border-radius:4px; margin-right:4px; display:inline;"><strong style="font-size:10px; margin-right:3px;">[${_esc(mm.short)}]</strong>${_esc(s.text)}</span> `;
    }).join("");

    const dimRows = (rhetoric?.dimensions || []).map(d => {
      const col = d.score >= 78 ? "#15803d" : (d.score >= 58 ? "#b45309" : "#b91c1c");
      return `
        <tr>
          <td><strong>${_esc(d.label)}</strong></td>
          <td style="width:150px;"><div style="height:8px; background:#f1ebe0; border-radius:999px; overflow:hidden;"><div style="height:100%; width:${d.score}%; background:${col};"></div></div></td>
          <td style="text-align:right; font-weight:800; color:${col};">${d.score}/100</td>
          <td style="font-size:11.5px; color:#475569;">${_esc(d.summary)}</td>
        </tr>
      `;
    }).join("");

    const checklistRows = (tailorGuide?.checklist || []).map(item => `
      <tr>
        <td style="width:26px; text-align:center;">${item.pass ? "✅" : "⚠️"}</td>
        <td><strong>${_esc(item.label)}</strong></td>
        <td style="color:#475569;">${_esc(item.action)}</td>
      </tr>
    `).join("");

    const journalRows = topList.map((j, idx) => `
      <tr>
        <td style="text-align:center; font-weight:800;">#${idx + 1}</td>
        <td>
          <strong>${_esc(j.name)}</strong><br/>
          <span style="font-size:11px; color:#64748b;">${_esc(j.publisher)} · ${_esc(j.oaType)}${j.apcUsd ? ` ($${j.apcUsd.toLocaleString()})` : " ($0 mandatory)"}</span>
        </td>
        <td style="text-align:right; font-weight:800; color:#9a4412;">${j.match}%</td>
        <td style="text-align:right;"><strong>${j.impactFactor}</strong><br/><span style="font-size:10.5px; color:#64748b;">5Y: ${j.fiveYearIF}</span></td>
        <td style="text-align:center;">${_esc(j.quartile)} / CAS T${j.casTier}${j.casTop ? " ★" : ""}</td>
        <td style="text-align:right;">${j.citeScore} / ${j.sjr}</td>
        <td style="text-align:right;">${j.firstDecisionDays}d / ${j.acceptanceRate}%</td>
        <td style="text-align:center;">${_esc(j.theoryPolicy)}</td>
        <td style="text-align:right;">${j.subScores?.styleFit ?? "--"}%</td>
        <td style="text-align:center;">${j.liveMatchCount || 0}</td>
        <td style="text-align:center;">${_esc(j.deskRejectRisk)}</td>
      </tr>
    `).join("");

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Submission Strategy Dossier — ${_esc(title.slice(0, 80))}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; background: #fbf8f3; margin: 0; padding: 24px; line-height: 1.55; }
  .sheet { max-width: 1080px; margin: 0 auto; background: #fff; border: 1px solid #e7dfd1; border-radius: 12px; padding: 28px 34px; box-shadow: 0 8px 28px rgba(45,25,10,0.06); }
  .hd { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #9a4412; padding-bottom: 14px; margin-bottom: 20px; gap: 16px; }
  .hd h1 { margin: 0; font-size: 20px; color: #7c2d12; }
  .meta { font-size: 12px; color: #64748b; margin-top: 4px; }
  .sec-h { font-size: 14.5px; color: #7c2d12; margin: 22px 0 8px; border-left: 4px solid #b45309; padding-left: 9px; }
  .prose-box { background: #fffdf9; border: 1px solid #e7dfd1; border-radius: 8px; padding: 14px 16px; font-size: 13px; line-height: 1.8; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
  th, td { border: 1px solid #e7dfd1; padding: 7px 8px; text-align: left; vertical-align: top; }
  th { background: #fbf8f3; color: #475569; font-weight: 700; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .kpi { background: #fbf8f3; border: 1px solid #e7dfd1; border-radius: 8px; padding: 10px 12px; }
  .kpi span { display: block; font-size: 11px; color: #64748b; }
  .kpi strong { font-size: 18px; color: #7c2d12; }
  .print-btn { background: #9a4412; color: #fff; border: none; border-radius: 7px; padding: 7px 14px; font-weight: 700; cursor: pointer; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; padding: 0; } .no-print { display: none !important; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="hd">
    <div>
      <h1>Journal Submission Strategy &amp; Abstract Rhetoric Dossier</h1>
      <div class="meta"><strong>Manuscript:</strong> ${_esc(title)}</div>
      <div class="meta">Generated: ${_esc(dateStr)} · Built-In Neural AI: ${_esc((aiMeta.backend || "WASM").toUpperCase())} (${_esc((aiMeta.modelId || "all-MiniLM-L6-v2").split("/").pop())}) · Live OpenAlex Evidence: ${liveEvidence?.totalWorksFetched || 0} recent papers analyzed</div>
    </div>
    <button class="print-btn no-print" onclick="window.print()">Print / Save PDF</button>
  </div>

  <div class="kpis">
    <div class="kpi"><span>Abstract Word Count</span><strong>${rhetoric?.wordCount || 0} words</strong></div>
    <div class="kpi"><span>Abstract Style Score</span><strong>${rhetoric?.overallStyleScore || 0}/100</strong></div>
    <div class="kpi"><span>Best Natural Style Fit</span><strong style="font-size:14px;">${_esc(rhetoric?.bestNaturalFamily?.short || "General")} (${rhetoric?.bestNaturalFamily?.fitScore || 0}%)</strong></div>
    <div class="kpi"><span>Method Modality</span><strong style="font-size:14px;">${rhetoric?.isHybridExpTheory ? "Theory + Experiment" : (rhetoric?.isPureTheory ? "Pure Theory / DFT" : "Experimental")}</strong></div>
  </div>

  <h2 class="sec-h">1. Rhetorical Move Anatomy</h2>
  <div class="prose-box">${moveHtml || _esc(abstract)}</div>

  <h2 class="sec-h">2. Six-Dimension Phrasing &amp; Editorial Style Scorecard</h2>
  <table>
    <thead><tr><th>Editorial Dimension</th><th>Meter</th><th style="text-align:right;">Score</th><th>Diagnostic Summary</th></tr></thead>
    <tbody>${dimRows}</tbody>
  </table>

  ${tailorGuide ? `
    <h2 class="sec-h">3. Tailored Adaptation Checklist — ${_esc(tailorGuide.family.name)} (Fit: ${tailorGuide.fitScore}%)</h2>
    <div style="font-size:12px; color:#475569; margin-bottom:6px;"><strong>Editorial Focus:</strong> ${_esc(tailorGuide.family.editorialRule)}</div>
    <table>
      <thead><tr><th>Status</th><th>Criterion</th><th>Recommended Action</th></tr></thead>
      <tbody>${checklistRows}</tbody>
    </table>
  ` : ""}

  <h2 class="sec-h">4. Side-by-Side Target Journal Comparison Matrix (${topList.length} Journals)</h2>
  <table>
    <thead>
      <tr>
        <th style="text-align:center;">Rank</th>
        <th>Journal &amp; Publisher</th>
        <th style="text-align:right;">Match</th>
        <th style="text-align:right;">JIF / 5Y</th>
        <th style="text-align:center;">JCR / CAS</th>
        <th style="text-align:right;">CiteScore / SJR</th>
        <th style="text-align:right;">1st Dec / Acc.</th>
        <th style="text-align:center;">Pure Theory</th>
        <th style="text-align:right;">Style Fit</th>
        <th style="text-align:center;">Live Papers</th>
        <th style="text-align:center;">Desk Risk</th>
      </tr>
    </thead>
    <tbody>${journalRows}</tbody>
  </table>
</div>
</body>
</html>`;
  }

  function exportDossierHtml(payload, { openPrint = false } = {}) {
    const html = buildSubmissionDossierHtml(payload);
    if (openPrint) {
      const win = window.open("", "_blank");
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        return;
      }
    }
    const slug = String(payload?.title || "manuscript").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 36);
    _download(`Submission_Strategy_Dossier_${slug}_${new Date().toISOString().slice(0, 10)}.html`, html, "text/html;charset=utf-8");
  }

  function exportEnrichedCsv(journals = []) {
    const headers = [
      "Rank", "Journal Name", "Publisher", "Overall Match (%)",
      "Semantic AI (%)", "Live Literature (%)", "Bibliographic Fit (%)", "Style Fit (%)", "Scope Fit (%)",
      "Clarivate IF (JCR 2024)", "5-Year IF", "JCR Quartile", "CAS Tier", "CAS Top",
      "CiteScore", "SJR", "h5-Index", "Acceptance Rate (%)", "First Decision (Days)",
      "Acceptance (Days)", "OA Model", "Mandatory APC (USD)", "Pure Theory Policy",
      "Abstract Limit (Words)", "Manuscript Word Limit", "Max Figures", "Format Compliance",
      "Live Similar Papers", "Cited in Refs", "Desk-Reject Risk", "Submission Guidelines URL", "Homepage URL"
    ];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = journals.map((j, idx) => [
      idx + 1, q(j.name), q(j.publisher), j.match ?? "",
      j.subScores?.semantic ?? "", j.subScores?.liveLit ?? "", j.subScores?.biblio ?? "", j.subScores?.styleFit ?? "", j.subScores?.scopeFit ?? "",
      j.impactFactor, j.fiveYearIF, q(j.quartile), `Tier ${j.casTier}`, j.casTop ? "Yes" : "No",
      j.citeScore, j.sjr, j.h5Index, j.acceptanceRate, j.firstDecisionDays,
      j.acceptanceDays, q(j.oaType), j.apcUsd || 0, q(j.theoryPolicy),
      j.abstractWordLimit, j.manuscriptWordLimit || "", j.maxFigures || "", q(j.compliance?.label || "—"),
      j.liveMatchCount || 0, j.citedInRefsCount || 0,
      q(`${j.deskRejectRisk || "MODERATE"} (${j.deskRejectPercent || j.deskRejectBase || 40}%)`),
      q(j.submissionGuidelinesUrl || j.url), q(j.homepageUrl || j.url)
    ]);
    const csv = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\r\n");
    _download(`Pro_Journal_Recommendations_${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
  }

  global.JournalFinderExporter = {
    buildSubmissionDossierHtml,
    exportDossierHtml,
    exportEnrichedCsv
  };
})(window);

let latestAnalysis = null;

document.addEventListener("DOMContentLoaded", () => {
  const input = document.querySelector("#promptInput");
  const loading = document.querySelector("#loading");
  const params = new URLSearchParams(location.search);
  if (params.get("prompt")) input.value = params.get("prompt");
  const supportedLanguages = ["English", "Hindi", "Hinglish"];
  const requestedLanguage = params.get("language");
  const analysisLanguage = supportedLanguages.includes(requestedLanguage) ? requestedLanguage : null;
  document.querySelector("#clearBtn").addEventListener("click", () => {
    input.value = "";
    input.focus();
    latestAnalysis = null;
    document.querySelector("#copyResultsBtn").disabled = true;
    document.querySelector("#scoreResult").innerHTML = '<div class="empty">Your score and quality label will appear here after analysis.</div>';
    document.querySelector("#criteria").innerHTML = '<div class="empty">Run an analysis to see criterion scores.</div>';
    document.querySelector("#insights").innerHTML = '<div class="empty">Strengths and opportunities will appear here.</div>';
    document.querySelector("#suggestions").innerHTML = '<div class="empty">Suggestions will appear after analysis.</div>';
  });
  document.querySelector("#analyzeBtn").addEventListener("click", async () => {
    if (!input.value.trim()) return toast("Enter a prompt to analyze", true);
    latestAnalysis = null;
    document.querySelector("#copyResultsBtn").disabled = true;
    loading.classList.add("visible");
    document.querySelector("#analyzeBtn").disabled = true;
    try {
      const request = { prompt: input.value };
      if (analysisLanguage) request.language = analysisLanguage;
      const data = await api("/api/analyze", { method:"POST", body:JSON.stringify(request) });
      latestAnalysis = data;
      const languageLabel = data.language === "Hindi" ? "हिंदी" : (data.language || "English");
      document.querySelector("#scoreResult").innerHTML = `<div class="score-ring" style="--score:${data.score * 3.6}deg"><span><strong>${data.score}</strong><small>${escapeHtml(data.quality_label)}</small></span></div><p class="muted" style="text-align:center">Heuristic prompt quality score · ${escapeHtml(languageLabel)}</p>`;
      const criterionScores = data.criterion_scores || {};
      document.querySelector("#criteria").innerHTML = Object.entries(criterionScores).map(([name, value]) => {
        const weights = {"Role clarity":15,"Context":15,"Task clarity":20,"Specificity":15,"Output format":15,"Constraints":10,"Actionability":10};
        const weight = weights[name];
        const percent = weight ? Math.max(0, Math.min(100, Math.round(value / weight * 100))) : 0;
        return `<div class="progress-row"><span>${escapeHtml(name)}</span><div class="progress"><div style="width:${percent}%"></div></div><span>${escapeHtml(value)}${weight ? `/${weight}` : ""}</span></div>`;
      }).join("");
      const strengths = Array.isArray(data.strengths) ? data.strengths : [];
      const weaknesses = Array.isArray(data.weaknesses) ? data.weaknesses : [];
      const suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      document.querySelector("#copyResultsBtn").disabled = false;
      document.querySelector("#insights").innerHTML = `${strengths.length ? `<strong style="color:var(--success)">Strengths</strong>${strengths.map(x=>`<div class="list-card">${escapeHtml(x)}</div>`).join("")}` : ""}${weaknesses.length ? `<strong style="color:var(--warning)">Weaknesses</strong>${weaknesses.map(x=>`<div class="list-card">${escapeHtml(x)}</div>`).join("")}` : ""}${!strengths.length && !weaknesses.length ? '<div class="empty">No strengths or weaknesses were returned.</div>' : ""}`;
      document.querySelector("#suggestions").innerHTML = suggestions.map((x,i)=>`<div class="list-card"><strong>${i+1}. ${escapeHtml(x)}</strong></div>`).join("") || '<div class="empty">No suggestions were returned.</div>';
      toast("Analysis saved to MongoDB");
    } catch (error) {
      toast(error.message, true);
    } finally {
      loading.classList.remove("visible");
      document.querySelector("#analyzeBtn").disabled = false;
    }
  });

  document.querySelector("#copyResultsBtn").addEventListener("click", () => {
    if (!latestAnalysis) return;
    const report = [
      `PromptLens analysis: ${latestAnalysis.score}/100 (${latestAnalysis.quality_label})`,
      "",
      "Criterion scores:",
      ...Object.entries(latestAnalysis.criterion_scores || {}).map(([name, value]) => `- ${name}: ${value}`),
      "",
      "Strengths:",
      ...(latestAnalysis.strengths || []).map(item => `- ${item}`),
      "",
      "Weaknesses:",
      ...(latestAnalysis.weaknesses || []).map(item => `- ${item}`),
      "",
      "Suggestions:",
      ...(latestAnalysis.suggestions || []).map(item => `- ${item}`),
    ].join("\n");
    copyText(report);
  });
});

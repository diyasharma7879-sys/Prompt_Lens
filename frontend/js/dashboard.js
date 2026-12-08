async function loadDashboard() {
  try {
    const data = await api("/api/dashboard");
    const stats = [
      ["Total Prompts", data.total_prompts],
      ["Average Quality", data.average_score],
      ["Improved Prompts", data.improved_prompts],
      ["Saved Templates", data.template_count],
    ];
    document.querySelector("#stats").innerHTML = stats.map(([label, value]) =>
      `<article class="stat-card"><label>${escapeHtml(label)}</label><span class="stat-value">${escapeHtml(value)}</span></article>`
    ).join("");

    const recent = document.querySelector("#recent");
    if (!data.recent_activity.length) {
      recent.innerHTML = '<div class="empty">No prompt activity yet.</div>';
    } else {
      recent.innerHTML = data.recent_activity.map(item =>
        `<div class="activity-row"><div><strong>${escapeHtml(item.quality_label || "Analyzed")}</strong><div class="muted prompt-preview">${escapeHtml(item.original_prompt)}</div><small class="muted">${escapeHtml(formatDate(item.created_at))}</small></div><span>${escapeHtml(item.score ?? "-")}</span></div>`
      ).join("");
    }

    const colors = { Poor:"var(--danger)", Average:"var(--warning)", Good:"var(--chart-blue)", Excellent:"var(--success)" };
    const qualityDistribution = data.quality_distribution || {};
    document.querySelector("#distribution").innerHTML = Object.entries(qualityDistribution).map(([label, count]) => {
      const max = Math.max(1, data.total_prompts);
      const percent = Math.round(count / max * 100);
      return `<div class="progress-row"><span>${escapeHtml(label)}</span><div class="progress"><div style="width:${percent}%;background:${colors[label]}"></div></div><span>${count}</span></div>`;
    }).join("");
  } catch (error) {
    document.querySelector("#stats").innerHTML = '<div class="empty" style="grid-column:1/-1">Dashboard unavailable. Check MongoDB and backend connection.</div>';
    document.querySelector("#recent").innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
    document.querySelector("#distribution").innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
  }
}
document.addEventListener("DOMContentLoaded", loadDashboard);

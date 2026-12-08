async function loadHistory() {
  const search = document.querySelector("#searchInput").value.trim();
  const category = document.querySelector("#categoryFilter").value;
  const params = new URLSearchParams();
  if(search) params.set("search",search);
  if(category) params.set("category",category);
  try {
    document.querySelector("#historyTable").innerHTML = '<div class="loading visible"><span class="spinner"></span>Loading history...</div>';
    const records = await api("/api/history"+(params.toString()?`?${params}`:""));
    const table = document.querySelector("#historyTable");
    if(!records.length){table.innerHTML='<div class="empty">No matching prompt history.</div>';return;}
    table.innerHTML=`<table><thead><tr><th>Original Prompt</th><th>Improved Prompt</th><th>Score</th><th>Quality</th><th>Category</th><th>Date</th><th>Actions</th></tr></thead><tbody>${records.map(r=>`<tr><td><div class="prompt-preview">${escapeHtml(r.original_prompt)}</div></td><td><div class="prompt-preview">${escapeHtml(r.improved_prompt || "—")}</div></td><td>${escapeHtml(r.score)}</td><td>${escapeHtml(r.quality_label)}</td><td>${escapeHtml(r.category)}</td><td>${escapeHtml(formatDate(r.created_at))}</td><td><div class="actions"><button class="btn btn-secondary btn-small" data-view="${escapeHtml(r._id)}">View</button><button class="btn btn-danger btn-small" data-delete="${escapeHtml(r._id)}">Delete</button></div></td></tr>`).join("")}</tbody></table>`;
    table.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>viewRecord(b.dataset.view));
    table.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteRecord(b.dataset.delete));
  } catch(error){document.querySelector("#historyTable").innerHTML=`<div class="empty">${escapeHtml(error.message)}</div>`;}
}
async function viewRecord(id){
  try{
    const r=await api(`/api/history/${id}`);
    document.querySelector("#detailContent").innerHTML=`<div class="field"><label>Original prompt</label><pre>${escapeHtml(r.original_prompt)}</pre></div>${r.improved_prompt?`<div class="field"><label>Improved prompt</label><pre>${escapeHtml(r.improved_prompt)}</pre></div>`:""}<div class="grid-3"><div class="stat-card"><label>Score</label><span class="stat-value">${escapeHtml(r.score)}</span></div><div class="stat-card"><label>Quality</label><span class="stat-value">${escapeHtml(r.quality_label)}</span></div><div class="stat-card"><label>Category</label><span class="stat-value" style="font-size:18px">${escapeHtml(r.category)}</span></div></div>`;
    document.querySelector("#detailModal").classList.add("open");
  }catch(error){toast(error.message,true);}
}
async function deleteRecord(id){
  if(!confirm("Delete this prompt record?"))return;
  try{await api(`/api/history/${id}`,{method:"DELETE"});toast("Record deleted");loadHistory();}catch(error){toast(error.message,true);}
}
document.addEventListener("DOMContentLoaded",()=>{
  loadHistory();
  document.querySelector("#searchInput").addEventListener("input",()=>loadHistory());
  document.querySelector("#categoryFilter").addEventListener("change",loadHistory);
  document.querySelector("#closeModal").addEventListener("click",()=>document.querySelector("#detailModal").classList.remove("open"));
  document.querySelector("#deleteAllBtn").addEventListener("click",async()=>{
    if(!confirm("Delete ALL prompt history? This cannot be undone."))return;
    try{await api("/api/history",{method:"DELETE"});toast("All history deleted");loadHistory();}catch(error){toast(error.message,true);}
  });
});

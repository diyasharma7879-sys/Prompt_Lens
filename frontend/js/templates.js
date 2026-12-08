let allTemplates = [];
let selectedPrompt = "";
let selectedLanguage = "English";
let saveInProgress = false;

const templatesGrid = document.querySelector("#templates");
const templateSearch = document.querySelector("#templateSearch");
const templateFilter = document.querySelector("#templateFilter");
const templateLanguageFilter = document.querySelector("#templateLanguageFilter");
const templateModal = document.querySelector("#templateModal");
const addTemplateModal = document.querySelector("#addTemplateModal");
const templateForm = document.querySelector("#templateForm");
const templateFormError = document.querySelector("#templateFormError");
const saveTemplateButton = document.querySelector("#saveTemplate");
const cancelTemplateButton = document.querySelector("#cancelTemplate");
const templateLanguage = document.querySelector("#templateLanguage");
const supportedPromptLanguages = ["English", "Hindi", "Hinglish"];

function getStoredPromptLanguage() {
  try {
    const language = localStorage.getItem("promptlens-language");
    return supportedPromptLanguages.includes(language) ? language : "English";
  } catch (_) {
    return "English";
  }
}

function rememberPromptLanguage(language) {
  try { localStorage.setItem("promptlens-language", language); } catch (_) {}
}

async function loadTemplates({ keepCurrentOnError = false } = {}) {
  try {
    const records = await api("/api/templates");
    if (!Array.isArray(records)) throw new Error("The templates API returned an invalid response.");
    allTemplates = records;
    updateCategoryOptions();
    renderTemplates();
    return true;
  } catch (error) {
    if (keepCurrentOnError) {
      toast(`Template saved, but the library could not refresh: ${error.message}`, true);
    } else {
      templatesGrid.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`;
    }
    return false;
  }
}

function updateCategoryOptions() {
  const selectedCategory = templateFilter.value;
  const categories = [...new Set(allTemplates.map(template => template.category).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));

  templateFilter.innerHTML = '<option value="">All categories</option>'
    + categories.map(category => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("");
  templateFilter.value = categories.includes(selectedCategory) ? selectedCategory : "";

  document.querySelector("#templateCategoryOptions").innerHTML = categories
    .map(category => `<option value="${escapeHtml(category)}"></option>`).join("");
}

function renderTemplates() {
  const category = templateFilter.value;
  const language = templateLanguageFilter.value;
  const search = templateSearch.value.trim().toLowerCase();
  const visibleTemplates = allTemplates.filter(template =>
    (!category || template.category === category)
    && (!language || (template.language || "English") === language)
    && (!search || `${template.title} ${template.description} ${template.category} ${template.language || "English"}`.toLowerCase().includes(search))
  );

  if (!visibleTemplates.length) {
    templatesGrid.innerHTML = '<div class="empty">No templates match your search.</div>';
    return;
  }

  templatesGrid.innerHTML = visibleTemplates.map((template, index) => `
    <article class="card template-card">
      <div class="template-tags">
        <span class="tag">${escapeHtml(template.category)}</span>
        <span class="tag template-language-tag">${escapeHtml(template.language || "English")}</span>
      </div>
      <h3>${escapeHtml(template.title)}</h3>
      <p>${escapeHtml(template.description)}</p>
      <div class="actions">
        <button class="btn btn-secondary btn-small" type="button" data-template="${index}">View</button>
        <button class="btn btn-small" type="button" data-copy="${index}">Copy</button>
        <button class="btn btn-secondary btn-small" type="button" data-use-analyzer="${index}">Use</button>
      </div>
    </article>
  `).join("");

  templatesGrid.querySelectorAll("[data-template]").forEach(button => {
    button.addEventListener("click", () => openTemplate(visibleTemplates[Number(button.dataset.template)]));
  });
  templatesGrid.querySelectorAll("[data-copy]").forEach(button => {
    button.addEventListener("click", () => copyText(visibleTemplates[Number(button.dataset.copy)].prompt_text));
  });
  templatesGrid.querySelectorAll("[data-use-analyzer]").forEach(button => {
    button.addEventListener("click", () => {
      const prompt = visibleTemplates[Number(button.dataset.useAnalyzer)].prompt_text;
    const language = visibleTemplates[Number(button.dataset.useAnalyzer)].language || "English";
    rememberPromptLanguage(language);
    location.href = `analyzer.html?prompt=${encodeURIComponent(prompt)}&language=${encodeURIComponent(language)}`;
    });
  });
}

function openTemplate(template) {
  selectedPrompt = template.prompt_text;
  selectedLanguage = template.language || "English";
  document.querySelector("#modalTitle").textContent = template.title;
  document.querySelector("#modalPrompt").textContent = template.prompt_text;
  templateModal.classList.add("open");
}

function openAddTemplateForm() {
  if (saveInProgress) return;
  templateForm.reset();
  templateLanguage.value = getStoredPromptLanguage();
  templateFormError.hidden = true;
  addTemplateModal.classList.add("open");
  document.querySelector("#templateTitle").focus();
}

function closeAddTemplateForm() {
  if (saveInProgress) return;
  addTemplateModal.classList.remove("open");
  templateForm.reset();
  templateFormError.hidden = true;
}

function showTemplateFormError(message) {
  templateFormError.textContent = message;
  templateFormError.hidden = false;
}

async function saveTemplate(event) {
  event.preventDefault();
  if (saveInProgress) return;

  const formData = new FormData(templateForm);
  const template = {
    title: String(formData.get("title") || "").trim(),
    category: String(formData.get("category") || "").trim(),
    description: String(formData.get("description") || "").trim(),
    prompt_text: String(formData.get("prompt_text") || "").trim(),
    language: String(formData.get("language") || "English"),
  };
  if (Object.values(template).some(value => !value)) {
    showTemplateFormError("Complete all fields before saving.");
    return;
  }

  saveInProgress = true;
  saveTemplateButton.disabled = true;
  cancelTemplateButton.disabled = true;
  saveTemplateButton.textContent = "Saving…";
  templateForm.setAttribute("aria-busy", "true");
  templateFormError.hidden = true;

  try {
    const savedTemplate = await api("/api/templates", {
      method: "POST",
      body: JSON.stringify(template),
    });
    if (!savedTemplate || typeof savedTemplate._id !== "string") {
      throw new Error("The server did not confirm the saved template.");
    }

    allTemplates = allTemplates.filter(item => item._id !== savedTemplate._id);
    allTemplates.push(savedTemplate);
    rememberPromptLanguage(template.language);
    templateSearch.value = "";
    templateFilter.value = "";
    templateLanguageFilter.value = "";
    updateCategoryOptions();
    renderTemplates();
    addTemplateModal.classList.remove("open");
    templateForm.reset();

    if (await loadTemplates({ keepCurrentOnError: true })) {
      toast("Template saved successfully");
    }
  } catch (error) {
    showTemplateFormError(error.message);
    toast(error.message, true);
  } finally {
    saveInProgress = false;
    saveTemplateButton.disabled = false;
    cancelTemplateButton.disabled = false;
    saveTemplateButton.textContent = "Save Template";
    templateForm.removeAttribute("aria-busy");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadTemplates();
  templateFilter.addEventListener("change", renderTemplates);
  templateLanguageFilter.addEventListener("change", renderTemplates);
  templateSearch.addEventListener("input", renderTemplates);
  templateLanguage.value = getStoredPromptLanguage();
  templateLanguage.addEventListener("change", () => rememberPromptLanguage(templateLanguage.value));

  document.querySelector("#addTemplateButton").addEventListener("click", openAddTemplateForm);
  document.querySelector("#cancelTemplate").addEventListener("click", closeAddTemplateForm);
  templateForm.addEventListener("submit", saveTemplate);
  addTemplateModal.addEventListener("click", event => {
    if (event.target === addTemplateModal) closeAddTemplateForm();
  });

  document.querySelector("#closeTemplate").addEventListener("click", () => templateModal.classList.remove("open"));
  templateModal.addEventListener("click", event => {
    if (event.target === templateModal) templateModal.classList.remove("open");
  });
  document.querySelector("#modalCopy").addEventListener("click", () => copyText(selectedPrompt));
  document.querySelector("#modalAnalyze").addEventListener("click", () => {
    rememberPromptLanguage(selectedLanguage);
    location.href = `analyzer.html?prompt=${encodeURIComponent(selectedPrompt)}&language=${encodeURIComponent(selectedLanguage)}`;
  });
  document.querySelector("#modalImprove").addEventListener("click", () => {
    rememberPromptLanguage(selectedLanguage);
    location.href = `improver.html?prompt=${encodeURIComponent(selectedPrompt)}&language=${encodeURIComponent(selectedLanguage)}`;
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    closeAddTemplateForm();
    templateModal.classList.remove("open");
  });
});

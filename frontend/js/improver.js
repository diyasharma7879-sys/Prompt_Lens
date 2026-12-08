let improvedPrompt = "";
let promptBeingImproved = "";
let categoryBeingImproved = "";
let languageBeingImproved = "";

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

document.addEventListener("DOMContentLoaded", () => {
  const original = document.querySelector("#originalPrompt");
  const loading = document.querySelector("#loading");
  const improveButton = document.querySelector("#improveBtn");
  const outputLanguage = document.querySelector("#outputLanguage");
  const params = new URLSearchParams(location.search);
  if (params.get("prompt")) original.value = params.get("prompt");
  const requestedLanguage = params.get("language");
  outputLanguage.value = supportedPromptLanguages.includes(requestedLanguage)
    ? requestedLanguage
    : getStoredPromptLanguage();
  rememberPromptLanguage(outputLanguage.value);
  outputLanguage.addEventListener("change", () => rememberPromptLanguage(outputLanguage.value));

  document.querySelector("#clearBtn").addEventListener("click", () => {
    original.value = "";
    improvedPrompt = "";
    promptBeingImproved = "";
    categoryBeingImproved = "";
    languageBeingImproved = "";
    document.querySelector("#resultCard").style.display = "none";
  });

  improveButton.addEventListener("click", async () => {
    if (!original.value.trim()) return toast("Enter an original prompt", true);
    promptBeingImproved = original.value.trim();
    categoryBeingImproved = document.querySelector("#category").value;
    languageBeingImproved = outputLanguage.value;
    loading.classList.add("visible");
    improveButton.disabled = true;
    try {
      const data = await api("/api/improve", {
        method: "POST",
        body: JSON.stringify({
          prompt: promptBeingImproved,
          category: categoryBeingImproved,
          style: document.querySelector("#style").value,
          language: languageBeingImproved,
        }),
      });
      if (typeof data.improved_prompt !== "string" || !data.improved_prompt.trim()) {
        throw new Error("The improve endpoint did not return an improved prompt.");
      }

      improvedPrompt = data.improved_prompt;
      document.querySelector("#originalResult").textContent = promptBeingImproved;
      document.querySelector("#improvedResult").textContent = improvedPrompt;
      document.querySelector("#explanation").textContent = data.explanation || "Prompt improved successfully.";
      document.querySelector("#improvedLanguageTag").textContent = languageBeingImproved === "Hindi"
        ? "हिंदी"
        : languageBeingImproved;
      document.querySelector("#resultCard").style.display = "block";
      toast("Prompt improved successfully");
    } catch (error) {
      toast(error.message, true);
    } finally {
      loading.classList.remove("visible");
      improveButton.disabled = false;
    }
  });

  document.querySelector("#copyBtn").addEventListener("click", () => {
    if (improvedPrompt) copyText(improvedPrompt);
    else toast("Improve a prompt before copying", true);
  });

  document.querySelector("#saveBtn").addEventListener("click", async (event) => {
    if (!improvedPrompt || !promptBeingImproved) return toast("Improve a prompt before saving", true);
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const result = await api("/api/save", {
        method: "POST",
        body: JSON.stringify({
          original_prompt: promptBeingImproved,
          improved_prompt: improvedPrompt,
          category: categoryBeingImproved,
          language: languageBeingImproved,
        }),
      });
      toast(result.message || "Improved prompt saved");
    } catch (error) {
      toast(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  document.querySelector("#analyzeBtn").addEventListener("click", () => {
    if (improvedPrompt) {
      const params = new URLSearchParams({
        prompt: improvedPrompt,
        language: languageBeingImproved,
      });
      location.href = `analyzer.html?${params}`;
    } else {
      toast("Improve a prompt before analyzing it", true);
    }
  });
});

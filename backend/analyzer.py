import re


WEIGHTS = {
    "Role clarity": 15,
    "Context": 15,
    "Task clarity": 20,
    "Specificity": 15,
    "Output format": 15,
    "Constraints": 10,
    "Actionability": 10,
}


def detect_prompt_language(prompt):
    if re.search(r"[\u0900-\u097f]", prompt):
        return "Hindi"

    hinglish_markers = (
        r"\b(aap|tum|mujhe|mera|meri|hum)\b",
        r"\b(hai|hain|ho|tha|thi)\b",
        r"\b(kya|kaise|kyun|kab|kahan)\b",
        r"\b(ke liye|ke baare mein)\b",
        r"\b(karo|karein|banao|likho|samjhao|dijiye)\b",
        r"\b(aur|mein|se)\b",
    )
    if sum(bool(re.search(pattern, prompt, re.I)) for pattern in hinglish_markers) >= 2:
        return "Hinglish"
    return "English"


def contains(text, patterns):
    return any(re.search(pattern, text, re.I) for pattern in patterns)


def analyze_prompt(prompt, language=None):
    text = prompt.strip()
    lower = text.lower()
    words = re.findall(r"\b[\w'-]+\b", text)
    detected_language = language or detect_prompt_language(text)

    role_patterns = [
        r"\byou are\b", r"\bact as\b", r"\brole\s*:", r"\bas (an?|the)\b",
        r"आप एक", r"की भूमिका", r"की तरह काम",
        r"\b(aap ek|tum ek|ki tarah kaam|bhumika)\b",
    ]
    context_patterns = [
        r"\b(background|context|situation|for|about)\b",
        r"पृष्ठभूमि|संदर्भ|स्थिति|के लिए|के बारे",
        r"\b(sandarbh|ke liye|ke baare|par)\b",
    ]
    task_patterns = [
        r"\b(create|write|generate|analyze|compare|explain|build|develop|summarize|solve|design)\b",
        r"\btask\s*:",
        r"कार्य\s*:|बनाइए|बनाओ|बनाएं|लिखिए|लिखो|लिखें|तैयार करें|तैयार करो|समझाइए|समझाएँ|समझाओ|विश्लेषण करें|तुलना करें|बताइए|बताएं",
        r"\b(banao|banayein|likho|likhein|taiyar karo|samjhao|samjhayen|vishleshan karo|tulna karo|batao|task)\b",
    ]
    specificity_patterns = [
        r"\b(must|include|specific|exact|detailed|at least|number|example|target)\b",
        r"\b\d+\b",
        r"शामिल|विशेष|सटीक|विस्तृत|कम से कम|उदाहरण|लक्षित|ठीक",
        r"\b(shamil|spasht|bilkul|udaharan|target)\b",
    ]
    format_patterns = [
        r"\b(format|table|json|markdown|bullet|bullets|html|csv|list|section|headings?)\b",
        r"प्रारूप|तालिका|बिंदु|सूची|शीर्षक|खंड",
        r"\b(format|table|bullet|list|headings|suchi|bindu)\b",
    ]
    constraint_patterns = [
        r"\b(do not|don't|avoid|without|limit|maximum|minimum|constraint|within)\b",
        r"न करें|मत|बिना|सीमा|अधिकतम|न्यूनतम|से अधिक न",
        r"\b(mat|bina|limit|maximum|minimum|avoid|constraint)\b",
    ]

    criterion_scores = {
        "Role clarity": round(WEIGHTS["Role clarity"] * (1 if contains(lower, role_patterns) else 0)),
        "Context": round(WEIGHTS["Context"] * (1 if contains(lower, context_patterns) else 0)),
        "Task clarity": round(WEIGHTS["Task clarity"] * (1 if contains(lower, task_patterns) else 0.35)),
        "Specificity": round(WEIGHTS["Specificity"] * (1 if contains(lower, specificity_patterns) or len(words) >= 35 else 0.45)),
        "Output format": round(WEIGHTS["Output format"] * (1 if contains(lower, format_patterns) else 0)),
        "Constraints": round(WEIGHTS["Constraints"] * (1 if contains(lower, constraint_patterns) else 0)),
        "Actionability": round(WEIGHTS["Actionability"] * (1 if len(words) >= 25 and contains(lower, task_patterns) else 0.35)),
    }

    score = sum(criterion_scores.values())
    if score >= 85:
        label = "Excellent"
    elif score >= 65:
        label = "Good"
    elif score >= 40:
        label = "Average"
    else:
        label = "Poor"

    strengths = []
    weaknesses = []
    suggestions = []
    for name, value in criterion_scores.items():
        weight = WEIGHTS[name]
        ratio = value / weight
        if ratio >= 0.8:
            strengths.append(f"{name} is clearly represented.")
        else:
            weaknesses.append(f"{name} needs to be made more explicit.")
            suggestions.append(f"Add an explicit {name.lower()} section or sentence.")

    if len(words) < 20:
        suggestions.append("Add more background and details to reduce ambiguity.")
    if not contains(lower, format_patterns):
        suggestions.append("Define the desired output format, such as headings, bullets, a table, or JSON.")

    if not strengths:
        strengths.append("The prompt is usable as a starting point.")
    if not weaknesses:
        weaknesses.append("No major criterion gaps were detected.")

    return {
        "language": detected_language,
        "score": score,
        "quality_label": label,
        "criterion_scores": criterion_scores,
        "strengths": strengths[:6],
        "weaknesses": weaknesses[:6],
        "suggestions": suggestions[:8],
    }

import os


LANGUAGE_INSTRUCTIONS = {
    "English": "Write the improved prompt in clear English.",
    "Hindi": "Write the improved prompt in natural Hindi using Devanagari script.",
    "Hinglish": "Write the improved prompt in natural Hinglish using Roman letters.",
}

CATEGORY_ROLES = {
    "English": {
        "Coding": "an experienced senior software engineer",
        "Education": "an expert educator",
        "Business": "a senior business strategist",
        "Research": "an academic research analyst",
        "Writing": "a professional editor and writer",
        "Data Analysis": "an experienced data analyst",
        "General": "an expert subject-matter specialist",
    },
    "Hindi": {
        "Coding": "एक अनुभवी वरिष्ठ सॉफ्टवेयर इंजीनियर",
        "Education": "एक विशेषज्ञ शिक्षक",
        "Business": "एक वरिष्ठ व्यवसाय रणनीतिकार",
        "Research": "एक अकादमिक शोध विश्लेषक",
        "Writing": "एक पेशेवर संपादक और लेखक",
        "Data Analysis": "एक अनुभवी डेटा विश्लेषक",
        "General": "एक विषय विशेषज्ञ",
    },
    "Hinglish": {
        "Coding": "ek experienced senior software engineer",
        "Education": "ek expert educator",
        "Business": "ek senior business strategist",
        "Research": "ek academic research analyst",
        "Writing": "ek professional editor aur writer",
        "Data Analysis": "ek experienced data analyst",
        "General": "ek subject-matter expert",
    },
}

STYLE_INSTRUCTIONS = {
    "English": {
        "Professional": "Use polished, professional language.",
        "Detailed": "Provide comprehensive detail and explain important reasoning.",
        "Beginner-friendly": "Use clear, accessible language and define unfamiliar terms.",
        "Structured": "Present the response in clearly labeled sections.",
    },
    "Hindi": {
        "Professional": "भाषा स्पष्ट, परिष्कृत और पेशेवर रखें।",
        "Detailed": "विस्तृत जानकारी दें और महत्वपूर्ण तर्क समझाएँ।",
        "Beginner-friendly": "सरल भाषा का उपयोग करें और अपरिचित शब्दों को समझाएँ।",
        "Structured": "उत्तर को स्पष्ट शीर्षकों वाले खंडों में प्रस्तुत करें।",
    },
    "Hinglish": {
        "Professional": "Language ko polished, clear aur professional rakhein.",
        "Detailed": "Comprehensive detail dein aur important reasoning samjhayen.",
        "Beginner-friendly": "Simple language use karein aur unfamiliar terms define karein.",
        "Structured": "Response ko clearly labeled sections mein present karein.",
    },
}

TEMPLATES = {
    "English": """Act as {role}.

## Background and Context
{prompt}

## Task
Preserve the user's original meaning and intent. Clarify the request above in English, translating only where needed to match the selected output language. Tailor the instructions to the {category} context.

## Requirements
- Address the primary goal directly.
- Organize the instructions logically.
- Include relevant examples or evidence where useful.
- Identify assumptions or important qualifications.
- Prioritize correctness, usefulness, and clarity.

## Output Format
Request a structured response with a brief summary, logically ordered steps, key recommendations or findings, and a concise conclusion.

## Style and Constraints
- {style}
- Do not add unsupported facts or change the user's intent.
- Keep names, code, and identifiers unchanged.
- Ask for missing critical information only when it is essential.""",
    "Hindi": """आप {role} की भूमिका निभाएँ।

## पृष्ठभूमि और संदर्भ
{prompt}

## कार्य
उपयोगकर्ता के मूल अर्थ और उद्देश्य को बनाए रखें। ऊपर दिए गए अनुरोध को स्पष्ट हिंदी निर्देशों में सुधारें और {category} संदर्भ के अनुसार ढालें।

## आवश्यकताएँ
- मुख्य उद्देश्य को सीधे पूरा करें।
- निर्देशों को तार्किक क्रम में व्यवस्थित करें।
- उपयोगी होने पर उदाहरण या प्रमाण शामिल करें।
- मान्यताओं और महत्वपूर्ण सीमाओं को स्पष्ट करें।
- सटीकता, उपयोगिता और स्पष्टता को प्राथमिकता दें।

## आउटपुट प्रारूप
उत्तर में संक्षिप्त सारांश, क्रमबद्ध चरण, मुख्य सुझाव या निष्कर्ष और छोटा समापन माँगें।

## शैली और सीमाएँ
- {style}
- बिना आधार के तथ्य न जोड़ें और उपयोगकर्ता का उद्देश्य न बदलें।
- नाम, कोड और पहचानकर्ताओं को यथावत रखें।
- आवश्यक जानकारी छूटने पर ही प्रश्न पूछें।""",
    "Hinglish": """Aap {role} ki bhoomika nibhayein.

## Background aur Context
{prompt}

## Task
User ka original meaning aur intent bilkul preserve karein. Upar diye gaye request ko clear Hinglish instructions mein improve karein aur {category} context ke hisaab se banayein.

## Requirements
- Main goal ko seedhe address karein.
- Instructions ko logical order mein organize karein.
- Useful ho to relevant examples ya evidence shamil karein.
- Assumptions aur important limitations ko clear karein.
- Correctness, usefulness aur clarity ko priority dein.

## Output Format
Response mein short summary, logically ordered steps, key recommendations ya findings, aur concise conclusion maangein.

## Style aur Constraints
- {style}
- Unsupported facts add na karein aur user ka intent change na karein.
- Names, code aur identifiers ko unchanged rakhein.
- Sirf tab clarification maangein jab critical information missing ho.""",
}


def local_improve(prompt, category, style, language="English"):
    language = language if language in TEMPLATES else "English"
    clean = prompt.strip()
    role = CATEGORY_ROLES[language].get(category, CATEGORY_ROLES[language]["General"])
    style_instruction = STYLE_INSTRUCTIONS[language].get(
        style,
        STYLE_INSTRUCTIONS[language]["Professional"],
    )
    improved = TEMPLATES[language].format(
        role=role,
        prompt=clean,
        category=category,
        style=style_instruction,
    )
    explanations = {
        "English": "The original meaning was preserved and the prompt was organized with a role, context, task, output format, and constraints.",
        "Hindi": "मूल अर्थ बनाए रखते हुए प्रॉम्प्ट में भूमिका, संदर्भ, कार्य, आउटपुट प्रारूप और सीमाएँ व्यवस्थित की गई हैं।",
        "Hinglish": "Original intent ko preserve karke prompt mein role, context, task, output format aur constraints add kiye gaye hain.",
    }
    return {
        "improved_prompt": improved,
        "explanation": explanations[language],
        "language": language,
    }


def improve_prompt(prompt, category, style, language="English"):
    language = language if language in LANGUAGE_INSTRUCTIONS else "English"
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return local_improve(prompt, category, style, language)

    try:
        import requests
        system = (
            "You improve prompts for AI systems. Preserve the user's original intent and meaning; "
            "do not translate unless translation is needed to satisfy the selected output language. "
            f"{LANGUAGE_INSTRUCTIONS[language]} Keep names, code, and identifiers unchanged."
        )
        payload = {
            "contents": [{
                "parts": [{
                    "text": (
                        f"{system}\n\nCategory: {category}\nStyle: {style}\n"
                        f"Output language: {language}\nOriginal prompt:\n{prompt}"
                    )
                }]
            }],
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
        response = requests.post(url, json=payload, timeout=20)
        response.raise_for_status()
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
        if text:
            return {
                "improved_prompt": text,
                "explanation": "The prompt was refined while preserving its intent and applying the selected output language.",
                "language": language,
            }
    except Exception:
        pass
    return local_improve(prompt, category, style, language)

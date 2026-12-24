// Search words are cleaned before they reach the database, and common everyday
// phrases are understood without calling the paid AI service.

/** Letters, numbers, spaces and hyphens only, so a word can never act as part of a database filter. */
export const cleanTerm = (value: unknown): string =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);

export const cleanTerms = (values: unknown, limit = 8): string[] => {
  const list = Array.isArray(values) ? values : [];
  return [...new Set(list.map(cleanTerm).filter((term) => term.length >= 2))].slice(0, limit);
};

export const CATEGORIES = ["doctors", "specializations", "labs_tests", "hospitals", "nurses", "surgeries"];

const SYNONYMS: Array<[string[], string[]]> = [
  [["heart doctor", "heart specialist", "dil ka doctor", "heart pain", "chest pain"], ["cardiologist", "cardiology", "cardiac"]],
  [["skin doctor", "skin specialist"], ["dermatologist"]],
  [["child doctor", "bachon ka doctor"], ["pediatrician"]],
  [["bone doctor", "haddi"], ["orthopedic"]],
  [["sugar doctor", "diabetes specialist"], ["endocrinologist", "diabetologist"]],
  [["brain doctor", "dimagh"], ["neurologist"]],
  [["women doctor", "lady doctor"], ["gynecologist"]],
  [["eye doctor"], ["ophthalmologist"]],
  [["teeth doctor"], ["dentist"]],
  [["chest doctor", "lungs doctor"], ["pulmonologist"]],
  [["stomach doctor", "pet ka doctor"], ["gastroenterologist"]],
  [["kidney doctor", "gurde"], ["nephrologist"]],
  [["sugar test", "diabetes test"], ["hba1c", "blood sugar", "glucose"]],
  [["blood test"], ["cbc", "complete blood count", "hemoglobin"]],
  [["liver test"], ["lft", "liver function"]],
  [["kidney test"], ["kft", "creatinine", "urea"]],
  [["thyroid test"], ["tsh", "thyroid"]],
  [["cbc"], ["complete blood count"]],
  [["ecg"], ["electrocardiogram"]],
  [["mri"], ["magnetic resonance"]],
  [["ct scan"], ["computed tomography"]],
  [["nurse", "nursing"], ["home nursing", "patient care"]],
];

/** Everyday phrases mapped to medical words, used when the AI service is not consulted. */
export const basicKeywords = (query: string): string[] => {
  const text = cleanTerm(query);
  const extra = SYNONYMS.filter(([phrases]) => phrases.some((phrase) => text.includes(phrase))).flatMap(([, words]) => words);
  return cleanTerms([text, ...extra]);
};

const STRINGS: Record<string, Record<string, string>> = {
  en: { loading: "Loading data...", loaded: "loaded", fuel: "Fuel" },
  ne: { loading: "डाटा लोड हुँदैछ...", loaded: "लोड भयो", fuel: "इन्धन" },
};

export function lang(): string { return localStorage.getItem("sitapaila_lang") || "en"; }
export function setLang(l: string) { localStorage.setItem("sitapaila_lang", l); }
export function t(key: string): string { return (STRINGS[lang()] || STRINGS.en)[key] || key; }

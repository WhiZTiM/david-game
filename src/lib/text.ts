export type Language = "en" | "nl";

/** Words in English, with Dutch where we have it. */
export interface Text {
  en: string;
  nl?: string;
}

export interface LocalText {
  text: string;
  language: Language;
}

/** Missing Dutch falls back to English, and says so, to pick the right voice. */
export function localize(text: Text, language: Language): LocalText {
  return language === "nl" && text.nl !== undefined
    ? { text: text.nl, language: "nl" }
    : { text: text.en, language: "en" };
}

/** Adds the child's name to a phrase: "Well done" → "Well done, Sam!" */
export function withName(phrase: string, name: string): string {
  return name ? `${phrase}, ${name}!` : `${phrase}!`;
}

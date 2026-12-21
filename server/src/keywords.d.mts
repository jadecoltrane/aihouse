export declare const ESCALATION_KEYWORDS: string[];
export declare const APPEARANCE_WORDS: { zh: string[]; en: string[] };
export declare const SENSITIVE_WORDS: string[];
export declare const RISK_KEYWORDS: Record<string, { zh: string[]; en: string[]; paths: RegExp[] }>;
export declare const HANDBOOK_KEYWORDS: Record<string, { words: string[]; paths: RegExp[] }>;
export declare const SENSITIVE_PATHS: RegExp[];
export declare function wordsPattern(list: string[]): RegExp;

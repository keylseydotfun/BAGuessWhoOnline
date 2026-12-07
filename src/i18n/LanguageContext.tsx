import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ChatMessage, Language } from '../types';
import { TRANSLATIONS, interpolate, type TranslationKey } from './translations';

const LANG_STORAGE_KEY = 'ba_guess_who_lang';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  formatError: (
    code?: string,
    params?: Record<string, string | number>,
    fallback?: string
  ) => string;
  formatSystemMessage: (msg: ChatMessage) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ja' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'ja' ? 'ja' : 'en';
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      const dict = TRANSLATIONS[lang];
      const tpl = dict[key] ?? TRANSLATIONS.en[key] ?? String(key);
      return interpolate(tpl, params);
    },
    [lang]
  );

  const formatError = useCallback(
    (code?: string, params?: Record<string, string | number>, fallback?: string) => {
      if (code) {
        const key = `err_${code}` as TranslationKey;
        const dict = TRANSLATIONS[lang];
        if (key in dict) {
          return interpolate(dict[key], params);
        }
      }
      return fallback || t('appTitle');
    },
    [lang, t]
  );

  const formatSystemMessage = useCallback(
    (msg: ChatMessage) => {
      if (!msg.msgKey) return msg.text;
      const key = `sys_${msg.msgKey}` as TranslationKey;
      const dict = TRANSLATIONS[lang];
      if (key in dict) {
        const params = { ...(msg.msgParams || {}) };
        if (lang === 'ja' && params.charNameJp) {
          params.char = params.charNameJp;
        } else if (params.charName) {
          params.char = params.charName;
        }
        return interpolate(dict[key], params);
      }
      return msg.text;
    },
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, formatError, formatSystemMessage }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

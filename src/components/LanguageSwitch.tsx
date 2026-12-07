import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export const LanguageSwitch: React.FC = () => {
  const { lang, setLang } = useLanguage();

  return (
    <div className="lang-switch" role="group" aria-label="Language switcher">
      <button
        type="button"
        className={lang === 'en' ? 'is-active' : ''}
        onClick={() => setLang('en')}
      >
        EN
      </button>
      <button
        type="button"
        className={lang === 'ja' ? 'is-active' : ''}
        onClick={() => setLang('ja')}
      >
        JP
      </button>
    </div>
  );
};

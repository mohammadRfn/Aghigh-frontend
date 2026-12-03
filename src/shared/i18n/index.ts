import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import en from './en.json';
import fa from './fa.json';
const init = localStorage.getItem('aghigh.lang') === 'en' ? 'en' : 'fa';
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fa: { translation: fa } },
  lng: init,
  fallbackLng: 'en',
  keySeparator: false,
  interpolation: { escapeValue: false },
});
function apply(lang: string) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  localStorage.setItem('aghigh.lang', lang);
}
apply(init);
i18n.on('languageChanged', apply);
export function useText() {
  const { i18n: instance } = useTranslation();
  return (key: keyof typeof en) => instance.t(key);
}
export function toggleLanguage() {
  void i18n.changeLanguage(i18n.language === 'fa' ? 'en' : 'fa');
}
export function date(value: string) {
  return new Intl.DateTimeFormat(i18n.language === 'fa' ? 'fa-IR-u-ca-persian' : 'en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

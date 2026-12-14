// The Uplift plans (v1.30.0): one catalogue, read by /plan, /brief and /referral.
// Prices are in euro. Premium and Max are monthly, the code alone is one payment.

import { t } from '../i18n.js';

export const CONTACT_EMAIL = 'signtouplift@gmail.com';
// The public partner code of the founder campaign.
export const PARTNER_CODE = 'UP-1ED82';
export const PLAN_KEYS = ['free', 'premium', 'max', 'code'];

export const PLANS = {
  free: { key: 'free', price: 0, sites: 1, monthly: true, code: false },
  premium: { key: 'premium', price: 24.99, sites: 5, monthly: true, code: true },
  max: { key: 'max', price: 49.99, sites: null, monthly: true, code: true },
  code: { key: 'code', price: 19, sites: 0, monthly: false, code: true },
};

export function planOf(key) {
  return PLANS[String(key ?? '').toLowerCase()] ?? PLANS.free;
}

// "24.99 EUR", with a comma in German.
export function priceText(lang, price) {
  const number = Number(price ?? 0);
  if (!number) return t(lang, 'plan.freePrice');
  const shown = lang === 'de' ? number.toFixed(2).replace('.', ',') : number.toFixed(2);
  return `${shown} EUR`;
}

export function sitesText(lang, key) {
  return t(lang, `plan.sites.${planOf(key).key}`);
}

// One line per plan: the name, the price and what it includes.
export function planLine(lang, key) {
  const plan = planOf(key);
  const sites = sitesText(lang, plan.key);
  if (plan.key === 'free') return t(lang, 'plan.line.free', { sites });
  const price = plan.monthly
    ? t(lang, 'plan.perMonth', { price: priceText(lang, plan.price) })
    : t(lang, 'plan.once', { price: priceText(lang, plan.price) });
  return t(lang, `plan.line.${plan.key}`, { price, sites });
}

// True for a code shaped like UP-1ED82. Spaces and case do not matter.
export function codeValid(code) {
  return /^UP-[A-Z0-9]{5}$/.test(cleanCode(code));
}

export function cleanCode(code) {
  return String(code ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

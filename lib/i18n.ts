import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next, { TFunction } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { LanguageCode } from '@/types';
import { LANGUAGES } from '@/constants/i18n';
import { supabase } from '@/lib/supabase';

import enCommon from '@/locales/en/common.json';
import enCustomer from '@/locales/en/customer.json';
import enManufacturer from '@/locales/en/manufacturer.json';
import enSupplier from '@/locales/en/supplier.json';

import hiCommon from '@/locales/hi/common.json';
import hiCustomer from '@/locales/hi/customer.json';
import hiManufacturer from '@/locales/hi/manufacturer.json';
import hiSupplier from '@/locales/hi/supplier.json';

import mrCommon from '@/locales/mr/common.json';
import mrCustomer from '@/locales/mr/customer.json';
import mrManufacturer from '@/locales/mr/manufacturer.json';
import mrSupplier from '@/locales/mr/supplier.json';

import guCommon from '@/locales/gu/common.json';
import guCustomer from '@/locales/gu/customer.json';
import guManufacturer from '@/locales/gu/manufacturer.json';
import guSupplier from '@/locales/gu/supplier.json';

import taCommon from '@/locales/ta/common.json';
import taCustomer from '@/locales/ta/customer.json';
import taManufacturer from '@/locales/ta/manufacturer.json';
import taSupplier from '@/locales/ta/supplier.json';

import teCommon from '@/locales/te/common.json';
import teCustomer from '@/locales/te/customer.json';
import teManufacturer from '@/locales/te/manufacturer.json';
import teSupplier from '@/locales/te/supplier.json';

export const LANGUAGE_STORAGE_KEY = '@picklepro_language';

export const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'hi', 'mr', 'gu', 'ta', 'te'];

export function isSupportedLanguage(value: unknown): value is LanguageCode {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as string[]).includes(value);
}

const buildLanguageBundle = (
  common: typeof enCommon,
  customer: typeof enCustomer,
  manufacturer: typeof enManufacturer,
  supplier: typeof enSupplier
) => ({
  common,
  customer,
  manufacturer,
  supplier,
  translation: {
    ...common,
    common,
    customer,
    manufacturer,
    supplier,
  },
});

export const resources = {
  en: buildLanguageBundle(enCommon, enCustomer, enManufacturer, enSupplier),
  hi: buildLanguageBundle(hiCommon, hiCustomer, hiManufacturer, hiSupplier),
  mr: buildLanguageBundle(mrCommon, mrCustomer, mrManufacturer, mrSupplier),
  gu: buildLanguageBundle(guCommon, guCustomer, guManufacturer, guSupplier),
  ta: buildLanguageBundle(taCommon, taCustomer, taManufacturer, taSupplier),
  te: buildLanguageBundle(teCommon, teCustomer, teManufacturer, teSupplier),
} as const;

if (!i18next.isInitialized) {
  i18next.use(initReactI18next).init({
    resources,
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    defaultNS: 'translation',
    ns: ['translation', 'common', 'customer', 'manufacturer', 'supplier'],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

export async function loadSavedLanguage(): Promise<LanguageCode | null> {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(saved)) {
      return saved;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistLanguageLocally(lang: LanguageCode): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write failure on restricted environments
  }
}

export async function applyI18nLanguage(lang: LanguageCode): Promise<void> {
  const safeLang: LanguageCode = isSupportedLanguage(lang) ? lang : 'en';
  if (i18next.language !== safeLang) {
    await i18next.changeLanguage(safeLang);
  }
}

export async function syncLanguagePreferenceToUserMetadata(lang: LanguageCode): Promise<void> {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
      await supabase.auth.updateUser({
        data: { preferred_language: lang },
      });
    }
  } catch {
    // Never interrupt active session or navigation if metadata sync fails
  }
}

export function getLanguageDisplayName(lang: LanguageCode): string {
  const found = LANGUAGES.find((item) => item.code === lang);
  return found ? found.nativeName : 'English';
}

export function translateStatus(status: string): string;
export function translateStatus(t: TFunction, status: string): string;
export function translateStatus(tOrStatus: TFunction | string, maybeStatus?: string): string {
  const translateFn =
    typeof tOrStatus === 'function' ? tOrStatus : i18next.t.bind(i18next);
  const raw = (typeof tOrStatus === 'function' ? maybeStatus : tOrStatus) ?? '';
  const key = raw.trim().toUpperCase();
  return translateFn(`statuses.${key}`, { defaultValue: raw });
}

export function translateCategory(category: string): string;
export function translateCategory(t: TFunction, category: string): string;
export function translateCategory(tOrCategory: TFunction | string, maybeCategory?: string): string {
  const translateFn =
    typeof tOrCategory === 'function' ? tOrCategory : i18next.t.bind(i18next);
  const raw = (typeof tOrCategory === 'function' ? maybeCategory : tOrCategory) ?? '';
  return translateFn(`categories.${raw}`, { defaultValue: raw });
}

export const PRODUCT_NAME_TRANSLATIONS: Record<string, Record<LanguageCode, string>> = {
  'Andhra Avakaya': {
    en: 'Andhra Avakaya',
    hi: 'आंध्र आवाकाया',
    mr: 'आंध्र आवकाया',
    gu: 'આંધ્ર આવકાયા',
    ta: 'ஆந்திரா அவாகயா',
    te: 'ఆంధ్రా ఆవకాయ పచ్చడి',
  },
  'Andhra Avakaya Mango Pickle': {
    en: 'Andhra Avakaya Mango Pickle',
    hi: 'आंध्र आवाकाया आम का अचार',
    mr: 'आंध्र आवकाया आंबा लोणचे',
    gu: 'આંધ્ર આવકાયા કેરીનું અથાણું',
    ta: 'ஆந்திரா அவாகயா மாங்காய் ஊறுகாய்',
    te: 'ఆంధ్రా ఆవకాయ పచ్చడి',
  },
  'Magaya Pickle': {
    en: 'Magaya Pickle',
    hi: 'मागाया अचार',
    mr: 'मागाया लोणचे',
    gu: 'માગાયા અથાણું',
    ta: 'மாகாயா ஊறுகாய்',
    te: 'మాగాయ పచ్చడి',
  },
  'Sweet Mango Pickle': {
    en: 'Sweet Mango Pickle',
    hi: 'मीठा आम का अचार',
    mr: 'गोड आंबा लोणचे',
    gu: 'મીઠી કેરીનું અથાણું',
    ta: 'இனிப்பு மாங்காய் ஊறுகாய்',
    te: 'తీపి మామిడి పచ్చడి',
  },
  'Mango Thokku': {
    en: 'Mango Thokku',
    hi: 'आम थोक्कु',
    mr: 'आंबा थोक्कु',
    gu: 'કેરી થોક્કુ',
    ta: 'மாங்காய் தொக்கு',
    te: 'మామిడి తొక్కు పచ్చడి',
  },
  'Cut Mango Pickle': {
    en: 'Cut Mango Pickle',
    hi: 'कटे हुए आम का अचार',
    mr: 'कापलेले आंबा लोणचे',
    gu: 'કટ કેરીનું અથાણું',
    ta: 'நறுக்கிய மாங்காய் ஊறுகாய்',
    te: 'మామిడి ముక్కల పచ్చడి',
  },
  'Garlic Mango Pickle': {
    en: 'Garlic Mango Pickle',
    hi: 'लहसुन आम का अचार',
    mr: 'लसूण आंबा लोणचे',
    gu: 'લસણ કેરીનું અથાણું',
    ta: 'பூண்டு மாங்காய் ஊறுகாய்',
    te: 'వెల్లుల్లి మామిడి పచ్చడి',
  },
  'Ripe Mango Pickle': {
    en: 'Ripe Mango Pickle',
    hi: 'पके आम का अचार',
    mr: 'पिकलेला आंबा लोणचे',
    gu: 'પાકી કેરીનું અથાણું',
    ta: 'பழுத்த மாங்காய் ஊறுகாய்',
    te: 'పండిన మామిడి పచ్చడి',
  },
  'Mango Ginger Pickle': {
    en: 'Mango Ginger Pickle',
    hi: 'आम अदरक का अचार',
    mr: 'आंबेहळद लोणचे',
    gu: 'આંબા આદુ અથાણું',
    ta: 'மாங்காய் இஞ்சி ஊறுகாய்',
    te: 'మామిడి అల్లం పచ్చడి',
  },
  'Classic Lemon Pickle': {
    en: 'Classic Lemon Pickle',
    hi: 'क्लासिक नींबू का अचार',
    mr: 'क्लासिक लिंबू लोणचे',
    gu: 'ક્લાસિક લીંબુ અથાણું',
    ta: 'கிளாசிக் எலுமிச்சை ஊறுகாய்',
    te: 'క్లాసిక్ నిమ్మకాయ పచ్చడి',
  },
  'Spicy Lemon Pickle': {
    en: 'Spicy Lemon Pickle',
    hi: 'तीखा नींबू का अचार',
    mr: 'तिखट लिंबू लोणचे',
    gu: 'તીખું લીંબુ અથાણું',
    ta: 'காரமான எலுமிச்சை ஊறுகாய்',
    te: 'కారపు నిమ్మకాయ పచ్చడి',
  },
  'Sweet Lemon Pickle': {
    en: 'Sweet Lemon Pickle',
    hi: 'मीठा नींबू का अचार',
    mr: 'गोड लिंबू लोणचे',
    gu: 'મીઠું લીંબુ અથાણું',
    ta: 'இனிப்பு எலுமிச்சை ஊறுகாய்',
    te: 'తీపి నిమ్మకాయ పచ్చడి',
  },
  'Lime Pickle': {
    en: 'Lime Pickle',
    hi: 'नींबू अचार',
    mr: 'लिंबू लोणचे',
    gu: 'લીંબુ અથાણું',
    ta: 'எலுமிச்சை ஊறுகாய்',
    te: 'నిమ్మకాయ పచ్చడి',
  },
  'Orange Peel Pickle': {
    en: 'Orange Peel Pickle',
    hi: 'संतरे के छिलके का अचार',
    mr: 'संत्र्याच्या सालीचे लोणचे',
    gu: 'સંતરાની છાલનું અથાણું',
    ta: 'ஆரஞ்சு தோல் ஊறுகாய்',
    te: 'నారింజ తొక్క పచ్చడి',
  },
  'Citron Pickle': {
    en: 'Citron Pickle',
    hi: 'गलगल का अचार',
    mr: 'महालुंग लोणचे',
    gu: 'બીજોરાનું અથાણું',
    ta: 'நார்த்தங்காய் ஊறுகாய்',
    te: 'దబ్బకాయ పచ్చడి',
  },
  'Green Chilli Pickle': {
    en: 'Green Chilli Pickle',
    hi: 'हरी मिर्च का अचार',
    mr: 'हिरवी मिरची लोणचे',
    gu: 'લીલા મરચાનું અથાણું',
    ta: 'பச்சை மிளகாய் ஊறுகாய்',
    te: 'పచ్చిమిర్చి పచ్చడి',
  },
  'Red Chilli Pickle': {
    en: 'Red Chilli Pickle',
    hi: 'लाल मिर्च का अचार',
    mr: 'लाल मिरची लोणचे',
    gu: 'લાલ મરચાનું અથાણું',
    ta: 'சிவப்பு மிளகாய் ஊறுகாய்',
    te: 'ఎర్ర మిరపకాయ పచ్చడి',
  },
  'Pandu Mirchi Pickle': {
    en: 'Pandu Mirchi Pickle',
    hi: 'पक्की लाल मिर्च का अचार',
    mr: 'पिकलेली लाल मिरची लोणचे',
    gu: 'પાકા લાલ મરચાનું અથાણું',
    ta: 'பழுத்த மிளகாய் ஊறுகாய்',
    te: 'పండుమిర్చి పచ్చడి',
  },
  'Stuffed Chilli Pickle': {
    en: 'Stuffed Chilli Pickle',
    hi: 'भरवां मिर्च का अचार',
    mr: 'भरलेली मिरची लोणचे',
    gu: 'ભરેલા મરચાનું અથાણું',
    ta: 'மசாலா அடைத்த மிளகாய் ஊறுகாய்',
    te: 'మసాలా మిరపకాయ పచ్చడి',
  },
  'Curd Chilli Pickle': {
    en: 'Curd Chilli Pickle',
    hi: 'दही मिर्च का अचार',
    mr: 'दही मिरची लोणचे',
    gu: 'દહીં મરચાનું અથાણું',
    ta: 'மோர் மிளகாய் ஊறுகாய்',
    te: 'ఊర మిరపకాయల పచ్చడి',
  },
  'Andhra Tomato Pickle': {
    en: 'Andhra Tomato Pickle',
    hi: 'आंध्र टमाटर का अचार',
    mr: 'आंध्र टोमॅटो लोणचे',
    gu: 'આંધ્ર ટમેટા અથાણું',
    ta: 'ஆந்திரா தக்காளி ஊறுகாய்',
    te: 'ఆంధ్రా టొమాటో పచ్చడి',
  },
  'Tomato Pickle': {
    en: 'Tomato Pickle',
    hi: 'टमाटर का अचार',
    mr: 'टोमॅटो लोणचे',
    gu: 'ટમેટા અથાણું',
    ta: 'தக்காளி ஊறுகாய்',
    te: 'టొమాటో పచ్చడి',
  },
  'Lemon Pickle': {
    en: 'Lemon Pickle',
    hi: 'नींबू का अचार',
    mr: 'लिंबू लोणचे',
    gu: 'લીંબુ અથાણું',
    ta: 'எலுமிச்சை ஊறுகாய்',
    te: 'నిమ్మకాయ పచ్చడి',
  },
  'Carrot Pickle': {
    en: 'Carrot Pickle',
    hi: 'गाजर का अचार',
    mr: 'गाजर लोणचे',
    gu: 'ગાજરનું અથાણું',
    ta: 'கேரட் ஊறுகாய்',
    te: 'క్యారెట్ పచ్చడి',
  },
  'Garlic Pickle': {
    en: 'Garlic Pickle',
    hi: 'लहसुन का अचार',
    mr: 'लसूण लोणचे',
    gu: 'લસણ અથાણું',
    ta: 'பூண்டு ஊறுகாய்',
    te: 'వెల్లుల్లి పచ్చడి',
  },
  'Ginger Pickle': {
    en: 'Ginger Pickle',
    hi: 'अदरक का अचार',
    mr: 'आले लोणचे',
    gu: 'આદુ અથાણું',
    ta: 'இஞ்சி ஊறுகாய்',
    te: 'అల్లం పచ్చడి',
  },
  'Onion Pickle': {
    en: 'Onion Pickle',
    hi: 'प्याज का अचार',
    mr: 'कांदा लोणचे',
    gu: 'ડુંગળી અથાણું',
    ta: 'வெங்காய ஊறுகாய்',
    te: 'ఉల్లిపాయ పచ్చడి',
  },
  'Cucumber Pickle': {
    en: 'Cucumber Pickle',
    hi: 'खीरे का अचार',
    mr: 'काकडी लोणचे',
    gu: 'કાકડીનું અથાણું',
    ta: 'வெள்ளரிக்காய் ஊறுகாய்',
    te: 'దోసకాయ పచ్చడి',
  },
  'Mixed Vegetable Pickle': {
    en: 'Mixed Vegetable Pickle',
    hi: 'मिक्स वेज अचार',
    mr: 'मिश्र भाजी लोणचे',
    gu: 'મિક્સ શાકભાજી અથાણું',
    ta: 'கலவை காய்கறி ஊறுகாய்',
    te: 'మిక్స్డ్ వెజిటబుల్ పచ్చడి',
  },
  'Beetroot Pickle': {
    en: 'Beetroot Pickle',
    hi: 'चुकंदर का अचार',
    mr: 'बीट लोणचे',
    gu: 'બીટનું અથાણું',
    ta: 'பீட்ரூட் ஊறுகாய்',
    te: 'బీట్‌రూట్ పచ్చడి',
  },
  'Radish Pickle': {
    en: 'Radish Pickle',
    hi: 'मूली का अचार',
    mr: 'मुळा लोणचे',
    gu: 'મૂળાનું અથાણું',
    ta: 'முள்ளங்கி ஊறுகாய்',
    te: 'ముల్లంగి పచ్చడి',
  },
  'Cauliflower Pickle': {
    en: 'Cauliflower Pickle',
    hi: 'गोभी का अचार',
    mr: 'फ्लॉवर लोणचे',
    gu: 'ફૂલકોબી અથાણું',
    ta: 'பூக்கோசு ஊறுகாய்',
    te: 'కాలీఫ్లవర్ పచ్చడి',
  },
  'Gongura Pickle': {
    en: 'Gongura Pickle',
    hi: 'गोंगूरा अचार',
    mr: 'गोंगूरा लोणचे',
    gu: 'ગોંગુરા અથાણું',
    ta: 'கோங்குரா ஊறுகாய்',
    te: 'గోంగూర పచ్చడి',
  },
  'Gongura Garlic Pickle': {
    en: 'Gongura Garlic Pickle',
    hi: 'गोंगूरा लहसुन अचार',
    mr: 'गोंगूरा लसूण लोणचे',
    gu: 'ગોંગુરા લસણ અથાણું',
    ta: 'கோங்குரா பூண்டு ஊறுகாய்',
    te: 'గోంగూర వెల్లుల్లి పచ్చడి',
  },
  'Gongura Mango Pickle': {
    en: 'Gongura Mango Pickle',
    hi: 'गोंगूरा आम अचार',
    mr: 'गोंगूरा आंबा लोणचे',
    gu: 'ગોંગુરા કેરી અથાણું',
    ta: 'கோங்குரா மாங்காய் ஊறுகாய்',
    te: 'గోంగూర మామిడి పచ్చడి',
  },
  'Curry Leaves Pickle': {
    en: 'Curry Leaves Pickle',
    hi: 'कढ़ी पत्ता अचार',
    mr: 'कढीपत्ता लोणचे',
    gu: 'મીઠા લીમડાનું અથાણું',
    ta: 'கறிவேப்பிலை ஊறுகாய்',
    te: 'కరివేపాకు పచ్చడి',
  },
  'Coriander Pickle': {
    en: 'Coriander Pickle',
    hi: 'धनिया का अचार',
    mr: 'कोथिंबीर लोणचे',
    gu: 'કોથમીર અથાણું',
    ta: 'கொத்தமல்லி ஊறுகாய்',
    te: 'కొత్తిమీర పచ్చడి',
  },
  'Mint Pickle': {
    en: 'Mint Pickle',
    hi: 'पुदीना अचार',
    mr: 'पुदिना लोणचे',
    gu: 'ફુદીના અથાણું',
    ta: 'புதினா ஊறுகாய்',
    te: 'పుదీనా పచ్చడి',
  },
  'Tamarind Pickle': {
    en: 'Tamarind Pickle',
    hi: 'इमली का अचार',
    mr: 'चिंचेचे लोणचे',
    gu: 'આમલીનું અથાણું',
    ta: 'புளி ஊறுகாய்',
    te: 'చింతపండు పచ్చడి',
  },
  'Drumstick Pickle': {
    en: 'Drumstick Pickle',
    hi: 'सहजन का अचार',
    mr: 'शेवग्याच्या शेंगांचे लोणचे',
    gu: 'સરગવાનું અથાણું',
    ta: 'முருங்கைக்காய் ஊறுகாய்',
    te: 'మునగకాయ పచ్చడి',
  },
  'Amla Heritage Pickle': {
    en: 'Amla Heritage Pickle',
    hi: 'पारंपरिक आंवला अचार',
    mr: 'पारंपारिक आवळा लोणचे',
    gu: 'પારંપરિક આમળા અથાણું',
    ta: 'பாரம்பரிய நெல்லிக்காய் ஊறுகாய்',
    te: 'ఉసిరికాయ సాంప్రదాయ పచ్చడి',
  },
  'Amla Pickle': {
    en: 'Amla Pickle',
    hi: 'आंवला का अचार',
    mr: 'आवळा लोणचे',
    gu: 'આમળા અથાણું',
    ta: 'நெல்லிக்காய் ஊறுகாய்',
    te: 'ఉసిరికాయ పచ్చడి',
  },
  'Jackfruit Pickle': {
    en: 'Jackfruit Pickle',
    hi: 'कटहल का अचार',
    mr: 'फणस लोणचे',
    gu: 'ફણસનું અથાણું',
    ta: 'பலாக்காய் ஊறுகாய்',
    te: 'పనసకాయ పచ్చడి',
  },
  'Gooseberry Pickle': {
    en: 'Gooseberry Pickle',
    hi: 'आंवला अचार',
    mr: 'आवळा लोणचे',
    gu: 'આમળા અથાણું',
    ta: 'நெல்லிக்காய் ஊறுகாய்',
    te: 'ఉసిరికాయ పచ్చడి',
  },
  'Indian Olive Pickle': {
    en: 'Indian Olive Pickle',
    hi: 'जलपाई अचार',
    mr: 'भारतीय ऑलिव्ह लोणचे',
    gu: 'ભારતીય ઓલિવ અથાણું',
    ta: 'இந்திய ஆலிவ் ஊறுகாய்',
    te: 'జలపాయ పచ్చడి',
  },
  'Mixed Fruit Pickle': {
    en: 'Mixed Fruit Pickle',
    hi: 'मिक्स फ्रूट अचार',
    mr: 'मिश्र फळे लोणचे',
    gu: 'મિક્સ ફ્રૂટ અથાણું',
    ta: 'கலவை பழங்கள் ஊறுகாய்',
    te: 'మిశ్రమ పండ్ల పచ్చడి',
  },
  'Wood Apple Pickle': {
    en: 'Wood Apple Pickle',
    hi: 'बेल का अचार',
    mr: 'कवठ लोणचे',
    gu: 'કોઠું અથાણું',
    ta: 'விளாம்பழம் ஊறுகாய்',
    te: 'వెలగపండు పచ్చడి',
  },
  'Chicken Pickle': {
    en: 'Chicken Pickle',
    hi: 'चिकन अचार',
    mr: 'चिकन लोणचे',
    gu: 'ચિકન અથાણું',
    ta: 'கோழி ஊறுகாய்',
    te: 'చికెన్ పచ్చడి',
  },
  'Gongura Chicken Pickle': {
    en: 'Gongura Chicken Pickle',
    hi: 'गोंगूरा चिकन अचार',
    mr: 'गोंगूरा चिकन लोणचे',
    gu: 'ગોંગુરા ચિકન અથાણું',
    ta: 'கோங்குரா கோழி ஊறுகாய்',
    te: 'గోంగూర చికెన్ పచ్చడి',
  },
  'Boneless Chicken Pickle': {
    en: 'Boneless Chicken Pickle',
    hi: 'बोनलेस चिकन अचार',
    mr: 'बोनलेस चिकन लोणचे',
    gu: 'બોનલેસ ચિકન અથાણું',
    ta: 'எலும்பில்லாத கோழி ஊறுகாய்',
    te: 'బోన్లెస్ చికెన్ పచ్చడి',
  },
  'Mutton Pickle': {
    en: 'Mutton Pickle',
    hi: 'मटन अचार',
    mr: 'मटण लोणचे',
    gu: 'મટન અથાણું',
    ta: 'ஆட்டிறைச்சி ஊறுகாய்',
    te: 'మటన్ పచ్చడి',
  },
  'Prawn Pickle': {
    en: 'Prawn Pickle',
    hi: 'प्रॉन अचार',
    mr: 'कोळंबी लोणचे',
    gu: 'પ્ર્રોન અથાણું',
    ta: 'இறால் ஊறுகாய்',
    te: 'రొయ్యల పచ్చడి',
  },
  'Prawns Pickle': {
    en: 'Prawns Pickle',
    hi: 'प्रॉन अचार',
    mr: 'कोळंबी लोणचे',
    gu: 'પ્ર્રોન અથાણું',
    ta: 'இறால் ஊறுகாய்',
    te: 'రొయ్యల పచ్చడి',
  },
  'Fish Pickle': {
    en: 'Fish Pickle',
    hi: 'मछली अचार',
    mr: 'मासा लोणचे',
    gu: 'માછલી અથાણું',
    ta: 'மீன் ஊறுகாய்',
    te: 'చేపల పచ్చడి',
  },
  'Gongura Prawn Pickle': {
    en: 'Gongura Prawn Pickle',
    hi: 'गोंगूरा प्रॉन अचार',
    mr: 'गोंगूरा कोळंबी लोणचे',
    gu: 'ગોંગુરા પ્રોન અથાણું',
    ta: 'கோங்குரா இறால் ஊறுகாய்',
    te: 'గోంగూర రొయ్యల పచ్చడి',
  },
  'Usirikaya Niluva Pickle': {
    en: 'Usirikaya Niluva Pickle',
    hi: 'आंवला संरक्षित अचार',
    mr: 'आवळा टिकाऊ लोणचे',
    gu: 'આમળા સંરક્ષિત અથાણું',
    ta: 'நெல்லிக்காய் ஊறுகாய்',
    te: 'ఉసిరికాయ నిల్వ పచ్చడి',
  },
  'Kakarakaya Pickle': {
    en: 'Kakarakaya Pickle',
    hi: 'करेले का अचार',
    mr: 'कारले लोणचे',
    gu: 'કારેલાનું અથાણું',
    ta: 'பாகற்காய் ஊறுகாய்',
    te: 'కాకరకాయ పచ్చడి',
  },
  'Dosakaya Pickle': {
    en: 'Dosakaya Pickle',
    hi: 'दोसाकाया अचार',
    mr: 'दोसाकाया लोणचे',
    gu: 'દોસાકાયા અથાણું',
    ta: 'தோசக்காய் ஊறுகாய்',
    te: 'దోసకాయ పచ్చడి',
  },
  'Pulihora Gongura Pickle': {
    en: 'Pulihora Gongura Pickle',
    hi: 'पुलिहोरा गोंगूरा अचार',
    mr: 'पुलिहोरा गोंगूरा लोणचे',
    gu: 'પુલીહોરા ગોંગુરા અથાણું',
    ta: 'புளிஹோரா கோங்குரா ஊறுகாய்',
    te: 'పులిహోర గోంగూర పచ్చడి',
  },
  'Green Mango Thokku': {
    en: 'Green Mango Thokku',
    hi: 'कच्चे आम का थोक्कु',
    mr: 'कैरीचे थोक्कु',
    gu: 'કાચી કેરીનું થોક્કુ',
    ta: 'பச்சை மாங்காய் தொக்கு',
    te: 'పచ్చి మామిడి తొక్కు పచ్చడి',
  },
  'Nalla Karam Pickle': {
    en: 'Nalla Karam Pickle',
    hi: 'नल्ला कारम अचार',
    mr: 'नल्ला कारम लोणचे',
    gu: 'નલ્લા કારમ અથાણું',
    ta: 'நல்ல காரம் ஊறுகாய்',
    te: 'నల్ల కారం పచ్చడి',
  },
};

export function translateProductName(name: string, currentLang?: string): string {
  const lang = (currentLang && isSupportedLanguage(currentLang) ? currentLang : i18next.language) as LanguageCode;
  if (!name) return '';
  const trimmed = name.trim();
  const found = PRODUCT_NAME_TRANSLATIONS[trimmed];
  if (found && found[lang]) {
    return found[lang];
  }
  if (lang === 'te') {
    let result = trimmed;
    // Replace whole known phrases first
    result = result
      .replace(/Andhra Avakaya Mango Pickle/g, 'ఆంధ్రా ఆవకాయ పచ్చడి')
      .replace(/Andhra Avakaya/g, 'ఆంధ్రా ఆవకాయ పచ్చడి')
      .replace(/Usirikaya Niluva/g, 'ఉసిరికాయ నిల్వ')
      .replace(/Pandu Mirchi/g, 'పండుమిర్చి')
      .replace(/Nalla Karam/g, 'నల్ల కారం')
      .replace(/Curry Leaves/g, 'కరివేపాకు')
      .replace(/Green Mango Thokku/g, 'పచ్చి మామిడి తొక్కు పచ్చడి')
      .replace(/Mango Thokku/g, 'మామిడి తొక్కు పచ్చడి')
      .replace(/Mango Ginger/g, 'మామిడి అల్లం')
      .replace(/Amla Heritage/g, 'ఉసిరికాయ సాంప్రదాయ')
      .replace(/Indian Olive/g, 'జలపాయ')
      .replace(/Wood Apple/g, 'వెలగపండు')
      .replace(/Mixed Fruit/g, 'మిశ్రమ పండ్ల')
      .replace(/Orange Peel/g, 'నారింజ తొక్క')
      .replace(/Mixed Vegetable/g, 'మిక్స్డ్ వెజిటబుల్')
      .replace(/Stuffed Chilli/g, 'మసాలా మిరపకాయ')
      .replace(/Curd Chilli/g, 'ఊర మిరపకాయల')
      .replace(/Pulihora/g, 'పులిహోర')
      .replace(/Kakarakaya/g, 'కాకరకాయ')
      .replace(/Dosakaya/g, 'దోసకాయ')
      .replace(/Magaya/g, 'మాగాయ')
      .replace(/Prawns?/g, 'రొయ్యల')
      .replace(/Chicken/g, 'చికెన్')
      .replace(/Boneless/g, 'బోన్లెస్')
      .replace(/Mutton/g, 'మటన్')
      .replace(/Fish/g, 'చేపల')
      .replace(/Gongura/g, 'గోంగూర')
      .replace(/Mango/g, 'మామిడి')
      .replace(/Lemon/g, 'నిమ్మకాయ')
      .replace(/Lime/g, 'నిమ్మకాయ')
      .replace(/Citron/g, 'దబ్బకాయ')
      .replace(/Garlic/g, 'వెల్లుల్లి')
      .replace(/Ginger/g, 'అల్లం')
      .replace(/Tomato/g, 'టొమాటో')
      .replace(/Chilli/g, 'మిరపకాయ')
      .replace(/Amla/g, 'ఉసిరికాయ')
      .replace(/Gooseberry/g, 'ఉసిరికాయ')
      .replace(/Carrot/g, 'క్యారెట్')
      .replace(/Beetroot/g, 'బీట్‌రూట్')
      .replace(/Radish/g, 'ముల్లంగి')
      .replace(/Cauliflower/g, 'కాలీఫ్లవర్')
      .replace(/Onion/g, 'ఉల్లిపాయ')
      .replace(/Cucumber/g, 'దోసకాయ')
      .replace(/Drumstick/g, 'మునగకాయ')
      .replace(/Jackfruit/g, 'పనసకాయ')
      .replace(/Coriander/g, 'కొత్తిమీర')
      .replace(/Mint/g, 'పుదీనా')
      .replace(/Tamarind/g, 'చింతపండు')
      .replace(/Classic/g, 'క్లాసిక్')
      .replace(/Spicy/g, 'కారపు')
      .replace(/Sweet/g, 'తీపి')
      .replace(/Cut/g, 'ముక్కల')
      .replace(/Ripe/g, 'పండిన')
      .replace(/Green/g, 'పచ్చి')
      .replace(/Red/g, 'ఎర్ర')
      .replace(/Thokku/g, 'తొక్కు')
      .replace(/Pickle/g, 'పచ్చడి');
    return result;
  }
  if (lang === 'hi') {
    return trimmed
      .replace(/Pickle/g, 'अचार')
      .replace(/Chicken/g, 'चिकन')
      .replace(/Gongura/g, 'गोंगूरा')
      .replace(/Mango/g, 'आम')
      .replace(/Lemon/g, 'नींबू')
      .replace(/Garlic/g, 'लहसुन')
      .replace(/Ginger/g, 'अदरक')
      .replace(/Tomato/g, 'टमाटर')
      .replace(/Chilli/g, 'मिर्च')
      .replace(/Prawns?/g, 'प्रॉन')
      .replace(/Mutton/g, 'मटन')
      .replace(/Fish/g, 'मछली')
      .replace(/Amla/g, 'आंवला');
  }
  if (lang === 'mr') {
    return trimmed
      .replace(/Pickle/g, 'लोणचे')
      .replace(/Chicken/g, 'चिकन')
      .replace(/Gongura/g, 'गोंगूरा')
      .replace(/Mango/g, 'आंबा')
      .replace(/Lemon/g, 'लिंबू')
      .replace(/Garlic/g, 'लसूण')
      .replace(/Ginger/g, 'आले')
      .replace(/Tomato/g, 'टोमॅटो')
      .replace(/Chilli/g, 'मिरची')
      .replace(/Prawns?/g, 'कोळंबी')
      .replace(/Mutton/g, 'मटण')
      .replace(/Fish/g, 'मासा')
      .replace(/Amla/g, 'आवळा');
  }
  if (lang === 'gu') {
    return trimmed
      .replace(/Pickle/g, 'અથાણું')
      .replace(/Chicken/g, 'ચિકન')
      .replace(/Gongura/g, 'ગોંગુરા')
      .replace(/Mango/g, 'કેરીનું')
      .replace(/Lemon/g, 'લીંબુ')
      .replace(/Garlic/g, 'લસણ')
      .replace(/Ginger/g, 'આદુ')
      .replace(/Tomato/g, 'ટમેટા')
      .replace(/Chilli/g, 'મરચાનું')
      .replace(/Prawns?/g, 'પ્ર્રોન')
      .replace(/Mutton/g, 'મટન')
      .replace(/Fish/g, 'માછલી')
      .replace(/Amla/g, 'આમળા');
  }
  if (lang === 'ta') {
    return trimmed
      .replace(/Pickle/g, 'ஊறுகாய்')
      .replace(/Chicken/g, 'கோழி')
      .replace(/Gongura/g, 'கோங்குரா')
      .replace(/Mango/g, 'மாங்காய்')
      .replace(/Lemon/g, 'எலுமிச்சை')
      .replace(/Garlic/g, 'பூண்டு')
      .replace(/Ginger/g, 'இஞ்சி')
      .replace(/Tomato/g, 'தக்காளி')
      .replace(/Chilli/g, 'மிளகாய்')
      .replace(/Prawns?/g, 'இறால்')
      .replace(/Mutton/g, 'ஆட்டிறைச்சி')
      .replace(/Fish/g, 'மீன்')
      .replace(/Amla/g, 'நெல்லிக்காய்');
  }
  return trimmed;
}

export function translateWeight(weight: string, lang?: string): string {
  if (!weight) return '';
  const current = (lang || i18next.language) as LanguageCode;
  if (current === 'te') {
    return weight.replace(/g\b/g, 'గ్రా').replace(/kg\b/g, 'కిలో');
  }
  if (current === 'hi') {
    return weight.replace(/g\b/g, 'ग्रा').replace(/kg\b/g, 'किलो');
  }
  if (current === 'mr') {
    return weight.replace(/g\b/g, 'ग्रॅम').replace(/kg\b/g, 'किलो');
  }
  if (current === 'gu') {
    return weight.replace(/g\b/g, 'ગ્રા').replace(/kg\b/g, 'કિલો');
  }
  if (current === 'ta') {
    return weight.replace(/g\b/g, 'கி').replace(/kg\b/g, 'கிலோ');
  }
  return weight;
}

const SPICE_LEVEL_TRANSLATIONS: Record<string, Record<LanguageCode, string>> = {
  mild: {
    en: 'Mild',
    hi: 'हल्का तीखा',
    mr: 'सौम्य तिखट',
    gu: 'હળવું તીખું',
    ta: 'மிதமான காரம்',
    te: 'తక్కువ కారం',
  },
  medium: {
    en: 'Medium',
    hi: 'मध्यम तीखा',
    mr: 'मध्यम तिखट',
    gu: 'મધ્યમ તીખું',
    ta: 'நடுத்தர காரம்',
    te: 'మధ్యస్థ కారం',
  },
  spicy: {
    en: 'Spicy',
    hi: 'तीखा',
    mr: 'तिखट',
    gu: 'તીખું',
    ta: 'காரம்',
    te: 'కారం',
  },
  'extra spicy': {
    en: 'Extra spicy',
    hi: 'अति तीखा',
    mr: 'अति तिखट',
    gu: 'ખૂબ તીખું',
    ta: 'அதிக காரம்',
    te: 'అధిక కారం',
  },
};

export function translateSpiceLevel(
  tOrLevel: TFunction | string,
  maybeLevel?: string
): string {
  const raw = (typeof tOrLevel === 'function' ? maybeLevel : tOrLevel) ?? '';
  if (!raw) return '';
  const lang = (isSupportedLanguage(i18next.language) ? i18next.language : 'en') as LanguageCode;
  const found = SPICE_LEVEL_TRANSLATIONS[raw.trim().toLowerCase()];
  if (found && found[lang]) {
    return found[lang];
  }
  return raw;
}

export const COMBO_TRANSLATIONS: Record<string, Record<LanguageCode, { title: string; description: string }>> = {
  'combo-andhra-classics': {
    en: {
      title: 'Andhra Classics Combo Pack',
      description: 'A traditional trio of our most loved pickles',
    },
    hi: {
      title: 'आंध्र क्लासिक्स कॉम्बो पैक',
      description: 'हमारे सबसे पसंदीदा तीन पारंपरिक आचारों का सेट',
    },
    mr: {
      title: 'आंध्र क्लासिक्स कॉम्बो पॅक',
      description: 'सर्वात लोकप्रिय लोणच्यांचा पारंपारिक त्रिकूट',
    },
    gu: {
      title: 'આંધ્ર ક્લાસિક્સ કોમ્બો પેક',
      description: 'સૌથી વધુ પસંદ કરાયેલા અથાણાંઓનો પરંપરાગત ત્રિપુટી',
    },
    ta: {
      title: 'ஆந்திரா கிளாசிக்ஸ் காம்போ பேக்',
      description: 'மிகவும் விரும்பப்படும் பாரம்பரிய ஊறுகாய்களின் தொகுப்பு',
    },
    te: {
      title: 'ఆంధ్రా క్లాసిక్స్ కాంబో ప్యాక్',
      description: 'అత్యంత ప్రజాదరణ పొందిన పచ్చళ్ల సంప్రదాయ త్రయం',
    },
  },
  'combo-tangy-favourites': {
    en: {
      title: 'Tangy Favourites Combo Pack',
      description: 'A tangy and flavourful mix for everyday meals',
    },
    hi: {
      title: 'चटपटे पसंदीदा कॉम्बो पैक',
      description: 'रोज़ाना के भोजन के लिए स्वादिष्ट और चटपटा मिश्रण',
    },
    mr: {
      title: 'आंबट आवडते कॉम्बो पॅक',
      description: 'रोजच्या जेवणासाठी चवदार आणि आंबट मिश्रण',
    },
    gu: {
      title: 'ચટાકેદાર પસંદગી કોમ્બો પેક',
      description: 'રોજિંદા ભોજન માટે સ્વાદિષ્ટ અને ખાટો મિશ્રણ',
    },
    ta: {
      title: 'புளிப்பு விருப்பங்கள் காம்போ பேக்',
      description: 'தினசரி உணவிற்கான சுவையான புளிப்பு கலவை',
    },
    te: {
      title: 'పుల్లటి పచ్చళ్ల కాంబో ప్యాక్',
      description: 'రోజువారీ భోజనం కోసం రుచికరమైన పుల్లటి పచ్చళ్ల మిశ్రమం',
    },
  },
};

export function translateCombo(id: string, lang?: string): { title: string; description: string } | null {
  const current = (lang && isSupportedLanguage(lang) ? lang : i18next.language) as LanguageCode;
  const found = COMBO_TRANSLATIONS[id];
  if (found && found[current]) {
    return found[current];
  }
  return null;
}

export { i18next, useTranslation };

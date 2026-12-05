import { LanguageCode } from '@/types';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  region: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', region: 'Pan-India' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', region: 'North & Central India' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', region: 'Maharashtra' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', region: 'Gujarat' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', region: 'Tamil Nadu' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', region: 'Andhra Pradesh & Telangana' },
];

export interface TranslationStrings {
  greeting: string;
  tagline: string;
  explorePickles: string;
  customerFavourites: string;
  comboOffers: string;
  quickActions: string;
  home: string;
  explore: string;
  orders: string;
  wishlist: string;
  profile: string;
  inventory: string;
  deliveries: string;
  more: string;
  production: string;
  analytics: string;
  addToCart: string;
  signInSecurely: string;
  chooseRole: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationStrings> = {
  en: {
    greeting: 'Good afternoon',
    tagline: 'Smart Production. Better Quality. Higher Profits.',
    explorePickles: 'Explore pickles',
    customerFavourites: 'Customer favourites',
    comboOffers: 'PicklePro combo offers',
    quickActions: 'Quick actions',
    home: 'Home',
    explore: 'Explore',
    orders: 'Orders',
    wishlist: 'Wishlist',
    profile: 'Profile',
    inventory: 'Inventory',
    deliveries: 'Deliveries',
    more: 'More',
    production: 'Production',
    analytics: 'Analytics',
    addToCart: 'Add to cart',
    signInSecurely: 'Sign in securely',
    chooseRole: 'Choose your role',
  },
  hi: {
    greeting: 'नमस्ते',
    tagline: 'स्मार्ट उत्पादन। बेहतर गुणवत्ता। अधिक मुनाफा।',
    explorePickles: 'अचार देखें',
    customerFavourites: 'ग्राहकों की पसंद',
    quickActions: 'त्वरित कार्य',
    home: 'होम',
    explore: 'खोजें',
    orders: 'ऑर्डर',
    wishlist: 'पसंद',
    profile: 'प्रोफ़ाइल',
    inventory: 'इन्वेंटरी',
    deliveries: 'डिलीवरी',
    more: 'अधिक',
    production: 'उत्पादन',
    analytics: 'विश्लेषण',
    addToCart: 'कार्ट में जोड़ें',
    signInSecurely: 'सुरक्षित साइन इन करें',
    chooseRole: 'अपनी भूमिका चुनें',
    comboOffers: 'पिकलप्रो कॉम्बो ऑफर',
  },
  mr: {
    greeting: 'नमस्कार',
    tagline: 'स्मार्ट उत्पादन. उत्तम गुणवत्ता. अधिक नफा.',
    explorePickles: 'लोणची पहा',
    customerFavourites: 'ग्राहकांची पसंती',
    quickActions: 'त्वरित कृती',
    home: 'होम',
    explore: 'शोध',
    orders: 'ऑर्डर्स',
    wishlist: 'आवडते',
    profile: 'प्रोफाइल',
    inventory: 'इन्व्हेंटरी',
    deliveries: 'डिलिव्हरी',
    more: 'अधिक',
    production: 'उत्पादन',
    analytics: 'विश्लेषण',
    addToCart: 'कार्टमध्ये जोडा',
    signInSecurely: 'सुरक्षित साइन इन करा',
    chooseRole: 'तुमची भूमिका निवडा',
    comboOffers: 'पिकलप्रो कॉम्बो ऑफर्स',
  },
  gu: {
    greeting: 'નમસ્તે',
    tagline: 'સ્માર્ટ ઉત્પાદન. ઉત્તમ ગુણવત્તા. વધુ નફો.',
    explorePickles: 'અથાણાં જુઓ',
    customerFavourites: 'ગ્રાહકોની પસંદ',
    quickActions: 'ઝડપી ક્રિયાઓ',
    home: 'હોમ',
    explore: 'શોધો',
    orders: 'ઓર્ડર્સ',
    wishlist: 'પસંદ',
    profile: 'પ્રોફાઇલ',
    inventory: 'ઇન્વેન્ટરી',
    deliveries: 'ડિલિવરી',
    more: 'વધુ',
    production: 'ઉત્પાદન',
    analytics: 'વિશ્લેષણ',
    addToCart: 'કાર્ટમાં ઉમેરો',
    signInSecurely: 'સુરક્ષિત સાઇન ઇન કરો',
    chooseRole: 'તમારી ભૂમિકા પસંદ કરો',
    comboOffers: 'પિકલપ્રો કોમ્બો ઓફર્સ',
  },
  ta: {
    greeting: 'வணக்கம்',
    tagline: 'ஸ்மார்ட் உற்பத்தி. சிறந்த தரம். அதிக லாபம்.',
    explorePickles: 'ஊறுகாய்களை பார்க்க',
    customerFavourites: 'வாடிக்கையாளர் விருப்பம்',
    quickActions: 'விரைவு செயல்கள்',
    home: 'முகப்பு',
    explore: 'தேடு',
    orders: 'ஆர்டர்கள்',
    wishlist: 'விருப்பம்',
    profile: 'சுயவிவரம்',
    inventory: 'சரக்கு',
    deliveries: 'விநியோகம்',
    more: 'மேலும்',
    production: 'உற்பத்தி',
    analytics: 'பகுப்பாய்வு',
    addToCart: 'கூடையில் சேர்',
    signInSecurely: 'பாதுகாப்பாக உள்நுழையவும்',
    chooseRole: 'உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்',
    comboOffers: 'பிக்கிள்ப்ரோ காம்போ சலுகைகள்',
  },
  te: {
    greeting: 'నమస్కారం',
    tagline: 'స్మార్ట్ ఉత్పత్తి. మెరుగైన నాణ్యత. అధిక లాభాలు.',
    explorePickles: 'పచ్చళ్లు చూడండి',
    customerFavourites: 'కస్టమర్ ఫేవరెట్స్',
    quickActions: 'త్వరిత చర్యలు',
    home: 'హోమ్',
    explore: 'వెతకండి',
    orders: 'ఆర్డర్లు',
    wishlist: 'విష్‌లిస్ట్',
    profile: 'ప్రొఫైల్',
    inventory: 'ఇన్వెంటరీ',
    deliveries: 'డెలివరీలు',
    more: 'మరిన్ని',
    production: 'ఉత్పత్తి',
    analytics: 'విశ్లేషణ',
    addToCart: 'కార్ట్‌లో వేయండి',
    signInSecurely: 'సురక్షితంగా సైన్ ఇన్ చేయండి',
    chooseRole: 'మీ పాత్రను ఎంచుకోండి',
    comboOffers: 'పికిల్‌ప్రో కాంబో ఆఫర్లు',
  },
};

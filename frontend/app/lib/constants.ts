export const STATES_OF_INDIA = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh",
  "Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand",
  "Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur",
  "Meghalaya","Mizoram","Nagaland","Odisha","Punjab",
  "Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura",
  "Uttar Pradesh","Uttarakhand","West Bengal",
  "Andaman and Nicobar Islands","Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu","Delhi",
  "Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry",
];

export const SEVERITY_COLORS: Record<string, string> = {
  critical: "#dc2626",
  high: "#ea580c",
  medium: "#f59e0b",
  low: "#22c55e",
  informational: "#3b82f6",
};

export const SEVERITY_BG: Record<string, string> = {
  critical: "bg-red-100 dark:bg-red-900/30",
  high: "bg-orange-100 dark:bg-orange-900/30",
  medium: "bg-amber-100 dark:bg-amber-900/30",
  low: "bg-emerald-100 dark:bg-emerald-900/30",
};

export const SEVERITY_TEXT: Record<string, string> = {
  critical: "text-red-600 dark:text-red-400",
  high: "text-orange-600 dark:text-orange-400",
  medium: "text-amber-600 dark:text-amber-400",
  low: "text-emerald-600 dark:text-emerald-400",
};

export const TYPE_LABELS: Record<string, string> = {
  digital_arrest: "Digital Arrest",
  upi_phishing: "UPI Phishing",
  telecom_fraud: "Telecom Fraud",
  investment_scam: "Investment Scam",
  bank_fraud: "Bank Fraud",
  identity_theft: "Identity Theft",
  job_scam: "Job Scam",
  online_shopping_fraud: "Online Shopping Fraud",
  lottery_scam: "Lottery Scam",
  sextortion: "Sextortion",
};

export const TYPE_ICONS: Record<string, string> = {
  digital_arrest: "📱",
  upi_phishing: "💳",
  telecom_fraud: "📞",
  investment_scam: "📈",
  bank_fraud: "🏦",
  identity_theft: "🪪",
  job_scam: "💼",
  online_shopping_fraud: "🛒",
  lottery_scam: "🎰",
  sextortion: "🔗",
};

export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "bn", name: "Bengali", native: "বাংলা" },
  { code: "te", name: "Telugu", native: "తెలుగు" },
  { code: "mr", name: "Marathi", native: "मराठी" },
  { code: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "ur", name: "Urdu", native: "اردو" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "or", name: "Odia", native: "ଓଡ଼ିଆ" },
  { code: "as", name: "Assamese", native: "অসমীয়া" },
];

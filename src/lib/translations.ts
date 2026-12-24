export type Language = 'en' | 'gu';

export const translations = {
  en: {
    // Header & Navigation
    ownerLogin: 'Owner Login',
    dashboard: 'Dashboard',
    phone: '',
    homeNav: 'Home',
    categoryNav: 'Category',
    searchNav: 'Search',
    locationNav: 'Location',
    whatsappNav: 'WhatsApp',
    callTooltip: 'Call us',

    // Hero Section
    wholesaleTag: 'General Store & Catalog',
    shopName: 'General Shop',

    // Catalog Filters & Headings
    products: 'Products',
    items: 'Items',
    searchPlaceholder: 'Search by name, rate...',
    searchPlaceholderLong: 'Search by name, rate...',
    searchPlaceholderShort: 'Search products...',
    all: 'All Products',
    clearFilters: 'Clear Filters',
    resetFilters: 'Reset all filters',
    allCategories: 'All Categories',
    categories: 'Categories',
    noProducts: 'No products available',
    checkBackLater: 'Check back later for updates.',
    noImage: 'No Image',

    // Footer & Toggle
    wholesaleSupplier: 'General Store',
    address: '',
    phoneLabel: 'Phone',
    language: 'ગુજ',
    refreshProducts: 'Refresh Site',
  },
  gu: {
    // Header & Navigation
    ownerLogin: 'માલિક લૉગિન',
    dashboard: 'ડેશબોર્ડ',
    phone: '',
    homeNav: 'હોમ',
    categoryNav: 'કેટેગરી',
    searchNav: 'શોધો',
    locationNav: 'લોકેશન',
    whatsappNav: 'વોટ્સએપ',
    callTooltip: 'અમને કૉલ કરો',

    // Hero Section
    wholesaleTag: 'જનરલ સ્ટોર અને કેટલોગ',
    shopName: 'જનરલ શોપ',

    // Catalog Filters & Headings
    products: 'ઉત્પાદનો',
    items: 'આઇટમ્સ',
    searchPlaceholder: 'નામ, ભાવ દ્વારા શોધો...',
    searchPlaceholderLong: 'નામ, ભાવ દ્વારા શોધો...',
    searchPlaceholderShort: 'પ્રોડક્ટ્સ શોધો...',
    all: 'બધી વસ્તુઓ',
    clearFilters: 'ફિલ્ટર હટાવો',
    resetFilters: 'બધા ફિલ્ટર રીસેટ કરો',
    allCategories: 'બધી કેટેગરી',
    categories: 'કેટેગરીઓ',
    noProducts: 'કોઈ ઉત્પાદનો ઉપલબ્ધ નથી',
    checkBackLater: 'અપડેટ્સ માટે પછી ફરી તપાસો.',
    noImage: 'કોઈ ફોટો નથી',

    // Footer & Toggle
    wholesaleSupplier: 'જનરલ સ્ટોર',
    address: '',
    phoneLabel: 'ફોન નં.',
    language: 'ENG',
    refreshProducts: 'સાઇટ રિફ્રેશ કરો',
  },
} as const;

export type TranslationKey = keyof typeof translations.en;

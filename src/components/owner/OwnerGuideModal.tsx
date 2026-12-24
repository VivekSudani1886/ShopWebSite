'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MousePointerClick,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

export const OWNER_GUIDE_STORAGE_KEY = 'shop_owner_guide_seen_v1';

interface LiveTourStep {
  id: string;
  scope?: 'main' | 'global';
  selector: string;
  /** Optional text match (case-insensitive). If set and no element matches, this step won't falsely highlight a random element. */
  textMatch?: string;
  titleEn: string;
  titleGu: string;
  descEn: string;
  descGu: string;
}

interface ScreenTourConfig {
  id: string;
  href: string;
  matchPrefix: string;
  exactMatch?: boolean;
  screenNameEn: string;
  screenNameGu: string;
  steps: LiveTourStep[];
}

const SCREEN_TOURS: ScreenTourConfig[] = [
  {
    id: 'dashboard',
    href: '/owner',
    matchPrefix: '/owner',
    exactMatch: true,
    screenNameEn: 'Dashboard',
    screenNameGu: 'ડેશબોર્ડ',
    steps: [
      {
        id: 'dash-sidebar',
        scope: 'global',
        selector: '[data-tour="sidebar"]',
        titleEn: 'Navigation Sidebar',
        titleGu: 'નેવિગેશન સાઇડબાર',
        descEn: 'Click any icon here to open Products, Billing, History, Customers, Reports, Profit, Bulk Update, Sheets, Owners, or Settings.',
        descGu: 'અહીં કોઈપણ આઇકન પર ક્લિક કરીને પ્રોડક્ટ્સ, બિલિંગ, ગ્રાહકો, રિપોર્ટ્સ કે સેટિંગ્સ ખોલો.',
      },
      {
        id: 'dash-cash',
        scope: 'main',
        selector: 'button',
        textMatch: 'Expense',
        titleEn: 'Quick Cash In / Expense',
        titleGu: 'ઝડપી રોકડ આવક / ખર્ચ',
        descEn: 'Record daily shop expenses or extra cash income right from the dashboard.',
        descGu: 'ડેશબોર્ડ પરથી જ રોજિંદા ખર્ચ કે અન્ય રોકડ આવક તરત નોંધો.',
      },
      {
        id: 'dash-metrics',
        scope: 'main',
        selector: '.grid',
        titleEn: 'Live Sales & Due Summary',
        titleGu: 'લાઇવ વેચાણ અને બાકી સારાંશ',
        descEn: 'Monitor Today, This Month, Yearly sales, cash collected, and total market due at a glance.',
        descGu: 'આજનું, મહિનાનું અને વર્ષનું વેચાણ, આવેલ રોકડ અને કુલ બાકી રકમ અહીં જુઓ.',
      },
      {
        id: 'dash-header',
        scope: 'global',
        selector: '[data-tour="public-store"]',
        titleEn: 'Preview Public Store',
        titleGu: 'પબ્લિક સ્ટોર જુઓ',
        descEn: 'Open your customer-facing catalog in a new tab anytime to verify prices and products.',
        descGu: 'ગ્રાહકોને દુકાન કેવી દેખાય છે તે જોવા નવી ટેબમાં પબ્લિક સ્ટોર ખોલો.',
      },
      {
        id: 'dash-lang',
        scope: 'global',
        selector: 'header button',
        textMatch: 'ગુજ',
        titleEn: 'Switch English / Gujarati',
        titleGu: 'ભાષા બદલો (EN / ગુજ)',
        descEn: 'Toggle the entire software between English and Gujarati anytime with one click.',
        descGu: 'એક જ ક્લિકમાં આખું સોફ્ટવેર અંગ્રેજી અને ગુજરાતી વચ્ચે બદલો.',
      },
      {
        id: 'dash-notif',
        scope: 'global',
        selector: 'header button[aria-label*="Notification" i], header button[title*="Notification" i]',
        titleEn: 'Notifications Bell',
        titleGu: 'નોટિફિકેશન બેલ',
        descEn: 'See customer portal PIN/link requests and owner verification alerts here.',
        descGu: 'ગ્રાહકોની પોર્ટલ PIN/લિંક વિનંતીઓ અને ઓનર એલર્ટ્સ અહીં જુઓ.',
      },
    ],
  },
  {
    id: 'products',
    href: '/owner/products',
    matchPrefix: '/owner/products',
    exactMatch: true,
    screenNameEn: 'Products',
    screenNameGu: 'પ્રોડક્ટ્સ',
    steps: [
      {
        id: 'prod-search',
        scope: 'main',
        selector: 'input[placeholder*="Search" i], input[placeholder*="શોધો"]',
        titleEn: 'Search Products & Rates',
        titleGu: 'પ્રોડક્ટ્સ અને ભાવ શોધો',
        descEn: 'Type a product name or wholesale rate to filter your catalog immediately.',
        descGu: 'નામ કે ભાવ લખીને તરત જ પ્રોડક્ટ શોધો.',
      },
      {
        id: 'prod-refresh',
        scope: 'main',
        selector: 'button',
        textMatch: 'Refresh',
        titleEn: 'Refresh Catalog',
        titleGu: 'કેટલોગ રિફ્રેશ કરો',
        descEn: 'Click Refresh to reload the latest updated prices and product status.',
        descGu: 'નવા બદલાયેલા ભાવ અને માહિતી તરત રિફ્રેશ કરવા અહીં ક્લિક કરો.',
      },
      {
        id: 'prod-pdf',
        scope: 'main',
        selector: 'button',
        textMatch: 'Catalog PDF',
        titleEn: 'Download Catalog PDF',
        titleGu: 'કેટલોગ PDF ડાઉનલોડ',
        descEn: 'Generate a clean light-themed PDF price catalog to share with customers.',
        descGu: 'ગ્રાહકોને મોકલવા માટે લાઇટ-થીમ કેટલોગ PDF ડાઉનલોડ કરો.',
      },
      {
        id: 'prod-cats',
        scope: 'main',
        selector: 'button',
        textMatch: 'Manage Categories',
        titleEn: 'Manage Categories',
        titleGu: 'કેટેગરી મેનેજ કરો',
        descEn: 'Reorder categories, add Gujarati names, or activate/deactivate an entire category.',
        descGu: 'કેટેગરીનો ક્રમ બદલો, ગુજરાતી નામ ઉમેરો અથવા આખી કેટેગરી ચાલુ/બંધ કરો.',
      },
      {
        id: 'prod-add',
        scope: 'main',
        selector: 'a[href="/owner/products/new"]',
        titleEn: 'Add New Product',
        titleGu: 'નવી પ્રોડક્ટ ઉમેરો',
        descEn: 'Add a new product with bilingual names, photo, and multiple variants.',
        descGu: 'ફોટો, અંગ્રેજી-ગુજરાતી નામ અને વેરિઅન્ટ સાથે નવી પ્રોડક્ટ ઉમેરો.',
      },
      {
        id: 'prod-bulk',
        scope: 'main',
        selector: 'a[href="/owner/bulk-update-costing"]',
        titleEn: 'Bulk & Costing Prices',
        titleGu: 'એકસાથે ભાવ અને પડતર',
        descEn: 'Jump directly to the grid editor to update multiple product prices and cost prices at once.',
        descGu: 'એકસાથે ઘણા પ્રોડક્ટના વેચાણ અને પડતર ભાવ બદલવા સીધા અહીંથી જાઓ.',
      },
      {
        id: 'prod-inactive',
        scope: 'main',
        selector: 'button',
        textMatch: 'Inactive',
        titleEn: 'Filter Inactive Products',
        titleGu: 'બંધ (Inactive) પ્રોડક્ટ્સ',
        descEn: 'Click Inactive to view hidden products that are currently off the public storefront.',
        descGu: 'પબ્લિક સ્ટોર પરથી છુપાવેલી પ્રોડક્ટ્સ જોવા Inactive પર ક્લિક કરો.',
      },
      {
        id: 'prod-card',
        scope: 'main',
        selector: '.grid > div',
        titleEn: 'Activate / Deactivate & Edit',
        titleGu: 'ચાલુ/બંધ અને એડિટ કરો',
        descEn: 'Toggle public store visibility on each card or click the edit icon to update rates.',
        descGu: 'પબ્લિક સ્ટોર પર બતાવવા/છુપાવવા Activate/Deactivate દબાવો અથવા Edit થી ભાવ બદલો.',
      },
    ],
  },
  {
    id: 'product-form',
    href: '/owner/products/new',
    matchPrefix: '/owner/products/',
    screenNameEn: 'Product Form',
    screenNameGu: 'પ્રોડક્ટ ફોર્મ',
    steps: [
      {
        id: 'pform-auto',
        scope: 'main',
        selector: 'button',
        textMatch: 'Auto-Fill',
        titleEn: 'Auto-Translate Names',
        titleGu: 'ઓટો ભાષાંતર',
        descEn: 'Click Auto-Fill English or Gujarati to translate product, category, and variant names automatically.',
        descGu: 'પ્રોડક્ટ, કેટેગરી અને વેરિઅન્ટના નામ આપમેળે ભાષાંતર કરવા અહીં ક્લિક કરો.',
      },
      {
        id: 'pform-img',
        scope: 'main',
        selector: 'button',
        textMatch: 'Adjust',
        titleEn: 'Adjust & Fit Photo',
        titleGu: 'ફોટો ફિટ કરો',
        descEn: 'Upload or capture a photo, then scale, rotate, or center it so nothing is cropped.',
        descGu: 'ફોટો અપલોડ કર્યા પછી ઝૂમ કે રોટેટ કરીને બરાબર ફિટ કરો.',
      },
      {
        id: 'pform-var',
        scope: 'main',
        selector: 'button',
        textMatch: 'Add Variant',
        titleEn: 'Add Multiple Variants',
        titleGu: 'વેરિઅન્ટ ઉમેરો',
        descEn: 'Add multiple sizes, packs, or models with individual MRP, pieces, and wholesale rates.',
        descGu: 'અલગ-અલગ સાઇઝ/પેકિંગ અને તેમના અલગ ભાવ ઉમેરવા અહીં ક્લિક કરો.',
      },
    ],
  },
  {
    id: 'billing',
    href: '/owner/billing',
    matchPrefix: '/owner/billing',
    exactMatch: true,
    screenNameEn: 'Billing',
    screenNameGu: 'બિલિંગ',
    steps: [
      {
        id: 'bill-customer',
        scope: 'main',
        selector: 'input[placeholder*="customer" i], input[placeholder*="ગ્રાહક"], select',
        titleEn: 'Select or Quick-Add Customer',
        titleGu: 'ગ્રાહક પસંદ કરો',
        descEn: 'Pick a customer to load their previous due/credit balance, or quick-create a new one.',
        descGu: 'ગ્રાહકનું જૂનું બાકી/જમા જોવા ગ્રાહક પસંદ કરો અથવા નવો ગ્રાહક ઉમેરો.',
      },
      {
        id: 'bill-items',
        scope: 'main',
        selector: 'input[placeholder*="product" i], input[placeholder*="Search" i]',
        titleEn: 'Add Catalog Items',
        titleGu: 'કેટલોગ વસ્તુઓ ઉમેરો',
        descEn: 'Search catalog products to add to the bill, adjust qty/rate, or save as a Pending Slip.',
        descGu: 'બિલમાં વસ્તુઓ ઉમેરો, નંગ/ભાવ બદલો અથવા Pending Slip તરીકે સાચવો.',
      },
      {
        id: 'bill-pending',
        scope: 'main',
        selector: 'button',
        textMatch: 'Pending',
        titleEn: 'Pending Slips / Challans',
        titleGu: 'પેન્ડિંગ સ્લિપ / ચલણ',
        descEn: 'Save unbilled items as a Pending Slip or load open slips into the final bill.',
        descGu: 'બાકી રાખેલ વસ્તુઓને Pending Slip તરીકે સાચવો અથવા ફાઇનલ બિલમાં જોડો.',
      },
      {
        id: 'bill-submit',
        scope: 'main',
        selector: 'button',
        textMatch: 'Generate',
        titleEn: 'Save & Print PDF Bill',
        titleGu: 'બિલ સેવ અને પ્રિન્ટ કરો',
        descEn: 'Enter payment received, optional note or slip photo, then generate and print the PDF invoice.',
        descGu: 'આવેલ રકમ, નોંધ કે સ્લિપ ફોટો ઉમેરી બિલ સેવ કરો અને PDF પ્રિન્ટ કરો.',
      },
    ],
  },
  {
    id: 'history',
    href: '/owner/billing/history',
    matchPrefix: '/owner/billing/history',
    screenNameEn: 'Billing History',
    screenNameGu: 'બિલિંગ હિસ્ટ્રી',
    steps: [
      {
        id: 'hist-search',
        scope: 'main',
        selector: 'input[placeholder*="Search" i], input[placeholder*="શોધો"]',
        titleEn: 'Search Bills & Filter Status',
        titleGu: 'બિલ શોધો અને ફિલ્ટર કરો',
        descEn: 'Search by bill number or customer, and filter by Paid, Partial, or Pending.',
        descGu: 'બિલ નંબર કે ગ્રાહકથી શોધો અને Paid, Partial કે Pending ફિલ્ટર વાપરો.',
      },
      {
        id: 'hist-actions',
        scope: 'main',
        selector: 'table, .space-y-3',
        titleEn: 'Clear, Edit, Slip & PDF',
        titleGu: 'ક્લિયર, એડિટ, સ્લિપ અને PDF',
        descEn: 'Preview attached slips, clear pending dues, edit bill items, or download EN/GU PDF.',
        descGu: 'સ્લિપ ફોટો જુઓ, બાકી બિલ ક્લિયર કરો, બિલ સુધારો કે PDF ડાઉનલોડ કરો.',
      },
    ],
  },
  {
    id: 'customers',
    href: '/owner/customers',
    matchPrefix: '/owner/customers',
    screenNameEn: 'Customers',
    screenNameGu: 'ગ્રાહકો',
    steps: [
      {
        id: 'cust-search',
        scope: 'main',
        selector: 'input[placeholder*="Search" i], input[placeholder*="શોધો"]',
        titleEn: 'Search & Filter Accounts',
        titleGu: 'ગ્રાહક ખાતા શોધો',
        descEn: 'Find any customer by name/phone or filter by Due vs. Advance Credit (Jama).',
        descGu: 'નામ/ફોનથી ગ્રાહક શોધો અથવા બાકી/જમા મુજબ ફિલ્ટર કરો.',
      },
      {
        id: 'cust-add',
        scope: 'main',
        selector: 'button',
        textMatch: 'Customer',
        titleEn: 'Add Customer or Open Ledger',
        titleGu: 'નવો ગ્રાહક / ખાતું ખોલો',
        descEn: 'Add new customers here or click any customer row to record payments & set Portal PIN.',
        descGu: 'નવો ગ્રાહક ઉમેરો અથવા પેમેન્ટ જમા કરવા અને પોર્ટલ PIN સેટ કરવા ગ્રાહક પર ક્લિક કરો.',
      },
    ],
  },
  {
    id: 'reports',
    href: '/owner/reports',
    matchPrefix: '/owner/reports',
    screenNameEn: 'Reports & Cashbook',
    screenNameGu: 'રિપોર્ટ્સ અને રોજમેળ',
    steps: [
      {
        id: 'rep-range',
        scope: 'main',
        selector: 'button',
        textMatch: 'View Report',
        titleEn: 'Pick Date Range & Load Report',
        titleGu: 'તારીખ પસંદ કરી રિપોર્ટ જુઓ',
        descEn: 'Choose Today, This Month, Last Month, or custom dates, then click View Report.',
        descGu: 'Today, This Month કે પસંદગીની તારીખ નાખી View Report પર ક્લિક કરો.',
      },
      {
        id: 'rep-customer',
        scope: 'main',
        selector: 'select',
        titleEn: 'Filter by Customer',
        titleGu: 'ગ્રાહક મુજબ ફિલ્ટર',
        descEn: 'View all customers together or pick one specific customer to inspect their period ledger.',
        descGu: 'બધા ગ્રાહકો અથવા કોઈ એક ચોક્કસ ગ્રાહકનો હિસાબ જોવા અહીંથી પસંદ કરો.',
      },
      {
        id: 'rep-expense',
        scope: 'main',
        selector: 'button',
        textMatch: 'Add Expense',
        titleEn: 'Add Expense / Money In',
        titleGu: 'ખર્ચ / આવક ઉમેરો',
        descEn: 'Log daily cashbook expenses or extra income with optional receipt photos.',
        descGu: 'રોજમેળમાં દુકાનનો ખર્ચ કે અન્ય આવક ફોટો સાથે નોંધો.',
      },
      {
        id: 'rep-email',
        scope: 'main',
        selector: 'button',
        textMatch: 'Email Report',
        titleEn: 'Export CSV / PDF / Email',
        titleGu: 'CSV / PDF / ઈમેઈલ રિપોર્ટ',
        descEn: 'Download CSV or PDF statements, or email the report in English or Gujarati.',
        descGu: 'CSV કે PDF ડાઉનલોડ કરો અથવા અંગ્રેજી/ગુજરાતીમાં ઈમેઈલ રિપોર્ટ મોકલો.',
      },
      {
        id: 'rep-tabs',
        scope: 'main',
        selector: 'button',
        textMatch: 'Detailed Date-Wise',
        titleEn: 'Summary vs. Detailed View',
        titleGu: 'સારાંશ અને તારીખ મુજબ વિગત',
        descEn: 'Switch between Customer Summary totals and Detailed Date-Wise transaction rows.',
        descGu: 'ગ્રાહક મુજબ સારાંશ અને તારીખ મુજબની વિગતવાર યાદી વચ્ચે બદલો.',
      },
    ],
  },
  {
    id: 'profit',
    href: '/owner/profit',
    matchPrefix: '/owner/profit',
    screenNameEn: 'Profit Per Bill',
    screenNameGu: 'દરેક બિલનો નફો',
    steps: [
      {
        id: 'prof-main',
        scope: 'main',
        selector: '.space-y-4, .space-y-3',
        titleEn: 'Analyze Selling vs. Cost Profit',
        titleGu: 'વેચાણ અને પડતર નફો તપાસો',
        descEn: 'Review net profit per bill and expand any bill row to inspect item-level cost & margin.',
        descGu: 'દરેક બિલનો ચોખ્ખો નફો જુઓ અને વસ્તુ મુજબ નફો જોવા બિલ ખોલો.',
      },
    ],
  },
  {
    id: 'bulk-costing',
    href: '/owner/bulk-update-costing',
    matchPrefix: '/owner/bulk-update-costing',
    screenNameEn: 'Bulk Update & Costing',
    screenNameGu: 'એકસાથે ભાવ અને પડતર',
    steps: [
      {
        id: 'bulk-filters',
        scope: 'main',
        selector: 'input[placeholder*="Search" i], input[placeholder*="શોધો"]',
        titleEn: 'Search & Category Filter',
        titleGu: 'સર્ચ અને કેટેગરી ફિલ્ટર',
        descEn: 'Search products or pick a category from the dropdown to focus on specific items.',
        descGu: 'ચોક્કસ વસ્તુઓ જોવા માટે નામથી શોધો અથવા કેટેગરી પસંદ કરો.',
      },
      {
        id: 'bulk-cost-toggle',
        scope: 'main',
        selector: 'label',
        textMatch: 'Cost Price',
        titleEn: 'Show Cost Price & Profit',
        titleGu: 'કોસ્ટ પ્રાઇસ અને નફો બતાવો',
        descEn: 'Check Cost Price and Profit boxes to edit purchase cost and see live margins.',
        descGu: 'પડતર ભાવ લખવા અને લાઇવ નફો જોવા Cost Price અને Profit બોક્સ ટીક કરો.',
      },
      {
        id: 'bulk-save',
        scope: 'main',
        selector: 'button',
        textMatch: 'Save',
        titleEn: 'Edit Rates & Save All',
        titleGu: 'ભાવ બદલી બધા સાચવો',
        descEn: 'Change multiple selling or cost rates in the grid below, then click Save Changes.',
        descGu: 'નીચેના બોક્સમાં નવા ભાવ લખીને એકસાથે Save Changes પર ક્લિક કરો.',
      },
    ],
  },
  {
    id: 'sheets',
    href: '/owner/sheets',
    matchPrefix: '/owner/sheets',
    screenNameEn: 'Google Sheets',
    screenNameGu: 'ગૂગલ શીટ્સ',
    steps: [
      {
        id: 'sh-search',
        scope: 'main',
        selector: 'input[placeholder*="Search" i], input[placeholder*="શોધો"]',
        titleEn: 'Search Saved Sheets',
        titleGu: 'સેવ કરેલ શીટ શોધો',
        descEn: 'Find any price list or stock register by sheet name or notes.',
        descGu: 'શીટના નામ કે નોંધ દ્વારા તરત કોઈપણ ગૂગલ શીટ શોધો.',
      },
      {
        id: 'sh-add',
        scope: 'main',
        selector: 'button',
        textMatch: 'Add Google Sheet',
        titleEn: 'Add & Open Google Sheets',
        titleGu: 'ગૂગલ શીટ ઉમેરો અને ખોલો',
        descEn: 'Save your Google Sheet links here for 1-click Copy and Open access.',
        descGu: 'તમારા ભાવપત્રક અને સ્ટોક શીટ્સ અહીં સાચવો અને 1 ક્લિકમાં ખોલો.',
      },
    ],
  },
  {
    id: 'owners',
    href: '/owner/owners',
    matchPrefix: '/owner/owners',
    screenNameEn: 'Manage Owners',
    screenNameGu: 'ઓનર મેનેજમેન્ટ',
    steps: [
      {
        id: 'own-add',
        scope: 'main',
        selector: 'a[href="/owner/owners/new"]',
        titleEn: 'Add Staff / Co-Owner',
        titleGu: 'નવો ઓનર ઉમેરો',
        descEn: 'Create secondary owner logins, manage active status, or reset passwords below.',
        descGu: 'નવા ઓનર એકાઉન્ટ બનાવો, ચાલુ/બંધ કરો અથવા પાસવર્ડ બદલો.',
      },
    ],
  },
  {
    id: 'profile',
    href: '/owner/profile',
    matchPrefix: '/owner/profile',
    screenNameEn: 'Profile',
    screenNameGu: 'પ્રોફાઇલ',
    steps: [
      {
        id: 'prof-card',
        scope: 'main',
        selector: '.rounded-2xl, form',
        titleEn: 'Photo, Password & Monthly Email',
        titleGu: 'ફોટો, પાસવર્ડ અને માસિક ઈમેઈલ',
        descEn: 'Update your avatar, change your login password, or configure monthly report emails.',
        descGu: 'તમારો પ્રોફાઇલ ફોટો, પાસવર્ડ અને ઓટો માસિક રિપોર્ટ ઈમેઈલ અહીંથી સેટ કરો.',
      },
    ],
  },
  {
    id: 'settings',
    href: '/owner/settings',
    matchPrefix: '/owner/settings',
    screenNameEn: 'Shop Settings',
    screenNameGu: 'દુકાન સેટિંગ્સ',
    steps: [
      {
        id: 'set-logo',
        scope: 'main',
        selector: 'button',
        textMatch: 'Logo',
        titleEn: 'Upload Shop Logo',
        titleGu: 'દુકાનનો લોગો અપલોડ',
        descEn: 'Upload your shop logo here—it automatically updates headers and all PDF bills.',
        descGu: 'અહીં અપલોડ કરેલો લોગો હેડર અને બધા PDF બિલમાં આપમેળે દેખાશે.',
      },
      {
        id: 'set-auto',
        scope: 'main',
        selector: 'button',
        textMatch: 'Auto',
        titleEn: 'Auto-Translate EN / ગુજ',
        titleGu: 'Auto ENG / Auto ગુજ',
        descEn: 'Click Auto ENG or Auto ગુજ to translate shop name, tagline, and address instantly.',
        descGu: 'દુકાનનું નામ, ટેગલાઇન અને સરનામું આપમેળે ભાષાંતર કરવા અહીં ક્લિક કરો.',
      },
      {
        id: 'set-save',
        scope: 'main',
        selector: 'button[type="submit"]',
        titleEn: 'Save Shop Branding',
        titleGu: 'સેટિંગ્સ સાચવો',
        descEn: 'Once you edit any field, click Save to apply your branding across the whole app.',
        descGu: 'કોઈપણ ફેરફાર કર્યા પછી Save દબાવો એટલે આખા સોફ્ટવેરમાં અપડેટ થઈ જશે.',
      },
    ],
  },
];

function findTourIndexForPath(pathname: string): number {
  const exactIdx = SCREEN_TOURS.findIndex((s) => s.exactMatch && pathname === s.href);
  if (exactIdx !== -1) return exactIdx;

  let bestIdx = 0;
  let bestLen = -1;
  SCREEN_TOURS.forEach((s, idx) => {
    if (!s.exactMatch && pathname.startsWith(s.matchPrefix) && s.matchPrefix.length > bestLen) {
      bestLen = s.matchPrefix.length;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

function isElementVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findTargetElement(step: LiveTourStep): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  try {
    const root: ParentNode =
      step.scope === 'global'
        ? document
        : document.querySelector('main') || document;

    const candidates = Array.from(root.querySelectorAll(step.selector)).filter(isElementVisible);
    if (candidates.length === 0) return null;

    if (step.textMatch) {
      const needle = step.textMatch.toLowerCase();
      const matched = candidates.find((el) =>
        (el.textContent || '').toLowerCase().includes(needle)
      );
      return (matched as HTMLElement) || null;
    }

    return candidates[0] as HTMLElement;
  } catch {
    return null;
  }
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OwnerGuideModalProps {
  pathname: string;
  isOpenExternal: boolean;
  onOpenExternal: () => void;
  onCloseExternal: () => void;
  onNavigateToScreen: (href: string) => void;
}

export default function OwnerGuideModal({
  pathname,
  isOpenExternal,
  onOpenExternal,
  onCloseExternal,
  onNavigateToScreen,
}: OwnerGuideModalProps) {
  const { lang } = useLanguage();
  const isGu = lang === 'gu';

  const [hasCheckedStorage, setHasCheckedStorage] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [spotRect, setSpotRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const currentTourIdx = useMemo(() => findTourIndexForPath(pathname), [pathname]);
  const currentTour = SCREEN_TOURS[currentTourIdx] || SCREEN_TOURS[0];

  // Filter steps to only those whose target actually exists on the current screen
  const activeSteps = useMemo(() => {
    if (!isOpenExternal) return currentTour.steps;
    const found = currentTour.steps.filter((s) => findTargetElement(s) !== null);
    return found.length > 0 ? found : currentTour.steps;
  }, [isOpenExternal, currentTour, pathname]);

  const safeStepIdx = Math.min(stepIdx, Math.max(0, activeSteps.length - 1));
  const currentStep = activeSteps[safeStepIdx] || currentTour.steps[0];
  const hasNextScreen = currentTourIdx < SCREEN_TOURS.length - 1;
  const nextTour = hasNextScreen ? SCREEN_TOURS[currentTourIdx + 1] : null;

  // Auto-start live spotlight on first visit
  useEffect(() => {
    if (typeof window === 'undefined' || hasCheckedStorage) return;
    setHasCheckedStorage(true);
    try {
      const seen = window.localStorage.getItem(OWNER_GUIDE_STORAGE_KEY);
      if (!seen) {
        const timer = window.setTimeout(() => {
          setStepIdx(0);
          onOpenExternal();
        }, 550);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors
    }
  }, [hasCheckedStorage, onOpenExternal]);

  // Reset step index when route changes while tour is open
  useEffect(() => {
    if (isOpenExternal) {
      setStepIdx(0);
    }
  }, [pathname, isOpenExternal]);

  const measureTarget = useCallback(() => {
    if (!isOpenExternal || typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const el = findTargetElement(currentStep);
    if (!el) {
      setSpotRect(null);
      return;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });

    const updateRect = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSpotRect({
          top: Math.max(4, r.top - 6),
          left: Math.max(4, r.left - 6),
          width: r.width + 12,
          height: r.height + 12,
        });
      }
    };
    updateRect();
    const t = window.setTimeout(updateRect, 220);
    return () => window.clearTimeout(t);
  }, [isOpenExternal, currentStep]);

  useEffect(() => {
    if (!isOpenExternal) return;
    const cleanupTimer = measureTarget();
    const onResizeOrScroll = () => measureTarget();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      if (typeof cleanupTimer === 'function') cleanupTimer();
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [isOpenExternal, measureTarget]);

  const markGuideSeen = () => {
    try {
      window.localStorage.setItem(OWNER_GUIDE_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
  };

  const handleSkip = () => {
    markGuideSeen();
    onCloseExternal();
  };

  const handleNext = () => {
    if (safeStepIdx < activeSteps.length - 1) {
      setStepIdx(safeStepIdx + 1);
    } else if (nextTour) {
      onNavigateToScreen(nextTour.href);
    } else {
      handleSkip();
    }
  };

  const handleBack = () => {
    if (safeStepIdx > 0) {
      setStepIdx(safeStepIdx - 1);
    }
  };

  if (!isOpenExternal) return null;

  // Compute tooltip card position + arrow direction relative to spotRect
  const cardWidth = Math.min(340, viewport.w - 24);
  const cardHeightApprox = 195;
  let cardTop = Math.max(24, (viewport.h - cardHeightApprox) / 2);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);
  let arrowDir: 'up' | 'down' | 'left' | 'right' | 'none' = 'none';
  let arrowOffsetPx = 24;

  if (spotRect) {
    const spaceBelow = viewport.h - (spotRect.top + spotRect.height);
    const spaceAbove = spotRect.top;
    const spaceRight = viewport.w - (spotRect.left + spotRect.width);
    const spaceLeft = spotRect.left;

    if (spaceBelow >= cardHeightApprox + 18) {
      arrowDir = 'up';
      cardTop = spotRect.top + spotRect.height + 14;
      cardLeft = Math.min(Math.max(12, spotRect.left + spotRect.width / 2 - cardWidth / 2), viewport.w - cardWidth - 12);
      arrowOffsetPx = Math.min(Math.max(20, spotRect.left + spotRect.width / 2 - cardLeft - 8), cardWidth - 28);
    } else if (spaceAbove >= cardHeightApprox + 18) {
      arrowDir = 'down';
      cardTop = Math.max(12, spotRect.top - cardHeightApprox - 14);
      cardLeft = Math.min(Math.max(12, spotRect.left + spotRect.width / 2 - cardWidth / 2), viewport.w - cardWidth - 12);
      arrowOffsetPx = Math.min(Math.max(20, spotRect.left + spotRect.width / 2 - cardLeft - 8), cardWidth - 28);
    } else if (spaceRight >= cardWidth + 24) {
      arrowDir = 'left';
      cardLeft = spotRect.left + spotRect.width + 14;
      cardTop = Math.min(Math.max(12, spotRect.top), viewport.h - cardHeightApprox - 12);
      arrowOffsetPx = Math.min(Math.max(20, spotRect.top + spotRect.height / 2 - cardTop - 8), cardHeightApprox - 28);
    } else if (spaceLeft >= cardWidth + 24) {
      arrowDir = 'right';
      cardLeft = Math.max(12, spotRect.left - cardWidth - 14);
      cardTop = Math.min(Math.max(12, spotRect.top), viewport.h - cardHeightApprox - 12);
      arrowOffsetPx = Math.min(Math.max(20, spotRect.top + spotRect.height / 2 - cardTop - 8), cardHeightApprox - 28);
    } else {
      arrowDir = 'none';
      cardTop = Math.max(16, viewport.h - cardHeightApprox - 20);
      cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);
    }
  }

  const isLastStepOfScreen = safeStepIdx === activeSteps.length - 1;

  return (
    <div className="fixed inset-0 z-[120] pointer-events-auto font-sans">
      {/* Clickable dark backdrop when no spotlight rect */}
      {!spotRect && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px] animate-in fade-in duration-200"
          onClick={handleSkip}
        />
      )}

      {/* Live Highlighted Element Cutout + Pulsing Ring */}
      {spotRect && (
        <div
          onClick={handleSkip}
          className="fixed rounded-xl transition-all duration-300 ease-out pointer-events-auto"
          style={{
            top: spotRect.top,
            left: spotRect.left,
            width: spotRect.width,
            height: spotRect.height,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.62)',
          }}
        >
          <div className="absolute inset-0 rounded-xl ring-4 ring-blue-400/90 animate-pulse pointer-events-none" />
          <div className="absolute -inset-1 rounded-2xl border-2 border-white/85 pointer-events-none" />
        </div>
      )}

      {/* Floating Coachmark Card with Directional Arrow */}
      <div
        className="fixed z-20 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 transition-all duration-300 ease-out animate-in fade-in zoom-in-95"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        {/* Arrow Pointer */}
        {arrowDir === 'up' && (
          <div
            className="absolute -top-2 w-4 h-4 bg-white border-l border-t border-slate-200 rotate-45"
            style={{ left: arrowOffsetPx }}
          />
        )}
        {arrowDir === 'down' && (
          <div
            className="absolute -bottom-2 w-4 h-4 bg-white border-r border-b border-slate-200 rotate-45"
            style={{ left: arrowOffsetPx }}
          />
        )}
        {arrowDir === 'left' && (
          <div
            className="absolute -left-2 w-4 h-4 bg-white border-l border-b border-slate-200 rotate-45"
            style={{ top: arrowOffsetPx }}
          />
        )}
        {arrowDir === 'right' && (
          <div
            className="absolute -right-2 w-4 h-4 bg-white border-r border-t border-slate-200 rotate-45"
            style={{ top: arrowOffsetPx }}
          />
        )}

        {/* Card Header */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-extrabold">
              <MousePointerClick className="h-3 w-3 shrink-0" />
              <span>{isGu ? currentTour.screenNameGu : currentTour.screenNameEn}</span>
            </span>
            <span className="text-[11px] font-bold text-slate-400">
              {safeStepIdx + 1}/{activeSteps.length}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleSkip}
              className="px-2 py-0.5 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              {isGu ? 'છોડો' : 'Skip'}
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Close tour"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Title & Description */}
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          <span>{isGu ? currentStep.titleGu : currentStep.titleEn}</span>
        </h3>
        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
          {isGu ? currentStep.descGu : currentStep.descEn}
        </p>

        {/* Footer Buttons */}
        <div className="flex items-center justify-between gap-2 mt-3.5 pt-2.5 border-t border-slate-100">
          <button
            type="button"
            onClick={handleBack}
            disabled={safeStepIdx === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>{isGu ? 'પાછળ' : 'Back'}</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            {isLastStepOfScreen ? (
              nextTour ? (
                <>
                  <span>
                    {isGu
                      ? `આગળ: ${nextTour.screenNameGu}`
                      : `Next: ${nextTour.screenNameEn}`}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isGu ? 'પૂર્ણ કરો' : 'Done'}</span>
                </>
              )
            ) : (
              <>
                <span>{isGu ? 'આગળ' : 'Next'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

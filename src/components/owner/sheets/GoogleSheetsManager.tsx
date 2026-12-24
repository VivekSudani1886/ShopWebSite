'use client';

import { useState, useTransition } from 'react';
import { 
  FileSpreadsheet, 
  Plus, 
  ExternalLink, 
  Copy, 
  Check, 
  Pencil, 
  Trash2, 
  Search, 
  X, 
  Loader2, 
  AlertCircle,
  Clock,
  Sparkles
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { 
  GoogleSheetRecord, 
  createGoogleSheet, 
  updateGoogleSheet, 
  deleteGoogleSheet 
} from '@/lib/googleSheetActions';

interface GoogleSheetsManagerProps {
  initialSheets: GoogleSheetRecord[];
}

export default function GoogleSheetsManager({ initialSheets }: GoogleSheetsManagerProps) {
  const { lang } = useLanguage();
  const [sheets, setSheets] = useState<GoogleSheetRecord[]>(initialSheets);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPending, startTransition] = useTransition();

  // Modal States
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingSheet, setEditingSheet] = useState<GoogleSheetRecord | null>(null);
  const [deleteConfirmSheet, setDeleteConfirmSheet] = useState<GoogleSheetRecord | null>(null);

  // Form Fields
  const [formName, setFormName] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Copy Feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Notification Banner
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Open Add Modal
  const handleOpenAddModal = () => {
    setEditingSheet(null);
    setFormName('');
    setFormUrl('');
    setFormNotes('');
    setFormError(null);
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (sheet: GoogleSheetRecord) => {
    setEditingSheet(sheet);
    setFormName(sheet.name);
    setFormUrl(sheet.url);
    setFormNotes(sheet.notes || '');
    setFormError(null);
    setIsFormModalOpen(true);
  };

  // Copy URL to Clipboard
  const handleCopyLink = async (sheet: GoogleSheetRecord) => {
    try {
      await navigator.clipboard.writeText(sheet.url);
      setCopiedId(sheet.id);
      setTimeout(() => setCopiedId(null), 2000);
      showNotification('success', lang === 'gu' ? 'લિંક કોપી થઈ ગઈ!' : 'Link copied to clipboard!');
    } catch {
      showNotification('error', 'Failed to copy link');
    }
  };

  // Handle Form Submit (Add or Edit)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = formName.trim();
    let url = formUrl.trim();

    if (!name) {
      setFormError(lang === 'gu' ? 'કૃપા કરીને શીટનું નામ દાખલ કરો' : 'Please enter a sheet name');
      return;
    }

    if (!url) {
      setFormError(lang === 'gu' ? 'કૃપા કરીને ગૂગલ શીટની લિંક દાખલ કરો' : 'Please enter a Google Sheet URL');
      return;
    }

    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }

    startTransition(async () => {
      try {
        if (editingSheet) {
          // Update
          const updated = await updateGoogleSheet(editingSheet.id, {
            name,
            url,
            notes: formNotes,
          });
          setSheets((prev) => prev.map((s) => (s.id === editingSheet.id ? updated : s)));
          showNotification('success', lang === 'gu' ? 'શીટ સફળતાપૂર્વક અપડેટ થઈ!' : 'Sheet updated successfully!');
        } else {
          // Create
          const created = await createGoogleSheet({
            name,
            url,
            notes: formNotes,
          });
          setSheets((prev) => [created, ...prev]);
          showNotification('success', lang === 'gu' ? 'નવી ગૂગલ શીટ ઉમેરાઈ ગઈ!' : 'New Google Sheet added successfully!');
        }
        setIsFormModalOpen(false);
      } catch (err: any) {
        setFormError(err?.message || 'Operation failed');
      }
    });
  };

  // Handle Delete
  const handleDeleteSheet = async () => {
    if (!deleteConfirmSheet) return;

    startTransition(async () => {
      try {
        await deleteGoogleSheet(deleteConfirmSheet.id);
        setSheets((prev) => prev.filter((s) => s.id !== deleteConfirmSheet.id));
        setDeleteConfirmSheet(null);
        showNotification('success', lang === 'gu' ? 'શીટ સફળતાપૂર્વક ડિલીટ થઈ' : 'Sheet deleted successfully');
      } catch (err: any) {
        showNotification('error', err?.message || 'Failed to delete sheet');
      }
    });
  };

  // Filtered sheets by search query
  const filteredSheets = sheets.filter((sheet) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = sheet.name.toLowerCase().includes(q);
    const notesMatch = sheet.notes ? sheet.notes.toLowerCase().includes(q) : false;
    const urlMatch = sheet.url.toLowerCase().includes(q);
    return nameMatch || notesMatch || urlMatch;
  });

  return (
    <div className="space-y-4 font-sans">
      {/* 1. Notification Toast / Alert */}
      {notification && (
        <div className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-sm font-semibold transition-all shadow-xs animate-in fade-in slide-in-from-top-2 ${
          notification.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? <Check className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-red-600" />}
            <span>{notification.message}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setNotification(null)}
            className="p-1 rounded-lg hover:bg-black/5 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 2. Search Bar, Count Stats & Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'gu' ? 'શીટ શોધો...' : 'Search sheets by name or notes...'}
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-9 text-xs sm:text-sm text-slate-900 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 bg-white"
          />
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-bold text-slate-600 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-2xs">
            {filteredSheets.length} {lang === 'gu' ? 'શીટ્સ' : 'Sheets'}
          </span>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-sm shadow-emerald-600/25 transition-all cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'gu' ? 'નવી શીટ ઉમેરો' : 'Add Google Sheet'}</span>
          </button>
        </div>
      </div>

      {/* 4. Google Sheets Cards Grid */}
      {filteredSheets.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 sm:p-14 text-center space-y-4">
          <div className="h-16 w-16 mx-auto rounded-3xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-xs">
            <FileSpreadsheet className="h-8 w-8" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">
              {searchQuery 
                ? (lang === 'gu' ? 'કોઈ શીટ મળી નથી' : 'No sheets matched your search') 
                : (lang === 'gu' ? 'હજી કોઈ ગૂગલ શીટ ઉમેરેલ નથી' : 'No Google Sheets added yet')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {searchQuery
                ? (lang === 'gu' ? 'કૃપા કરીને બીજું નામ શોધો અથવા સર્ચ ક્લિયર કરો.' : 'Try a different search term or clear the search field.')
                : (lang === 'gu' ? 'તમારી ખરીદી અને ભાવની ગૂગલ સ્પ્રેડશીટ લિંક અહીં સાચવો જેથી એક જ ક્લિકમાં તેને ખોલી શકાય.' : 'Add your Google Drive spreadsheet links here to open and manage them anytime with a single click.')}
            </p>
          </div>
          {!searchQuery && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{lang === 'gu' ? 'પ્રથમ શીટ ઉમેરો' : 'Add First Sheet'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredSheets.map((sheet) => {
            const isCopied = copiedId === sheet.id;
            const updatedDate = new Date(sheet.updatedAt).toLocaleDateString(
              lang === 'gu' ? 'gu-IN' : 'en-IN',
              { day: 'numeric', month: 'short', year: 'numeric' }
            );

            return (
              <div
                key={sheet.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all flex flex-col justify-between group relative overflow-hidden"
              >
                {/* Top Corner Emerald Accent Line */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600" />

                <div className="space-y-3.5">
                  {/* Card Header: Icon + Title + Action Icons */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                        <FileSpreadsheet className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-base text-slate-900 truncate leading-tight group-hover:text-emerald-700 transition-colors" title={sheet.name}>
                          {sheet.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{lang === 'gu' ? 'અપડેટ:' : 'Updated:'} {updatedDate}</span>
                        </p>
                      </div>
                    </div>

                    {/* Quick Edit & Delete Icon Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(sheet)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                        title={lang === 'gu' ? 'એડિટ કરો' : 'Edit Sheet'}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmSheet(sheet)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        title={lang === 'gu' ? 'ડિલીટ કરો' : 'Delete Sheet'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Notes / Description if present */}
                  {sheet.notes && (
                    <p className="text-xs text-slate-600 line-clamp-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      {sheet.notes}
                    </p>
                  )}

                  {/* Link Preview Bar */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <span className="text-slate-500 truncate font-mono text-[11px]">
                      {sheet.url.replace(/^https?:\/\//i, '')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(sheet)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white text-slate-600 hover:text-emerald-700 font-bold transition-all shrink-0 cursor-pointer text-[10px]"
                      title="Copy URL"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Card Bottom: Big OPEN SHEET Button */}
                <div className="pt-4 mt-4 border-t border-slate-100">
                  <a
                    href={sheet.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-extrabold text-xs sm:text-sm shadow-xs hover:shadow transition-all cursor-pointer"
                  >
                    <span>{lang === 'gu' ? 'ગૂગલ શીટ ખોલો' : 'Open Google Sheet'}</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. ADD / EDIT MODAL */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {editingSheet 
                      ? (lang === 'gu' ? 'ગૂગલ શીટ એડિટ કરો' : 'Edit Google Sheet') 
                      : (lang === 'gu' ? 'નવી ગૂગલ શીટ ઉમેરો' : 'Add New Google Sheet')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === 'gu' ? 'શીટનું નામ અને ગૂગલ સ્પ્રેડશીટ લિંક દાખલ કરો' : 'Enter sheet name and Google Spreadsheet URL'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleFormSubmit} className="p-5 sm:p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Sheet Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'gu' ? 'શીટનું નામ *' : 'Sheet Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={lang === 'gu' ? 'દા.ત., દૈનિક ભાવ શીટ / ખરીદી યાદી' : 'e.g., Monthly Rate Analysis, Supplier Prices'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {/* Sheet URL */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'gu' ? 'ગૂગલ શીટ લિંક / URL *' : 'Google Sheet Link / URL *'}
                </label>
                <input
                  type="url"
                  required
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                <p className="text-[11px] text-slate-400">
                  {lang === 'gu' 
                    ? 'તમારી ગૂગલ શીટમાંથી "Share" અથવા બ્રાઉઝર એડ્રેસ બારમાંથી લિંક કોપી કરી અહીં પેસ્ટ કરો.' 
                    : 'Copy the share link or browser address link of your Google Spreadsheet.'}
                </p>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  {lang === 'gu' ? 'નોંધ / વિગત (મરજિયાત)' : 'Notes / Remarks (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={lang === 'gu' ? 'દા.ત., દર સોમવારે અપડેટ થાય છે' : 'e.g., Updated every Monday with distributor rates'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 resize-none"
                />
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors cursor-pointer"
                >
                  {lang === 'gu' ? 'રદ કરો' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-70"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingSheet 
                      ? (lang === 'gu' ? 'સાચવો' : 'Save Changes') 
                      : (lang === 'gu' ? 'શીટ ઉમેરો' : 'Add Sheet')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. DELETE CONFIRMATION MODAL */}
      {deleteConfirmSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-sm max-h-[90dvh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="h-12 w-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="font-extrabold text-base text-slate-900">
                {lang === 'gu' ? 'શું તમે આ શીટ ડિલીટ કરવા માંગો છો?' : 'Delete Google Sheet?'}
              </h3>
              <p className="text-xs text-slate-500">
                &quot;{deleteConfirmSheet.name}&quot; {lang === 'gu' ? 'લિસ્ટમાંથી દૂર થઈ જશે.' : 'will be removed from your saved sheets.'}
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmSheet(null)}
                disabled={isPending}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'gu' ? 'રદ કરો' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeleteSheet}
                disabled={isPending}
                className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-70"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{lang === 'gu' ? 'હા, ડિલીટ કરો' : 'Yes, Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

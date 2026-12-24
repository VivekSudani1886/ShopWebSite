'use client';

import { useState, useEffect } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Check,
  X,
  Layers,
  Loader2,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Plus,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  updateCategoryOrders,
  renameCategory,
  deleteCategory,
  toggleCategoryProductsStatus,
  getCategoryProductStats,
  createCategory,
  getCategoryFullDetailsAction,
} from '@/app/owner/categories/actions';
import { getCategoryName } from '@/lib/catalogTranslations';
import { autoTranslateToGujarati } from '@/lib/translateActions';

interface CategoryReorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
  categoryGuMap?: Record<string, string>;
  onOrderSaved?: () => void;
}

export default function CategoryReorderModal({
  isOpen,
  onClose,
  categories: initialCategories,
  categoryGuMap: initialCategoryGuMap = {},
  onOrderSaved,
}: CategoryReorderModalProps) {
  const [categories, setCategories] = useState<string[]>(initialCategories);
  const [categoryGuMap, setCategoryGuMap] = useState<Record<string, string>>(initialCategoryGuMap);
  const [filterGroupMap, setFilterGroupMap] = useState<Record<string, string>>({});
  const [filterGroupGuMap, setFilterGroupGuMap] = useState<Record<string, string>>({});
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Two-field Edit Category state
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingEnName, setEditingEnName] = useState<string>('');
  const [editingGuName, setEditingGuName] = useState<string>('');
  const [editingFilterGroup, setEditingFilterGroup] = useState<string>('');
  const [editingFilterGroupGu, setEditingFilterGroupGu] = useState<string>('');
  const [isAddingCustomPillGroup, setIsAddingCustomPillGroup] = useState(false);
  const [isTranslatingPillGroup, setIsTranslatingPillGroup] = useState(false);

  // Two-field Add Category state
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCatEnName, setNewCatEnName] = useState('');
  const [newCatGuName, setNewCatGuName] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isTranslatingNewCat, setIsTranslatingNewCat] = useState(false);
  const [isTranslatingEditCat, setIsTranslatingEditCat] = useState(false);

  // Custom in-app Delete Confirmation Modal state (Replaces window.confirm)
  const [categoryToDelete, setCategoryToDelete] = useState<{
    index: number;
    name: string;
    guName: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Status & notices
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [categoryStats, setCategoryStats] = useState<Record<string, { total: number; active: number }>>({});
  const [togglingCategory, setTogglingCategory] = useState<string | null>(null);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  useEffect(() => {
    setCategoryGuMap((prev) => ({ ...prev, ...initialCategoryGuMap }));
  }, [initialCategoryGuMap]);

  useEffect(() => {
    if (isOpen) {
      getCategoryProductStats().then((stats) => {
        setCategoryStats(stats || {});
      });

      getCategoryFullDetailsAction().then(({ guMap, filterGroupMap: fgMap, filterGroupGuMap: fgGuMap }) => {
        if (guMap && Object.keys(guMap).length > 0) {
          setCategoryGuMap((prev) => ({ ...prev, ...guMap }));
        }
        setFilterGroupMap(fgMap || {});
        setFilterGroupGuMap(fgGuMap || {});
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Resolve Gujarati display name for any category
  const getGujaratiDisplayName = (cat: string): string => {
    if (categoryGuMap[cat] && categoryGuMap[cat].trim()) {
      return categoryGuMap[cat].trim();
    }
    const translated = getCategoryName(cat, 'gu', categoryGuMap);
    if (translated && translated.trim()) {
      return translated.trim();
    }
    return cat;
  };

  const moveCategory = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= categories.length) return;
    const updated = [...categories];
    const [movedItem] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, movedItem);
    setCategories(updated);
    setSavedSuccess(false);
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    moveCategory(draggedIndex, index);
    setDraggedIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  // Start two-field inline edit
  const startRename = (index: number, currentCat: string) => {
    setEditingIndex(index);
    setEditingEnName(currentCat);
    setEditingGuName(getGujaratiDisplayName(currentCat));
    const fg = filterGroupMap[currentCat] || '';
    setEditingFilterGroup(fg);
    setEditingFilterGroupGu(fg ? (filterGroupGuMap[fg] || '') : '');
    setIsAddingCustomPillGroup(false);
    setError(null);
  };

  // Save renamed category (Compulsory English and Gujarati fields + optional Pill Group)
  const saveRename = async (index: number) => {
    const oldKey = categories[index];
    const trimmedEn = editingEnName.trim();
    const trimmedGu = editingGuName.trim();
    const trimmedFg = editingFilterGroup.trim();
    const trimmedFgGu = editingFilterGroupGu.trim();

    if (!trimmedEn) {
      setError('English category name is required.');
      return;
    }
    if (!trimmedGu) {
      setError('Gujarati category name is required.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const res = await renameCategory(
        oldKey,
        trimmedEn,
        trimmedGu,
        trimmedFg || null,
        trimmedFg ? (trimmedFgGu || null) : null
      );

      // Update categories array
      const updated = [...categories];
      updated[index] = res.name;
      setCategories(updated);

      // Update categoryGuMap
      setCategoryGuMap((prev) => {
        const next = { ...prev };
        if (oldKey !== res.name) {
          delete next[oldKey];
        }
        next[res.name] = trimmedGu;
        return next;
      });

      // Update filterGroupMap & filterGroupGuMap
      setFilterGroupMap((prev) => {
        const next = { ...prev };
        if (oldKey !== res.name) delete next[oldKey];
        if (trimmedFg) next[res.name] = trimmedFg;
        else delete next[res.name];
        return next;
      });
      if (trimmedFg && trimmedFgGu) {
        setFilterGroupGuMap((prev) => ({ ...prev, [trimmedFg]: trimmedFgGu }));
      }

      setEditingIndex(null);
      setNotice(`Category "${trimmedEn}" (${trimmedGu}) updated.`);
      if (onOrderSaved) onOrderSaved();
      setTimeout(() => setNotice(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to update category');
    } finally {
      setIsSaving(false);
    }
  };

  // Add new category (Compulsory English and Gujarati fields)
  const handleCreateCategory = async () => {
    const trimmedEn = newCatEnName.trim();
    const trimmedGu = newCatGuName.trim();

    if (!trimmedEn) {
      setError('English category name is required.');
      return;
    }
    if (!trimmedGu) {
      setError('Gujarati category name is required.');
      return;
    }

    setIsCreatingCategory(true);
    setError(null);
    setNotice(null);

    try {
      await createCategory(trimmedEn, trimmedGu);
      setCategories((prev) => [...prev, trimmedEn]);
      setCategoryGuMap((prev) => ({ ...prev, [trimmedEn]: trimmedGu }));
      setNewCatEnName('');
      setNewCatGuName('');
      setIsAddingCategory(false);
      setNotice(`Category "${trimmedEn}" (${trimmedGu}) created.`);
      if (onOrderSaved) onOrderSaved();
      setTimeout(() => setNotice(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to create category');
    } finally {
      setIsCreatingCategory(false);
    }
  };

  // 1-Click Auto Translate helper for Add Category form
  const handleAutoTranslateNewCat = async () => {
    const clean = newCatEnName.trim();
    if (!clean) return;
    setIsTranslatingNewCat(true);
    setError(null);
    try {
      const res = await autoTranslateToGujarati(clean, 'category');
      if (res.success && res.translated) {
        setNewCatGuName(res.translated);
      } else if (res.error) {
        setError(res.error);
      }
    } catch {
      setError('Failed to auto-translate category name.');
    } finally {
      setIsTranslatingNewCat(false);
    }
  };

  // 1-Click Auto Translate helper for Edit Category form
  const handleAutoTranslateEditCat = async () => {
    const clean = editingEnName.trim();
    if (!clean) return;
    setIsTranslatingEditCat(true);
    setError(null);
    try {
      const res = await autoTranslateToGujarati(clean, 'category');
      if (res.success && res.translated) {
        setEditingGuName(res.translated);
      } else if (res.error) {
        setError(res.error);
      }
    } catch {
      setError('Failed to auto-translate category name.');
    } finally {
      setIsTranslatingEditCat(false);
    }
  };

  // Toggle active status for all products in category
  const handleToggleCategoryStatus = async (catName: string, shouldActivate: boolean) => {
    setTogglingCategory(catName);
    setError(null);
    setNotice(null);
    try {
      const res = await toggleCategoryProductsStatus(catName, shouldActivate);
      const updatedStats = await getCategoryProductStats();
      setCategoryStats(updatedStats || {});
      const guName = getGujaratiDisplayName(catName);
      setNotice(
        shouldActivate
          ? `"${catName}" (${guName}) - all ${res.count} products activated.`
          : `"${catName}" (${guName}) - all ${res.count} products deactivated.`
      );
      if (onOrderSaved) onOrderSaved();
      setTimeout(() => setNotice(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to toggle status');
    } finally {
      setTogglingCategory(null);
    }
  };

  // Open custom in-app Delete Confirmation Modal
  const handleOpenDelete = (index: number, catKey: string) => {
    const guName = getGujaratiDisplayName(catKey);
    setCategoryToDelete({ index, name: catKey, guName });
  };

  // Confirm delete category (Called from custom modal)
  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return;

    setIsDeleting(true);
    setError(null);
    setNotice(null);
    try {
      await deleteCategory(categoryToDelete.name);
      setCategories((prev) => prev.filter((_, i) => i !== categoryToDelete.index));
      setCategoryGuMap((prev) => {
        const next = { ...prev };
        delete next[categoryToDelete.name];
        return next;
      });
      setNotice(`Category "${categoryToDelete.name}" deleted.`);
      setCategoryToDelete(null);
      if (onOrderSaved) onOrderSaved();
      setTimeout(() => setNotice(null), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete category');
    } finally {
      setIsDeleting(false);
    }
  };

  // Save full reordered category list to DB
  const handleSaveOrder = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await updateCategoryOrders(categories);
      setSavedSuccess(true);
      if (onOrderSaved) onOrderSaved();
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 1000);
    } catch (err: any) {
      setError(err?.message || 'Failed to save order');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs font-sans">
        <div className="relative w-full max-w-lg rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 tracking-tight leading-tight">
                  Manage Categories
                </h3>
                <p className="text-[11px] text-slate-500 leading-tight">
                  English & Gujarati names, order sequence & product status
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsAddingCategory((prev) => !prev);
                  setEditingIndex(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
                title="Add Category"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Notice Banner */}
          {notice && (
            <div className="rounded-xl bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800 border border-emerald-200 flex items-center gap-2 animate-in fade-in shrink-0">
              <Check className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700 border border-red-200 shrink-0 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-red-400 hover:text-red-600">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Two-Field Add Category Bar (English & Gujarati) */}
          {isAddingCategory && (
            <div className="rounded-2xl border-2 border-blue-500 bg-blue-50/70 p-3.5 space-y-3 animate-in fade-in shrink-0 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New Category</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingCategory(false)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    English Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Biscuits"
                    value={newCatEnName}
                    onChange={(e) => setNewCatEnName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      Gujarati Name <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoTranslateNewCat}
                      disabled={isTranslatingNewCat || !newCatEnName.trim()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 disabled:opacity-40 transition-colors cursor-pointer"
                      title="Auto translate English to Gujarati"
                    >
                      {isTranslatingNewCat ? (
                        <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-blue-600" />
                      )}
                      <span>{isTranslatingNewCat ? 'Translating...' : 'Auto Translate'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="દા.ત. બિસ્કિટ"
                    value={newCatGuName}
                    onChange={(e) => setNewCatGuName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setIsAddingCategory(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/80 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateCategory}
                  disabled={isCreatingCategory || !newCatEnName.trim() || !newCatGuName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 transition-all cursor-pointer shadow-2xs"
                >
                  {isCreatingCategory ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>Create Category</span>
                </button>
              </div>
            </div>
          )}

          {/* Category List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
            {categories.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-400">No categories found.</p>
            ) : (
              categories.map((cat, index) => {
                const stat = categoryStats[cat];
                const isAllInactive = stat && stat.total > 0 && stat.active === 0;
                const isPartiallyInactive = stat && stat.total > 0 && stat.active < stat.total && stat.active > 0;
                const isToggling = togglingCategory === cat;
                const isEditing = editingIndex === index;
                const guName = getGujaratiDisplayName(cat);

                return (
                  <div
                    key={cat}
                    draggable={!isEditing}
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    className={`rounded-2xl border transition-all ${!isEditing ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${draggedIndex === index
                        ? 'border-blue-500 bg-blue-50 shadow-md scale-[1.01] z-10'
                        : isEditing
                          ? 'border-blue-500 bg-blue-50/40 p-3 shadow-xs'
                          : isAllInactive
                            ? 'border-slate-200 bg-slate-50/80 p-3 opacity-80'
                            : 'border-slate-200 bg-white p-3 hover:border-slate-300'
                      }`}
                  >
                    {isEditing ? (
                      /* Inline Two-Field Edit Box (English & Gujarati) */
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-blue-900">
                            Edit Category #{index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              English Name <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={editingEnName}
                              onChange={(e) => setEditingEnName(e.target.value)}
                              placeholder="e.g. PanMasala"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-bold text-slate-700">
                                Gujarati Name <span className="text-red-500">*</span>
                              </label>
                              <button
                                type="button"
                                onClick={handleAutoTranslateEditCat}
                                disabled={isTranslatingEditCat || !editingEnName.trim()}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 disabled:opacity-40 transition-colors cursor-pointer"
                                title="Auto translate English to Gujarati"
                              >
                                {isTranslatingEditCat ? (
                                  <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                                ) : (
                                  <Sparkles className="h-3 w-3 text-blue-600" />
                                )}
                                <span>{isTranslatingEditCat ? 'Translating...' : 'Auto Translate'}</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              value={editingGuName}
                              onChange={(e) => setEditingGuName(e.target.value)}
                              placeholder="દા.ત. પાન મસાલા"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-blue-200/70">
                          {(() => {
                            const existingFilterGroups = Array.from(
                              new Set(
                                Object.values(filterGroupMap)
                                  .map((v) => v?.trim())
                                  .filter((v): v is string => Boolean(v))
                              )
                            ).sort((a, b) => a.localeCompare(b));
                            const selectValue = isAddingCustomPillGroup
                              ? '__ADD_NEW__'
                              : editingFilterGroup;

                            return (
                              <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="block text-[11px] font-bold text-indigo-800">
                                        Filter Pill Group (Optional)
                                      </label>
                                      {isAddingCustomPillGroup ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setIsAddingCustomPillGroup(false);
                                            setEditingFilterGroup('');
                                            setEditingFilterGroupGu('');
                                          }}
                                          className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                        >
                                          Back to Dropdown
                                        </button>
                                      ) : editingFilterGroup ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingFilterGroup('');
                                            setEditingFilterGroupGu('');
                                          }}
                                          className="text-[10px] font-bold text-slate-500 hover:text-red-600 cursor-pointer"
                                        >
                                          Clear
                                        </button>
                                      ) : null}
                                    </div>

                                    {!isAddingCustomPillGroup ? (
                                      <select
                                        value={selectValue}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val === '__ADD_NEW__') {
                                            setIsAddingCustomPillGroup(true);
                                            setEditingFilterGroup('');
                                            setEditingFilterGroupGu('');
                                          } else {
                                            setIsAddingCustomPillGroup(false);
                                            setEditingFilterGroup(val);
                                            setEditingFilterGroupGu(val ? (filterGroupGuMap[val] || '') : '');
                                          }
                                        }}
                                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-base sm:text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                      >
                                        <option value="">— No Pill Group (Standalone) —</option>
                                        {existingFilterGroups.map((grp) => (
                                          <option key={grp} value={grp}>
                                            {grp}{filterGroupGuMap[grp] ? ` (${filterGroupGuMap[grp]})` : ''}
                                          </option>
                                        ))}
                                        <option value="__ADD_NEW__">+ Add New Pill Group...</option>
                                      </select>
                                    ) : (
                                      <input
                                        type="text"
                                        value={editingFilterGroup}
                                        onChange={(e) => setEditingFilterGroup(e.target.value)}
                                        placeholder="New Pill Name (e.g. Shampoo, Powder & Soap)"
                                        className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-base sm:text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                      />
                                    )}
                                  </div>

                                  {(isAddingCustomPillGroup || editingFilterGroup) && (
                                    <div>
                                      <div className="flex items-center justify-between mb-1">
                                        <label className="block text-[11px] font-bold text-indigo-800">
                                          Pill Group (ગુજરાતી - Optional)
                                        </label>
                                        <button
                                          type="button"
                                          disabled={isTranslatingPillGroup || !editingFilterGroup.trim()}
                                          onClick={async () => {
                                            if (!editingFilterGroup.trim()) return;
                                            setIsTranslatingPillGroup(true);
                                            try {
                                              const res = await autoTranslateToGujarati(editingFilterGroup);
                                              if (res.translated) {
                                                setEditingFilterGroupGu(res.translated);
                                              }
                                            } finally {
                                              setIsTranslatingPillGroup(false);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1 text-[10.5px] font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-40 transition-colors cursor-pointer"
                                          title="Auto translate Pill Group to Gujarati"
                                        >
                                          {isTranslatingPillGroup ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <Sparkles className="h-3 w-3" />
                                          )}
                                          <span>{isTranslatingPillGroup ? 'Translating...' : 'Auto Translate'}</span>
                                        </button>
                                      </div>
                                      <input
                                        type="text"
                                        value={editingFilterGroupGu}
                                        onChange={(e) => setEditingFilterGroupGu(e.target.value)}
                                        placeholder="દા.ત. શેમ્પૂ, પાવડર અને સાબુ"
                                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-base sm:text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                      />
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/80 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveRename(index)}
                            disabled={isSaving || !editingEnName.trim() || !editingGuName.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 transition-all cursor-pointer shadow-2xs"
                          >
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Display Mode: English Name + Gujarati Name + Count Pill + Action Buttons */
                      <div className="space-y-2">
                        {/* Top: Grip, Number, Names & Count Pill */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <GripVertical className="h-4 w-4 text-slate-400 shrink-0" />
                            <span className="text-xs font-bold text-slate-400 w-5 shrink-0">
                              #{index + 1}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {/* English Name (Primary) */}
                                <span
                                  className={`text-sm font-black truncate ${isAllInactive ? 'text-slate-400 line-through' : 'text-slate-900'
                                    }`}
                                >
                                  {cat}
                                </span>

                                {/* Gujarati Name Badge */}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-bold">
                                  <span className="text-emerald-500 text-[10px]">Guj:</span>
                                  <span>{guName}</span>
                                </span>

                                {filterGroupMap[cat] && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-[10.5px] font-bold">
                                    <span>Pill: {filterGroupMap[cat]}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Product Count Pill */}
                          {stat && (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${isAllInactive
                                ? 'bg-red-100 text-red-700 border border-red-200'
                                : isPartiallyInactive
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}
                            >
                              {isAllInactive
                                ? `All ${stat.total} Deactivated`
                                : `${stat.active}/${stat.total} Active`}
                            </span>
                          )}
                        </div>

                        {/* Bottom: Action Buttons Arranged Underneath */}
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 flex-wrap gap-1.5">
                          {/* Deactivate All / Activate All Button */}
                          {stat && stat.total > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleToggleCategoryStatus(cat, isAllInactive)}
                              disabled={isToggling || isSaving}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${isAllInactive
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-300'
                                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-300'
                                }`}
                              title={
                                isAllInactive
                                  ? 'Activate all products in this category'
                                  : 'Deactivate all products in this category'
                              }
                            >
                              {isToggling ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isAllInactive ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <EyeOff className="h-3 w-3" />
                              )}
                              <span>{isAllInactive ? 'Activate All' : 'Deactivate All'}</span>
                            </button>
                          ) : (
                            <span />
                          )}

                          {/* Reorder Up/Down + Edit + Delete Icons */}
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => startRename(index, cat)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Edit English & Gujarati Name"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => moveCategory(index, index - 1)}
                              disabled={index === 0}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => moveCategory(index, index + 1)}
                              disabled={index === categories.length - 1}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenDelete(index, cat)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              title="Delete Category"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Controls: Cancel and Clean 'Save Order' */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveOrder}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-all cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : savedSuccess ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Saved!</span>
                </>
              ) : (
                <span>Save Order</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Custom in-app Delete Confirmation Modal (Replaces browser window.confirm) */}
      {categoryToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150 font-sans">
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-slate-900 leading-tight">Delete Category?</h4>
                <p className="text-xs text-slate-500">This action cannot be undone.</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
                Category to delete
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                <span className="text-sm font-black text-slate-900">{categoryToDelete.name}</span>
                <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  {categoryToDelete.guName}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 pt-1.5 leading-snug">
                Products in this category will not be deleted, but will become unassigned.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCategoryToDelete(null)}
                disabled={isDeleting}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 flex items-center gap-1.5 shadow-md shadow-red-600/20 transition-all cursor-pointer"
              >
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span>Delete Category</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

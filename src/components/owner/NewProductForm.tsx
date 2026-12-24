'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { createProduct } from '@/app/owner/products/actions';
import { ArrowLeft, Trash2, Camera, Loader2, Sliders } from 'lucide-react';
import { toast } from 'sonner';
import CameraCaptureModal from '@/components/owner/CameraCaptureModal';
import ImageAdjustModal from '@/components/owner/ImageAdjustModal';
import ProductBasicDetailsFields from '@/components/owner/ProductBasicDetailsFields';
import ProductVariantsFields from '@/components/owner/ProductVariantsFields';
import LoadingProductImage from '@/components/common/LoadingProductImage';
import { compressImageFileToDataUrl } from '@/lib/imageCompress';

export default function NewProductForm({
  categories,
  categoryGuMap = {},
}: {
  categories: string[];
  categoryGuMap?: Record<string, string>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [categoryError, setCategoryError] = useState(false);
  const [variantNameErrors, setVariantNameErrors] = useState<number[]>([]);

  const handlePhotoCaptured = (url: string) => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    setImageUrl(url);
    setPreviewUrl(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setPreviewUrl(dataUrl);
      setImageUrl(dataUrl);
      setIsAdjustModalOpen(true);
    } catch {
      // Ignore invalid file
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (isSubmitting) {
      e.preventDefault();
      return;
    }
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get('name') || '').trim();
    const nameGu = String(fd.get('nameGu') || '').trim();
    const category = String(fd.get('category') || '').trim();
    const categoryGu = String(fd.get('categoryGu') || '').trim();

    const hasNameError = !name && !nameGu;
    const hasCategoryError = !category && !categoryGu;
    let badVariantIndices: number[] = [];
    try {
      const parsedVariants = JSON.parse(String(fd.get('variants') || '[]'));
      if (Array.isArray(parsedVariants)) {
        badVariantIndices = parsedVariants
          .map((v: any, idx: number) => (!String(v?.name || '').trim() && !String(v?.nameGu || '').trim() ? idx : -1))
          .filter((idx: number) => idx !== -1);
      }
    } catch {}

    setNameError(hasNameError);
    setCategoryError(hasCategoryError);
    setVariantNameErrors(badVariantIndices);

    if (hasNameError || hasCategoryError || badVariantIndices.length > 0) {
      e.preventDefault();
      if (hasNameError) {
        toast.error('Please enter either Product Name (English) or Product Name (ગુજરાતી).');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (hasCategoryError) {
        toast.error('Please select/enter Category (English) or Category Name (ગુજરાતી).');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        toast.error(`Please enter Variant Name (English or ગુજરાતી) for Variant #${badVariantIndices[0] + 1}.`);
      }
      return;
    }
    setIsSubmitting(true);
  };

  return (
    <div className="w-full space-y-3 font-sans">
      <div className="flex items-center justify-between gap-2">
        <Link href="/owner/products" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-700 transition-colors">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Products</span>
        </Link>
      </div>

      <form 
        action={createProduct} 
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm"
      >
        
        {/* Basic Info (Left) + Product Image (Right) on Desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <ProductBasicDetailsFields
              categories={categories}
              categoryGuMap={categoryGuMap}
              nameError={nameError}
              categoryError={categoryError}
              onClearNameError={() => setNameError(false)}
              onClearCategoryError={() => setCategoryError(false)}
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">
              Product Image
            </h2>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="imageFile" className="block text-sm font-medium text-slate-700">Upload or Capture</label>
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Take Photo
                </button>
              </div>

            <div className="flex flex-col gap-3">
              <input 
                ref={fileInputRef}
                type="file" 
                id="imageFile" 
                name="imageFile" 
                accept="image/*"
                onChange={handleFileChange}
                className="w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 transition-all cursor-pointer bg-white"
              />
              <div className="flex items-center gap-2">
                <hr className="flex-1 border-slate-200" />
                <span className="text-xs font-semibold text-slate-400 uppercase">OR PASTE URL</span>
                <hr className="flex-1 border-slate-200" />
              </div>
              <div className="flex gap-2">
                <input 
                  type="text"
                  inputMode="url"
                  id="imageUrl" 
                  name="imageUrl" 
                  value={imageUrl}
                  onChange={(e) => {
                    if (fileInputRef.current) fileInputRef.current.value = '';
                    setImageUrl(e.target.value);
                    if (e.target.value === '') setPreviewUrl('');
                  }}
                  className="flex-1 rounded-lg border border-slate-300 p-2.5 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all" 
                  placeholder="https://example.com/image.jpg" 
                />
                <button 
                  type="button"
                  onClick={() => setPreviewUrl(imageUrl)}
                  className="rounded-lg bg-slate-100 border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Verify
                </button>
              </div>
            </div>
          </div>
          
          {previewUrl && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div className="relative h-28 w-28 rounded-xl border border-slate-200 bg-white p-1.5 overflow-hidden flex items-center justify-center shrink-0 shadow-2xs">
                  <LoadingProductImage
                    src={previewUrl}
                    alt="Preview"
                    lazy={false}
                    spinnerSizeClassName="h-5 w-5"
                    imgClassName="h-full w-full object-contain rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => { setImageUrl(''); setPreviewUrl(''); }}
                    className="absolute top-1 right-1 z-20 bg-white/90 hover:bg-red-50 hover:text-red-600 rounded-full p-1 shadow-sm text-slate-500 transition-colors"
                    title="Remove Photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5 flex-1">
                  <button
                    type="button"
                    onClick={() => setIsAdjustModalOpen(true)}
                    className="flex items-center gap-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 px-4 py-2 text-xs sm:text-sm font-bold text-blue-700 transition-all shadow-2xs cursor-pointer active:scale-95"
                  >
                    <Sliders className="h-4 w-4" />
                    <span>Adjust & Fit Dimensions</span>
                  </button>
                  <p className="text-xs text-slate-500 leading-normal">
                    Scale image width & height, rotate, or center the product so no part is cropped in the catalog.
                  </p>
                </div>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Variants Section (Full Width for Clean Spacing) */}
        <ProductVariantsFields
          variantNameErrors={variantNameErrors}
          onClearVariantNameError={(idx) =>
            setVariantNameErrors((prev) => prev.filter((i) => i !== idx))
          }
        />

        <div className="pt-6 mt-6 border-t border-slate-200 flex justify-end gap-3">
          <Link href="/owner" className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm">
            Cancel
          </Link>
          <button 
            type="submit" 
            disabled={isSubmitting}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving Product...</span>
              </>
            ) : (
              <span>Save Product</span>
            )}
          </button>
        </div>

      </form>

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handlePhotoCaptured}
      />

      <ImageAdjustModal
        isOpen={isAdjustModalOpen}
        imageSrc={previewUrl}
        onClose={() => setIsAdjustModalOpen(false)}
        onSave={(adjustedUrl) => {
          setImageUrl(adjustedUrl);
          setPreviewUrl(adjustedUrl);
        }}
      />

      {/* Floating Center Loading Modal when submitting */}
      {isSubmitting && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/30 backdrop-blur-[1px] animate-in fade-in duration-150">
          <div className="w-52 h-36 bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 p-4 flex flex-col items-center justify-center gap-2.5 animate-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            </div>
            <div className="text-center">
              <p className="text-sm font-black text-slate-800">
                Saving Product...
              </p>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                Uploading photo & catalog data
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


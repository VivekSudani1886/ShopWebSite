'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Layers } from 'lucide-react';
import CategoryReorderModal from './CategoryReorderModal';

export default function ReorderCategoryButton({ 
  categories, 
  categoryGuMap,
  className,
  defaultOpen = false,
}: { 
  categories: string[]; 
  categoryGuMap?: Record<string, string>;
  className?: string; 
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const router = useRouter();

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={className || "flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-all shadow-xs cursor-pointer"}
      >
        <Layers className="h-4 w-4 text-blue-600 shrink-0" />
        <span className="truncate">Manage Categories</span>
      </button>

      <CategoryReorderModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        categories={categories}
        categoryGuMap={categoryGuMap}
        onOrderSaved={() => router.refresh()}
      />
    </>
  );
}

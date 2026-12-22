'use client';

import { Compass } from 'lucide-react';

interface DiscoverButtonProps {
  onClick: () => void;
  label: string;
  className?: string;
}

export default function DiscoverButton({ onClick, label, className = '' }: DiscoverButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-[#002147] text-slate-800 hover:text-white border border-slate-200 hover:border-[#002147] text-xs font-semibold shadow-xs transition-all duration-300 ${className}`}
    >
      <Compass className="w-3.5 h-3.5 text-cyan-700 group-hover:text-amber-300 transition-transform duration-500 group-hover:rotate-180" />
      <span>{label}</span>
    </button>
  );
}

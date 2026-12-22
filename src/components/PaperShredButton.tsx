'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';

interface PaperShredButtonProps {
  onClick: () => void | Promise<void>;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export default function PaperShredButton({
  onClick,
  label = 'Delete',
  className = '',
  disabled = false,
}: PaperShredButtonProps) {
  const [shredding, setShredding] = useState(false);

  const handleClick = async () => {
    if (disabled || shredding) return;
    setShredding(true);
    setTimeout(async () => {
      await onClick();
      setShredding(false);
    }, 320);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || shredding}
      className={`group relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 text-xs font-semibold overflow-hidden transition-all duration-200 ${className}`}
    >
      {/* Animated Paper Shredder Icon */}
      <span className="relative flex items-center justify-center w-4 h-4">
        <Trash2
          className={`w-3.5 h-3.5 transition-transform duration-300 ${
            shredding ? 'scale-110 rotate-6' : 'group-hover:-translate-y-0.5'
          }`}
        />
        {/* Falling paper strips on shred/hover */}
        <span
          className={`absolute -bottom-1 left-0.5 w-0.5 h-2 bg-current rounded-full transition-all duration-300 ${
            shredding ? 'translate-y-2 opacity-100' : 'opacity-0 group-hover:opacity-70 group-hover:translate-y-1'
          }`}
        />
        <span
          className={`absolute -bottom-1 left-1.5 w-0.5 h-2.5 bg-current rounded-full transition-all duration-300 delay-75 ${
            shredding ? 'translate-y-2.5 opacity-100' : 'opacity-0 group-hover:opacity-70 group-hover:translate-y-1.5'
          }`}
        />
        <span
          className={`absolute -bottom-1 right-0.5 w-0.5 h-2 bg-current rounded-full transition-all duration-300 delay-100 ${
            shredding ? 'translate-y-2 opacity-100' : 'opacity-0 group-hover:opacity-70 group-hover:translate-y-1'
          }`}
        />
      </span>
      <span>{shredding ? 'Shredding...' : label}</span>
    </button>
  );
}

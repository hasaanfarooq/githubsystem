'use client';

import { useEffect, useRef, useState } from 'react';

interface QuickGotoOption {
  id: string;
  label: string;
}

interface QuickGotoFilterProps {
  options: QuickGotoOption[];
  activeId: string;
  onSelect: (id: any) => void;
}

export default function QuickGotoFilter({ options, activeId, onSelect }: QuickGotoFilterProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; top: number; height: number }>({
    left: 0,
    width: 0,
    top: 0,
    height: 0,
  });

  useEffect(() => {
    const activeBtn = btnRefs.current[activeId];
    if (activeBtn) {
      setPillStyle({
        left: activeBtn.offsetLeft,
        top: activeBtn.offsetTop,
        width: activeBtn.offsetWidth,
        height: activeBtn.offsetHeight,
      });
    }
  }, [activeId, options.length]);

  return (
    <div
      ref={containerRef}
      className="relative flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white/60 border border-white/80 shadow-xs backdrop-blur-md"
    >
      {/* Sliding iOS-Spring Active Pill */}
      {pillStyle.width > 0 && (
        <div
          className="absolute rounded-xl bg-[#002147] shadow-md pointer-events-none"
          style={{
            left: pillStyle.left,
            top: pillStyle.top,
            width: pillStyle.width,
            height: pillStyle.height,
            transition: 'all 0.38s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        />
      )}

      <span className="relative z-10 text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2">
        Quick Go-To:
      </span>
      {options.map((opt) => {
        const isActive = opt.id === activeId;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[opt.id] = el;
            }}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`relative z-10 px-3 py-1 rounded-xl text-xs font-semibold transition-colors duration-200 ${
              isActive ? 'text-white' : 'text-slate-700 hover:text-violet-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

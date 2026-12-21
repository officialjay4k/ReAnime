import { useState, useRef, useEffect } from 'react';

interface GlassSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
  className?: string;
  hideThumb?: boolean;
  color?: string;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  disabled?: boolean;
}

export default function GlassSlider({ 
  value, min = 0, max = 100, step = 1, onChange, className = '', hideThumb = false, color = 'rgba(255,255,255,0.7)',
  onDragStart, onDragEnd, disabled = false
}: GlassSliderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  const handlePointerDown = (e: React.PointerEvent) => {
    if (disabled) return;
    setIsDragging(true);
    onDragStart?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateValue(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (disabled || !isDragging) return;
    updateValue(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (disabled) return;
    setIsDragging(false);
    onDragEnd?.();
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const updateValue = (clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const newValue = min + pos * (max - min);
    onChange(newValue);
  };

  return (
    <div className={`relative flex items-center select-none h-8 ${className}`}>
      <div 
        ref={trackRef}
        className={`relative w-full h-1.5 bg-white/20 rounded-full overflow-visible ${disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div 
          className="absolute left-0 top-0 h-full rounded-full transition-all duration-75"
          style={{ width: `${percentage}%`, background: color, boxShadow: `0 0 10px ${color}` }}
        />
        
        {!hideThumb && (
          <div 
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-5 rounded-full bg-white/10 backdrop-blur-md border border-white/40 shadow-[0_2px_4px_rgba(0,0,0,0.1),inset_0_0_0_1px_rgba(255,255,255,0.1)] z-10 transition-transform duration-100 ease-out ${
              isDragging ? 'scale-110 cursor-grabbing bg-white/30' : 'hover:scale-110 cursor-grab'
            }`}
            style={{ left: `${percentage}%` }}
          />
        )}
      </div>
    </div>
  );
}
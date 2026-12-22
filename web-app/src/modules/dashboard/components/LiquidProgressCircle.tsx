import React from 'react';
import { Check } from 'lucide-react';

interface LiquidProgressCircleProps {
    percentage: number;
    color: string;
    size?: number;
    isCompleted: boolean;
    onClick?: (e: React.MouseEvent) => void;
}

// One per habit row: plain CSS transitions on purpose. With framer-motion every row built three
// JS-animated components, and switching the habits tab had to create all of them at once.
const SPRING = 'cubic-bezier(0.34, 1.3, 0.64, 1)';

export const LiquidProgressCircle: React.FC<LiquidProgressCircleProps> = ({
    percentage,
    color,
    size = 40,
    isCompleted,
    onClick
}) => {
    // Clamp percentage
    const p = Math.min(100, Math.max(0, percentage));
    
    // Determine if we should show the wave (only when partially full)
    const showWave = p > 0 && p < 100;

    return (
        <button
            type="button"
            onClick={onClick}
            className="relative rounded-full overflow-hidden flex items-center justify-center border transition-[transform,border-color] duration-200 active:scale-90"
            style={{
                width: size,
                height: size,
                borderColor: isCompleted ? color : 'rgba(255,255,255,0.1)',
                backgroundColor: 'rgba(0,0,0,0.2)',
                boxShadow: isCompleted ? `0 0 10px ${color}40` : 'none',
            }}
        >
            {/* Liquid Fill Container - Mask */}
            <div className="absolute inset-0 rounded-full overflow-hidden">
                <div
                    className="absolute inset-0 w-full h-full origin-bottom"
                    style={{ backgroundColor: color, transform: `translateY(${100 - p}%)`, transition: 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                    {/* Wave Animation - Optimized to Single Layer for Performance */}
                    {showWave && (
                        <div
                            className="lux-row-loop absolute -top-[12px] left-[-50%] w-[200%] h-[24px]"
                            style={{
                                animation: 'lux-wave 2s linear infinite',
                                backgroundImage: `url("data:image/svg+xml,%3Csvg width='200' height='24' viewBox='0 0 200 24' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 12C40 12 60 0 100 0C140 0 160 12 200 12V24H0V12Z' fill='${encodeURIComponent(color)}' fill-opacity='0.8'/%3E%3C/svg%3E")`,
                                backgroundSize: "50% 100%",
                                backgroundRepeat: "repeat-x",
                                willChange: 'transform'
                            }}
                        />
                    )}
                </div>
            </div>

            {/* Checkmark */}
             <div
                className="relative z-10"
                style={{
                    opacity: isCompleted ? 1 : 0,
                    transform: isCompleted ? 'none' : 'scale(0.5) rotate(-45deg)',
                    transition: `transform 0.35s ${SPRING}, opacity 0.2s ease-out`,
                }}
            >
                <Check size={size * 0.5} className="text-white drop-shadow-md" strokeWidth={3} />
            </div>
            
            {/* Glossy Overlay */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
        </button>
    );
};

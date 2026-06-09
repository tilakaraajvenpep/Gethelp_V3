'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';

export interface Slide {
    imageUrl: string;
    title: string;
    subtitle: string;
}

interface HeroSlideshowProps {
    slides: Slide[];
}

export default function HeroSlideshow({ slides }: HeroSlideshowProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isHovering, setIsHovering] = useState(false);
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    // Safeguard for empty slides
    if (!slides || slides.length === 0) {
        return (
            <div className="w-[420px] h-[530px] rounded-3xl bg-[#1B2B4B] flex items-center justify-center text-white/50 border border-white/10">
                No active slides.
            </div>
        );
    }

    const nextSlide = useCallback(() => {
        setCurrentIndex((prevIndex) => (prevIndex + 1) % slides.length);
    }, [slides.length]);

    const prevSlide = useCallback(() => {
        setCurrentIndex((prevIndex) => (prevIndex - 1 + slides.length) % slides.length);
    }, [slides.length]);

    // Handle autoplay timer
    useEffect(() => {
        if (!isHovering && slides.length > 1) {
            timerRef.current = setInterval(nextSlide, 3000);
        }
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
        };
    }, [nextSlide, isHovering, slides.length]);

    return (
        <div
            className="relative w-full lg:w-[420px] h-[530px] rounded-[32px] overflow-hidden border border-white/15 bg-[#1B2B4B] shadow-2xl group transition-all duration-300 hover:shadow-[0_20px_50px_rgba(27,43,75,0.3)]"
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
        >
            {/* Slides container */}
            <div className="relative w-full h-full">
                {slides.map((slide, index) => {
                    const isActive = index === currentIndex;
                    return (
                        <div
                            key={index}
                            className={`absolute inset-0 w-full h-full transition-all duration-1000 ease-in-out ${
                                isActive 
                                    ? 'opacity-100 scale-100 z-10 visible' 
                                    : 'opacity-0 scale-105 z-0 invisible pointer-events-none'
                            }`}
                        >
                            {/* Slide Image or Fallback SVG */}
                            {slide.imageUrl.endsWith('.svg') ? (
                                <iframe
                                    src={slide.imageUrl}
                                    className="w-full h-full border-none select-none pointer-events-none"
                                    title={slide.title}
                                />
                            ) : (
                                <img
                                    src={slide.imageUrl}
                                    alt={slide.title}
                                    className="w-full h-full object-cover select-none pointer-events-none"
                                />
                            )}

                            {/* Gradient overlay for text contrast */}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent z-10" />



                            {/* Overlay Text (Only text visible on the image) */}
                            <div className="absolute bottom-12 left-6 right-6 z-20 text-left transform translate-y-0 transition-transform duration-700">
                                <h3 className="font-serif text-base sm:text-lg font-bold text-white tracking-wide leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] mb-1.5">
                                    {slide.title}
                                </h3>
                                <p className="text-xs sm:text-sm text-white/90 font-medium leading-relaxed drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                                    {slide.subtitle}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Hover Arrow Controls */}
            {slides.length > 1 && (
                <>
                    <button
                        onClick={prevSlide}
                        className="absolute left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 hover:bg-white/25 active:scale-90"
                        aria-label="Previous Slide"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                        onClick={nextSlide}
                        className="absolute right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 hover:bg-white/25 active:scale-90"
                        aria-label="Next Slide"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </>
            )}

            {/* Pagination Indicators */}
            {slides.length > 1 && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex gap-2">
                    {slides.map((_, index) => (
                        <button
                            key={index}
                            onClick={() => setCurrentIndex(index)}
                            className={`h-2 rounded-full transition-all duration-500 ${
                                index === currentIndex 
                                    ? 'w-6 bg-[#F5A623]' 
                                    : 'w-2 bg-white/30 hover:bg-white/50'
                            }`}
                            aria-label={`Go to slide ${index + 1}`}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

'use client'

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

interface Category {
    name: string;
    slug: string;
    icon: string;
}

interface HeroSearchBarProps {
    categories: Category[];
}

export default function HeroSearchBar({ categories }: HeroSearchBarProps) {
    const router = useRouter();
    const [selectedCategory, setSelectedCategory] = useState('');
    const [searchQuery, setSearchQuery] = useState('');

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        
        let url = '/services';
        const params = new URLSearchParams();
        
        if (selectedCategory && selectedCategory !== 'all') {
            params.append('category', selectedCategory);
        }
        if (searchQuery.trim()) {
            params.append('search', searchQuery.trim());
        }
        
        const queryString = params.toString();
        if (queryString) {
            url += `?${queryString}`;
        }
        
        router.push(url);
    };

    return (
        <form 
            onSubmit={handleSearch} 
            className="flex flex-col sm:flex-row bg-white rounded-2xl p-1.5 gap-1.5 max-w-xl shadow-2xl border border-gray-100/50"
        >
            <div className="flex flex-1 items-center min-w-0">
                <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="bg-white text-gray-800 px-4 py-3 rounded-lg border-none outline-none font-bold text-sm w-36 sm:w-44 cursor-pointer focus:ring-0 truncate"
                >
                    <option value="all">🏠 All Services</option>
                    {categories.map((cat) => (
                        <option key={cat.slug} value={cat.slug}>
                            {cat.name}
                        </option>
                    ))}
                </select>
                <div className="h-8 w-px bg-gray-200 self-center hidden sm:block"></div>
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="What service are you looking for?"
                    className="flex-1 bg-white text-gray-800 px-4 py-3 outline-none text-sm focus:ring-0 placeholder-gray-400 font-medium"
                />
            </div>
            <button
                type="submit"
                className="bg-[#F5A623] hover:bg-[#e0941a] text-white font-black px-7 py-3.5 rounded-xl text-sm transition-all duration-200 text-center active:scale-95 flex items-center justify-center gap-2 shadow-md shadow-[#F5A623]/10"
            >
                <Search className="w-4 h-4" />
                Search
            </button>
        </form>
    );
}

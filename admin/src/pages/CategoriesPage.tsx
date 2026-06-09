import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import CategoryForm from '../components/CategoryForm'
import { Plus, Edit3, Trash2, Folder, Layers, ShieldCheck, Box, Info, LayoutGrid, List, Search } from 'lucide-react'
import { useAlert } from '../hooks/useAlert'


export default function CategoriesPage() {
    const queryClient = useQueryClient()
    const { showConfirm } = useAlert()
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingCategory, setEditingCategory] = useState<any>(null)
    const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')
    const [searchQuery, setSearchQuery] = useState('')

    const { data: categories, isLoading } = useQuery<any[]>({
        queryKey: ['categories'],
        queryFn: async () => {
            const response = await api.get('/admin/categories')
            return response.data.data
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.delete(`/admin/categories/${id}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories'] })
        },
    })

    const handleAdd = () => {
        setEditingCategory(null)
        setIsFormOpen(true)
    }

    const handleEdit = (category: any) => {
        setEditingCategory(category)
        setIsFormOpen(true)
    }

    const handleDelete = async (id: string) => {
        showConfirm({
            title: 'Delete Category',
            message: 'Are you sure you want to delete this category?',
            type: 'error',
            confirmLabel: 'Delete',
            onConfirm: () => deleteMutation.mutate(id)
        })
    }

    const filteredCategories = categories?.filter((category: any) => {
        const query = searchQuery.toLowerCase().trim();
        if (!query) return true;
        return (
            category.name?.toLowerCase().includes(query) ||
            category.slug?.toLowerCase().includes(query) ||
            category.description?.toLowerCase().includes(query)
        );
    });

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground font-medium">Indexing categories...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Taxonomy</h1>
                    <p className="text-muted-foreground mt-1 font-medium">Organize and classify your service infrastructure.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    {/* Search Input Box */}
                    <div className="relative flex items-center bg-muted/40 border border-border/50 rounded-2xl px-3.5 py-1.5 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 transition-all w-full md:w-64">
                        <Search className="w-4 h-4 text-muted-foreground shrink-0 mr-2" />
                        <input
                            type="text"
                            placeholder="Search classifications..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="bg-transparent border-0 outline-none text-xs font-semibold placeholder:text-muted-foreground/60 w-full text-foreground"
                        />
                    </div>

                    {/* View Switcher Toggle */}
                    <div className="flex items-center bg-muted/60 p-1 rounded-2xl border border-border/50">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                                viewMode === 'grid' 
                                    ? 'bg-white shadow-md text-primary font-black scale-105' 
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                            title="Grid View"
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                                viewMode === 'table' 
                                    ? 'bg-white shadow-md text-primary font-black scale-105' 
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                            title="Table View"
                        >
                            <List className="w-4 h-4" />
                        </button>
                    </div>

                    <button
                        onClick={handleAdd}
                        className="btn-primary shadow-lg shadow-primary/20"
                    >
                        <Plus className="w-5 h-5" />
                        New Classification
                    </button>
                </div>
            </div>

            {filteredCategories && filteredCategories.length > 0 ? (
                viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredCategories.map((category: any) => (
                            <div key={category.id} className="glass-card group flex flex-col animate-slide-up">
                                <div className="p-8 flex-1">
                                    <div className="flex items-start justify-between mb-6">
                                        <div className="p-1 rounded-2xl bg-primary/5 text-primary shadow-inner w-14 h-14 overflow-hidden flex items-center justify-center border border-border/50">
                                            {category.iconUrl ? (
                                                <img src={category.iconUrl} alt={category.name} className="w-full h-full object-cover rounded-xl" />
                                            ) : (
                                                <Layers className="w-6 h-6" />
                                            )}
                                        </div>
                                        <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border ${
                                            category.isActive 
                                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                : 'bg-muted text-muted-foreground border-border'
                                        }`}>
                                            {category.isActive ? 'Active' : 'Archived'}
                                        </span>
                                    </div>

                                    <div className="space-y-1 mb-4">
                                        <h3 className="text-xl font-black tracking-tight group-hover:text-primary transition-colors">{category.name}</h3>
                                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-bold uppercase tracking-tighter">
                                            <Box className="w-3 h-3" />
                                            {category.slug}
                                        </div>
                                    </div>

                                    {category.description ? (
                                        <p className="text-muted-foreground text-sm line-clamp-2 min-h-[40px] mb-6 font-medium leading-relaxed">
                                            {category.description}
                                        </p>
                                    ) : (
                                        <div className="min-h-[40px] mb-6 flex items-center gap-2 text-muted-foreground/40 italic text-sm font-medium">
                                            <Info className="w-4 h-4" />
                                            No description provided.
                                        </div>
                                    )}

                                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-muted/40 border border-border/50 w-fit">
                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                        <span className="text-xs font-black">
                                            {category._count?.services || 0}
                                            <span className="text-muted-foreground ml-1">Services Linked</span>
                                        </span>
                                    </div>
                                </div>

                                <div className="p-8 pt-0 flex gap-3">
                                    <button
                                        onClick={() => handleEdit(category)}
                                        className="flex-1 flex items-center justify-center gap-2 bg-muted hover:bg-primary hover:text-white px-3 py-3 rounded-2xl text-xs font-black transition-all uppercase tracking-widest"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        Modify
                                    </button>
                                    <button
                                        onClick={() => handleDelete(category.id)}
                                        className="px-4 py-3 rounded-2xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="glass-card overflow-hidden animate-slide-up">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border/50 bg-muted/30">
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Icon</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Classification</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Slug</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Description</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Services Linked</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground">Status</th>
                                        <th className="p-5 text-xs font-black uppercase tracking-wider text-muted-foreground text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredCategories.map((category: any) => (
                                        <tr key={category.id} className="border-b border-border/40 hover:bg-muted/10 transition-colors">
                                            <td className="p-5">
                                                <div className="p-1 rounded-xl bg-primary/5 text-primary shadow-inner w-10 h-10 overflow-hidden flex items-center justify-center border border-border/50">
                                                    {category.iconUrl ? (
                                                        <img src={category.iconUrl} alt={category.name} className="w-full h-full object-cover rounded-lg" />
                                                    ) : (
                                                        <Layers className="w-5 h-5" />
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-5">
                                                <span className="font-extrabold text-gray-900 block">{category.name}</span>
                                            </td>
                                            <td className="p-5">
                                                <span className="text-xs font-bold uppercase tracking-tighter text-muted-foreground bg-muted px-2.5 py-1 rounded-lg border border-border/50">
                                                    {category.slug}
                                                </span>
                                            </td>
                                            <td className="p-5 max-w-xs">
                                                {category.description ? (
                                                    <p className="text-sm font-medium text-muted-foreground truncate" title={category.description}>
                                                        {category.description}
                                                    </p>
                                                ) : (
                                                    <span className="text-xs italic text-muted-foreground/45">No description</span>
                                                )}
                                            </td>
                                            <td className="p-5">
                                                <span className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                                                    <ShieldCheck className="w-4 h-4 text-primary" />
                                                    {category._count?.services || 0}
                                                </span>
                                            </td>
                                            <td className="p-5">
                                                <span className={`inline-block px-2.5 py-1 text-[9px] font-black uppercase tracking-widest rounded-full border ${
                                                    category.isActive 
                                                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                        : 'bg-muted text-muted-foreground border-border'
                                                }`}>
                                                    {category.isActive ? 'Active' : 'Archived'}
                                                </span>
                                            </td>
                                            <td className="p-5 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => handleEdit(category)}
                                                        className="flex items-center gap-1 bg-muted hover:bg-primary hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all uppercase tracking-widest border border-border/50"
                                                    >
                                                        <Edit3 className="w-3 h-3" />
                                                        Modify
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(category.id)}
                                                        className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all border border-red-500/10"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )
            ) : (
                <div className="text-center py-24 glass-card border-dashed">
                    <Folder className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" />
                    <h3 className="text-xl font-black tracking-tight">
                        {searchQuery ? 'No Classifications Found' : 'No Classifications'}
                    </h3>
                    <p className="text-muted-foreground mt-2 font-medium leading-relaxed">
                        {searchQuery 
                            ? 'No matches found for your search term. Try a different query!' 
                            : 'Start by creating categories to organize your service portfolio.'}
                    </p>
                </div>
            )}

            {isFormOpen && (
                <CategoryForm
                    isOpen={isFormOpen}
                    onClose={() => setIsFormOpen(false)}
                    category={editingCategory}
                />
            )}
        </div>
    )
}

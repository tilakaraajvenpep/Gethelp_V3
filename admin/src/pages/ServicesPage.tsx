import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import ServiceForm from '../components/ServiceForm'
import { Plus, Edit3, Trash2, Tag, Clock, CircleDollarSign, Layers, Package, AlertCircle, ImageOff, Search, LayoutGrid, List } from 'lucide-react'
import { useAlert } from '../hooks/useAlert'


export default function ServicesPage() {
    const queryClient = useQueryClient()
    const { showConfirm } = useAlert()
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingService, setEditingService] = useState<any>(null)
    const [viewMode, setViewMode] = useState<'category' | 'grid' | 'table'>('category')
    const [search, setSearch] = useState('')

    const { data: services, isLoading: isLoadingServices } = useQuery({
        queryKey: ['services'],
        queryFn: async () => {
            const response = await api.get('/admin/services')
            return response.data.data
        },
    })

    const { data: categories } = useQuery({
        queryKey: ['categories'],
        queryFn: async () => {
            const response = await api.get('/admin/categories')
            return response.data.data
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.delete(`/admin/services/${id}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['services'] })
        },
    })

    const handleAdd = () => {
        setEditingService(null)
        setIsFormOpen(true)
    }

    const handleEdit = (service: any) => {
        setEditingService(service)
        setIsFormOpen(true)
    }

    const handleDelete = async (id: string) => {
        showConfirm({
            title: 'Delete Service',
            message: 'Are you sure you want to delete this service?',
            type: 'error',
            confirmLabel: 'Delete',
            onConfirm: () => deleteMutation.mutate(id)
        })
    }

    const renderServiceCard = (service: any) => (
        <div key={service.id} className="glass-card group flex flex-col animate-slide-up">

            {/* Service Image Thumbnail */}
            <div className="w-full h-36 rounded-t-2xl overflow-hidden bg-muted/30 border-b border-border flex items-center justify-center relative">
                {service.imageUrl ? (
                    <img
                        src={service.imageUrl}
                        alt={service.name}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground/40">
                        <ImageOff className="w-8 h-8" />
                        <span className="text-[9px] font-black uppercase tracking-widest">No Image</span>
                    </div>
                )}
                <span className={`absolute top-2 right-2 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest rounded-full border ${
                    service.isActive
                        ? 'bg-emerald-500/90 text-white border-emerald-600'
                        : 'bg-black/50 text-white/70 border-white/10'
                }`}>
                    {service.isActive ? 'Active' : 'Inactive'}
                </span>
            </div>

            <div className="p-6 flex-1">
                <div className="mb-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <div className="w-1.5 h-4 bg-primary rounded-full"></div>
                            <h3 className="text-lg font-bold tracking-tight">{service.name}</h3>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-primary font-bold uppercase tracking-tighter">
                            <Tag className="w-3 h-3" />
                            {service.category?.name || 'Uncategorized'}
                        </div>
                    </div>
                </div>

                <p className="text-muted-foreground text-sm line-clamp-2 min-h-[40px] mb-6 font-medium leading-relaxed">
                    {service.description || 'No description provided.'}
                </p>

                <div className="grid grid-cols-2 gap-3 mb-6">
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
                        <div className="flex items-center gap-2 text-muted-foreground mb-1">
                            <CircleDollarSign className="w-3.5 h-3.5" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Base Price</span>
                        </div>
                        <span className="text-lg font-black tracking-tight">₹{service.basePrice}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
                        <div className="flex items-center gap-2 text-muted-foreground mb-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Duration</span>
                        </div>
                        <span className="text-lg font-black tracking-tight">
                            {service.baseDuration}
                            <span className="text-[10px] ml-0.5 mr-0.5">min</span>
                            {service.bufferTime > 0 && (
                                <span className="text-[9px] font-bold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded-full ml-1 whitespace-nowrap">
                                    +{service.bufferTime}m buffer
                                </span>
                            )}
                        </span>
                    </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-primary/5 border border-primary/10">
                    <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary" />
                        <span className="text-xs font-bold">Hourly Billing Rate</span>
                    </div>
                    <span className="font-black text-primary">₹{service.hourlyRate}<span className="text-[10px] opacity-60 ml-0.5">/hr</span></span>
                </div>
            </div>

            {service.addons && service.addons.length > 0 && (
                <div className="px-6 py-3 bg-muted/20 border-t border-border flex items-center gap-2">
                    <Package className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                        {service.addons.length} Extension Modules Available
                    </span>
                </div>
            )}

            <div className="p-6 pt-0 flex gap-3 mt-auto">
                <button
                    onClick={() => handleEdit(service)}
                    className="flex-1 flex items-center justify-center gap-2 bg-muted hover:bg-primary hover:text-white px-3 py-2.5 rounded-xl text-xs font-bold transition-all"
                >
                    <Edit3 className="w-3.5 h-3.5" />
                    Configure
                </button>
                <button
                    onClick={() => handleDelete(service.id)}
                    className="px-3 py-2.5 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    )

    if (isLoadingServices) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground font-medium">Loading catalog...</p>
            </div>
        );
    }

    const filteredServices = (services || []).filter((s: any) => {
        return (
            !search ||
            s.name?.toLowerCase().includes(search.toLowerCase()) ||
            s.description?.toLowerCase().includes(search.toLowerCase()) ||
            s.category?.name?.toLowerCase().includes(search.toLowerCase())
        )
    });

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Services</h1>
                    <p className="text-muted-foreground mt-1">Configure and manage your platform's service offerings.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    {/* View switcher */}
                    <div className="flex items-center bg-muted/40 p-1 rounded-xl border border-border/60 gap-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('category')}
                            className={`p-2.5 rounded-lg text-sm transition-all cursor-pointer flex items-center justify-center ${
                                viewMode === 'category'
                                    ? 'bg-card text-foreground shadow-sm scale-105'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                            title="Categories"
                        >
                            <Tag className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('grid')}
                            className={`p-2.5 rounded-lg text-sm transition-all cursor-pointer flex items-center justify-center ${
                                viewMode === 'grid'
                                    ? 'bg-card text-foreground shadow-sm scale-105'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                            title="Grid View"
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`p-2.5 rounded-lg text-sm transition-all cursor-pointer flex items-center justify-center ${
                                viewMode === 'table'
                                    ? 'bg-card text-foreground shadow-sm scale-105'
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
                        Add New Service
                    </button>
                </div>
            </div>

            {/* Search filter bar */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder="Search services by name, description or category..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none transition-all"
                    />
                </div>
            </div>

            {(!filteredServices || filteredServices.length === 0) ? (
                <div className="text-center py-24 glass-card border-dashed">
                    <AlertCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" />
                    <h3 className="text-xl font-bold">{search ? 'No Services Found' : 'Empty Catalog'}</h3>
                    <p className="text-muted-foreground mt-2">
                        {search ? 'Try adjusting your search criteria.' : 'Initialize your business by creating your first service offering.'}
                    </p>
                </div>
            ) : viewMode === 'table' ? (
                <div className="rounded-3xl border border-border/50 overflow-hidden bg-card shadow-sm overflow-x-auto">
                    <table className="min-w-full divide-y divide-border/60">
                        <thead className="bg-muted/50 text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                            <tr>
                                <th className="py-3 px-5 text-left">#</th>
                                <th className="py-3 px-5 text-left">Service</th>
                                <th className="py-3 px-5 text-left">Category</th>
                                <th className="py-3 px-5 text-right">Base Price</th>
                                <th className="py-3 px-5 text-right">Duration</th>
                                <th className="py-3 px-5 text-right">Hourly Rate</th>
                                <th className="py-3 px-5 text-center">Addons</th>
                                <th className="py-3 px-5 text-center">Status</th>
                                <th className="py-3 px-5 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40 text-sm">
                            {filteredServices.map((service: any, idx: number) => (
                                <tr key={service.id} className="hover:bg-primary/5 transition-colors group">
                                    <td className="py-3.5 px-5 text-muted-foreground font-bold text-xs">{idx + 1}</td>
                                    <td className="py-3.5 px-5">
                                        <div className="flex items-center gap-3">
                                            {service.imageUrl ? (
                                                <img src={service.imageUrl} alt={service.name} className="w-9 h-9 rounded-xl object-cover border border-border shrink-0" />
                                            ) : (
                                                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center text-muted-foreground/40 border border-dashed border-border shrink-0">
                                                    <ImageOff className="w-4 h-4" />
                                                </div>
                                            )}
                                            <div>
                                                <p className="font-bold text-foreground text-sm leading-tight">{service.name}</p>
                                                <p className="text-[10px] text-muted-foreground line-clamp-1 max-w-[200px] mt-0.5">{service.description || '—'}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-3.5 px-5">
                                        <span className="px-2.5 py-1 rounded-lg text-[10px] bg-primary/10 text-primary font-black border border-primary/20">
                                            {service.category?.name || 'Uncategorized'}
                                        </span>
                                    </td>
                                    <td className="py-3.5 px-5 text-right font-black text-foreground">₹{service.basePrice}</td>
                                    <td className="py-3.5 px-5 text-right font-bold text-muted-foreground text-xs">
                                        {service.baseDuration} min
                                        {service.bufferTime > 0 && (
                                            <span className="ml-1 text-[9px] text-amber-500 font-black">+{service.bufferTime}m</span>
                                        )}
                                    </td>
                                    <td className="py-3.5 px-5 text-right font-bold text-muted-foreground text-xs">
                                        {service.hourlyRate > 0 ? <span className="text-primary font-black">₹{service.hourlyRate}/hr</span> : '—'}
                                    </td>
                                    <td className="py-3.5 px-5 text-center">
                                        {service.addons?.length > 0 ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-muted text-muted-foreground border border-border">
                                                <Package className="w-2.5 h-2.5" />{service.addons.length}
                                            </span>
                                        ) : <span className="text-muted-foreground/40 text-xs">—</span>}
                                    </td>
                                    <td className="py-3.5 px-5 text-center">
                                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[9px] font-black uppercase ${
                                            service.isActive
                                                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                                : 'bg-muted text-muted-foreground border border-border'
                                        }`}>
                                            {service.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    <td className="py-3.5 px-5">
                                        <div className="flex items-center justify-center gap-2">
                                            <button
                                                onClick={() => handleEdit(service)}
                                                className="p-1.5 rounded-lg bg-muted hover:bg-primary hover:text-white transition-all"
                                                title="Edit"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(service.id)}
                                                className="p-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                                                title="Delete"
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
            ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredServices.map((service: any) => renderServiceCard(service))}
                </div>
            ) : (
                /* Category Grouped View */
                <div className="space-y-10">
                    {Object.entries(
                        (filteredServices || []).reduce((acc: any, s: any) => {
                            const catName = s.category?.name || 'Uncategorized';
                            if (!acc[catName]) acc[catName] = [];
                            acc[catName].push(s);
                            return acc;
                        }, {})
                    ).map(([catName, catServices]: any) => (
                        <div key={catName} className="space-y-4">
                            <h2 className="text-xl font-black uppercase tracking-widest border-b border-border pb-2 flex items-center gap-2">
                                <span className="w-2.5 h-6 bg-primary rounded-full"></span>
                                🏷️ {catName}
                                <span className="text-xs font-black px-2.5 py-1 bg-primary/10 text-primary rounded-lg border border-primary/20">
                                    {catServices.length}
                                </span>
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {catServices.map((service: any) => renderServiceCard(service))}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {isFormOpen && (
                <ServiceForm
                    isOpen={isFormOpen}
                    onClose={() => setIsFormOpen(false)}
                    service={editingService}
                    categories={categories || []}
                />
            )}
        </div>
    )
}

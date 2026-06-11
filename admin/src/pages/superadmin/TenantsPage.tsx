import { useState, useEffect } from 'react';
import apiClient from '../../api/client';
import { 
    Globe, 
    Users, 
    ShieldCheck, 
    Activity, 
    Plus, 
    X, 
    Rocket,
    Building2,
    Lock,
    Mail,
    Clock,
    Percent,
    Edit2,
    Check,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Trash2
} from 'lucide-react';
import { useAlert } from '../../hooks/useAlert';

function getTenantBaseUrl(tenant: any, appType: 'user' | 'tech' | 'admin') {
    const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname.endsWith('.localhost') ||
        window.location.hostname === '127.0.0.1';

    if (isLocal) {
        const port = appType === 'user' ? '3002' : appType === 'tech' ? '3003' : '3001';
        const sub = tenant.subdomain || tenant.slug;
        return `http://${sub}.localhost:${port}`;
    }
    
    if (tenant.customDomain) {
        const base = `https://${tenant.customDomain}`;
        if (appType === 'user') return base;
        if (appType === 'tech') return `${base}/technician`;
        return `${base}/admin`;
    }
    
    const host = `${tenant.subdomain || tenant.slug}.gethelp.com`;
    if (appType === 'user') return `https://${host}`;
    if (appType === 'tech') return `https://${host}/technician`;
    return `https://${host}/admin`;
}

export default function TenantsPage() {
    const { showAlert } = useAlert();
    const [tenants, setTenants] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [searchVal, setSearchVal] = useState('');
    
    const [formData, setFormData] = useState({
        name: '',
        slug: '',
        subdomain: '',
        customDomain: '',
        adminEmail: '',
        adminPassword: '',
        validityDays: 30,
        platformFeePercentage: 5,
        serviceLocation: ''
    });
    const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
    const [editingFeeValue, setEditingFeeValue] = useState<string>('');

    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState<any | null>(null);
    const [showEditModal, setShowEditModal] = useState(false);
    const [editFormData, setEditFormData] = useState({
        id: '',
        name: '',
        slug: '',
        subdomain: '',
        customDomain: '',
        serviceLocation: '',
        platformFeePercentage: 5,
        validUntil: ''
    });
    const [isSaving, setIsSaving] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);
    const [saveSuccess, setSaveSuccess] = useState(false);

    const isSlugTaken = formData.slug ? tenants.some(t => t.slug === formData.slug) : false;
    const isSubdomainTaken = formData.subdomain ? tenants.some(t => t.subdomain === formData.subdomain) : false;
    const isCustomDomainTaken = formData.customDomain ? tenants.some(t => t.customDomain?.toLowerCase() === formData.customDomain.trim().toLowerCase()) : false;

    const isEditSlugTaken = editFormData.slug ? tenants.some(t => t.slug === editFormData.slug && t.id !== editFormData.id) : false;
    const isEditSubdomainTaken = editFormData.subdomain ? tenants.some(t => t.subdomain === editFormData.subdomain && t.id !== editFormData.id) : false;
    const isEditCustomDomainTaken = editFormData.customDomain ? tenants.some(t => t.customDomain?.toLowerCase() === editFormData.customDomain.trim().toLowerCase() && t.id !== editFormData.id) : false;


    const handleOpenDetailModal = (tenant: any) => {
        setSelectedTenant(tenant);
        setShowDetailModal(true);
    };

    const handleOpenEditModal = (tenant: any) => {
        const formattedDate = tenant.validUntil ? new Date(tenant.validUntil).toISOString().split('T')[0] : '';
        setEditFormData({
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            subdomain: tenant.subdomain || '',
            customDomain: tenant.customDomain || '',
            serviceLocation: tenant.serviceLocation || '',
            platformFeePercentage: tenant.platformFeePercentage,
            validUntil: formattedDate
        });
        setShowEditModal(true);
    };

    const handleUpdateTenant = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setEditError(null);
        try {
            await apiClient.patch(`/superadmin/tenants/${editFormData.id}`, {
                name: editFormData.name,
                slug: editFormData.slug,
                subdomain: editFormData.subdomain,
                customDomain: editFormData.customDomain || null,
                serviceLocation: editFormData.serviceLocation,
                platformFeePercentage: editFormData.platformFeePercentage,
                // Only send validUntil if the user actually set a date
                ...(editFormData.validUntil ? { validUntil: editFormData.validUntil } : {})
            });

            // Reload the full tenant list
            const response = await apiClient.get('/superadmin/tenants');
            if (response.data.success) {
                setTenants(response.data.data);
                const updated = response.data.data.find((t: any) => t.id === editFormData.id);
                if (updated) {
                    setSelectedTenant(updated);
                }
            }

            setSaveSuccess(true);
            setTimeout(() => {
                setSaveSuccess(false);
                setShowEditModal(false);
            }, 1500);
        } catch (error: any) {
            setEditError(error.response?.data?.error || 'Failed to update tenant. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const toggleTenantStatusInDetail = async (tenantId: string) => {
        try {
            await apiClient.patch(`/superadmin/tenants/${tenantId}/toggle`);
            const response = await apiClient.get('/superadmin/tenants');
            if (response.data.success) {
                setTenants(response.data.data);
                const updated = response.data.data.find((t: any) => t.id === tenantId);
                if (updated) {
                    setSelectedTenant(updated);
                }
            }
        } catch (error) {
            console.error('Failed to toggle status', error);
        }
    };

    const handleDeleteTenant = async (tenant: any) => {
        const confirmDelete = window.confirm(
            `Are you absolutely sure you want to delete "${tenant.name}"?\n\nWARNING: This will permanently delete the tenant registry, drop their dedicated PostgreSQL database, and delete all associated files. This action CANNOT be undone.`
        );
        
        if (!confirmDelete) return;

        try {
            await apiClient.delete(`/superadmin/tenants/${tenant.id}`);
            showAlert({
                title: 'Tenant Deleted',
                message: `Tenant "${tenant.name}" and all associated data have been permanently deleted.`,
                type: 'success'
            });
            setShowDetailModal(false);
            fetchTenants();
        } catch (error: any) {
            showAlert({
                title: 'Failed to Delete Tenant',
                message: error.response?.data?.error || 'An error occurred during tenant deletion.',
                type: 'error'
            });
        }
    };

    const fetchTenants = async () => {
        try {
            setLoading(true);
            const response = await apiClient.get('/superadmin/tenants');
            if (response.data.success) {
                setTenants(response.data.data);
            }
        } catch (error) {
            console.error('Failed to fetch tenants', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTenants();
    }, []);

    const handleSpinOff = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await apiClient.post('/superadmin/tenants', formData);
            setShowModal(false);
            setFormData({ name: '', slug: '', subdomain: '', customDomain: '', adminEmail: '', adminPassword: '', validityDays: 30, platformFeePercentage: 5, serviceLocation: '' });
            fetchTenants();
        } catch (error: any) {
            showAlert({
                title: 'Failed to Create Tenant',
                message: error.response?.data?.error || 'Failed to create tenant',
                type: 'error'
            });
        }
    };

    const handleUpdateFee = async (id: string, newFee: number) => {
        if (isNaN(newFee) || newFee < 0 || newFee > 100) {
            showAlert({
                title: 'Invalid Input',
                message: 'Please enter a valid percentage between 0 and 100.',
                type: 'warning'
            });
            return;
        }
        try {
            await apiClient.patch(`/superadmin/tenants/${id}`, { platformFeePercentage: newFee });
            setEditingTenantId(null);
            fetchTenants();
        } catch (error: any) {
            showAlert({
                title: 'Failed to Update Platform Fee',
                message: error.response?.data?.error || 'Failed to update platform fee',
                type: 'error'
            });
        }
    };
    
    const handleExtendLicense = async (tenant: any) => {
        const defaultDays = 30;
        const input = prompt(`Enter the number of days to extend the license for "${tenant.name}":`, defaultDays.toString());
        
        if (input === null) return; // Cancelled
        
        const days = parseInt(input, 10);
        if (isNaN(days) || days <= 0) {
            showAlert({
                title: 'Invalid Input',
                message: 'Please enter a valid positive number of days.',
                type: 'warning'
            });
            return;
        }
        
        try {
            const res = await apiClient.post(`/superadmin/tenants/${tenant.id}/extend`, { days });
            if (res.data.success) {
                showAlert({
                    title: 'License Extended',
                    message: `License extended successfully by ${days} days!`,
                    type: 'success'
                });
                fetchTenants();
            }
        } catch (err: any) {
            showAlert({
                title: 'Failed to Extend License',
                message: err.response?.data?.error || 'Failed to extend license',
                type: 'error'
            });
        }
    };

    const filteredTenants = tenants
        .filter(t => t.name.toLowerCase().includes(searchVal.toLowerCase()))
        .sort((a, b) => {
            const query = searchVal.toLowerCase();
            const aName = a.name.toLowerCase();
            const bName = b.name.toLowerCase();
            
            // Relevance sorting: items starting with the query appear first
            const aStartsWith = aName.startsWith(query);
            const bStartsWith = bName.startsWith(query);
            
            if (aStartsWith && !bStartsWith) return -1;
            if (!aStartsWith && bStartsWith) return 1;
            
            // Fallback to alphabetical sorting
            return aName.localeCompare(bName);
        });

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight text-red-600">Tenants Management</h1>
                    <p className="text-muted-foreground mt-1 font-medium">Platform-wide multi-tenant control center.</p>
                </div>
                <button 
                    onClick={() => setShowModal(true)} 
                    className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-red-600 text-white font-black text-sm hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 active:scale-95"
                >
                    <Plus className="w-5 h-5" />
                    Spin Off New Instance
                </button>
            </div>

            {/* Search Bar */}
            <div className="flex flex-col sm:flex-row items-center gap-3 bg-white border border-border p-4 rounded-3xl shadow-sm">
                <div className="relative flex-1 w-full">
                    <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder="Type to search and sort tenants instantly..."
                        className="w-full pl-12 pr-4 py-3 bg-muted/20 border border-border rounded-2xl font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all"
                        value={searchVal}
                        onChange={(e) => setSearchVal(e.target.value)}
                    />
                </div>
                {searchVal && (
                    <button
                        onClick={() => setSearchVal('')}
                        className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-muted hover:bg-muted/80 text-muted-foreground font-black text-sm transition-all active:scale-95 cursor-pointer"
                    >
                        Clear Search
                    </button>
                )}
            </div>

            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-red-500/5">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Instance Details</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Load / Scale</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Health</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">License Status</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Platform Fee</th>
                                <th className="px-6 py-5 text-right text-xs font-black text-muted-foreground uppercase tracking-widest">Control</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                Array(3).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={6} className="px-6 py-8">
                                            <div className="h-10 bg-muted rounded-xl w-full"></div>
                                        </td>
                                    </tr>
                                ))
                            ) : filteredTenants.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-20 text-center text-muted-foreground font-medium italic">
                                        {searchVal 
                                            ? `No tenants found matching "${searchVal}".` 
                                            : "No active instances detected on the platform."
                                        }
                                    </td>
                                </tr>
                            ) : (
                                filteredTenants.map((tenant) => {
                                    const expiryDate = new Date(tenant.validUntil);
                                    const daysLeft = Math.ceil((expiryDate.getTime() - new Date().getTime()) / (1000 * 3600 * 24));
                                    const isExpired = daysLeft <= 0;
                                    
                                    return (
                                        <tr key={tenant.id} className="hover:bg-red-500/5 transition-colors group">
                                            <td className="px-6 py-5 whitespace-nowrap">
                                                <div className="flex items-center gap-4">
                                                    <div 
                                                        onClick={() => handleOpenDetailModal(tenant)}
                                                        className="cursor-pointer hover:scale-105 transition-transform duration-200 shrink-0"
                                                        title="Click to view details & technicians"
                                                    >
                                                        {tenant.logoUrl ? (
                                                            <img 
                                                                src={tenant.logoUrl} 
                                                                alt={tenant.name} 
                                                                className="w-12 h-12 rounded-2xl object-cover shadow-lg border border-border" 
                                                            />
                                                        ) : (
                                                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600 to-red-400 flex items-center justify-center text-white font-black text-lg shadow-lg shadow-red-500/20">
                                                                {tenant.name[0]}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div>
                                                        <div className="font-black tracking-tight text-lg">{tenant.name}</div>
                                                        <div className="flex flex-col gap-0.5 mt-0.5">
                                                            <div className="flex items-center gap-1 text-[10px] font-bold text-red-600/70 uppercase">
                                                                <Globe className="w-3 h-3 text-red-600/70" />
                                                                <span>{tenant.subdomain || tenant.slug}.gethelp.com</span>
                                                            </div>
                                                            {tenant.customDomain && (
                                                                <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-600 uppercase">
                                                                    <span>🌐</span>
                                                                    <span>{tenant.customDomain}</span>
                                                                </div>
                                                            )}
                                                        </div>
                        <div className="flex flex-row gap-1.5 mt-1.5">
                                                            <a 
                                                                href={getTenantBaseUrl(tenant, 'user')} 
                                                                target="_blank" 
                                                                rel="noopener noreferrer" 
                                                                className="w-[72px] text-center inline-block text-[9px] font-black uppercase bg-[#6C63FF]/10 text-[#6C63FF] px-2 py-1 rounded-md hover:bg-[#6C63FF]/20 transition-colors"
                                                                title="Launch Customer Portal"
                                                            >
                                                                User site
                                                            </a>
                                                            <a 
                                                                href={getTenantBaseUrl(tenant, 'tech')} 
                                                                target="_blank" 
                                                                rel="noopener noreferrer" 
                                                                className="w-[72px] text-center inline-block text-[9px] font-black uppercase bg-red-600/10 text-red-600 px-2 py-1 rounded-md hover:bg-red-600/20 transition-colors"
                                                                title="Launch Technician App"
                                                            >
                                                                Tech App
                                                            </a>
                                                            <a 
                                                                href={getTenantBaseUrl(tenant, 'admin')} 
                                                                target="_blank" 
                                                                rel="noopener noreferrer" 
                                                                className="w-[72px] text-center inline-block text-[9px] font-black uppercase bg-slate-800/10 text-slate-800 px-2 py-1 rounded-md hover:bg-slate-800/20 transition-colors"
                                                                title="Launch Tenant Admin Portal"
                                                            >
                                                                Admin
                                                            </a>
                                                        </div>
                                                        {tenant.serviceLocation && (
                                                            <div className="text-[11px] text-muted-foreground font-bold flex items-center gap-1 mt-0.5">
                                                                <span>📍</span> {tenant.serviceLocation}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap">
                                                <div className="flex flex-col gap-1.5">
                                                    <div className="flex items-center gap-2 text-xs font-bold">
                                                        <Users className="w-3.5 h-3.5 text-muted-foreground" />
                                                        {tenant._count.users} Registered
                                                    </div>
                                                    <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                                                        <Activity className="w-3.5 h-3.5" />
                                                        {tenant._count.bookings} Lifetime Requests
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap">
                                                <span className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-2 w-fit ${
                                                    tenant.isActive 
                                                        ? 'text-emerald-500' 
                                                        : 'text-red-500'
                                                }`}>
                                                    <div className={`w-1.5 h-1.5 rounded-full ${tenant.isActive ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                                    {tenant.isActive ? 'Operational' : 'Suspended'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap">
                                                <div className={`text-sm font-black flex items-center gap-2 ${isExpired ? 'text-red-600' : daysLeft < 7 ? 'text-orange-500' : ''}`}>
                                                    <Clock className="w-4 h-4 opacity-50" />
                                                    {isExpired ? 'Expired' : `${daysLeft} days left`}
                                                </div>
                                                <div className="text-[10px] text-muted-foreground font-bold mt-1 uppercase tracking-tighter">
                                                    Valid until {expiryDate.toLocaleDateString()}
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap">
                                                {editingTenantId === tenant.id ? (
                                                    <div className="flex items-center gap-1.5 bg-muted/30 border border-border/50 rounded-xl px-2 py-1 w-fit">
                                                        <input
                                                            type="number"
                                                            step="0.1"
                                                            min="0"
                                                            max="100"
                                                            className="w-12 bg-transparent text-foreground text-xs font-black outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                            value={editingFeeValue}
                                                            onChange={(e) => setEditingFeeValue(e.target.value)}
                                                            onKeyDown={async (e) => {
                                                                if (e.key === 'Enter') {
                                                                    await handleUpdateFee(tenant.id, parseFloat(editingFeeValue));
                                                                } else if (e.key === 'Escape') {
                                                                    setEditingTenantId(null);
                                                                }
                                                            }}
                                                            autoFocus
                                                        />
                                                        <span className="text-xs font-black text-muted-foreground">%</span>
                                                        <div className="flex items-center gap-0.5 border-l border-border/50 pl-1.5 ml-1">
                                                            <button
                                                                onClick={() => handleUpdateFee(tenant.id, parseFloat(editingFeeValue))}
                                                                className="p-0.5 hover:bg-emerald-500/20 text-emerald-500 rounded transition-colors"
                                                                title="Save"
                                                            >
                                                                <Check className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                onClick={() => setEditingTenantId(null)}
                                                                className="p-0.5 hover:bg-red-500/20 text-red-500 rounded transition-colors"
                                                                title="Cancel"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-2 group/fee">
                                                        <span className="font-black text-sm">{tenant.platformFeePercentage}%</span>
                                                        <button
                                                            onClick={() => {
                                                                setEditingTenantId(tenant.id);
                                                                setEditingFeeValue(tenant.platformFeePercentage.toString());
                                                            }}
                                                            className="opacity-0 group-hover/fee:opacity-100 p-1 hover:bg-red-500/10 text-red-600 rounded-md transition-all"
                                                            title="Edit Platform Fee"
                                                        >
                                                            <Edit2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-6 py-5 whitespace-nowrap text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button 
                                                        onClick={() => handleOpenDetailModal(tenant)}
                                                        className="px-2.5 py-1.5 rounded-lg bg-red-600/10 text-red-600 text-[10px] font-black uppercase tracking-wider hover:bg-red-600 hover:text-white transition-all shadow-md active:scale-95 whitespace-nowrap"
                                                    >
                                                        View Details
                                                    </button>
                                                    <button 
                                                        onClick={() => handleExtendLicense(tenant)}
                                                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider hover:bg-slate-900 transition-all shadow-md active:scale-95 whitespace-nowrap"
                                                    >
                                                        Extend
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Spin Off Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-background/60 backdrop-blur-xl flex items-center justify-center z-50 p-4 animate-fade-in">
                    <div className="bg-card border border-border p-8 rounded-[2.5rem] shadow-2xl max-w-xl w-full animate-slide-up relative overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="absolute top-0 right-0 p-8 z-10">
                            <button onClick={() => setShowModal(false)} className="p-2 hover:bg-muted rounded-full transition-colors">
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        
                        <div className="flex items-center gap-4 mb-8 shrink-0 pr-12">
                            <div className="w-16 h-16 bg-red-600 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-red-500/20 shrink-0">
                                <Rocket className="w-8 h-8" />
                            </div>
                            <div>
                                <h2 className="text-3xl font-black tracking-tight">Spin Off Instance</h2>
                                <p className="text-muted-foreground font-medium">Provision a new dedicated tenant workspace.</p>
                            </div>
                        </div>

                        <form onSubmit={handleSpinOff} className="flex-1 overflow-y-auto pr-4 pb-4 grid grid-cols-2 gap-6" autoComplete="off">
                            {/* Dummy inputs to intercept browser autofill */}
                            <div style={{ position: 'absolute', top: '-1000px', left: '-1000px', width: '0px', height: '0px', overflow: 'hidden' }}>
                                <input type="text" name="email_dummy" tabIndex={-1} autoComplete="off" />
                                <input type="password" name="password_dummy" tabIndex={-1} autoComplete="off" />
                            </div>

                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Building2 className="w-3.5 h-3.5" />
                                    Company/Organization Name
                                </label>
                                <input required type="text" autoComplete="off" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="e.g. Acme Services Ltd" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Globe className="w-3.5 h-3.5" />
                                    Unique Identifier (Slug)
                                </label>
                                <input required type="text" autoComplete="off" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="acme-global" value={formData.slug} onChange={e => {
                                    const cleanSlug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                                    setFormData(prev => ({
                                        ...prev,
                                        slug: cleanSlug,
                                        subdomain: prev.subdomain === prev.slug || prev.subdomain === '' ? cleanSlug : prev.subdomain
                                    }));
                                }} />
                                {isSlugTaken && (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This unique identifier (slug) is already in use by another tenant.
                                    </p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Globe className="w-3.5 h-3.5" />
                                    Subdomain
                                </label>
                                <input required type="text" autoComplete="off" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="acme-global" value={formData.subdomain} onChange={e => {
                                    const cleanSub = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                                    setFormData({...formData, subdomain: cleanSub});
                                }} />
                                {isSubdomainTaken ? (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This subdomain is already in use by another tenant.
                                    </p>
                                ) : (
                                    <p className="text-[10px] text-muted-foreground font-bold mt-1 ml-1">Subdomain used for login (e.g. acme-global.localhost:3001)</p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <span>🌐</span>
                                    Custom Domain (Optional)
                                </label>
                                <input type="text" autoComplete="off" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="e.g. services.acme.com" value={formData.customDomain} onChange={e => setFormData({...formData, customDomain: e.target.value})} />
                                {isCustomDomainTaken && (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This custom domain is already in use by another tenant.
                                    </p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <span>📍</span>
                                    Service Location / City of Work
                                </label>
                                <input required type="text" autoComplete="off" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="e.g. Mumbai" value={formData.serviceLocation} onChange={e => setFormData({...formData, serviceLocation: e.target.value})} />
                            </div>
                            <div>
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Clock className="w-3.5 h-3.5" />
                                    License Duration (Days)
                                </label>
                                <input required type="number" min="1" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" value={formData.validityDays} onChange={e => setFormData({...formData, validityDays: parseInt(e.target.value)})} />
                            </div>
                            <div>
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Percent className="w-3.5 h-3.5" />
                                    Platform Fee (%)
                                </label>
                                <input required type="number" min="0" max="100" step="0.1" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" value={formData.platformFeePercentage} onChange={e => setFormData({...formData, platformFeePercentage: parseFloat(e.target.value)})} />
                            </div>
                            <div className="col-span-2 space-y-4 pt-4">
                                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex gap-3">
                                    <ShieldCheck className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                    <p className="text-xs text-amber-600 font-bold leading-relaxed">
                                        Primary administrator credentials will be generated for this tenant. 
                                        Ensure the email address is reachable for setup instructions.
                                    </p>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                            <Mail className="w-3.5 h-3.5" />
                                            Admin Email
                                        </label>
                                        <input required type="email" autoComplete="new-password" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" placeholder="admin@acme.com" value={formData.adminEmail} onChange={e => setFormData({...formData, adminEmail: e.target.value})} />
                                    </div>
                                    <div>
                                        <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                            <Lock className="w-3.5 h-3.5" />
                                            Admin Password
                                        </label>
                                        <input required type="password" autoComplete="new-password" className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" value={formData.adminPassword} onChange={e => setFormData({...formData, adminPassword: e.target.value})} />
                                    </div>
                                </div>
                            </div>
                            <div className="col-span-2 flex justify-end gap-4 mt-8">
                                <button type="button" onClick={() => setShowModal(false)} className="px-8 py-3 text-sm font-black text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                                <button 
                                    type="submit" 
                                    disabled={isSlugTaken || isSubdomainTaken || isCustomDomainTaken}
                                    className="px-8 py-3 rounded-2xl bg-red-600 text-white font-black text-sm hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Provision Instance
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Tenant Detail Modal */}
            {showDetailModal && selectedTenant && (
                <div className="fixed inset-0 bg-background/60 backdrop-blur-xl flex items-center justify-center z-50 p-4 animate-fade-in">
                    <div className="bg-card border border-border p-8 rounded-[2.5rem] shadow-2xl max-w-4xl w-full animate-slide-up relative overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="absolute top-0 right-0 p-8 z-10">
                            <button onClick={() => setShowDetailModal(false)} className="p-2 hover:bg-muted rounded-full transition-colors cursor-pointer">
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* Roster Header */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6 border-b border-border pb-6 shrink-0 pr-12">
                            {selectedTenant.logoUrl ? (
                                <img 
                                    src={selectedTenant.logoUrl} 
                                    alt={selectedTenant.name} 
                                    className="w-16 h-16 rounded-3xl object-cover shadow-lg border border-border" 
                                />
                            ) : (
                                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-red-600 to-red-400 flex items-center justify-center text-white font-black text-2xl shadow-lg shadow-red-500/20">
                                    {selectedTenant.name[0]}
                                </div>
                            )}
                            <div>
                                <div className="flex items-center gap-3 flex-wrap">
                                    <h2 className="text-3xl font-black tracking-tight">{selectedTenant.name}</h2>
                                    <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
                                        selectedTenant.isActive 
                                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' 
                                            : 'bg-red-500/10 text-red-600 border border-red-500/20'
                                    }`}>
                                        {selectedTenant.isActive ? 'Operational' : 'Suspended'}
                                    </span>
                                </div>
                                <p className="text-red-600 font-bold text-xs uppercase tracking-widest mt-1 flex flex-col gap-1">
                                    <span className="flex items-center gap-1">
                                        <Globe className="w-3.5 h-3.5" />
                                        Subdomain: {selectedTenant.subdomain || selectedTenant.slug}.gethelp.com
                                    </span>
                                    {selectedTenant.customDomain && (
                                        <span className="text-slate-500 flex items-center gap-1">
                                            <span>🌐</span> Custom Domain: {selectedTenant.customDomain}
                                        </span>
                                    )}
                                </p>
                            </div>
                        </div>

                        {/* Content Body */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 overflow-y-auto pr-2 pb-6 flex-1">
                            <div className="p-5 rounded-3xl bg-red-500/5 border border-red-500/10 space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-widest text-muted-foreground">Territory & Rates</h4>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Operating Location</p>
                                    <p className="text-sm font-black mt-0.5">📍 {selectedTenant.serviceLocation || 'Not Configured'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Platform Charge</p>
                                    <p className="text-sm font-black mt-0.5">{selectedTenant.platformFeePercentage}% Service Fee</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">License Expiry</p>
                                    <p className="text-sm font-black mt-0.5 flex items-center gap-1">
                                        <Clock className="w-4 h-4 opacity-50" />
                                        {selectedTenant.validUntil ? new Date(selectedTenant.validUntil).toLocaleDateString() : 'Lifetime'}
                                    </p>
                                </div>
                            </div>

                            <div className="p-5 rounded-3xl bg-red-500/5 border border-red-500/10 space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-widest text-muted-foreground">Contact & Support</h4>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Tenant Phone</p>
                                    <p className="text-sm font-black mt-0.5">📞 {selectedTenant.phone || 'Not Configured'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Service Phone</p>
                                    <p className="text-sm font-black mt-0.5">📞 {selectedTenant.servicePhone || 'Not Configured'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Service Email</p>
                                    <p className="text-sm font-black mt-0.5 truncate" title={selectedTenant.serviceEmail || 'Not Configured'}>✉️ {selectedTenant.serviceEmail || 'Not Configured'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Service WhatsApp</p>
                                    <p className="text-sm font-black mt-0.5">💬 {selectedTenant.serviceWhatsapp || 'Not Configured'}</p>
                                </div>
                            </div>

                            <div className="p-5 rounded-3xl bg-muted/30 border border-border/50 space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-widest text-muted-foreground">Scale & Health</h4>
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-muted-foreground">Admin Users</span>
                                    <span className="font-black">{selectedTenant._count?.users || 0}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-muted-foreground">Customers Registry</span>
                                    <span className="font-black">{selectedTenant._count?.customers || 0}</span>
                                </div>
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-muted-foreground">Bookings Resolved</span>
                                    <span className="font-black">{selectedTenant._count?.bookings || 0}</span>
                                </div>
                            </div>
                        </div>

                        {/* Roster Controls */}
                        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 mt-4 shrink-0">
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => handleOpenEditModal(selectedTenant)}
                                    className="px-6 py-3 rounded-2xl bg-red-600 text-white font-black text-xs hover:bg-red-700 transition-all shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
                                >
                                    <span>✏️</span> Edit Details
                                </button>
                                <button 
                                    onClick={() => toggleTenantStatusInDetail(selectedTenant.id)}
                                    className={`px-6 py-3 rounded-2xl font-black text-xs transition-all active:scale-95 cursor-pointer ${
                                        selectedTenant.isActive 
                                            ? 'bg-[#E2E8F0] text-slate-700 hover:bg-slate-300' 
                                            : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-600 hover:text-white border border-emerald-500/20'
                                    }`}
                                >
                                    {selectedTenant.isActive ? 'Suspend Access' : 'Restore Access'}
                                </button>
                                <button 
                                    onClick={() => handleDeleteTenant(selectedTenant)}
                                    className="px-6 py-3 rounded-2xl bg-red-500/10 text-red-600 hover:bg-red-600 hover:text-white border border-red-500/20 transition-all active:scale-95 cursor-pointer font-black text-xs flex items-center gap-1.5"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete Tenant
                                </button>
                            </div>
                            <button 
                                onClick={() => setShowDetailModal(false)}
                                className="px-6 py-3 rounded-2xl bg-muted hover:bg-muted/80 text-muted-foreground font-black text-xs transition-all active:scale-95 cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Tenant Modal */}
            {showEditModal && (
                <div className="fixed inset-0 bg-background/60 backdrop-blur-xl flex items-center justify-center z-[60] p-4 animate-fade-in">
                    <div className="bg-card border border-border p-8 rounded-[2.5rem] shadow-2xl max-w-xl w-full animate-slide-up relative overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="absolute top-0 right-0 p-8 z-10">
                            <button onClick={() => { setShowEditModal(false); setEditError(null); setSaveSuccess(false); }} className="p-2 hover:bg-muted rounded-full transition-colors cursor-pointer">
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        
                        <div className="flex items-center gap-4 mb-8 shrink-0 pr-12">
                            <div className="w-16 h-16 bg-slate-800 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-slate-800/20 shrink-0">
                                <span className="text-2xl font-black">✏️</span>
                            </div>
                            <div>
                                <h2 className="text-3xl font-black tracking-tight">Edit Instance</h2>
                                <p className="text-muted-foreground font-medium">Modify dedicated tenant workspace parameters.</p>
                            </div>
                        </div>

                        <form onSubmit={handleUpdateTenant} className="flex-1 overflow-y-auto pr-4 pb-4 grid grid-cols-2 gap-6">
                            {/* Error banner */}
                            {editError && (
                                <div className="col-span-2 flex items-start gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl animate-fade-in">
                                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                                    <p className="text-sm font-bold text-red-600">{editError}</p>
                                </div>
                            )}
                            {/* Success banner */}
                            {saveSuccess && (
                                <div className="col-span-2 flex items-center gap-3 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl animate-fade-in">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                    <p className="text-sm font-bold text-emerald-600">Tenant updated successfully!</p>
                                </div>
                            )}
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Building2 className="w-3.5 h-3.5" />
                                    Company/Organization Name
                                </label>
                                <input required type="text" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" value={editFormData.name} onChange={e => { setEditError(null); setEditFormData({...editFormData, name: e.target.value}); }} />
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Globe className="w-3.5 h-3.5" />
                                    Unique Identifier (Slug)
                                </label>
                                <input required type="text" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" value={editFormData.slug} onChange={e => { setEditError(null); setEditFormData({...editFormData, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')}); }} />
                                {isEditSlugTaken && (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This unique identifier (slug) is already in use by another tenant.
                                    </p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Globe className="w-3.5 h-3.5" />
                                    Subdomain
                                </label>
                                <input required type="text" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" value={editFormData.subdomain} onChange={e => { setEditError(null); setEditFormData({...editFormData, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')}); }} />
                                {isEditSubdomainTaken ? (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This subdomain is already in use by another tenant.
                                    </p>
                                ) : (
                                    <p className="text-[10px] text-muted-foreground font-bold mt-1 ml-1">Subdomain used for login (e.g. acme-global.localhost:3001)</p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <span>🌐</span>
                                    Custom Domain (Optional)
                                </label>
                                <input type="text" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" placeholder="e.g. services.acme.com" value={editFormData.customDomain} onChange={e => { setEditError(null); setEditFormData({...editFormData, customDomain: e.target.value}); }} />
                                {isEditCustomDomainTaken && (
                                    <p className="text-[11px] text-red-600 font-bold mt-1.5 ml-1">
                                        ⚠️ This custom domain is already in use by another tenant.
                                    </p>
                                )}
                            </div>
                            <div className="col-span-2">
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <span>📍</span>
                                    Service Location / City of Work
                                </label>
                                <input required type="text" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" value={editFormData.serviceLocation} onChange={e => { setEditError(null); setEditFormData({...editFormData, serviceLocation: e.target.value}); }} />
                            </div>
                            <div>
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Clock className="w-3.5 h-3.5" />
                                    License Expiry Date
                                </label>
                                <input type="date" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all cursor-pointer disabled:opacity-60" value={editFormData.validUntil} onChange={e => { setEditError(null); setEditFormData({...editFormData, validUntil: e.target.value}); }} />
                                <p className="text-[10px] text-muted-foreground font-bold mt-1 ml-1">Leave blank to keep current expiry date</p>
                            </div>
                            <div>
                                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">
                                    <Percent className="w-3.5 h-3.5" />
                                    Platform Fee (%)
                                </label>
                                <input required type="number" min="0" max="100" step="0.1" disabled={isSaving} className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all disabled:opacity-60" value={editFormData.platformFeePercentage} onChange={e => { setEditError(null); setEditFormData({...editFormData, platformFeePercentage: parseFloat(e.target.value)}); }} />
                            </div>
                            <div className="col-span-2 flex justify-end gap-4 mt-8">
                                <button 
                                    type="button" 
                                    onClick={() => { setShowEditModal(false); setEditError(null); setSaveSuccess(false); }} 
                                    disabled={isSaving}
                                    className="px-8 py-3 text-sm font-black text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-40"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="submit" 
                                    disabled={isSaving || saveSuccess || isEditSlugTaken || isEditSubdomainTaken || isEditCustomDomainTaken}
                                    className="px-8 py-3 rounded-2xl bg-slate-800 text-white font-black text-sm hover:bg-slate-900 transition-all shadow-lg cursor-pointer disabled:opacity-70 flex items-center gap-2"
                                >
                                    {isSaving ? (
                                        <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                                    ) : saveSuccess ? (
                                        <><CheckCircle2 className="w-4 h-4" /> Saved!</>
                                    ) : (
                                        'Save Changes'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

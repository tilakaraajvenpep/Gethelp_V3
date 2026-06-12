import { ReactNode, useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useAlert } from '../hooks/useAlert'
import { ThemeToggle } from './ThemeToggle'
import apiClient from '../api/client'
import { 
    LayoutDashboard,
    Settings,
    Users,
    Wrench,
    Layers,
    CalendarCheck,
    Wallet,
    LogOut,
    ChevronRight,
    ChevronLeft,
    X,
    Building,
    Upload,
    Loader2,
    MapPin
} from 'lucide-react'


interface LayoutProps {
    children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
    const { user, logout } = useAuth()
    const { showAlert } = useAlert()
    const location = useLocation()
    const [collapsed, setCollapsed] = useState(false)

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [logoUrl, setLogoUrl] = useState('')
    const [tenantName, setTenantName] = useState('')
    const [phone, setPhone] = useState('')
    const [servicePhone, setServicePhone] = useState('')
    const [serviceEmail, setServiceEmail] = useState('')
    const [serviceWhatsapp, setServiceWhatsapp] = useState('')
    const [serviceLocation, setServiceLocation] = useState('')
    const [serviceAreas, setServiceAreas] = useState<string[]>([])
    const [newArea, setNewArea] = useState('')
    const [uploading, setUploading] = useState(false)
    const [saving, setSaving] = useState(false)

    const fetchTenantSettings = async () => {
        try {
            const res = await apiClient.get('/admin/tenant-settings')
            if (res.data.success && res.data.data) {
                const t = res.data.data
                setLogoUrl(t.logoUrl || '')
                setTenantName(t.name || '')
                setPhone(t.phone || '')
                setServiceLocation(t.serviceLocation || '')
                setServicePhone(t.servicePhone || '')
                setServiceEmail(t.serviceEmail || '')
                setServiceWhatsapp(t.serviceWhatsapp || '')
                setServiceAreas(t.serviceAreas || [])
            }
        } catch (e) {
            console.error('Failed to fetch tenant settings', e)
        }
    }

    useEffect(() => {
        if (user) {
            fetchTenantSettings()
        }
    }, [user])

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        const formData = new FormData()
        formData.append('file', file)

        setUploading(true)
        try {
            const res = await apiClient.post('/upload', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            })
            if (res.data.success) {
                setLogoUrl(res.data.data.url)
            }
        } catch (err: any) {
            showAlert({
                title: 'Error',
                message: err.response?.data?.error || 'Failed to upload logo',
                type: 'error'
            })
        } finally {
            setUploading(false)
        }
    }

    const handleSaveChanges = async (e: React.FormEvent) => {
        e.preventDefault()
        setSaving(true)
        try {
            const res = await apiClient.put('/admin/tenant-settings', {
                name: tenantName,
                logoUrl,
                phone,
                serviceLocation,
                servicePhone,
                serviceEmail,
                serviceWhatsapp,
                serviceAreas
            })
            if (res.data.success) {
                setIsModalOpen(false)
                showAlert({
                    title: 'Profile Updated',
                    message: 'Profile updated successfully!',
                    type: 'success'
                })
            }
        } catch (err: any) {
            showAlert({
                title: 'Error',
                message: err.response?.data?.error || 'Failed to save changes',
                type: 'error'
            })
        } finally {
            setSaving(false)
        }
    }

    const MENU_SECTIONS = [
        {
            title: 'Operations',
            items: [
                { name: 'Dashboard',   path: `/`,             icon: LayoutDashboard },
                { name: 'Technicians', path: `/technicians`,  icon: Users },
                { name: 'Live Map',    path: `/live-map`,     icon: MapPin },
                { name: 'Bookings',    path: `/bookings`,     icon: CalendarCheck },
                { name: 'Users',       path: `/users`,        icon: Users },
                { name: 'Payouts',     path: `/payouts`,      icon: Wallet },
            ]
        },
        {
            title: 'Service Management',
            items: [
                { name: 'Categories',  path: `/categories`,   icon: Layers },
                { name: 'Services',    path: `/services`,     icon: Wrench },
            ]
        },
        {
            title: 'Account',
            items: [
                { name: 'Settings',    path: `/settings`,     icon: Settings },
                { name: 'Sign Out', onClick: logout, icon: LogOut, isDanger: true },
            ]
        }
    ]

    return (
        <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
            {/* Sidebar */}
            <aside className={`fixed inset-y-0 left-0 bg-card border-r border-border/50 shadow-sm z-20 flex flex-col transition-all duration-300 ${collapsed ? 'w-16' : 'w-60'}`}>
                {/* Brand Logo & Minimize Toggle Button */}
                <div className={`py-4 flex items-center justify-between border-b border-border/50 min-h-[68px] ${collapsed ? 'justify-center px-2' : 'px-4'}`}>
                    {!collapsed ? (
                        <div className="animate-fade-in flex flex-col">
                            <span className="text-[11px] font-black tracking-[3px] uppercase text-primary leading-tight">GetHelp</span>
                            <span className="text-[10px] font-semibold text-muted-foreground leading-tight mt-0.5">Admin Panel</span>
                        </div>
                    ) : (
                        <div className="w-8 h-8 bg-primary/10 text-primary rounded-lg flex items-center justify-center font-black text-sm">
                            G
                        </div>
                    )}
                    
                    {!collapsed && (
                        <button
                            onClick={() => setCollapsed(!collapsed)}
                            className="w-7 h-7 rounded-lg bg-card text-muted-foreground hover:text-foreground border border-border hover:bg-muted/80 transition-all cursor-pointer flex items-center justify-center flex-shrink-0"
                            title="Minimize Sidebar"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {collapsed && (
                    <div className="py-2.5 flex justify-center border-b border-border/30">
                        <button
                            onClick={() => setCollapsed(!collapsed)}
                            className="w-7 h-7 rounded-lg bg-card text-muted-foreground hover:text-foreground border border-border hover:bg-muted/80 transition-all cursor-pointer flex items-center justify-center flex-shrink-0"
                            title="Expand Sidebar"
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                {/* Sidebar Navigation */}
                <nav className={`flex-1 px-2.5 py-3 space-y-4 overflow-y-auto ${collapsed ? 'flex flex-col items-center px-1.5' : ''}`}>
                    {MENU_SECTIONS.map((section) => (
                        <div key={section.title} className="space-y-1 w-full">
                            {!collapsed && (
                                <div className="text-[9px] font-bold tracking-[1.5px] uppercase text-muted-foreground/60 px-3 py-1.5 block">
                                    {section.title}
                                </div>
                            )}
                            <div className="space-y-1 w-full">
                                {section.items.map((item) => {
                                    const Icon = item.icon;
                                    if (item.onClick) {
                                        const isDanger = item.isDanger;
                                        return (
                                            <button
                                                key={item.name}
                                                onClick={item.onClick}
                                                className={`w-full text-left transition-all duration-200 group relative border ${
                                                    collapsed
                                                        ? `flex items-center justify-center w-10 h-10 rounded-xl bg-transparent ${
                                                            isDanger ? 'text-red-500 hover:bg-red-500/10' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
                                                          } border-transparent hover:scale-105`
                                                        : `flex items-center justify-between px-3 py-2 rounded-xl border border-transparent ${
                                                            isDanger ? 'text-red-500 hover:bg-red-500/10 font-medium' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary font-medium'
                                                          }`
                                                }`}
                                                title={collapsed ? item.name : undefined}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <Icon className="w-4 h-4 transition-transform duration-300 group-hover:scale-110" />
                                                    {!collapsed && <span className="text-[13px] whitespace-nowrap">{item.name}</span>}
                                                </div>
                                            </button>
                                        );
                                    }
                                    const isActive = location.pathname === item.path;
                                    return (
                                        <Link
                                            key={item.path}
                                            to={item.path!}
                                            className={`transition-all duration-200 group relative border ${
                                                collapsed
                                                    ? `flex items-center justify-center w-10 h-10 rounded-xl ${
                                                        isActive
                                                            ? 'bg-primary/10 text-primary border-primary/20 scale-105'
                                                            : 'bg-transparent text-muted-foreground border-transparent hover:bg-primary/5 hover:text-primary hover:scale-105'
                                                      }`
                                                    : `flex items-center justify-between px-3 py-2 rounded-xl ${
                                                        isActive
                                                            ? 'bg-primary/10 text-primary border-primary/10 font-bold'
                                                            : 'text-muted-foreground hover:bg-primary/5 hover:text-primary border-transparent font-medium'
                                                      }`
                                            }`}
                                            title={collapsed ? item.name : undefined}
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <Icon className={`w-4 h-4 transition-transform duration-300 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                                                {!collapsed && <span className="text-[13px] whitespace-nowrap">{item.name}</span>}
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Profile Footer */}
                <div className="py-3 px-3 border-t border-border bg-card">
                    {!collapsed && (
                        <div className="flex items-center justify-between p-2 rounded-xl border border-transparent">
                            <div className="flex-1 min-w-0">
                                <div className="text-[13px] font-bold text-foreground truncate leading-tight">
                                    {user?.firstName} {user?.lastName || ''}
                                </div>
                                <div className="text-[11px] text-muted-foreground font-medium mt-0.5 truncate leading-tight">
                                    Tenant Admin
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </aside>

            {/* Main content */}
            <main className={`min-h-screen transition-all duration-300 ${collapsed ? 'ml-16' : 'ml-60'}`}>
                {/* Topbar/Header */}
                <header className="sticky top-0 z-10 h-16 bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-8">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-bold capitalize">
                            {location.pathname === '/'
                                ? 'Dashboard'
                                : location.pathname.replace('/', '')}
                        </span>
                    </div>
                    
                    <div className="flex items-center gap-4">
                        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted text-muted-foreground text-xs font-bold border border-border">
                            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                            System Operational
                        </div>

                        {/* Theme Toggle */}
                        <ThemeToggle />

                        {/* Tenant Profile Button */}
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-card border border-border hover:bg-muted text-foreground transition-all cursor-pointer shadow-sm hover:shadow active:scale-95 group"
                            title="Tenant Profile Settings"
                        >
                            {logoUrl ? (
                                <img
                                    src={logoUrl}
                                    alt={tenantName || 'Tenant'}
                                    className="w-7 h-7 rounded-xl object-cover border border-border/80 group-hover:scale-105 transition-transform"
                                />
                            ) : (
                                <div className="w-7 h-7 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-xs group-hover:scale-105 transition-transform">
                                    {(tenantName || 'T')[0].toUpperCase()}
                                </div>
                            )}
                            <div className="text-left hidden md:block">
                                <p className="text-xs font-black truncate max-w-[120px]">{tenantName || 'Tenant Admin'}</p>
                                <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-tight">Profile Setup</p>
                            </div>
                        </button>
                    </div>
                </header>

                <div className="p-8 animate-fade-in max-w-7xl mx-auto">
                    {children}
                </div>
            </main>

            {/* Tenant Profile Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-background/60 backdrop-blur-xl flex items-center justify-center z-50 p-4 animate-fade-in">
                    <div className="bg-card border border-border p-8 rounded-[2.5rem] shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col animate-slide-up relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 z-10">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="p-2 hover:bg-muted rounded-full transition-colors cursor-pointer"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex items-center gap-4 mb-6 shrink-0 pr-8">
                            <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary">
                                <Building className="w-7 h-7" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-black tracking-tight">Tenant Profile</h2>
                                <p className="text-muted-foreground text-sm font-medium">Define your organization details and location.</p>
                            </div>
                        </div>

                        <form onSubmit={handleSaveChanges} className="flex-1 flex flex-col min-h-0">
                            <div className="flex-1 overflow-y-auto pr-1 -mr-1 space-y-6">
                                {/* Logo Uploader */}
                                <div className="space-y-3">
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                                        Organization Logo / Profile Image
                                    </label>
                                    <div className="flex items-center gap-5 p-4 rounded-3xl bg-muted/20 border border-border/60">
                                        <div className="relative group shrink-0">
                                            {logoUrl ? (
                                                <img
                                                    src={logoUrl}
                                                    alt="Logo Preview"
                                                    className="w-16 h-16 rounded-2xl object-cover border border-border shadow-sm"
                                                />
                                            ) : (
                                                <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground border border-dashed border-border">
                                                    <Building className="w-6 h-6" />
                                                </div>
                                            )}
                                            {uploading && (
                                                <div className="absolute inset-0 bg-background/70 backdrop-blur-sm rounded-2xl flex items-center justify-center">
                                                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-xs font-bold text-foreground">Upload Custom Branding</p>
                                            <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                                                Supports PNG, JPEG, or WebP. Max size 5MB.
                                            </p>
                                            <label className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-[10px] rounded-lg cursor-pointer transition-colors">
                                                <Upload className="w-3.5 h-3.5" />
                                                Select Logo File
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={handleFileChange}
                                                    disabled={uploading}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                {/* Tenant Name */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Company / Brand Name
                                    </label>
                                    <input
                                        required
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                        placeholder="Acme Service Hub"
                                        value={tenantName}
                                        onChange={(e) => setTenantName(e.target.value)}
                                    />
                                </div>

                                 {/* Tenant Phone */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Tenant Phone Number
                                    </label>
                                    <input
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                        placeholder="+91 98765 43210"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                    />
                                </div>

                                 {/* Operating Location */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Operating Location / City of Work
                                    </label>
                                    <input
                                        required
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                        placeholder="e.g. Mumbai"
                                        value={serviceLocation}
                                        onChange={(e) => setServiceLocation(e.target.value)}
                                    />
                                </div>

                                {/* Service Coverage Areas */}
                                <div className="space-y-3">
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                                        Service Coverage Areas
                                    </label>
                                    
                                    {serviceAreas.length === 0 && (
                                        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[11px] font-medium leading-relaxed">
                                            ⚠️ No service areas are currently configured. Registration and login will fall back to check against the main Service Location. Add specific cities to restrict coverage.
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-1.5 min-h-[44px] p-2 rounded-2xl bg-muted/30 border border-border/60">
                                        {serviceAreas.length === 0 ? (
                                            <span className="text-[11px] text-muted-foreground self-center px-1">No coverage areas defined yet.</span>
                                        ) : (
                                            serviceAreas.map((area, idx) => (
                                                <span 
                                                    key={idx} 
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 text-primary border border-primary/20 rounded-xl text-[11px] font-bold"
                                                >
                                                    {area}
                                                    <button 
                                                        type="button"
                                                        onClick={() => setServiceAreas(serviceAreas.filter((_, i) => i !== idx))}
                                                        className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center hover:bg-primary/20 text-primary transition-colors font-bold text-xs"
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))
                                        )}
                                    </div>
                                    <div className="flex gap-2">
                                        <input 
                                            type="text"
                                            value={newArea}
                                            onChange={(e) => setNewArea(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const trimmed = newArea.trim();
                                                    if (trimmed) {
                                                        if (serviceAreas.some(a => a.toLowerCase() === trimmed.toLowerCase())) {
                                                            alert('Area already added');
                                                        } else {
                                                            setServiceAreas([...serviceAreas, trimmed]);
                                                            setNewArea('');
                                                        }
                                                    }
                                                }
                                            }}
                                            placeholder="Add city or area (e.g. Chennai)"
                                            className="flex-1 min-w-0 bg-muted/30 border border-border rounded-2xl px-4 py-2 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-xs"
                                        />
                                        <button 
                                            type="button"
                                            onClick={() => {
                                                const trimmed = newArea.trim();
                                                if (trimmed) {
                                                    if (serviceAreas.some(a => a.toLowerCase() === trimmed.toLowerCase())) {
                                                        alert('Area already added');
                                                    } else {
                                                        setServiceAreas([...serviceAreas, trimmed]);
                                                        setNewArea('');
                                                    }
                                                }
                                            }}
                                            className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground border border-border font-bold rounded-xl text-xs transition-all active:scale-95 whitespace-nowrap"
                                        >
                                            Add
                                        </button>
                                    </div>
                                </div>

                                <div className="border-t border-border/60 my-4 pt-4">
                                    <h3 className="text-xs font-black uppercase tracking-widest text-primary mb-3">Customer Support Contact Info</h3>
                                    <div className="space-y-4">
                                        {/* Service Phone */}
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                                Service Support Phone Number
                                            </label>
                                            <input
                                                type="text"
                                                className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                                placeholder="+91 98765 43210"
                                                value={servicePhone}
                                                onChange={(e) => setServicePhone(e.target.value)}
                                            />
                                        </div>

                                        {/* Service Email */}
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                                Service Support Email Address
                                            </label>
                                            <input
                                                type="email"
                                                className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                                placeholder="support@company.com"
                                                value={serviceEmail}
                                                onChange={(e) => setServiceEmail(e.target.value)}
                                            />
                                        </div>

                                        {/* Service WhatsApp */}
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                                Service Support WhatsApp Number
                                            </label>
                                            <input
                                                type="text"
                                                className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
                                                placeholder="+91 98765 43210"
                                                value={serviceWhatsapp}
                                                onChange={(e) => setServiceWhatsapp(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="flex justify-end gap-3 pt-6 border-t border-border/60 mt-4 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-6 py-2.5 text-xs font-black text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving || uploading}
                                    className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-black text-xs hover:bg-primary/95 transition-all shadow-md shadow-primary/20 active:scale-95 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                                >
                                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                    Save Profile Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

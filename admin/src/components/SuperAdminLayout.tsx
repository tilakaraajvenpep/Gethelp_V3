import { ReactNode, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ThemeToggle } from './ThemeToggle'
import { 
    LayoutDashboard, 
    Settings, 
    Building2,
    LogOut,
    ChevronRight,
    ChevronLeft,
    ShieldCheck
} from 'lucide-react'

interface SuperAdminLayoutProps {
    children: ReactNode
}

export default function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
    const { user, logout } = useAuth()
    const location = useLocation()
    const [collapsed, setCollapsed] = useState(false)

    const navigation = [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'Tenants', path: '/tenants', icon: Building2 },
        { name: 'Platform Settings', path: '/settings', icon: Settings },
    ]

    return (
        <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
            {/* Sidebar */}
            <aside className={`fixed inset-y-0 left-0 bg-card border-r border-border shadow-sm z-20 flex flex-col transition-all duration-300 ${collapsed ? 'w-20' : 'w-64'}`}>
                {/* Brand & Minimize Toggle Button */}
                <div className={`py-6 ${collapsed ? 'px-2 flex flex-col items-center gap-3' : 'px-6 flex items-center justify-between'} border-b border-border/50 min-h-[96px] transition-all`}>
                    <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : ''} overflow-hidden flex-shrink-0`}>
                        <div className="w-10 h-10 bg-red-600 rounded-xl flex items-center justify-center shadow-lg shadow-red-600/20 flex-shrink-0">
                            <ShieldCheck className="text-white w-6 h-6" />
                        </div>
                        {!collapsed && (
                            <div className="animate-fade-in">
                                <h1 className="text-xl font-black tracking-tight whitespace-nowrap">GetHelp</h1>
                                <p className="text-red-600 text-[10px] font-bold tracking-widest uppercase opacity-70 whitespace-nowrap">Super Admin</p>
                            </div>
                        )}
                    </div>
                    
                    <button
                        onClick={() => setCollapsed(!collapsed)}
                        className="w-8 h-8 rounded-lg bg-muted text-muted-foreground hover:text-foreground border border-border hover:bg-muted/80 transition-all cursor-pointer flex items-center justify-center flex-shrink-0 self-center"
                        title={collapsed ? "Expand Sidebar" : "Minimize Sidebar"}
                    >
                        {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    </button>
                </div>

                {/* Sidebar Navigation */}
                <nav className={`flex-1 px-4 py-4 space-y-2.5 overflow-y-auto ${collapsed ? 'flex flex-col items-center px-2' : ''}`}>
                    {navigation.map((item) => {
                        const isActive = location.pathname === item.path;
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={`transition-all duration-200 group relative ${
                                    collapsed
                                        ? `flex items-center justify-center w-10 h-10 rounded-xl border shadow-sm ${
                                            isActive
                                                ? 'bg-red-600 text-white border-red-600/20 shadow-md shadow-red-600/15 scale-105'
                                                : 'bg-muted/60 text-muted-foreground border-border/40 hover:bg-muted hover:text-foreground hover:scale-105'
                                          }`
                                        : `flex items-center justify-between px-4 py-3 rounded-xl border border-transparent ${
                                            isActive
                                                ? 'bg-red-600 text-white shadow-lg shadow-red-600/10'
                                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                          }`
                                }`}
                                title={collapsed ? item.name : undefined}
                            >
                                <div className="flex items-center gap-3">
                                    <Icon className={`w-5 h-5 transition-transform duration-300 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                                    {!collapsed && <span className="font-semibold text-sm whitespace-nowrap">{item.name}</span>}
                                </div>
                                {!isActive && !collapsed && <ChevronRight className="w-4 h-4 opacity-50" />}
                            </Link>
                        )
                    })}
                </nav>

                {/* Profile & Controls Footer */}
                <div className={`p-6 border-t border-border bg-muted/30 ${collapsed ? 'p-3 flex flex-col items-center gap-4' : ''}`}>
                    {!collapsed ? (
                        <>
                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-600 to-red-600/60 flex items-center justify-center text-white font-bold shadow-md flex-shrink-0">
                                    {user?.firstName?.[0]}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{user?.firstName} {user?.lastName}</p>
                                    <p className="text-[10px] text-muted-foreground truncate uppercase font-bold tracking-tighter">Super Admin</p>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={logout}
                                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all text-xs font-bold"
                                >
                                    <LogOut className="w-4 h-4" />
                                    Sign Out
                                </button>
                                <ThemeToggle />
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center gap-3 w-full">
                            <div 
                                className="w-10 h-10 rounded-full bg-gradient-to-br from-red-600 to-red-600/60 flex items-center justify-center text-white font-bold shadow-md cursor-pointer flex-shrink-0"
                                title={`${user?.firstName} ${user?.lastName} (Super Admin)`}
                            >
                                {user?.firstName?.[0]}
                            </div>
                            <button
                                onClick={logout}
                                className="w-10 h-10 flex items-center justify-center rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all border border-red-500/20 shadow-sm"
                                title="Sign Out"
                            >
                                <LogOut className="w-4 h-4" />
                            </button>
                            <ThemeToggle />
                        </div>
                    )}
                </div>
            </aside>

            {/* Main content */}
            <main className={`min-h-screen transition-all duration-300 ${collapsed ? 'ml-20' : 'ml-64'}`}>
                {/* Topbar/Header */}
                <header className="sticky top-0 z-10 h-16 bg-background/80 backdrop-blur-md border-b border-border flex items-center justify-between px-8">
                    <div className="flex items-center gap-2">
                        <span className="text-muted-foreground text-sm font-medium">Platform</span>
                        <span className="text-muted-foreground/30">/</span>
                        <span className="text-sm font-bold capitalize">{location.pathname === '/' ? 'Dashboard' : location.pathname.substring(1)}</span>
                    </div>
                    
                    <div className="flex items-center gap-4">
                        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/10 text-red-600 text-xs font-bold border border-red-500/20">
                            <ShieldCheck className="w-3 h-3" />
                            Master Control
                        </div>
                    </div>
                </header>

                <div className="p-8 animate-fade-in max-w-7xl mx-auto">
                    {children}
                </div>
            </main>
        </div>
    )
}

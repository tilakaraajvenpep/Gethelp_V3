import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { ShieldAlert, Mail, User, ShieldCheck, Key } from 'lucide-react';
import { useAlert } from '../../hooks/useAlert';

export default function PlatformSettingsPage() {
    const { user } = useAuth();
    const { showAlert } = useAlert();
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            showAlert({
                title: 'Error',
                message: 'New passwords do not match',
                type: 'error'
            });
            return;
        }
        showAlert({
            title: 'Info',
            message: 'Password change functionality to be implemented',
            type: 'info'
        });
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8 animate-fade-in">
            <div>
                <h1 className="text-4xl font-black tracking-tight text-red-600">Platform Security</h1>
                <p className="text-muted-foreground mt-1 font-medium">Manage platform-wide administrative credentials and security policies.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-1 space-y-4">
                    <div className="p-6 rounded-3xl bg-red-500/5 border border-red-500/10">
                        <ShieldAlert className="w-10 h-10 text-red-600 mb-4" />
                        <h3 className="font-black text-lg">Root Access</h3>
                        <p className="text-xs text-muted-foreground mt-2 leading-relaxed font-medium">
                            You are logged in as a <span className="text-red-600 font-bold">Super Administrator</span>. 
                            Actions taken here affect the entire platform ecosystem.
                        </p>
                    </div>
                </div>

                <div className="md:col-span-2 space-y-8">
                    <div className="glass-card p-8">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center text-red-600">
                                <ShieldCheck className="w-5 h-5" />
                            </div>
                            <h2 className="text-xl font-black tracking-tight">Super Admin Identity</h2>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Email Address</label>
                                <div className="relative group">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-red-600 transition-colors" />
                                    <input 
                                        type="email" 
                                        disabled 
                                        className="w-full bg-muted/30 border border-border rounded-2xl pl-12 pr-4 py-3 text-sm font-bold text-muted-foreground cursor-not-allowed" 
                                        value={user?.email || ''} 
                                    />
                                </div>
                                <p className="text-[10px] text-muted-foreground mt-2 font-medium italic">Primary identity is locked by system.</p>
                            </div>
                            <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Full Name</label>
                                <div className="relative group">
                                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-red-600 transition-colors" />
                                    <input 
                                        type="text" 
                                        disabled 
                                        className="w-full bg-muted/30 border border-border rounded-2xl pl-12 pr-4 py-3 text-sm font-bold text-muted-foreground cursor-not-allowed" 
                                        value={`${user?.firstName} ${user?.lastName}`} 
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="glass-card p-8">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center text-red-600">
                                <Key className="w-5 h-5" />
                            </div>
                            <h2 className="text-xl font-black tracking-tight">Access Control Update</h2>
                        </div>
                        <form onSubmit={handlePasswordChange} className="space-y-6">
                            <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Current Root Password</label>
                                <input 
                                    required 
                                    type="password" 
                                    className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" 
                                    value={passwordData.currentPassword} 
                                    onChange={e => setPasswordData({...passwordData, currentPassword: e.target.value})} 
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">New Root Password</label>
                                    <input 
                                        required 
                                        type="password" 
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" 
                                        value={passwordData.newPassword} 
                                        onChange={e => setPasswordData({...passwordData, newPassword: e.target.value})} 
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Confirm New Password</label>
                                    <input 
                                        required 
                                        type="password" 
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all" 
                                        value={passwordData.confirmPassword} 
                                        onChange={e => setPasswordData({...passwordData, confirmPassword: e.target.value})} 
                                    />
                                </div>
                            </div>
                            <div className="pt-4 flex justify-end">
                                <button type="submit" className="px-8 py-3 rounded-2xl bg-red-600 text-white font-black text-sm hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 active:scale-95">
                                    Update Security Credentials
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    )
}

'use client';
import { LogOut, User, Mail, Phone, Edit2, Save, X, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { useEffect, useState } from 'react';
import api from '@/api/client';

export default function ProfilePage() {
    const router = useRouter();
    const { customer, isAuthenticated, logout, updateCustomer } = useCustomerAuth();
    
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: ''
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    useEffect(() => {
        if (!isAuthenticated) {
            window.location.href = '/';
        }
    }, [isAuthenticated]);

    // Pre-populate form data when entering editing mode
    useEffect(() => {
        if (customer) {
            setFormData({
                firstName: customer.firstName || '',
                lastName: customer.lastName || '',
                email: customer.email || '',
                phone: customer.phone || ''
            });
        }
    }, [customer, isEditing]);

    const handleLogout = () => {
        logout();
        window.location.href = '/';
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccessMessage('');
        
        if (!formData.firstName.trim()) {
            setError('First name is required');
            return;
        }

        setSaving(true);
        try {
            const res = await api.put('/customer/profile', {
                firstName: formData.firstName,
                lastName: formData.lastName,
                email: formData.email,
                phone: formData.phone
            });

            if (res.data && res.data.success) {
                // Update Zustand store state
                updateCustomer(res.data.data.customer);
                setSuccessMessage('Profile updated successfully!');
                setTimeout(() => {
                    setIsEditing(false);
                    setSuccessMessage('');
                }, 1500);
            } else {
                setError(res.data.error || 'Failed to update profile');
            }
        } catch (err: any) {
            setError(err.response?.data?.error || err.message || 'An error occurred while saving.');
        } finally {
            setSaving(false);
        }
    };

    if (!customer) return null;

    return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <h1 className="text-3xl font-bold text-gray-900 mb-8 tracking-tight flex items-center gap-3">
                <User className="w-8 h-8 text-[#6C63FF]" />
                My Profile
            </h1>

            {successMessage && (
                <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl flex items-center gap-3 animate-fade-in">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></div>
                    <span className="font-medium text-sm">{successMessage}</span>
                </div>
            )}

            {error && (
                <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-3 animate-fade-in">
                    <span className="font-medium text-sm">{error}</span>
                </div>
            )}
            
            <div className="glass-card p-8 mb-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-gray-100 rounded-2xl bg-white/70 backdrop-blur-md transition-all duration-300">
                {!isEditing ? (
                    // VIEW MODE
                    <div className="space-y-6">
                        <div className="flex items-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-[#6C63FF]/10 text-[#6C63FF] flex items-center justify-center text-2xl font-bold uppercase">
                                {customer.firstName ? customer.firstName[0] : 'C'}
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-gray-900">{customer.firstName} {customer.lastName}</h2>
                                <p className="text-sm text-gray-500">Customer Account</p>
                            </div>
                        </div>

                        <div className="border-t border-gray-100 pt-6 space-y-4">
                            <div className="flex items-start gap-3">
                                <User className="w-5 h-5 text-gray-400 mt-1" />
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">Name</label>
                                    <p className="text-base font-medium text-gray-800">{customer.firstName} {customer.lastName || '-'}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 border-t border-gray-50 pt-4">
                                <Mail className="w-5 h-5 text-gray-400 mt-1" />
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">Email</label>
                                    <p className="text-base font-medium text-gray-800">{customer.email || '-'}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 border-t border-gray-50 pt-4">
                                <Phone className="w-5 h-5 text-gray-400 mt-1" />
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">Phone</label>
                                    <p className="text-base font-medium text-gray-800">{customer.phone}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    // EDIT MODE FORM
                    <form onSubmit={handleSave} className="space-y-5">
                        <h3 className="text-lg font-bold text-gray-900 mb-2">Edit Personal Information</h3>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">First Name <span className="text-rose-500">*</span></label>
                                <input 
                                    type="text" 
                                    value={formData.firstName}
                                    onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#6C63FF] focus:ring-2 focus:ring-[#6C63FF]/20 text-gray-900 bg-white/50 transition"
                                    placeholder="Enter first name"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Last Name</label>
                                <input 
                                    type="text" 
                                    value={formData.lastName}
                                    onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#6C63FF] focus:ring-2 focus:ring-[#6C63FF]/20 text-gray-900 bg-white/50 transition"
                                    placeholder="Enter last name"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Email Address</label>
                            <input 
                                type="email" 
                                value={formData.email}
                                onChange={(e) => setFormData({...formData, email: e.target.value})}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#6C63FF] focus:ring-2 focus:ring-[#6C63FF]/20 text-gray-900 bg-white/50 transition"
                                placeholder="name@example.com"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Phone Number <span className="text-rose-500">*</span></label>
                            <input 
                                type="tel" 
                                value={formData.phone}
                                onChange={(e) => setFormData({...formData, phone: e.target.value})}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#6C63FF] focus:ring-2 focus:ring-[#6C63FF]/20 text-gray-900 bg-white/50 transition"
                                placeholder="+919999999999"
                                required
                            />
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                type="submit"
                                disabled={saving}
                                className="flex-1 bg-[#6C63FF] hover:bg-[#5b52e0] text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 shadow-md shadow-[#6C63FF]/10 active:scale-[0.98]"
                            >
                                {saving ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <Save className="w-5 h-5" />
                                )}
                                {saving ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button
                                type="button"
                                onClick={() => { setIsEditing(false); setError(''); }}
                                disabled={saving}
                                className="px-5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 active:scale-[0.98]"
                            >
                                <X className="w-5 h-5" />
                                Cancel
                            </button>
                        </div>
                    </form>
                )}
            </div>

            {!isEditing && (
                <div className="flex flex-col sm:flex-row gap-3">
                    <button 
                        onClick={() => setIsEditing(true)}
                        className="flex-1 bg-white hover:bg-gray-50 text-[#6C63FF] border-2 border-[#6C63FF]/20 hover:border-[#6C63FF] font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition shadow-sm active:scale-[0.98]"
                    >
                        <Edit2 className="w-5 h-5" />
                        Edit Profile
                    </button>
                    
                    <button 
                        onClick={handleLogout}
                        className="flex-1 bg-red-50 text-red-600 hover:bg-red-100 font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition active:scale-[0.98]"
                    >
                        <LogOut className="w-5 h-5" />
                        Sign Out
                    </button>
                </div>
            )}
        </div>
    );
}

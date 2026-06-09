import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTechnicianStore } from '../store/technicianStore';
import apiClient from '../api/client';
import Layout from '../components/Layout';
import { useAlert } from '../hooks/useAlert';
import {
    User, Mail, Phone, MessageSquare, Camera, FileText,
    CreditCard, Building, Zap, CheckCircle, Loader2,
    Save, Upload, X, ImageIcon, Clock, Briefcase, Calendar,
    MapPin, Sparkles,
} from 'lucide-react';

interface AvailabilityItem {
    id?: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    isActive: boolean;
}

const API_BASE = import.meta.env.VITE_API_URL?.replace('/api/v1', '') || 'http://localhost:3000';

const resolveImageUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

const getWeekStartDateUTC = (date: Date): string => {
    const d = new Date(date);
    const day = d.getUTCDay();
    const daysToSubtract = day === 0 ? 6 : day - 1;
    const monday = new Date(Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate() - daysToSubtract,
        0, 0, 0, 0
    ));
    return monday.toISOString();
};

const getNextWeekMondayUTC = (): string => {
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    return getWeekStartDateUTC(nextWeek);
};

const getLocalDateString = (): string => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const DAY_NAMES  = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DAY_SHORT  = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DAY_COLORS = [
    { bg:'bg-red-50',    text:'text-red-600',    border:'border-red-100'    },
    { bg:'bg-blue-50',   text:'text-blue-600',   border:'border-blue-100'   },
    { bg:'bg-indigo-50', text:'text-indigo-600', border:'border-indigo-100' },
    { bg:'bg-emerald-50',text:'text-emerald-600',border:'border-emerald-100'},
    { bg:'bg-amber-50',  text:'text-amber-600',  border:'border-amber-100'  },
    { bg:'bg-purple-50', text:'text-purple-600', border:'border-purple-100' },
    { bg:'bg-rose-50',   text:'text-rose-600',   border:'border-rose-100'   },
];

/* Reusable sub-components */
const SectionCard = ({ icon: Icon, title, required, children }: {
    icon: any; title: string; required?: boolean; children: React.ReactNode;
}) => (
    <div className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
            <div className="w-9 h-9 bg-[#EEF3FF] rounded-xl flex items-center justify-center">
                <Icon className="w-4 h-4 text-[#1A56FF]" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">
                {title}{required && <span className="text-red-500 ml-1">*</span>}
            </h3>
        </div>
        {children}
    </div>
);

const FieldLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
        {children}
    </label>
);

const InputField = ({ icon: Icon, ...props }: { icon?: any } & React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="relative">
        {Icon && <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 pointer-events-none" />}
        <input
            {...props}
            className={`w-full ${Icon ? 'pl-10' : 'pl-4'} pr-4 py-2.5 bg-slate-50 focus:bg-white border-2 border-slate-100 focus:border-[#1A56FF] rounded-xl text-sm font-semibold text-slate-900 outline-none transition-all placeholder:font-normal placeholder:text-slate-300 ${props.disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
        />
    </div>
);

export default function ProfilePage() {
    const { technician } = useTechnicianStore();
    const navigate = useNavigate();
    const { showConfirm } = useAlert();
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');

    const [availability, setAvailability] = useState<AvailabilityItem[]>([]);
    const [savingAvailability, setSavingAvailability] = useState(false);
    const [availabilitySuccess, setAvailabilitySuccess] = useState(false);
    const [availabilityError, setAvailabilityError] = useState('');

    const [isNextWeekMode, setIsNextWeekMode] = useState(false);
    const [isInherited, setIsInherited] = useState(false);
    const [isOverride, setIsOverride] = useState(false);
    const [isEditingOverride, setIsEditingOverride] = useState(false);

    const [allServices, setAllServices] = useState<any[]>([]);
    const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

    const fetchAvailability = async () => {
        if (!technician?.id) return;
        try {
            setAvailabilityError('');
            let url = `/technicians/${technician.id}/availability`;
            if (isNextWeekMode) {
                const nextMonday = getNextWeekMondayUTC();
                url += `?weekStartDate=${nextMonday}`;
            }
            const r = await apiClient.get(url);
            if (r.data.success) {
                setAvailability(r.data.data);
                setIsInherited(!!r.data.isInherited);
                setIsOverride(!!r.data.isOverride);
                setIsEditingOverride(!!r.data.isOverride);
            }
        } catch (e) {
            console.error('Failed to load availability:', e);
        }
    };

    useEffect(() => {
        fetchAvailability();
    }, [technician?.id, isNextWeekMode]);

    const [leaves, setLeaves] = useState<any[]>([]);
    const [fetchingLeaves, setFetchingLeaves] = useState(false);
    const [savingLeave, setSavingLeave] = useState(false);
    const [leaveError, setLeaveError] = useState('');
    const [leaveSuccess, setLeaveSuccess] = useState('');

    const [leaveFormData, setLeaveFormData] = useState({
        leaveDate: '',
        reason: '',
        isFullDay: true,
        startTime: '09:00',
        endTime: '17:00'
    });

    const fetchLeaves = async () => {
        if (!technician?.id) return;
        setFetchingLeaves(true);
        try {
            const r = await apiClient.get(`/technicians/${technician.id}/leaves`);
            if (r.data.success) {
                setLeaves(r.data.data);
            }
        } catch (e) {
            console.error('Failed to load leaves:', e);
        } finally {
            setFetchingLeaves(false);
        }
    };

    useEffect(() => {
        fetchLeaves();
    }, [technician?.id]);

    const handleCreateLeave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!technician) return;
        if (!leaveFormData.leaveDate) {
            setLeaveError('Please select a date.');
            return;
        }
        setSavingLeave(true);
        setLeaveError('');
        setLeaveSuccess('');
        try {
            const payload: any = {
                leaveDate: leaveFormData.leaveDate,
                reason: leaveFormData.reason || '',
                isFullDay: leaveFormData.isFullDay,
            };
            if (!leaveFormData.isFullDay) {
                payload.startTime = leaveFormData.startTime;
                payload.endTime = leaveFormData.endTime;
            }
            const r = await apiClient.post(`/technicians/${technician.id}/leaves`, payload);
            if (r.data.success) {
                setLeaveSuccess('Leave block added and slots updated successfully!');
                setLeaveFormData({
                    leaveDate: '',
                    reason: '',
                    isFullDay: true,
                    startTime: '09:00',
                    endTime: '17:00'
                });
                fetchLeaves();
                setTimeout(() => setLeaveSuccess(''), 3000);
            }
        } catch (e: any) {
            setLeaveError(e.response?.data?.error || 'Failed to block leave range.');
        } finally {
            setSavingLeave(false);
        }
    };

    const handleDeleteLeave = async (leaveId: string) => {
        if (!technician) return;
        showConfirm({
            title: 'Remove Leave Block',
            message: 'Are you sure you want to remove this leave block and restore your scheduling slots?',
            type: 'error',
            confirmLabel: 'Remove',
            onConfirm: async () => {
                setLeaveError('');
                setLeaveSuccess('');
                try {
                    const r = await apiClient.delete(`/technicians/${technician.id}/leaves/${leaveId}`);
                    if (r.data.success) {
                        setLeaveSuccess('Leave removed and availability restored!');
                        fetchLeaves();
                        setTimeout(() => setLeaveSuccess(''), 3000);
                    }
                } catch (e: any) {
                    setLeaveError(e.response?.data?.error || 'Failed to remove leave block.');
                }
            }
        });
    };

    useEffect(() => {
        const fetchProfileAndServices = async () => {
            if (!technician?.id) return;
            try {
                const sRes = await apiClient.get('/services');
                if (sRes.data.success) {
                    setAllServices(sRes.data.data);
                }

                const tRes = await apiClient.get(`/technicians/${technician.id}`);
                if (tRes.data.success) {
                    const tData = tRes.data.data;
                    const activeIds = (tData.services || [])
                        .filter((ts: any) => ts.isActive)
                        .map((ts: any) => ts.serviceId);
                    setSelectedServiceIds(activeIds);

                    setFormData({
                        firstName:         tData.firstName         || '',
                        lastName:          tData.lastName          || '',
                        email:             tData.email             || '',
                        whatsappNumber:    tData.whatsappNumber    || '',
                        profilePhotoUrl:   tData.profilePhotoUrl   || '',
                        idProofUrl:        tData.idProofUrl        || '',
                        addressProofUrl:   tData.addressProofUrl   || '',
                        bankAccountNumber: tData.bankAccountNumber || '',
                        bankIfscCode:      tData.bankIfscCode      || '',
                        bankAccountName:   tData.bankAccountName   || '',
                        upiId:             tData.upiId             || '',
                        latitude:          tData.latitude          || null,
                        longitude:         tData.longitude         || null,
                        serviceRadius:     tData.serviceRadius     || 25,
                        homeAddress:       '',
                    });

                    if (tData.latitude && tData.longitude) {
                        try {
                            const res = await apiClient.get('/public/reverse-geocode', {
                                params: { lat: tData.latitude, lng: tData.longitude }
                            });
                            if (res.data.success && res.data.data?.address) {
                                setFormData(prev => ({ ...prev, homeAddress: res.data.data.address }));
                            }
                        } catch (err) {
                            console.error('Failed to reverse geocode home coordinates on mount:', err);
                        }
                    }
                }
            } catch (e) {
                console.error('Failed to load detailed profile or services:', e);
            }
        };
        fetchProfileAndServices();
    }, [technician?.id]);

    const [formData, setFormData] = useState({
        firstName:        technician?.firstName        || '',
        lastName:         technician?.lastName         || '',
        email:            technician?.email            || '',
        whatsappNumber:   technician?.whatsappNumber   || '',
        profilePhotoUrl:  technician?.profilePhotoUrl  || '',
        idProofUrl:       technician?.idProofUrl       || '',
        addressProofUrl:  technician?.addressProofUrl  || '',
        bankAccountNumber:technician?.bankAccountNumber|| '',
        bankIfscCode:     technician?.bankIfscCode     || '',
        bankAccountName:  technician?.bankAccountName  || '',
        upiId:            technician?.upiId            || '',
        latitude:         (technician as any)?.latitude         || null,
        longitude:        (technician as any)?.longitude        || null,
        serviceRadius:    (technician as any)?.serviceRadius    || 25,
        homeAddress:      '',
    });

    const [locationSource, setLocationSource] = useState<'GPS' | 'MAP' | 'MANUAL'>('MANUAL');
    const [leafletLoaded, setLeafletLoaded] = useState(false);
    const [gpsStatus, setGpsStatus] = useState<'idle' | 'detecting' | 'detected' | 'failed' | 'denied'>('idle');
    const [checkingGeocode, setCheckingGeocode] = useState(false);
    const [geocodeError, setGeocodeError] = useState('');
    const [isAddressEdited, setIsAddressEdited] = useState(false);

    const profilePhotoRef  = useRef<HTMLInputElement>(null);
    const idProofRef       = useRef<HTMLInputElement>(null);
    const addressProofRef  = useRef<HTMLInputElement>(null);

    const uploadFile = async (file: File, fieldName: string) => {
        setUploading(fieldName); setError('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            const r = await apiClient.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            if (r.data.success) setFormData(prev => ({ ...prev, [fieldName]: r.data.data.url }));
        } catch (e: any) {
            setError(e.response?.data?.error || `Failed to upload ${fieldName}`);
        } finally { setUploading(null); }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, fieldName: string) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) { setError('File must be under 5 MB'); return; }
        uploadFile(file, fieldName);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!technician) return;
        if (!formData.profilePhotoUrl) { setError('Profile photo is required.'); return; }
        setLoading(true); setError(''); setSuccess(false);
        try {
            const r = await apiClient.patch(`/technicians/${technician.id}`, {
                ...formData,
                serviceIds: selectedServiceIds
            });
            if (r.data.success) {
                const u = { ...technician, ...formData };
                useTechnicianStore.setState({ technician: u });
                localStorage.setItem('technician', JSON.stringify(u));
                setSuccess(true);
                setTimeout(() => { setSuccess(false); navigate('/dashboard'); }, 2000);
            }
        } catch (e: any) {
            setError(e.response?.data?.error || 'Failed to update profile');
        } finally { setLoading(false); }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    // Leaflet asset loader
    useEffect(() => {
        if (locationSource !== 'MAP') return;

        if ((window as any).L) {
            setLeafletLoaded(true);
            return;
        }

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);

        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.async = true;
        script.onload = () => {
            setLeafletLoaded(true);
        };
        document.head.appendChild(script);
    }, [locationSource]);

    // Map initialization
    useEffect(() => {
        if (locationSource !== 'MAP' || !leafletLoaded) return;

        const L = (window as any).L;
        if (!L) return;

        const defaultLat = formData.latitude || 19.0760;
        const defaultLng = formData.longitude || 72.8777;

        const mapContainer = document.getElementById('profile-map-container');
        if (!mapContainer) return;

        if ((mapContainer as any)._leaflet_id) {
            return;
        }

        const map = L.map('profile-map-container').setView([defaultLat, defaultLng], 14);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        const marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(map);

        const handleCoordsUpdate = async (lat: number, lng: number) => {
            setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
            setCheckingGeocode(true);
            setGeocodeError('');
            try {
                const res = await apiClient.get('/public/reverse-geocode', { params: { lat, lng } });
                if (res.data.success && res.data.data?.address) {
                    setFormData(prev => ({ ...prev, homeAddress: res.data.data.address }));
                }
            } catch (err) {
                console.error('Reverse geocode error:', err);
            } finally {
                setCheckingGeocode(false);
            }
        };

        map.on('click', (e: any) => {
            const { lat, lng } = e.latlng;
            marker.setLatLng([lat, lng]);
            handleCoordsUpdate(lat, lng);
        });

        marker.on('dragend', () => {
            const { lat, lng } = marker.getLatLng();
            handleCoordsUpdate(lat, lng);
        });

        return () => {
            map.remove();
        };
    }, [locationSource, leafletLoaded]);

    // Reverse geocode if coordinates exist on mount but address doesn't
    useEffect(() => {
        const fetchInitialAddress = async () => {
            if (formData.latitude && formData.longitude && !formData.homeAddress) {
                try {
                    const res = await apiClient.get('/public/reverse-geocode', {
                        params: { lat: formData.latitude, lng: formData.longitude }
                    });
                    if (res.data.success && res.data.data?.address) {
                        setFormData(prev => ({ ...prev, homeAddress: res.data.data.address }));
                    }
                } catch (err) {
                    console.error('Failed to reverse geocode home coordinates:', err);
                }
            }
        };
        fetchInitialAddress();
    }, [formData.latitude, formData.longitude]);

    const handleUseGPS = () => {
        setLocationSource('GPS');
        setGpsStatus('detecting');
        setGeocodeError('');

        if (!navigator.geolocation) {
            setGeocodeError('Geolocation is not supported by your browser.');
            setGpsStatus('failed');
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));

                try {
                    const res = await apiClient.get('/public/reverse-geocode', { params: { lat, lng } });
                    if (res.data.success && res.data.data?.address) {
                        setFormData(prev => ({ ...prev, homeAddress: res.data.data.address }));
                        setGpsStatus('detected');
                    } else {
                        setGeocodeError('Could not reverse geocode GPS location. Please select on Map or enter address manually.');
                        setGpsStatus('failed');
                    }
                } catch (err: any) {
                    console.error('GPS reverse geocode error:', err);
                    setGeocodeError('Reverse geocoding failed. Please select on Map or enter address manually.');
                    setGpsStatus('failed');
                }
            },
            (err) => {
                console.error('GPS error:', err);
                setGpsStatus('denied');
                setGeocodeError('Location permission denied or unavailable. Please pick on map or enter manually.');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleAddressBlur = async () => {
        if (!formData.homeAddress.trim() || !isAddressEdited) return;
        setCheckingGeocode(true);
        setGeocodeError('');
        try {
            const res = await apiClient.get('/public/geocode', { params: { address: formData.homeAddress } });
            if (res.data.success && res.data.data) {
                setFormData(prev => ({
                    ...prev,
                    latitude: res.data.data.latitude,
                    longitude: res.data.data.longitude
                }));
                setIsAddressEdited(false);
            } else {
                setGeocodeError('Could not find location coordinates for this address. Please try map or GPS.');
            }
        } catch (err) {
            console.error('Geocoding error on blur:', err);
            setGeocodeError('Failed to verify address. Please try map or GPS.');
        } finally {
            setCheckingGeocode(false);
        }
    };

    const clearFile = (fieldName: string) =>
        setFormData(prev => ({ ...prev, [fieldName]: '' }));

    const handleSaveAvailability = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!technician) return;
        if (isNextWeekMode && !isEditingOverride) return;

        for (const item of availability) {
            if (item.isActive) {
                if (!item.startTime || !item.endTime) { setAvailabilityError('Set start and end times for all active days.'); return; }
                if (item.startTime >= item.endTime) { setAvailabilityError(`End time must be after start on ${DAY_NAMES[item.dayOfWeek]}.`); return; }
            }
        }
        setSavingAvailability(true); setAvailabilityError(''); setAvailabilitySuccess(false);
        try {
            const payload: any = { availability };
            if (isNextWeekMode) {
                payload.weekStartDate = getNextWeekMondayUTC();
            }
            const r = await apiClient.put(`/technicians/${technician.id}/availability`, payload);
            if (r.data.success) {
                setAvailabilitySuccess(true);
                setAvailability(r.data.data);
                setIsInherited(!!r.data.isInherited);
                setIsOverride(!!r.data.isOverride);
                setIsEditingOverride(!!r.data.isOverride);
                setTimeout(() => setAvailabilitySuccess(false), 3000);
            }
        } catch (e: any) {
            setAvailabilityError(e.response?.data?.error || 'Failed to update schedule.');
        } finally { setSavingAvailability(false); }
    };

    const handleResetAvailability = async () => {
        if (!technician || !isNextWeekMode) return;
        showConfirm({
            title: 'Reset Availability',
            message: 'Are you sure you want to discard this custom override and revert to your default recurring availability?',
            type: 'warning',
            confirmLabel: 'Discard & Revert',
            onConfirm: async () => {
                setSavingAvailability(true); setAvailabilityError(''); setAvailabilitySuccess(false);
                try {
                    const nextMonday = getNextWeekMondayUTC();
                    const r = await apiClient.put(`/technicians/${technician.id}/availability`, {
                        reset: true,
                        weekStartDate: nextMonday
                    });
                    if (r.data.success) {
                        setAvailabilitySuccess(true);
                        setAvailability(r.data.data);
                        setIsInherited(!!r.data.isInherited);
                        setIsOverride(!!r.data.isOverride);
                        setIsEditingOverride(false);
                        setTimeout(() => setAvailabilitySuccess(false), 3000);
                    }
                } catch (e: any) {
                    setAvailabilityError(e.response?.data?.error || 'Failed to reset schedule.');
                } finally { setSavingAvailability(false); }
            }
        });
    };

    // Prevent unused variables compilation errors
    if (false as boolean) {
        console.log(setIsNextWeekMode, isInherited, isOverride, handleResetAvailability);
    }

    /* Small file upload zone */
    const UploadZone = ({ fieldName, ref: inputRef, label }: { fieldName: string; ref: React.RefObject<HTMLInputElement | null>; label: string }) => (
        <div>
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={(e) => handleFileChange(e, fieldName)} />
            {(formData as any)[fieldName] ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-100">
                    <img src={resolveImageUrl((formData as any)[fieldName])} alt={label} className="w-full h-28 object-cover" />
                    <div className="absolute top-2 right-2 flex gap-1.5">
                        <button type="button" onClick={() => inputRef.current?.click()}
                            className="bg-white/95 p-1.5 rounded-lg shadow cursor-pointer hover:bg-white border border-slate-100 transition-all">
                            <Upload className="w-3.5 h-3.5 text-[#1A56FF]" />
                        </button>
                        <button type="button" onClick={() => clearFile(fieldName)}
                            className="bg-white/95 p-1.5 rounded-lg shadow cursor-pointer hover:bg-white border border-slate-100 transition-all">
                            <X className="w-3.5 h-3.5 text-red-500" />
                        </button>
                    </div>
                </div>
            ) : (
                <div className="border-2 border-dashed border-slate-200 hover:border-[#1A56FF]/40 rounded-xl p-5 text-center cursor-pointer hover:bg-slate-50 transition-all"
                    onClick={() => inputRef.current?.click()}>
                    {uploading === fieldName ? (
                        <Loader2 className="w-5 h-5 text-[#1A56FF] animate-spin mx-auto" />
                    ) : (
                        <div className="flex items-center justify-center gap-2 text-slate-400">
                            <Upload className="w-4 h-4" />
                            <span className="text-xs font-semibold">{label}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );

    return (
        <Layout title="My Profile" subtitle="Manage your personal details, KYC and availability">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                {/* ── Left Column: Profile Hero ── */}
                <div className="xl:col-span-1 space-y-4">

                    {/* Profile Card */}
                    <div className="profile-hero text-center">
                        <div className="avatar-wrap mx-auto">
                            <div className="avatar-lg mx-auto">
                                {formData.profilePhotoUrl ? (
                                    <img src={resolveImageUrl(formData.profilePhotoUrl)} alt="Avatar"
                                        className="w-full h-full object-cover rounded-full"
                                        onError={(e) => { e.currentTarget.src = `https://ui-avatars.com/api/?name=${formData.firstName}&background=1A56FF&color=fff`; }} />
                                ) : (
                                    <span>{formData.firstName?.[0]}{formData.lastName?.[0]}</span>
                                )}
                            </div>
                            <div className="online-dot" />
                        </div>

                        <h2 className="profile-name mt-3">{formData.firstName} {formData.lastName}</h2>
                        <p className="profile-role">Multi-Skill Technician · {technician?.status || 'Active'}</p>

                        <div className="flex items-center justify-center gap-1 mt-3">
                            {[1,2,3,4,5].map(i => <span key={i} className="text-amber-400 text-base">★</span>)}
                            <span className="text-sm font-bold text-slate-800 ml-1">4.8</span>
                            <span className="text-xs text-slate-400">(124 reviews)</span>
                        </div>

                        <div className="badges-row mt-4 justify-center">
                            <span className="badge badge-gold">⭐ Top Rated</span>
                            <span className="badge badge-blue">🛡️ Verified</span>
                            <span className="badge badge-green">⚡ Fast</span>
                        </div>

                        <div className="profile-stats mt-5">
                            <div className="pstat"><div className="pstat-val">248</div><div className="pstat-lbl">Jobs Done</div></div>
                            <div className="pstat"><div className="pstat-val">18mo</div><div className="pstat-lbl">Experience</div></div>
                            <div className="pstat"><div className="pstat-val">99%</div><div className="pstat-lbl">Completion</div></div>
                        </div>
                    </div>

                    {/* Weekly Schedule */}
                    <SectionCard icon={Clock} title="Weekly Availability">
                        <p className="text-xs text-slate-400 leading-relaxed -mt-2">
                            Configure your working hours so bookings and reschedule slots can be calculated accurately.
                        </p>

                        {/* Dynamic Context Banners */}
                        <p className="text-[10px] font-semibold text-slate-400 leading-relaxed mb-4">
                            📅 This recurring weekly schedule acts as your default availability for all current and future weeks.
                        </p>

                        <div className="space-y-2">
                            {availability.map((item, idx) => {
                                const dc = DAY_COLORS[item.dayOfWeek];
                                const isFieldsDisabled = isNextWeekMode && !isEditingOverride;
                                return (
                                    <div key={item.dayOfWeek}
                                        className={`rounded-xl border transition-all ${item.isActive ? 'bg-white border-slate-100 shadow-sm' : 'bg-slate-50/60 border-slate-100 opacity-50'} ${isFieldsDisabled ? 'cursor-not-allowed bg-slate-50/30' : ''}`}>
                                        <div className="flex items-center justify-between px-3 py-2.5">
                                            <div className="flex items-center gap-2.5">
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${dc.bg} ${dc.text} ${dc.border}`}>
                                                    {DAY_SHORT[item.dayOfWeek]}
                                                </span>
                                                <span className="text-xs font-semibold text-slate-600">{DAY_NAMES[item.dayOfWeek]}</span>
                                            </div>
                                            <label className={`relative inline-flex items-center ${isFieldsDisabled ? 'cursor-not-allowed pointer-events-none' : 'cursor-pointer'}`}>
                                                <input type="checkbox" checked={item.isActive} disabled={isFieldsDisabled}
                                                    onChange={() => setAvailability(prev => prev.map((x, i) => i === idx ? { ...x, isActive: !x.isActive } : x))}
                                                    className="sr-only peer" />
                                                <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:bg-[#1A56FF] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-slate-200 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                                            </label>
                                        </div>
                                        {item.isActive && (
                                            <div className="px-3 pb-2.5 flex items-center gap-2">
                                                <input type="time" value={item.startTime} disabled={isFieldsDisabled} readOnly={isFieldsDisabled}
                                                    onChange={(e) => setAvailability(prev => prev.map((x, i) => i === idx ? { ...x, startTime: e.target.value } : x))}
                                                    className="flex-1 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#1A56FF] transition-all disabled:opacity-70 disabled:cursor-not-allowed" />
                                                <span className="text-slate-300 text-xs font-bold">→</span>
                                                <input type="time" value={item.endTime} disabled={isFieldsDisabled} readOnly={isFieldsDisabled}
                                                    onChange={(e) => setAvailability(prev => prev.map((x, i) => i === idx ? { ...x, endTime: e.target.value } : x))}
                                                    className="flex-1 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#1A56FF] transition-all disabled:opacity-70 disabled:cursor-not-allowed" />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {availabilityError && (
                            <div className="bg-red-50 border border-red-200/50 text-red-600 px-4 py-2.5 rounded-xl text-xs font-medium">
                                {availabilityError}
                            </div>
                        )}
                        {availabilitySuccess && (
                            <div className="bg-emerald-50 border border-emerald-200/50 text-emerald-700 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 animate-bounce">
                                <CheckCircle className="w-4 h-4" /> Schedule saved!
                            </div>
                        )}

                        {!(isNextWeekMode && !isEditingOverride) && (
                            <button type="button" onClick={handleSaveAvailability} disabled={savingAvailability}
                                className="w-full bg-[#1A56FF] hover:bg-[#1040CC] text-white py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all">
                                {savingAvailability ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4" /> Save Schedule</>}
                            </button>
                        )}
                    </SectionCard>

                    {/* Leave & Day-Off Management */}
                    <SectionCard icon={Calendar} title="Leave & Day-Off Management">
                        <p className="text-xs text-slate-400 leading-relaxed -mt-2">
                            Add one-time OFF days, vacations, sick leaves, or partial time blocks.
                        </p>

                        <form onSubmit={handleCreateLeave} className="space-y-3.5 bg-slate-50/50 border border-slate-100 p-4 rounded-2xl">
                            <div>
                                <FieldLabel>Leave Date</FieldLabel>
                                <InputField
                                    type="date"
                                    min={getLocalDateString()}
                                    value={leaveFormData.leaveDate}
                                    onChange={(e) => setLeaveFormData(prev => ({ ...prev, leaveDate: e.target.value }))}
                                    required
                                />
                            </div>

                            <div>
                                <FieldLabel>Leave Reason (e.g. Vacation, Medical)</FieldLabel>
                                <InputField
                                    type="text"
                                    value={leaveFormData.reason}
                                    onChange={(e) => setLeaveFormData(prev => ({ ...prev, reason: e.target.value }))}
                                    placeholder="e.g. Emergency Leave, Vacation, Sick Leave"
                                />
                            </div>

                            <div className="flex items-center justify-between py-1 px-1.5">
                                <span className="text-xs font-semibold text-slate-600">Full-Day Block</span>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={leaveFormData.isFullDay}
                                        onChange={() => setLeaveFormData(prev => ({ ...prev, isFullDay: !prev.isFullDay }))}
                                        className="sr-only peer"
                                    />
                                    <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:bg-[#1A56FF] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-slate-200 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                                </label>
                            </div>

                            {!leaveFormData.isFullDay && (
                                <div className="flex items-center gap-2">
                                    <div className="flex-1">
                                        <FieldLabel>Start Time</FieldLabel>
                                        <input
                                            type="time"
                                            value={leaveFormData.startTime}
                                            onChange={(e) => setLeaveFormData(prev => ({ ...prev, startTime: e.target.value }))}
                                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#1A56FF] transition-all"
                                        />
                                    </div>
                                    <span className="text-slate-300 text-xs font-bold mt-4">→</span>
                                    <div className="flex-1">
                                        <FieldLabel>End Time</FieldLabel>
                                        <input
                                            type="time"
                                            value={leaveFormData.endTime}
                                            onChange={(e) => setLeaveFormData(prev => ({ ...prev, endTime: e.target.value }))}
                                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#1A56FF] transition-all"
                                        />
                                    </div>
                                </div>
                            )}

                            {leaveError && (
                                <div className="bg-red-50 border border-red-200/50 text-red-600 px-4 py-2.5 rounded-xl text-xs font-medium leading-relaxed">
                                    {leaveError}
                                </div>
                            )}
                            {leaveSuccess && (
                                <div className="bg-emerald-50 border border-emerald-200/50 text-emerald-700 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 animate-bounce">
                                    <CheckCircle className="w-4 h-4" /> {leaveSuccess}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={savingLeave}
                                className="w-full bg-[#1A56FF] hover:bg-[#1040CC] text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-blue-500/10 disabled:opacity-50 transition-all"
                            >
                                {savingLeave ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply Leave Block'}
                            </button>
                        </form>

                        <div className="space-y-2 mt-4">
                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Upcoming Leave Blocks</h4>
                            
                            {fetchingLeaves ? (
                                <div className="text-center py-4">
                                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-slate-300" />
                                </div>
                            ) : leaves.length === 0 ? (
                                <p className="text-xs text-slate-400 font-semibold italic text-center py-4 bg-slate-50/30 border border-dashed border-slate-200/60 rounded-2xl">
                                    No leaves currently scheduled.
                                </p>
                            ) : (
                                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                                    {leaves.map((leave) => (
                                        <div
                                            key={leave.id}
                                            className={`border rounded-2xl p-3.5 flex items-start justify-between gap-3 shadow-sm transition-all bg-white hover:shadow-md ${leave.isFullDay ? 'border-red-100/70 hover:border-red-200' : 'border-amber-100/70 hover:border-amber-200'}`}
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg border ${leave.isFullDay ? 'bg-red-50 border-red-100 text-red-600' : 'bg-amber-50 border-amber-100 text-amber-600'}`}>
                                                        {leave.isFullDay ? 'Full Day' : 'Partial'}
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-800">
                                                        {new Date(leave.leaveDate).toLocaleDateString(undefined, {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            year: 'numeric',
                                                            timeZone: 'UTC'
                                                        })}
                                                    </span>
                                                </div>
                                                <p className="text-xs font-semibold text-slate-500 leading-relaxed">
                                                    Reason: <span className="text-slate-700">{leave.reason || 'None provided'}</span>
                                                </p>
                                                {!leave.isFullDay && (
                                                    <p className="text-[11px] font-bold text-amber-600 bg-amber-50/40 border border-amber-100/30 rounded-lg px-2 py-0.5 inline-block">
                                                        Blocked Range: {leave.startTime} → {leave.endTime}
                                                    </p>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteLeave(leave.id)}
                                                className="bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-500 p-2 rounded-xl transition-all cursor-pointer border border-slate-100 hover:border-red-100 shadow-sm"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </SectionCard>

                </div>

                {/* ── Right Column: Profile Form ── */}
                <div className="xl:col-span-2 space-y-4">
                    <form onSubmit={handleSubmit} className="space-y-4">

                        {/* Profile Photo */}
                        <SectionCard icon={Camera} title="Profile Photo" required>
                            {formData.profilePhotoUrl ? (
                                <div className="relative rounded-2xl overflow-hidden border border-slate-100">
                                    <img src={resolveImageUrl(formData.profilePhotoUrl)} alt="Profile"
                                        className="w-full h-44 object-cover"
                                        onError={(e) => { e.currentTarget.src = `https://ui-avatars.com/api/?name=${formData.firstName}&background=1A56FF&color=fff`; }} />
                                    <div className="absolute top-3 right-3 flex gap-2">
                                        <button type="button" onClick={() => profilePhotoRef.current?.click()}
                                            className="bg-white/95 p-2 rounded-xl shadow-lg cursor-pointer hover:bg-white border border-slate-100 transition-all">
                                            <Upload className="w-4 h-4 text-[#1A56FF]" />
                                        </button>
                                        <button type="button" onClick={() => clearFile('profilePhotoUrl')}
                                            className="bg-white/95 p-2 rounded-xl shadow-lg cursor-pointer hover:bg-white border border-slate-100 transition-all">
                                            <X className="w-4 h-4 text-red-500" />
                                        </button>
                                    </div>
                                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/30 to-transparent h-16 pointer-events-none" />
                                </div>
                            ) : (
                                <div className="border-2 border-dashed border-slate-200 hover:border-[#1A56FF]/50 rounded-2xl p-10 text-center cursor-pointer hover:bg-[#EEF3FF]/10 transition-all"
                                    onClick={() => profilePhotoRef.current?.click()}>
                                    {uploading === 'profilePhotoUrl' ? (
                                        <div className="flex flex-col items-center gap-2">
                                            <Loader2 className="w-8 h-8 text-[#1A56FF] animate-spin" />
                                            <p className="text-sm text-slate-400 font-medium">Uploading…</p>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center">
                                                <ImageIcon className="w-7 h-7 text-slate-300" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-700">Click to upload photo</p>
                                                <p className="text-xs text-slate-400 mt-1">JPEG, PNG, or WebP · Max 5 MB</p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                            <input ref={profilePhotoRef} type="file" accept="image/jpeg,image/png,image/webp"
                                className="hidden" onChange={(e) => handleFileChange(e, 'profilePhotoUrl')} />
                        </SectionCard>

                        {/* Personal Details */}
                        <SectionCard icon={User} title="Personal Details">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <FieldLabel>First Name</FieldLabel>
                                    <InputField type="text" name="firstName" value={formData.firstName} onChange={handleChange} placeholder="First name" required />
                                </div>
                                <div>
                                    <FieldLabel>Last Name <span className="text-red-500">*</span></FieldLabel>
                                    <InputField type="text" name="lastName" value={formData.lastName} onChange={handleChange} placeholder="Last name" required />
                                </div>
                            </div>
                            <div>
                                <FieldLabel>Email Address</FieldLabel>
                                <InputField icon={Mail} type="email" name="email" value={formData.email} onChange={handleChange} placeholder="you@email.com" required />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <FieldLabel>Registered Phone</FieldLabel>
                                    <InputField icon={Phone} type="tel" value={technician?.phone || ''} disabled />
                                </div>
                                <div>
                                    <FieldLabel>WhatsApp Number</FieldLabel>
                                    <InputField icon={MessageSquare} type="tel" name="whatsappNumber" value={formData.whatsappNumber} onChange={handleChange} placeholder="+91 XXXXX XXXXX" required />
                                </div>
                            </div>
                        </SectionCard>

                        {/* Service Area & Home Location */}
                        <SectionCard icon={MapPin} title="Service Area & Home Location">
                            <p className="text-xs text-slate-400 leading-relaxed -mt-2">
                                Set your home base coordinates and your active service radius (in kilometers) to determine your job matching zone.
                            </p>

                            <div className="space-y-4">
                                <div>
                                    <FieldLabel>Service Radius (km)</FieldLabel>
                                    <InputField
                                        type="number"
                                        name="serviceRadius"
                                        value={formData.serviceRadius}
                                        onChange={(e) => setFormData(prev => ({ ...prev, serviceRadius: Number(e.target.value) }))}
                                        placeholder="e.g. 25"
                                        min="1"
                                        max="200"
                                        required
                                    />
                                </div>

                                <div className="space-y-2">
                                    <FieldLabel>Home Base Location</FieldLabel>
                                    <div className="grid grid-cols-3 gap-2">
                                        <button
                                            type="button"
                                            onClick={handleUseGPS}
                                            className={`py-2 px-1 rounded-xl border text-center font-bold text-xs transition-all flex flex-col items-center justify-center gap-1.5 ${
                                                locationSource === 'GPS'
                                                    ? 'bg-[#1A56FF] border-[#1A56FF] text-white shadow-md shadow-[#1A56FF]/20'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <Sparkles className="w-3.5 h-3.5" />
                                            <span>Use GPS</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setLocationSource('MAP');
                                                setGeocodeError('');
                                            }}
                                            className={`py-2 px-1 rounded-xl border text-center font-bold text-xs transition-all flex flex-col items-center justify-center gap-1.5 ${
                                                locationSource === 'MAP'
                                                    ? 'bg-[#1A56FF] border-[#1A56FF] text-white shadow-md shadow-[#1A56FF]/20'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <MapPin className="w-3.5 h-3.5" />
                                            <span>Pick on Map</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setLocationSource('MANUAL');
                                                setGeocodeError('');
                                            }}
                                            className={`py-2 px-1 rounded-xl border text-center font-bold text-xs transition-all flex flex-col items-center justify-center gap-1.5 ${
                                                locationSource === 'MANUAL'
                                                    ? 'bg-[#1A56FF] border-[#1A56FF] text-white shadow-md shadow-[#1A56FF]/20'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <MapPin className="w-3.5 h-3.5" />
                                            <span>Type Address</span>
                                        </button>
                                    </div>
                                </div>

                                {/* Loading and status displays */}
                                {(gpsStatus === 'detecting' || checkingGeocode) && (
                                    <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-blue-800 text-xs font-semibold flex items-center gap-2">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1A56FF]" />
                                        <span>{gpsStatus === 'detecting' ? 'Requesting GPS location and reverse geocoding...' : 'Verifying address location...'}</span>
                                    </div>
                                )}

                                {geocodeError && (
                                    <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-red-800 text-xs font-semibold">
                                        {geocodeError}
                                    </div>
                                )}

                                {locationSource === 'MAP' && (
                                    <div className="space-y-2">
                                        <label className="block text-xs font-semibold text-slate-500">
                                            Click or Drag marker to set your home base location:
                                        </label>
                                        <div
                                            id="profile-map-container"
                                            className="w-full h-[220px] bg-slate-100 border border-slate-200 rounded-2xl overflow-hidden relative z-10"
                                            style={{ minHeight: '220px' }}
                                        />
                                        {!leafletLoaded && (
                                            <p className="text-xs text-slate-500 animate-pulse">Loading Map assets...</p>
                                        )}
                                    </div>
                                )}

                                <div>
                                    <FieldLabel>Home Base Address</FieldLabel>
                                    <textarea
                                        value={formData.homeAddress}
                                        onChange={(e) => {
                                            setFormData(prev => ({ ...prev, homeAddress: e.target.value }));
                                            setIsAddressEdited(true);
                                        }}
                                        onBlur={handleAddressBlur}
                                        placeholder="Enter your home/base address"
                                        rows={2}
                                        className="w-full bg-slate-50 border border-slate-200 text-slate-950 rounded-xl p-3 focus:ring-2 focus:ring-[#1A56FF]/20 focus:border-[#1A56FF] focus:bg-white outline-none resize-none transition-all text-xs font-medium placeholder:text-gray-400"
                                    />
                                </div>

                                {formData.latitude !== null && formData.longitude !== null && (
                                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-100 rounded-lg text-emerald-800 text-xs font-semibold">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                        <span>Home Location Set ({formData.latitude.toFixed(5)}, {formData.longitude.toFixed(5)})</span>
                                    </div>
                                )}
                            </div>
                        </SectionCard>

                        {/* Services / Tech Stack */}
                        <SectionCard icon={Briefcase} title="Services & Skills (Tech Stack)">
                            <p className="text-xs text-slate-400 leading-relaxed -mt-2">
                                Select the services you are capable of performing. These will be used to match you with customers in your area.
                            </p>

                            <div className="space-y-4">
                                {/* Service Selection Dropdown */}
                                <div>
                                    <FieldLabel>Add Service</FieldLabel>
                                    <select
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val && !selectedServiceIds.includes(val)) {
                                                setSelectedServiceIds(prev => [...prev, val]);
                                            }
                                            e.target.value = ''; // Reset select
                                        }}
                                        className="w-full pl-4 pr-10 py-2.5 bg-slate-50 focus:bg-white border-2 border-slate-100 focus:border-[#1A56FF] rounded-xl text-sm font-semibold text-slate-900 outline-none transition-all cursor-pointer"
                                    >
                                        <option value="">-- Choose a service to add --</option>
                                        {allServices
                                            .filter(s => !selectedServiceIds.includes(s.id))
                                            .map(s => (
                                                <option key={s.id} value={s.id}>
                                                    🛠️ {s.name} ({s.category?.name || 'Service'})
                                                </option>
                                            ))
                                        }
                                    </select>
                                </div>

                                {/* Selected Services Badges */}
                                <div>
                                    <FieldLabel>Active Skills Stack ({selectedServiceIds.length})</FieldLabel>
                                    {selectedServiceIds.length === 0 ? (
                                        <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 text-center text-xs font-semibold text-slate-400">
                                            No skills selected. Add services from the dropdown above.
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap gap-2">
                                            {selectedServiceIds.map(id => {
                                                const service = allServices.find(s => s.id === id);
                                                if (!service) return null;
                                                return (
                                                    <span
                                                        key={id}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-100 text-xs font-bold text-blue-700 transition-all hover:bg-blue-100"
                                                    >
                                                        🛠️ {service.name}
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedServiceIds(prev => prev.filter(x => x !== id))}
                                                            className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-blue-200 text-blue-500 cursor-pointer"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </SectionCard>

                        {/* KYC Documents */}
                        <SectionCard icon={FileText} title="KYC Documents">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <FieldLabel>Government ID (Aadhaar / PAN / Passport)</FieldLabel>
                                    <UploadZone fieldName="idProofUrl" ref={idProofRef} label="Upload Government ID" />
                                </div>
                                <div>
                                    <FieldLabel>Address Proof</FieldLabel>
                                    <UploadZone fieldName="addressProofUrl" ref={addressProofRef} label="Upload Address Certificate" />
                                </div>
                            </div>
                        </SectionCard>

                        {/* Payout Details */}
                        <SectionCard icon={CreditCard} title="Payout Credentials" required>
                            <div>
                                <FieldLabel>Account Holder Name</FieldLabel>
                                <InputField icon={User} type="text" name="bankAccountName" value={formData.bankAccountName} onChange={handleChange} placeholder="Full name as in bank passbook" />
                            </div>
                            <div>
                                <FieldLabel>Bank Account Number</FieldLabel>
                                <InputField icon={CreditCard} type="text" name="bankAccountNumber" value={formData.bankAccountNumber} onChange={handleChange} placeholder="e.g. 123456789012" />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <FieldLabel>IFSC Code</FieldLabel>
                                    <InputField icon={Building} type="text" name="bankIfscCode" value={formData.bankIfscCode} onChange={handleChange} placeholder="e.g. SBIN0001234" />
                                </div>
                                <div>
                                    <FieldLabel>UPI ID</FieldLabel>
                                    <InputField icon={Zap} type="text" name="upiId" value={formData.upiId} onChange={handleChange} placeholder="yourname@upi" />
                                </div>
                            </div>
                        </SectionCard>

                        {/* Status Messages */}
                        {error && (
                            <div className="bg-red-50 border border-red-200/50 text-red-600 px-5 py-3.5 rounded-2xl text-sm font-medium flex items-center gap-2.5">
                                <X className="w-4 h-4 flex-shrink-0" />
                                {error}
                            </div>
                        )}
                        {success && (
                            <div className="bg-emerald-50 border border-emerald-200/50 text-emerald-700 px-5 py-3.5 rounded-2xl text-sm font-medium flex items-center gap-2.5">
                                <CheckCircle className="w-4 h-4 flex-shrink-0" />
                                Profile saved! Redirecting to dashboard…
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading || !!uploading}
                            className="w-full btn-primary py-3.5 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {loading
                                ? <Loader2 className="w-5 h-5 animate-spin" />
                                : <><Save className="w-4 h-4" /> Save Profile</>
                            }
                        </button>
                    </form>
                </div>

            </div>
        </Layout>
    );
}
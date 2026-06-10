import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import TechnicianForm from '../components/TechnicianForm'
import Modal from '../components/Modal'
import { useAlert } from '../hooks/useAlert'

import { 
    User, 
    Star, 
    Phone, 
    LayoutGrid, 
    Trello, 
    Plus, 
    Trash2, 
    Edit2,
    CalendarDays,
    Table2,
    Search
} from 'lucide-react'

const getTechAvailability = (tech: any) => {
    if (tech.availability && tech.availability.length > 0) {
        return tech.availability;
    }
    // Default availability for Mon-Sun: 08:00 to 20:00
    return [0, 1, 2, 3, 4, 5, 6].map(day => ({
        dayOfWeek: day,
        startTime: '08:00',
        endTime: '20:00',
        isActive: true
    }));
};

const getLocalDateString = (dateInput: any) => {
    if (!dateInput) return '';
    try {
        if (typeof dateInput === 'string') {
            if (dateInput.includes('T')) {
                return dateInput.split('T')[0];
            }
            if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
                return dateInput;
            }
        }
        const d = new Date(dateInput);
        if (isNaN(d.getTime())) return '';
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        return formatter.format(d);
    } catch (e) {
        return '';
    }
};

/**
 * Returns the actual calendar date string (YYYY-MM-DD) for the given day-of-week
 * within the current week (Sun=0 ... Sat=6).
 * e.g. if today is Thursday (4) and you ask for Wednesday (3), you get last/next Wed
 * We always return the date within the CURRENT week (Mon-Sun).
 */
const getDateForSelectedDay = (dayOfWeek: number): string => {
    const today = new Date();
    const todayDay = today.getDay(); // 0=Sun, 6=Sat
    const diff = dayOfWeek - todayDay;
    const target = new Date(today);
    target.setDate(today.getDate() + diff);
    return getLocalDateString(target);
};

const isTechOnLeaveOnDate = (tech: any, dateStr: string): boolean => {
    if (!tech.leaves || tech.leaves.length === 0) return false;
    return tech.leaves.some((l: any) => {
        const leaveDateStr = getLocalDateString(l.leaveDate);
        return leaveDateStr === dateStr;
    });
};

const isTechOnLeaveToday = (tech: any) => {
    if (!tech.leaves || tech.leaves.length === 0) return false;
    const todayStr = getLocalDateString(new Date());
    return tech.leaves.some((l: any) => {
        const leaveDateStr = getLocalDateString(l.leaveDate);
        return leaveDateStr === todayStr;
    });
};

const getGeoStatus = (tech: any) => {
    if (tech.lastLocationAt) {
        const lastLoc = new Date(tech.lastLocationAt);
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
        if (lastLoc > thirtyMinutesAgo) {
            return 'GPS_LIVE';
        }
    }
    if (tech.latitude !== null && tech.latitude !== undefined && tech.longitude !== null && tech.longitude !== undefined) {
        return 'HOME_SET';
    }
    return 'NO_LOCATION';
};

const renderGeoBadge = (tech: any) => {
    const status = getGeoStatus(tech);
    if (status === 'GPS_LIVE') {
        return (
            <span className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shadow-sm animate-pulse" title="GPS ping active (last 30 min)">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                GPS Live
            </span>
        );
    }
    if (status === 'HOME_SET') {
        return (
            <span className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 bg-blue-500/10 text-blue-500 border border-blue-500/20 shadow-sm" title="Home base configured (no live GPS)">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                Home Set
            </span>
        );
    }
    return (
        <span className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 bg-red-500/10 text-red-500 border border-red-500/20 shadow-sm" title="No coordinates set">
            <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
            No Location
        </span>
    );
};

export default function TechniciansPage() {
    const queryClient = useQueryClient()
    const { showConfirm } = useAlert()
    const [showForm, setShowForm] = useState(false)
    const [selectedTechnician, setSelectedTechnician] = useState<any>(null)
    const [viewMode, setViewMode] = useState<'grid' | 'board' | 'schedule' | 'table'>('grid')
    const [selectedDay, setSelectedDay] = useState<number>(new Date().getDay())
    const [availabilityModalTech, setAvailabilityModalTech] = useState<any>(null)
    const [pickedDate, setPickedDate] = useState<string>(new Date().toISOString().split('T')[0])
    const [search, setSearch] = useState('')
    const [geoFilter, setGeoFilter] = useState<'ALL' | 'GPS_LIVE' | 'HOME_SET' | 'NO_LOCATION'>('ALL')

    // Dedicated fresh leaves query for the availability modal - fetches whenever modal opens
    const { data: modalTechLeaves, isLoading: isLoadingLeaves } = useQuery({
        queryKey: ['tech-leaves', availabilityModalTech?.id],
        queryFn: async () => {
            if (!availabilityModalTech?.id) return [];
            const response = await api.get(`/admin/technicians/${availabilityModalTech.id}/leaves`);
            return response.data.data || [];
        },
        enabled: !!availabilityModalTech?.id,
        staleTime: 0, // Always re-fetch fresh data when modal opens
    });

    useEffect(() => {
        let socket: WebSocket | null = null;
        let reconnectTimeout: any = null;
        let debounceTimeout: any = null;
        let isDisposed = false;

        const connect = () => {
            if (isDisposed) return;

            const wsUrl = ((import.meta as any).env?.VITE_WS_URL) || (() => {
                const apiUrl = ((import.meta as any).env?.VITE_API_URL) || 'http://localhost:3000/api/v1';
                try {
                    const url = new URL(apiUrl);
                    const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
                    return `${protocol}//${url.host}`;
                } catch (e) {
                    return 'ws://localhost:3000';
                }
            })();

            console.log('🔌 Connecting to WebSocket from Admin:', wsUrl);
            socket = new WebSocket(wsUrl);

            socket.onmessage = (event) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.event === 'TECHNICIAN_LEAVE_UPDATED') {
                        console.log('📅 Technician leave updated via WebSocket in Admin!', payload.data);
                        
                        if (debounceTimeout) {
                            clearTimeout(debounceTimeout);
                        }
                        
                        // Debounce/delay query invalidation slightly (300ms) as per requirements
                        debounceTimeout = setTimeout(() => {
                            queryClient.invalidateQueries({ queryKey: ['technicians'] });
                            queryClient.invalidateQueries({ queryKey: ['technicians-schedule'] });
                            // Also invalidate the modal's fresh leave data so it auto-refreshes
                            queryClient.invalidateQueries({ queryKey: ['tech-leaves'] });
                        }, 300);
                    }
                } catch (err) {
                    console.error('Failed to parse WebSocket message in Admin:', err);
                }
            };

            socket.onclose = () => {
                console.log('🔌 WebSocket connection closed in Admin.');
                if (!isDisposed) {
                    reconnectTimeout = setTimeout(connect, 5000);
                }
            };

            socket.onerror = (err) => {
                console.error('🔌 WebSocket error in Admin:', err);
            };
        };

        connect();

        return () => {
            isDisposed = true;
            if (socket) {
                socket.close();
            }
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
            if (debounceTimeout) {
                clearTimeout(debounceTimeout);
            }
        };
    }, [queryClient]);

    const { data: technicians, isLoading } = useQuery({
        queryKey: ['technicians'],
        queryFn: async () => {
            const response = await api.get('/admin/technicians')
            return response.data.data
        },
        staleTime: 30 * 1000,      // Consider fresh for 30s
        refetchInterval: 60 * 1000, // Auto-refetch every 60s to catch leaves/updates
    })

    const { data: scheduleData, isLoading: isScheduleLoading } = useQuery({
        queryKey: ['technicians-schedule', selectedDay],
        queryFn: async () => {
            const response = await api.get(`/admin/technicians/schedule?day=${selectedDay}`)
            return response.data.data
        },
        enabled: viewMode === 'schedule',
    })

    const { data: services } = useQuery({
        queryKey: ['services'],
        queryFn: async () => {
            const response = await api.get('/admin/services')
            return response.data.data
        },
    })

    const { data: bookings } = useQuery({
        queryKey: ['bookings'],
        queryFn: async () => {
            const response = await api.get('/admin/bookings')
            return response.data.data
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/admin/technicians/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['technicians'] })
        },
    })

    const handleEdit = (technician: any) => {
        setSelectedTechnician(technician)
        setShowForm(true)
    }

    const handleDelete = (id: string) => {
        showConfirm({
            title: 'Delete Technician',
            message: 'Are you sure you want to delete this technician?',
            type: 'error',
            confirmLabel: 'Delete',
            onConfirm: () => deleteMutation.mutate(id)
        })
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground animate-pulse font-medium">Loading workforce...</p>
            </div>
        );
    }

    const TechnicianCard = ({ tech }: { tech: any }) => (
        <div key={tech.id} className="glass-card p-6 flex flex-col group animate-slide-up">
            <div className="flex items-start justify-between mb-5">
                <div className="flex items-center gap-4">
                    {tech.profilePhotoUrl ? (
                        <div className="h-14 w-14 rounded-2xl border border-primary/10 shadow-inner overflow-hidden group-hover:scale-110 transition-transform flex items-center justify-center bg-muted">
                            <img 
                                src={tech.profilePhotoUrl} 
                                alt={tech.firstName}
                                className="h-full w-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden') }}
                            />
                            <div className="hidden text-primary">
                                <User className="w-7 h-7" />
                            </div>
                        </div>
                    ) : (
                        <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary border border-primary/10 shadow-inner group-hover:scale-110 transition-transform">
                            <User className="w-7 h-7" />
                        </div>
                    )}
                    <div>
                        <h3 className="text-lg font-bold tracking-tight">
                            {tech.firstName} {tech.lastName}
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                            <Phone className="w-3 h-3" />
                            {tech.phone}
                        </div>
                    </div>
                           <div className="flex flex-col items-end gap-2">
                    {isTechOnLeaveToday(tech) ? (
                        <span className="px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 bg-amber-500/10 text-amber-600 border border-amber-500/20 shadow-sm">
                            <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></div>
                            On Leave Today
                        </span>
                    ) : (
                        <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 ${
                            tech.isAvailable 
                                ? 'bg-emerald-500/10 text-emerald-500' 
                                : 'bg-red-500/10 text-red-500'
                        }`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${tech.isAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
                            {tech.isAvailable ? 'Available' : 'Busy'}
                        </span>
                    )}
                    {renderGeoBadge(tech)}
                </div>         </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="p-3 rounded-xl bg-muted/50 border border-border/50">
                    <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest mb-1">Rating</p>
                    <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                        <span className="font-bold text-sm">{tech.averageRating || 'New'}</span>
                    </div>
                </div>
                <div className="p-3 rounded-xl bg-muted/50 border border-border/50">
                    <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest mb-1">Status</p>
                    <span className={`text-sm font-bold ${tech.status === 'ACTIVE' ? 'text-primary' : 'text-muted-foreground'}`}>
                        {tech.status}
                    </span>
                </div>
            </div>

            {/* Availability Schedule */}
            <div className="mb-6">
                <div className="flex items-center justify-between mb-2.5">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Weekly Roster</p>
                    <button 
                        onClick={() => {
                            setAvailabilityModalTech(tech);
                            setPickedDate(new Date().toISOString().split('T')[0]);
                        }}
                        className="text-[10px] font-black text-primary uppercase hover:underline"
                    >
                        Check Date
                    </button>
                </div>
                {(() => {
                    const availabilityList = getTechAvailability(tech);
                    return (
                        <div className="flex items-center gap-1">
                            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((dayLetter, idx) => {
                                const daySlot = availabilityList.find((a: any) => a.dayOfWeek === idx && a.isActive);
                                const dayDateStr = getDateForSelectedDay(idx);
                                const isOnLeaveThisDay = isTechOnLeaveOnDate(tech, dayDateStr);
                                const tooltipText = isOnLeaveThisDay
                                    ? `${dayLetter} (On Leave)`
                                    : daySlot
                                    ? `${dayLetter} (${daySlot.startTime} - ${daySlot.endTime})`
                                    : `${dayLetter} (Off)`;
                                return (
                                    <div 
                                        key={idx} 
                                        title={tooltipText}
                                        className={`h-7 w-7 rounded-lg flex items-center justify-center text-[10px] font-black transition-all ${
                                            isOnLeaveThisDay
                                                ? 'bg-amber-500/20 text-amber-600 border border-amber-500/30 shadow-sm'
                                                : daySlot 
                                                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shadow-sm' 
                                                : 'bg-muted text-muted-foreground/40 border border-transparent opacity-40'
                                        }`}
                                    >
                                        {dayLetter}
                                    </div>
                                );
                            })}
                        </div>
                    );
                })()}
            </div>

            <div className="mb-6 flex-1">
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-3">Service Roles</p>
                <div className="flex flex-wrap gap-2">
                    {tech.services?.length > 0 ? (
                        tech.services.map((ts: any) => (
                            <span key={ts.service.id} className="px-2.5 py-1 bg-card border border-border text-[10px] font-bold rounded-lg shadow-sm">
                                {ts.service.name}
                            </span>
                        ))
                    ) : (
                        <span className="text-xs text-muted-foreground italic opacity-50">No roles assigned</span>
                    )}
                </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-border/50">
                <button
                    onClick={() => handleEdit(tech)}
                    className="flex-1 flex items-center justify-center gap-2 bg-muted hover:bg-primary hover:text-white px-3 py-2.5 rounded-xl text-xs font-bold transition-all"
                >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                </button>
                <button
                    onClick={() => handleDelete(tech.id)}
                    className="px-3 py-2.5 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    )

    const filteredTechnicians = (technicians || []).filter((tech: any) => {
        const matchesSearch = 
            !search ||
            `${tech.firstName || ''} ${tech.lastName || ''}`.toLowerCase().includes(search.toLowerCase()) ||
            (tech.phone || '').includes(search) ||
            (tech.email || '').toLowerCase().includes(search.toLowerCase()) ||
            tech.services?.some((ts: any) => ts.service?.name?.toLowerCase().includes(search.toLowerCase()));

        const status = getGeoStatus(tech);
        const matchesGeo = geoFilter === 'ALL' || status === geoFilter;

        return matchesSearch && matchesGeo;
    });

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Technicians</h1>
                    <p className="text-muted-foreground mt-1">Manage your service workforce and their specialized roles.</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="bg-card border border-border p-1 rounded-xl flex items-center shadow-sm">
                        <button 
                            onClick={() => setViewMode('grid')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                viewMode === 'grid' 
                                    ? 'bg-primary text-primary-foreground shadow-md' 
                                    : 'text-muted-foreground hover:bg-muted'
                            }`}
                        >
                            <LayoutGrid className="w-4 h-4" />
                            Grid
                        </button>
                        <button 
                            onClick={() => setViewMode('board')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                viewMode === 'board' 
                                    ? 'bg-primary text-primary-foreground shadow-md' 
                                    : 'text-muted-foreground hover:bg-muted'
                            }`}
                        >
                            <Trello className="w-4 h-4" />
                            Board
                        </button>
                        <button 
                            onClick={() => setViewMode('schedule')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                viewMode === 'schedule' 
                                    ? 'bg-primary text-primary-foreground shadow-md' 
                                    : 'text-muted-foreground hover:bg-muted'
                            }`}
                        >
                            <CalendarDays className="w-4 h-4" />
                            Schedule
                        </button>
                        <button 
                            onClick={() => setViewMode('table')}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                                viewMode === 'table' 
                                    ? 'bg-primary text-primary-foreground shadow-md' 
                                    : 'text-muted-foreground hover:bg-muted'
                            }`}
                        >
                            <Table2 className="w-4 h-4" />
                            Table
                        </button>
                    </div>
                    <button
                        onClick={() => {
                            setSelectedTechnician(null)
                            setShowForm(true)
                        }}
                        className="btn-primary shadow-lg shadow-primary/20"
                    >
                        <Plus className="w-4 h-4" />
                        Add New
                    </button>
                </div>
            </div>

            {/* Search filter bar */}
            <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                            type="text"
                            placeholder="Search technicians by name, phone, email or role..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none transition-all"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mr-2">Geo Status:</span>
                    {[
                        { value: 'ALL', label: 'All' },
                        { value: 'GPS_LIVE', label: '🟢 GPS Live' },
                        { value: 'HOME_SET', label: '🔵 Home Set' },
                        { value: 'NO_LOCATION', label: '🔴 No Location' }
                    ].map((chip) => (
                        <button
                            key={chip.value}
                            onClick={() => setGeoFilter(chip.value as any)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                geoFilter === chip.value
                                    ? 'bg-primary text-primary-foreground shadow-md'
                                    : 'bg-card text-muted-foreground border border-border hover:bg-muted'
                            }`}
                        >
                            {chip.label}
                        </button>
                    ))}
                </div>
            </div>

            {viewMode === 'table' ? (
                <div className="rounded-3xl border border-border/50 overflow-hidden bg-card shadow-sm overflow-x-auto">
                    <table className="min-w-full divide-y divide-border/60">
                        <thead className="bg-muted/50 text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                            <tr>
                                <th className="py-3 px-5 text-left">#</th>
                                <th className="py-3 px-5 text-left">Technician</th>
                                <th className="py-3 px-5 text-left">Phone</th>
                                <th className="py-3 px-5 text-center">Status</th>
                                <th className="py-3 px-5 text-center">Available</th>
                                <th className="py-3 px-5 text-center">Location</th>
                                <th className="py-3 px-5 text-center">Rating</th>
                                <th className="py-3 px-5 text-center">Roster</th>
                                <th className="py-3 px-5 text-left">Service Roles</th>
                                <th className="py-3 px-5 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40 text-sm">
                            {filteredTechnicians?.map((tech: any, idx: number) => {
                                const availabilityList = getTechAvailability(tech);
                                return (
                                    <tr key={tech.id} className="hover:bg-primary/5 transition-colors group">
                                        <td className="py-3.5 px-5 text-muted-foreground font-bold text-xs">{idx + 1}</td>
                                        <td className="py-3.5 px-5">
                                            <div className="flex items-center gap-3">
                                                {tech.profilePhotoUrl ? (
                                                    <div className="h-9 w-9 rounded-xl border border-primary/10 overflow-hidden shrink-0 bg-muted">
                                                        <img src={tech.profilePhotoUrl} alt={tech.firstName} className="h-full w-full object-cover" />
                                                    </div>
                                                ) : (
                                                    <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary border border-primary/10 shrink-0">
                                                        <User className="w-4 h-4" />
                                                    </div>
                                                )}
                                                <div>
                                                    <p className="font-bold text-foreground text-sm leading-tight">{tech.firstName} {tech.lastName}</p>
                                                    <p className="text-[10px] text-muted-foreground mt-0.5">{tech.email || '—'}</p>
                                                    {isTechOnLeaveToday(tech) && (
                                                        <span className="inline-flex mt-1 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded bg-amber-500/10 text-amber-600 border border-amber-500/25">
                                                            📅 On Leave Today
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5 font-medium text-muted-foreground text-xs">{tech.phone}</td>
                                        <td className="py-3.5 px-5 text-center">
                                            <span className={`inline-flex px-2.5 py-1 rounded-full text-[9px] font-black uppercase ${
                                                tech.status === 'ACTIVE'
                                                    ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                                    : 'bg-muted text-muted-foreground border border-border'
                                            }`}>{tech.status}</span>
                                        </td>
                                        <td className="py-3.5 px-5 text-center">
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9px] font-black ${
                                                tech.isAvailable
                                                    ? 'bg-emerald-500/10 text-emerald-500'
                                                    : 'bg-red-500/10 text-red-500'
                                            }`}>
                                                <div className={`w-1.5 h-1.5 rounded-full ${tech.isAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
                                                {tech.isAvailable ? 'Yes' : 'Busy'}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-5 text-center">
                                            <div className="flex justify-center">
                                                {renderGeoBadge(tech)}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                                <span className="font-bold text-xs">{tech.averageRating || 'New'}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5">
                                            <div className="flex items-center gap-0.5">
                                                {['S','M','T','W','T','F','S'].map((d, i) => {
                                                    const active = availabilityList.find((a: any) => a.dayOfWeek === i && a.isActive);
                                                    const dayDateStr = getDateForSelectedDay(i);
                                                    const isOnLeave = isTechOnLeaveOnDate(tech, dayDateStr);
                                                    return (
                                                        <div key={i} title={isOnLeave ? `${d} (On Leave)` : active ? `${d} (Working)` : `${d} (Off)`} className={`w-5 h-5 rounded flex items-center justify-center text-[8px] font-black ${
                                                            isOnLeave
                                                                ? 'bg-amber-500/20 text-amber-600 border border-amber-500/30'
                                                                : active
                                                                ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                                                : 'bg-muted text-muted-foreground/40 opacity-40'
                                                        }`}>{d}</div>
                                                    );
                                                })}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5">
                                            <div className="flex flex-wrap gap-1">
                                                {tech.services?.length > 0 ? tech.services.map((ts: any) => (
                                                    <span key={ts.service.id} className="px-2 py-0.5 bg-card border border-border text-[9px] font-bold rounded-md">{ts.service.name}</span>
                                                )) : <span className="text-xs text-muted-foreground/50 italic">None</span>}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-5">
                                            <div className="flex items-center justify-center gap-2">
                                                <button
                                                    onClick={() => handleEdit(tech)}
                                                    className="p-1.5 rounded-lg bg-muted hover:bg-primary hover:text-white transition-all"
                                                    title="Edit"
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(tech.id)}
                                                    className="p-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredTechnicians?.map((tech: any) => (
                        <TechnicianCard key={tech.id} tech={tech} />
                    ))}
                </div>
            ) : viewMode === 'board' ? (
                <div className="flex gap-6 overflow-x-auto pb-8 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar">
                    {services?.map((service: any) => {
                        const techniciansInRole = filteredTechnicians?.filter((tech: any) => 
                            tech.services?.some((ts: any) => ts.service.id === service.id)
                        ) || [];

                        return (
                            <div key={service.id} className="flex-none w-80 flex flex-col gap-4">
                                <div className="flex items-center justify-between px-3 py-1">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2 h-6 bg-primary rounded-full"></div>
                                        <h3 className="font-black text-sm tracking-tight truncate w-48">{service.name}</h3>
                                    </div>
                                    <span className="px-2.5 py-0.5 bg-muted text-foreground text-[10px] font-black rounded-full border border-border shadow-sm">
                                        {techniciansInRole.length}
                                    </span>
                                </div>
                                <div className="flex-1 space-y-4 min-h-[500px] p-2 bg-muted/20 border-2 border-dashed border-border rounded-3xl transition-colors hover:bg-muted/30">
                                    {techniciansInRole.map((tech: any) => (
                                        <TechnicianCard key={`${service.id}-${tech.id}`} tech={tech} />
                                    ))}
                                    {techniciansInRole.length === 0 && (
                                        <div className="flex flex-col items-center justify-center h-48 opacity-40">
                                            <User className="w-8 h-8 mb-2" />
                                            <p className="text-[10px] font-bold uppercase tracking-widest">No Active Personnel</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                    
                    {/* Column for unassigned technicians */}
                    <div className="flex-none w-80 flex flex-col gap-4">
                        <div className="flex items-center justify-between px-3 py-1 text-muted-foreground">
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-6 bg-muted rounded-full"></div>
                                <h3 className="font-black text-sm tracking-tight">Idle/Unassigned</h3>
                            </div>
                            <span className="px-2.5 py-0.5 bg-muted text-muted-foreground text-[10px] font-black rounded-full border border-border">
                                {filteredTechnicians?.filter((tech: any) => !tech.services || tech.services.length === 0).length || 0}
                            </span>
                        </div>
                        <div className="flex-1 space-y-4 p-2 bg-muted/20 border-2 border-dashed border-border rounded-3xl">
                            {filteredTechnicians?.filter((tech: any) => !tech.services || tech.services.length === 0).map((tech: any) => (
                                <TechnicianCard key={`unassigned-${tech.id}`} tech={tech} />
                            ))}
                        </div>
                    </div>
                </div>
            ) : (() => {
                // Get the actual calendar date for the selected day-of-week
                const selectedDayDateStr = getDateForSelectedDay(selectedDay);

                // Split technicians: those with availability for selected day AND not on leave = working
                // Those with no availability OR on leave for the actual date = off-duty
                const workingTechs = scheduleData?.filter((tech: any) => 
                    tech.availability && tech.availability.length > 0 &&
                    !isTechOnLeaveOnDate(tech, selectedDayDateStr)
                ) || [];
                const offTechs = scheduleData?.filter((tech: any) => 
                    !tech.availability || tech.availability.length === 0 ||
                    isTechOnLeaveOnDate(tech, selectedDayDateStr)
                ) || [];
                const isScheduleLoadingData = isScheduleLoading;

                const filteredWorking = workingTechs.filter((tech: any) => {
                    return (
                        !search ||
                        `${tech.firstName || ''} ${tech.lastName || ''}`.toLowerCase().includes(search.toLowerCase()) ||
                        (tech.phone || '').includes(search) ||
                        (tech.email || '').toLowerCase().includes(search.toLowerCase()) ||
                        tech.services?.some((ts: any) => ts.service?.name?.toLowerCase().includes(search.toLowerCase()))
                    )
                });

                const filteredOff = offTechs.filter((tech: any) => {
                    return (
                        !search ||
                        `${tech.firstName || ''} ${tech.lastName || ''}`.toLowerCase().includes(search.toLowerCase()) ||
                        (tech.phone || '').includes(search) ||
                        (tech.email || '').toLowerCase().includes(search.toLowerCase()) ||
                        tech.services?.some((ts: any) => ts.service?.name?.toLowerCase().includes(search.toLowerCase()))
                    )
                });

                return (
                    <div className="space-y-6">
                        {/* Day Picker Strip and Summary Row */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-muted/30 p-4 rounded-2xl border border-border/50 shadow-inner">
                            <div className="flex flex-col gap-2">
                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Select Day</span>
                                <div className="flex gap-2 pb-1 overflow-x-auto no-scrollbar">
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName, idx) => {
                                        const isToday = idx === new Date().getDay();
                                        const isSelected = idx === selectedDay;
                                        return (
                                            <button
                                                key={dayName}
                                                onClick={() => setSelectedDay(idx)}
                                                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all relative ${
                                                    isSelected
                                                        ? 'bg-primary text-primary-foreground shadow-md'
                                                        : 'bg-card text-muted-foreground border border-border/50 hover:bg-muted'
                                                }`}
                                            >
                                                {dayName}
                                                {isToday && (
                                                    <span className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-primary-foreground' : 'bg-primary animate-pulse'}`}></span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="flex flex-col gap-2 sm:items-end">
                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest sm:text-right">Roster Summary</span>
                                <div className="flex gap-3">
                                    <span className="px-3.5 py-2 bg-emerald-500/10 text-emerald-500 text-xs font-black rounded-xl border border-emerald-500/20 flex items-center gap-2 shadow-sm">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                        {filteredWorking.length} Active
                                    </span>
                                    <span className="px-3.5 py-2 bg-muted text-muted-foreground text-xs font-black rounded-xl border border-border flex items-center gap-2 shadow-sm">
                                        <span className="w-2 h-2 rounded-full bg-muted-foreground/40"></span>
                                        {filteredOff.length} Off Duty
                                    </span>
                                </div>
                            </div>
                        </div>

                        {isScheduleLoadingData ? (
                            <div className="flex flex-col items-center justify-center py-20 space-y-4">
                                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                                <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest animate-pulse">Updating Schedule...</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-fade-in">
                                {/* Working Section */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 px-1">
                                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                                        <h2 className="text-lg font-black tracking-tight">On-Duty ({filteredWorking.length})</h2>
                                    </div>
                                    <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 no-scrollbar">
                                        {filteredWorking.map((tech: any) => {
                                            const slot = tech.availability[0];
                                            const activeBookingsCount = tech.bookings?.length || 0;
                                            return (
                                                <div key={tech.id} className="glass-card p-5 border border-emerald-500/10 hover:border-emerald-500/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 group">
                                                    <div className="flex items-center gap-4">
                                                        {tech.profilePhotoUrl ? (
                                                            <div className="h-12 w-12 rounded-xl overflow-hidden shadow-inner flex items-center justify-center bg-muted">
                                                                <img 
                                                                    src={tech.profilePhotoUrl} 
                                                                    alt={tech.firstName}
                                                                    className="h-full w-full object-cover"
                                                                    onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden') }}
                                                                />
                                                                <div className="hidden text-primary">
                                                                    <User className="w-6 h-6" />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary border border-primary/10 shadow-inner">
                                                                <User className="w-6 h-6" />
                                                            </div>
                                                        )}
                                                        <div>
                                                            <h3 className="font-bold text-base tracking-tight leading-tight group-hover:text-primary transition-colors">
                                                                {tech.firstName} {tech.lastName}
                                                            </h3>
                                                            <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1 font-medium">
                                                                <Phone className="w-3.5 h-3.5 opacity-70" /> {tech.phone}
                                                            </p>
                                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                                {tech.services?.map((ts: any) => (
                                                                    <span key={ts.service.id} className="px-2 py-0.5 bg-muted text-[9px] font-bold rounded-md">
                                                                        {ts.service.name}
                                                                    </span>
                                                                ))}
                                                                {isTechOnLeaveToday(tech) && (
                                                                    <span className="px-2 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20 text-[9px] font-bold rounded-md flex items-center gap-1">
                                                                        <span>📅</span> On Leave Today
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex sm:flex-col items-start sm:items-end justify-between sm:justify-center gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-border/50">
                                                        <div className="flex flex-col sm:items-end">
                                                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Hours</span>
                                                            <span className="text-xs font-bold bg-muted px-2 py-1 rounded-lg border border-border/50 mt-1">
                                                                {slot ? `${slot.startTime} – ${slot.endTime}` : 'No hours'}
                                                            </span>
                                                        </div>
                                                        {activeBookingsCount > 0 ? (
                                                            <span className="px-2.5 py-1 bg-amber-500/10 text-amber-500 text-[10px] font-black rounded-lg border border-amber-500/20 flex items-center gap-1.5 animate-pulse shadow-sm">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                                                {activeBookingsCount} Active Booking{activeBookingsCount > 1 ? 's' : ''}
                                                            </span>
                                                        ) : (
                                                            <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-500 text-[10px] font-black rounded-lg border border-emerald-500/20 flex items-center gap-1.5">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                                Ready
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {filteredWorking.length === 0 && (
                                            <div className="text-center py-12 bg-muted/10 border-2 border-dashed border-border rounded-3xl opacity-60">
                                                <CalendarDays className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                                                <p className="text-xs font-bold uppercase tracking-widest">No technicians working</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Off Duty Section */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 px-1">
                                        <div className="w-2.5 h-2.5 rounded-full bg-muted-foreground/40"></div>
                                        <h2 className="text-lg font-black tracking-tight text-muted-foreground">Off-Duty ({filteredOff.length})</h2>
                                    </div>
                                    <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 no-scrollbar">
                                        {filteredOff.map((tech: any) => {
                                            const isOnLeaveThisDay = isTechOnLeaveOnDate(tech, selectedDayDateStr);
                                            return (
                                            <div key={tech.id} className={`glass-card p-5 border flex items-center justify-between gap-4 group transition-opacity hover:opacity-90 ${
                                                isOnLeaveThisDay 
                                                    ? 'border-amber-500/20 bg-amber-500/5 opacity-80' 
                                                    : 'border-border/30 opacity-60 hover:opacity-80'
                                            }`}>
                                                <div className="flex items-center gap-4">
                                                    <div className={`h-12 w-12 rounded-xl flex items-center justify-center border shadow-inner ${
                                                        isOnLeaveThisDay
                                                            ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                                            : 'bg-muted text-muted-foreground border-border/50'
                                                    }`}>
                                                        <User className="w-6 h-6" />
                                                    </div>
                                                    <div>
                                                        <h3 className="font-bold text-base tracking-tight leading-tight">
                                                            {tech.firstName} {tech.lastName}
                                                        </h3>
                                                        <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1 font-medium">
                                                            <Phone className="w-3.5 h-3.5 opacity-70" /> {tech.phone}
                                                        </p>
                                                        {isOnLeaveThisDay && (
                                                            <div className="mt-2">
                                                                <span className="px-2 py-0.5 bg-amber-500/10 text-amber-600 border border-amber-500/20 text-[9px] font-bold rounded-md inline-flex items-center gap-1">
                                                                    <span>📅</span> On Leave
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                <span className={`px-2.5 py-1 text-[10px] font-black rounded-lg border ${
                                                    isOnLeaveThisDay
                                                        ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                                        : 'bg-muted text-muted-foreground border-border'
                                                }`}>
                                                    {isOnLeaveThisDay ? '📅 On Leave' : 'Off'}
                                                </span>
                                            </div>
                                            );
                                        })}
                                        {filteredOff.length === 0 && (
                                            <div className="text-center py-12 bg-muted/10 border-2 border-dashed border-border rounded-3xl opacity-60">
                                                <CalendarDays className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                                                <p className="text-xs font-bold uppercase tracking-widest">No technicians off duty</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                );
            })()}

            {(!technicians || technicians.length === 0) && (
                <div className="text-center py-24 glass-card border-dashed">
                    <User className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" />
                    <h3 className="text-xl font-bold">No Technicians Onboarded</h3>
                    <p className="text-muted-foreground mt-2">Scale your business by adding your first professional today.</p>
                </div>
            )}

            {showForm && (
                <TechnicianForm
                    isOpen={showForm}
                    onClose={() => {
                        setShowForm(false)
                        setSelectedTechnician(null)
                    }}
                    technician={selectedTechnician}
                    services={services || []}
                />
            )}

            {availabilityModalTech && (
                <Modal 
                    isOpen={!!availabilityModalTech} 
                    onClose={() => setAvailabilityModalTech(null)} 
                    title={`${availabilityModalTech.firstName}'s Availability`}
                >
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-black text-muted-foreground uppercase tracking-widest mb-2">Pick a Date</label>
                            <input 
                                type="date" 
                                value={pickedDate} 
                                min={new Date().toISOString().split('T')[0]}
                                onChange={(e) => {
                                    const selected = e.target.value;
                                    const todayStr = new Date().toISOString().split('T')[0];
                                    if (selected >= todayStr) {
                                        setPickedDate(selected);
                                    }
                                }} 
                                className="w-full px-3 py-2 border border-border bg-background rounded-xl text-sm focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                            />
                        </div>

                        {(() => {
                            const date = new Date(pickedDate);
                            const dayOfWeek = date.getDay();
                            const tech = technicians?.find((t: any) => t.id === availabilityModalTech.id) || availabilityModalTech;
                            const availabilityList = getTechAvailability(tech);
                            const daySlot = availabilityList.find((a: any) => a.dayOfWeek === dayOfWeek && a.isActive);
                            
                            const techBookingsOnDate = bookings?.filter((b: any) => {
                                if (b.technicianId !== tech.id) return false;
                                if (b.status === 'CANCELLED') return false;
                                const bookingDateStr = getLocalDateString(b.scheduledDate);
                                return bookingDateStr === pickedDate;
                            }) || [];

                            // Use fresh leaves from dedicated query; fall back to technicians cache
                            const freshLeaves = modalTechLeaves ?? tech.leaves ?? [];

                            const techLeavesOnDate = freshLeaves.filter((l: any) => {
                                const leaveDateStr = getLocalDateString(l.leaveDate);
                                return leaveDateStr === pickedDate;
                            });

                            const isFullDayLeave = techLeavesOnDate.some((l: any) => l.isFullDay);
                            const partialLeaves = techLeavesOnDate.filter((l: any) => !l.isFullDay);

                            const hoursArray = [];
                            if (daySlot) {
                                const startHour = parseInt(daySlot.startTime.split(':')[0], 10);
                                const endHour = parseInt(daySlot.endTime.split(':')[0], 10);
                                for (let h = startHour; h <= endHour; h++) {
                                    hoursArray.push(h);
                                }
                            }
                            
                            return (
                                <div className="space-y-4">
                                    {isFullDayLeave && (
                                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 flex items-start gap-3 animate-fade-in">
                                            <span className="text-lg">📅</span>
                                            <div>
                                                <p className="text-xs font-black uppercase tracking-wider text-amber-800">On Full-Day Leave</p>
                                                <p className="text-xs mt-0.5 opacity-90 leading-relaxed">This technician is on leave today. No bookings can be scheduled.</p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="p-4 rounded-xl border border-border/50 bg-muted/30 space-y-2">
                                        <p className="text-xs text-muted-foreground font-medium">
                                            Roster Status for <span className="font-bold text-foreground">{date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>:
                                        </p>
                                        <div className="flex items-center gap-2">
                                            {isFullDayLeave ? (
                                                <>
                                                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                                    <span className="text-sm font-bold text-amber-600">On Leave (Full Day)</span>
                                                </>
                                            ) : daySlot ? (
                                                <>
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                                    <span className="text-sm font-bold text-emerald-500">Working ({daySlot.startTime} – {daySlot.endTime})</span>
                                                </>
                                            ) : (
                                                <>
                                                    <span className="w-2 h-2 rounded-full bg-muted-foreground/40"></span>
                                                    <span className="text-sm font-bold text-muted-foreground">Off Duty</span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {daySlot && hoursArray.length > 0 && (
                                        <div className="space-y-2">
                                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest block">Daily Schedule Details</span>
                                            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 p-3 bg-card rounded-xl border border-border/50">
                                                {hoursArray.map((h) => {
                                                    const bookingBlockingSlot = techBookingsOnDate.find((b: any) => {
                                                        if (['COMPLETED', 'CANCELLED'].includes(b.status)) return false;
                                                        
                                                        const startHour = parseInt(b.scheduledTime.split(':')[0], 10);
                                                        const startMinute = parseInt(b.scheduledTime.split(':')[1] || '0', 10);
                                                        const durationMinutes = (b.service?.baseDuration || 60) + (b.service?.bufferTime || 0);
                                                        
                                                        const totalStartMinutes = startHour * 60 + startMinute;
                                                        const totalEndMinutes = totalStartMinutes + durationMinutes;
                                                        
                                                        const slotStartMinutes = h * 60;
                                                        const slotEndMinutes = (h + 1) * 60;
                                                        
                                                        return slotStartMinutes < totalEndMinutes && slotEndMinutes > totalStartMinutes;
                                                    });

                                                    const slotStartMinutes = h * 60;
                                                    const slotEndMinutes = (h + 1) * 60;

                                                    const partialLeaveOverlapping = partialLeaves.find((l: any) => {
                                                        if (!l.startTime || !l.endTime) return false;
                                                        
                                                        const parseTimeToMinutes = (timeStr: string) => {
                                                            const [hrs, mins] = timeStr.split(':').map(Number);
                                                            return hrs * 60 + mins;
                                                        };

                                                        const leaveStartMin = parseTimeToMinutes(l.startTime);
                                                        const leaveEndMin = parseTimeToMinutes(l.endTime);

                                                        return slotStartMinutes < leaveEndMin && slotEndMinutes > leaveStartMin;
                                                    });

                                                    const isLeave = isFullDayLeave || !!partialLeaveOverlapping;
                                                    const isAssigned = !isFullDayLeave && !partialLeaveOverlapping && !!bookingBlockingSlot;
                                                    const hourFormatted = h.toString().padStart(2, '0');

                                                    let slotStyles = 'border-2 border-emerald-500 text-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/20';
                                                    let slotTitle = `${hourFormatted}:00 - Available`;

                                                    if (isFullDayLeave) {
                                                        slotStyles = 'bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700 opacity-60';
                                                        slotTitle = `${hourFormatted}:00 - On Leave (Full Day)`;
                                                    } else if (partialLeaveOverlapping) {
                                                        slotStyles = 'bg-amber-500/10 text-amber-600 border-2 border-amber-500/30 font-bold';
                                                        slotTitle = `${hourFormatted}:00 - Leave (${partialLeaveOverlapping.startTime} - ${partialLeaveOverlapping.endTime})`;
                                                    } else if (isAssigned) {
                                                        slotStyles = 'bg-slate-200 text-slate-400 border border-slate-300 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700';
                                                        slotTitle = `${bookingBlockingSlot?.service?.name || 'Assigned'} (${bookingBlockingSlot?.scheduledTime}) + ${bookingBlockingSlot?.service?.bufferTime || 0}m buffer`;
                                                    }

                                                    return (
                                                        <div
                                                            key={h}
                                                            title={slotTitle}
                                                            className={`h-12 w-12 rounded-xl flex flex-col items-center justify-center text-xs font-bold transition-all shadow-sm ${slotStyles}`}
                                                        >
                                                            <span className="text-[10px] leading-none">{hourFormatted}:00</span>
                                                            {partialLeaveOverlapping && (
                                                                <span className="text-[8px] font-black text-amber-600 uppercase mt-0.5">Leave</span>
                                                            )}
                                                            {isFullDayLeave && (
                                                                <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase mt-0.5">Off</span>
                                                            )}
                                                            {isAssigned && (
                                                                <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase mt-0.5">Booked</span>
                                                            )}
                                                            {!isLeave && !isAssigned && (
                                                                <span className="text-[8px] font-black text-emerald-500 uppercase mt-0.5">Free</span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            <div className="flex gap-4 text-[10px] font-black text-muted-foreground mt-1 px-1 flex-wrap">
                                                <div className="flex items-center gap-1.5">
                                                    <div className="h-3 w-3 rounded border-2 border-emerald-500 bg-emerald-50/20"></div>
                                                    <span>Available</span>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="h-3 w-3 rounded bg-slate-200 border border-slate-300"></div>
                                                    <span>Assigned</span>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="h-3 w-3 rounded bg-amber-500/10 border-2 border-amber-500/30"></div>
                                                    <span>Leave Block</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        <div className="p-3 bg-slate-50 border border-slate-200/50 rounded-xl space-y-1.5 text-xs text-slate-600">
                            {isLoadingLeaves ? (
                                <p className="text-slate-400 italic animate-pulse">Loading leave data...</p>
                            ) : (
                                <>
                                    <p className="font-bold text-slate-800">Technician Leave Blocks ({(modalTechLeaves || []).length}):</p>
                                    {(modalTechLeaves || []).length > 0 ? (
                                        (modalTechLeaves || []).map((l: any) => {
                                            const leaveDateFormatted = new Date(l.leaveDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                                            const leaveDateStr = getLocalDateString(l.leaveDate);
                                            return (
                                                <div key={l.id} className="flex justify-between items-center border-b border-slate-100 pb-1 last:border-0 last:pb-0">
                                                    <span>📅 {leaveDateFormatted} (Local: {leaveDateStr}) {l.isFullDay ? '(Full Day)' : `(${l.startTime}–${l.endTime})`}</span>
                                                    <span className="font-semibold text-slate-500 italic">{l.reason || 'No reason'}</span>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <p className="text-slate-400 italic">No leaves registered for this technician.</p>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="space-y-2">
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest block">Full Weekly Roster Reference</span>
                            <div className="divide-y divide-border border border-border/50 rounded-xl overflow-hidden bg-card text-xs">
                                {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((dayName, idx) => {
                                    const list = getTechAvailability(availabilityModalTech);
                                    const daySlot = list.find((a: any) => a.dayOfWeek === idx && a.isActive);
                                    return (
                                        <div key={dayName} className="flex justify-between items-center px-3 py-2.5">
                                            <span className="font-bold">{dayName}</span>
                                            {daySlot ? (
                                                <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-500 font-bold rounded-md border border-emerald-500/20 text-[10px]">
                                                    {daySlot.startTime} – {daySlot.endTime}
                                                </span>
                                            ) : (
                                                <span className="px-2 py-0.5 bg-muted text-muted-foreground font-bold rounded-md text-[10px]">
                                                    Off
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setAvailabilityModalTech(null)}
                            className="w-full bg-muted hover:bg-muted/80 text-foreground py-3 rounded-xl text-xs font-bold transition-all border border-border mt-2"
                        >
                            Close
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    )
}

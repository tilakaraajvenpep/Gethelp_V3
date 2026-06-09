import { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { 
    MapPin, 
    RefreshCw, 
    Users, 
    Briefcase, 
    Filter,
    Layers,
    Navigation,
    Compass
} from 'lucide-react';

interface Technician {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    isAvailable: boolean;
    latitude: number | null;
    longitude: number | null;
    lastLatitude: number | null;
    lastLongitude: number | null;
    lastLocationAt: string | null;
    serviceRadius: number;
}

interface Booking {
    id: string;
    bookingNumber: string;
    status: string;
    serviceLatitude: number | null;
    serviceLongitude: number | null;
    serviceAddress: string;
    service: { name: string };
    customer: { firstName: string; lastName?: string };
}

export default function LiveMapPage() {
    const [leafletLoaded, setLeafletLoaded] = useState(false);
    const [mapInstance, setMapInstance] = useState<any>(null);
    const markerGroupRef = useRef<any>(null);
    const activeCircleRef = useRef<any>(null);

    // Filters
    const [techFilter, setTechFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
    const [bookingFilter, setBookingFilter] = useState<'ALL' | 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS'>('ALL');

    // 1. Fetch Technicians
    const { data: technicians = [], isLoading: isLoadingTech, refetch: refetchTech, isRefetching: isRefetchingTech } = useQuery({
        queryKey: ['live-map-technicians'],
        queryFn: async () => {
            const response = await api.get('/admin/technicians');
            return response.data.data as Technician[];
        },
        staleTime: 15 * 1000,
        refetchInterval: 30 * 1000, // Refresh every 30s
    });

    // 2. Fetch Bookings
    const { data: bookings = [], isLoading: isLoadingBookings, refetch: refetchBookings, isRefetching: isRefetchingBookings } = useQuery({
        queryKey: ['live-map-bookings'],
        queryFn: async () => {
            const response = await api.get('/admin/bookings');
            return response.data.data as Booking[];
        },
        staleTime: 15 * 1000,
        refetchInterval: 30 * 1000, // Refresh every 30s
    });

    // Helper to evaluate GPS status
    const getGeoStatus = (tech: Technician) => {
        if (tech.lastLocationAt) {
            const lastLoc = new Date(tech.lastLocationAt);
            const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
            if (lastLoc > thirtyMinutesAgo) {
                return 'GPS_LIVE';
            }
        }
        if (tech.latitude !== null && tech.longitude !== null) {
            return 'HOME_SET';
        }
        return 'NO_LOCATION';
    };

    // Filtered lists
    const filteredTechnicians = useMemo(() => {
        return technicians.filter(tech => {
            const hasLocation = tech.latitude !== null || tech.lastLatitude !== null;
            if (!hasLocation) return false;

            if (techFilter === 'ONLINE') return tech.isAvailable;
            if (techFilter === 'OFFLINE') return !tech.isAvailable;
            return true;
        });
    }, [technicians, techFilter]);

    const filteredBookings = useMemo(() => {
        return bookings.filter(b => {
            const hasLocation = b.serviceLatitude !== null && b.serviceLongitude !== null;
            const validStatus = ['PENDING', 'ASSIGNED', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status);
            if (!hasLocation || !validStatus) return false;

            if (bookingFilter === 'PENDING') return b.status === 'PENDING';
            if (bookingFilter === 'ASSIGNED') return b.status === 'ASSIGNED' || b.status === 'CONFIRMED';
            if (bookingFilter === 'IN_PROGRESS') return b.status === 'IN_PROGRESS';
            return true;
        });
    }, [bookings, bookingFilter]);

    // Live statistics
    const stats = useMemo(() => {
        const liveGpsCount = technicians.filter(t => getGeoStatus(t) === 'GPS_LIVE').length;
        const onlineCount = technicians.filter(t => t.isAvailable).length;
        const pendingBookings = bookings.filter(b => b.status === 'PENDING').length;
        const activeJobs = bookings.filter(b => b.status === 'IN_PROGRESS').length;

        return { liveGpsCount, onlineCount, pendingBookings, activeJobs };
    }, [technicians, bookings]);

    const handleManualRefresh = () => {
        refetchTech();
        refetchBookings();
    };

    // Dynamic Leaflet asset injection
    useEffect(() => {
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
    }, []);

    // Initialize map
    useEffect(() => {
        if (!leafletLoaded) return;
        const L = (window as any).L;
        if (!L) return;

        const mapContainer = document.getElementById('live-map-container');
        if (!mapContainer || (mapContainer as any)._leaflet_id) return;

        // Default set to Mumbai coords
        const map = L.map('live-map-container').setView([19.0760, 72.8777], 11);
        setMapInstance(map);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        markerGroupRef.current = L.layerGroup().addTo(map);

        return () => {
            map.remove();
        };
    }, [leafletLoaded]);

    // Draw markers
    useEffect(() => {
        if (!mapInstance || !leafletLoaded) return;
        const L = (window as any).L;
        if (!L) return;

        const markerGroup = markerGroupRef.current;
        if (!markerGroup) return;

        markerGroup.clearLayers();
        if (activeCircleRef.current) {
            mapInstance.removeLayer(activeCircleRef.current);
            activeCircleRef.current = null;
        }

        const bounds: any[] = [];

        // 1. Add Technician Markers
        filteredTechnicians.forEach((tech) => {
            const status = getGeoStatus(tech);
            const lat = status === 'GPS_LIVE' ? tech.lastLatitude : tech.latitude;
            const lng = status === 'GPS_LIVE' ? tech.lastLongitude : tech.longitude;

            if (!lat || !lng) return;
            bounds.push([lat, lng]);

            let icon;
            if (status === 'GPS_LIVE') {
                icon = L.divIcon({
                    html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-white border-2 border-white shadow-lg animate-pulse" style="margin-top: -16px; margin-left: -16px;"><span class="text-xs">📡</span></div>`,
                    className: '',
                    iconSize: [32, 32],
                    iconAnchor: [16, 16],
                    popupAnchor: [0, -16]
                });
            } else if (status === 'HOME_SET') {
                icon = L.divIcon({
                    html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-blue-500 text-white border-2 border-white shadow-lg" style="margin-top: -16px; margin-left: -16px;"><span class="text-xs">🏠</span></div>`,
                    className: '',
                    iconSize: [32, 32],
                    iconAnchor: [16, 16],
                    popupAnchor: [0, -16]
                });
            } else {
                icon = L.divIcon({
                    html: `<div class="flex items-center justify-center w-8 h-8 rounded-full bg-gray-400 text-white border-2 border-white shadow-lg" style="margin-top: -16px; margin-left: -16px;"><span class="text-xs">⚫</span></div>`,
                    className: '',
                    iconSize: [32, 32],
                    iconAnchor: [16, 16],
                    popupAnchor: [0, -16]
                });
            }

            const popupContent = `
                <div class="p-2 space-y-1 text-slate-800 text-xs min-w-[150px]">
                    <p class="font-bold text-sm text-blue-600 mb-1">${tech.firstName} ${tech.lastName}</p>
                    <p><b>Phone:</b> ${tech.phone}</p>
                    <p><b>Status:</b> ${tech.isAvailable ? '🟢 Online' : '🔴 Offline/Busy'}</p>
                    <p><b>Location:</b> ${status === 'GPS_LIVE' ? 'Live GPS' : 'Home Coordinates'}</p>
                    <p><b>Range:</b> ${tech.serviceRadius} km</p>
                    ${tech.lastLocationAt ? `<p><b>Updated:</b> ${new Date(tech.lastLocationAt).toLocaleTimeString()}</p>` : ''}
                </div>
            `;

            const marker = L.marker([lat, lng], { icon }).bindPopup(popupContent);

            marker.on('click', () => {
                if (activeCircleRef.current) {
                    mapInstance.removeLayer(activeCircleRef.current);
                }
                const originLat = tech.latitude || lat;
                const originLng = tech.longitude || lng;
                activeCircleRef.current = L.circle([originLat, originLng], {
                    color: '#1A56FF',
                    fillColor: '#1A56FF',
                    fillOpacity: 0.08,
                    radius: tech.serviceRadius * 1000
                }).addTo(mapInstance);
            });

            marker.addTo(markerGroup);
        });

        // 2. Add Booking Markers
        filteredBookings.forEach((booking) => {
            const lat = booking.serviceLatitude;
            const lng = booking.serviceLongitude;

            if (!lat || !lng) return;
            bounds.push([lat, lng]);

            let color = 'bg-blue-600';
            let emoji = '🔵';
            if (booking.status === 'ASSIGNED' || booking.status === 'CONFIRMED') {
                color = 'bg-amber-500';
                emoji = '🟠';
            } else if (booking.status === 'IN_PROGRESS') {
                color = 'bg-red-500';
                emoji = '🔴';
            }

            const icon = L.divIcon({
                html: `<div class="flex items-center justify-center w-8 h-8 rounded-full ${color} text-white border-2 border-white shadow-lg" style="margin-top: -16px; margin-left: -16px;"><span class="text-xs">${emoji}</span></div>`,
                className: '',
                iconSize: [32, 32],
                iconAnchor: [16, 16],
                popupAnchor: [0, -16]
            });

            const popupContent = `
                <div class="p-2 space-y-1 text-slate-800 text-xs min-w-[150px]">
                    <p class="font-bold text-sm text-blue-600 mb-1">${booking.bookingNumber}</p>
                    <p><b>Service:</b> ${booking.service?.name || 'General Service'}</p>
                    <p><b>Customer:</b> ${booking.customer?.firstName} ${booking.customer?.lastName || ''}</p>
                    <p><b>Status:</b> ${booking.status}</p>
                    <p class="truncate"><b>Address:</b> ${booking.serviceAddress}</p>
                </div>
            `;

            const marker = L.marker([lat, lng], { icon }).bindPopup(popupContent);
            marker.addTo(markerGroup);
        });

        // Fit bounds to show all markers if any
        if (bounds.length > 0) {
            mapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
        }
    }, [filteredTechnicians, filteredBookings, mapInstance, leafletLoaded]);

    const isRefreshing = isRefetchingTech || isRefetchingBookings;
    const isLoading = isLoadingTech || isLoadingBookings;

    return (
        <div className="space-y-6 animate-fade-in flex flex-col h-[calc(100vh-120px)]">
            {/* Top Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
                <div>
                    <h1 className="text-3xl font-black tracking-tight flex items-center gap-2">
                        <MapPin className="w-8 h-8 text-primary" />
                        Live Operations Map
                    </h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Monitor active technician GPS coordinates and open bookings in real-time.
                    </p>
                </div>
                <button
                    onClick={handleManualRefresh}
                    disabled={isRefreshing}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 bg-card border border-border hover:bg-muted text-foreground text-xs font-bold rounded-xl transition-all shadow-sm flex-shrink-0 cursor-pointer disabled:opacity-50"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                    {isRefreshing ? 'Refreshing...' : 'Refresh Map'}
                </button>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-shrink-0">
                <div className="bg-card border border-border/60 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                    <div>
                        <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Live GPS Feeds</p>
                        <h3 className="text-xl font-black text-emerald-500 mt-1">{stats.liveGpsCount}</h3>
                    </div>
                    <div className="w-9 h-9 bg-emerald-500/10 text-emerald-500 rounded-xl flex items-center justify-center">
                        <Navigation className="w-4 h-4 animate-pulse" />
                    </div>
                </div>

                <div className="bg-card border border-border/60 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                    <div>
                        <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Active Personnel</p>
                        <h3 className="text-xl font-black text-blue-600 mt-1">{stats.onlineCount}</h3>
                    </div>
                    <div className="w-9 h-9 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center">
                        <Users className="w-4 h-4" />
                    </div>
                </div>

                <div className="bg-card border border-border/60 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                    <div>
                        <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Bidding Orders</p>
                        <h3 className="text-xl font-black text-amber-500 mt-1">{stats.pendingBookings}</h3>
                    </div>
                    <div className="w-9 h-9 bg-amber-500/10 text-amber-500 rounded-xl flex items-center justify-center">
                        <Briefcase className="w-4 h-4" />
                    </div>
                </div>

                <div className="bg-card border border-border/60 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                    <div>
                        <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Jobs In Progress</p>
                        <h3 className="text-xl font-black text-red-500 mt-1">{stats.activeJobs}</h3>
                    </div>
                    <div className="w-9 h-9 bg-red-500/10 text-red-500 rounded-xl flex items-center justify-center">
                        <Compass className="w-4 h-4" />
                    </div>
                </div>
            </div>

            {/* Main Interactive Map & Sidebar Area */}
            <div className="flex-1 flex flex-col lg:flex-row gap-6 min-h-0">
                {/* Map Area */}
                <div className="flex-1 bg-card border border-border/50 rounded-3xl overflow-hidden shadow-inner relative flex items-center justify-center min-h-[350px] lg:min-h-0">
                    {isLoading && (
                        <div className="absolute inset-0 bg-background/50 z-50 flex flex-col items-center justify-center space-y-3">
                            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider animate-pulse">Loading map coordinates...</p>
                        </div>
                    )}
                    
                    <div
                        id="live-map-container"
                        className="w-full h-full z-10 bg-slate-100"
                    />

                    {!leafletLoaded && !isLoading && (
                        <div className="flex flex-col items-center gap-2">
                            <RefreshCw className="w-6 h-6 animate-spin text-primary" />
                            <p className="text-xs text-muted-foreground font-semibold">Loading Map assets...</p>
                        </div>
                    )}
                </div>

                {/* Sidebar Filter Area */}
                <div className="w-full lg:w-80 flex-shrink-0 bg-card border border-border/60 rounded-3xl p-5 flex flex-col gap-5 justify-between">
                    <div className="space-y-5">
                        <div className="flex items-center gap-2 pb-2 border-b border-border/60">
                            <Filter className="w-4 h-4 text-primary" />
                            <h3 className="font-bold text-sm text-foreground">Map Filters</h3>
                        </div>

                        {/* Tech Filters */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                                <Users className="w-3 h-3" />
                                Workforce status
                            </label>
                            <div className="grid grid-cols-3 gap-1.5 p-1 bg-muted rounded-xl">
                                {[
                                    { value: 'ALL', label: 'All' },
                                    { value: 'ONLINE', label: 'Online' },
                                    { value: 'OFFLINE', label: 'Offline' }
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        onClick={() => setTechFilter(opt.value as any)}
                                        className={`py-2 px-1 text-[10px] font-black uppercase rounded-lg transition-all text-center cursor-pointer ${
                                            techFilter === opt.value
                                                ? 'bg-primary text-primary-foreground shadow-sm font-black'
                                                : 'text-muted-foreground hover:bg-card/50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Booking Filters */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                                <Briefcase className="w-3 h-3" />
                                Orders & Bookings
                            </label>
                            <div className="flex flex-col gap-1.5">
                                {[
                                    { value: 'ALL', label: 'All Active Orders', bg: 'hover:bg-muted' },
                                    { value: 'PENDING', label: '🔵 Bidding (Pending)', bg: 'hover:bg-blue-500/5' },
                                    { value: 'ASSIGNED', label: '🟠 Confirmed / Assigned', bg: 'hover:bg-amber-500/5' },
                                    { value: 'IN_PROGRESS', label: '🔴 In Progress', bg: 'hover:bg-red-500/5' }
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        onClick={() => setBookingFilter(opt.value as any)}
                                        className={`w-full py-2 px-3 text-left text-xs font-semibold rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                                            bookingFilter === opt.value
                                                ? 'bg-primary/5 border-primary/20 text-primary font-bold'
                                                : `border-transparent text-muted-foreground ${opt.bg}`
                                        }`}
                                    >
                                        <span>{opt.label}</span>
                                        {bookingFilter === opt.value && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Legend */}
                    <div className="p-4 bg-muted/30 rounded-2xl border border-border/40 text-[10px] space-y-2.5">
                        <div className="flex items-center gap-2 pb-1 border-b border-border/40">
                            <Layers className="w-3 h-3 text-muted-foreground" />
                            <span className="font-black uppercase tracking-widest text-muted-foreground">Legend</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-muted-foreground font-semibold">
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">📡</span>
                                <span>Tech (GPS Live)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">🏠</span>
                                <span>Tech (Home Set)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">⚫</span>
                                <span>Tech (Offline)</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">🔵</span>
                                <span>Pending Order</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">🟠</span>
                                <span>Assigned Order</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs">🔴</span>
                                <span>In-Progress Job</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

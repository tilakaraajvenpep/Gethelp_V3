'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCustomerAuth } from '../../hooks/useCustomerAuth';
import { Calendar, Clock, MapPin, CheckCircle, ArrowRight, ArrowLeft, Loader2, User, Sparkles, CreditCard, Banknote } from 'lucide-react';
import api from '../../api/client';
import { useBookingStore } from '../../store/useBookingStore';

interface BookingWizardProps {
    serviceId: string;
    serviceName: string;
    basePrice: number;
    baseDuration: number;
    addons?: any[];
    initialAddonIds?: string[];
}

export default function BookingWizard({ serviceId, serviceName, basePrice, baseDuration, addons, initialAddonIds = [] }: BookingWizardProps) {
    const router = useRouter();
    const { customer, isAuthenticated } = useCustomerAuth();
    
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    
    // Form State
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [address, setAddress] = useState('');
    const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(initialAddonIds);
    const [bookingSuccess, setBookingSuccess] = useState(false);
    const [createdBooking, setCreatedBooking] = useState<any>(null);
    const [paymentMode, setPaymentMode] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');

    // Location Capture State
    const [latitude, setLatitude] = useState<number | null>(null);
    const [longitude, setLongitude] = useState<number | null>(null);
    const [landmark, setLandmark] = useState('');
    const [locationSource, setLocationSource] = useState<'GPS' | 'MAP' | 'MANUAL'>('MANUAL');
    const [gpsStatus, setGpsStatus] = useState<'idle' | 'detecting' | 'detected' | 'failed' | 'denied'>('idle');
    const [isAddressEdited, setIsAddressEdited] = useState(false);
    const [checkingGeocode, setCheckingGeocode] = useState(false);
    const [leafletLoaded, setLeafletLoaded] = useState(false);

    // Dynamic Leaflet asset loading inside useEffect
    useEffect(() => {
        if (step !== 2 || locationSource !== 'MAP') return;

        if ((window as any).L) {
            setLeafletLoaded(true);
            return;
        }

        // Inject Leaflet CSS
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);

        // Inject Leaflet JS
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.async = true;
        script.onload = () => {
            setLeafletLoaded(true);
        };
        document.head.appendChild(script);
    }, [step, locationSource]);

    // Handle interactive map instantiation
    useEffect(() => {
        if (step !== 2 || locationSource !== 'MAP' || !leafletLoaded) return;

        const L = (window as any).L;
        if (!L) return;

        const defaultLat = latitude || 19.0760;
        const defaultLng = longitude || 72.8777;

        const mapContainer = document.getElementById('map-container');
        if (!mapContainer) return;

        if ((mapContainer as any)._leaflet_id) {
            return;
        }

        const map = L.map('map-container').setView([defaultLat, defaultLng], 14);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        const marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(map);

        const handleCoordsUpdate = async (lat: number, lng: number) => {
            setLatitude(lat);
            setLongitude(lng);
            setCheckingGeocode(true);
            try {
                const res = await api.get('/public/reverse-geocode', { params: { lat, lng } });
                if (res.data.success && res.data.data?.address) {
                    setAddress(res.data.data.address);
                    setIsAddressEdited(false);
                    setError('');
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

        if (!latitude || !longitude) {
            handleCoordsUpdate(defaultLat, defaultLng);
        }

        return () => {
            map.remove();
        };
    }, [step, locationSource, leafletLoaded]);

    // Automatically trigger GPS geolocation first time entering step 2
    useEffect(() => {
        if (step === 2 && locationSource === 'MANUAL' && !address) {
            handleUseGPS();
        }
    }, [step]);

    const handleUseGPS = () => {
        setLocationSource('GPS');
        setGpsStatus('detecting');
        setError('');

        if (!navigator.geolocation) {
            setError('Geolocation is not supported by your browser.');
            setGpsStatus('failed');
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                setLatitude(lat);
                setLongitude(lng);

                try {
                    const res = await api.get('/public/reverse-geocode', { params: { lat, lng } });
                    if (res.data.success && res.data.data?.address) {
                        setAddress(res.data.data.address);
                        setGpsStatus('detected');
                        setIsAddressEdited(false);
                    } else {
                        setError('Could not reverse geocode GPS location. Please select on Map or enter address manually.');
                        setGpsStatus('failed');
                    }
                } catch (err: any) {
                    console.error('GPS reverse geocode error:', err);
                    setError('Reverse geocoding failed. Please select on Map or enter address manually.');
                    setGpsStatus('failed');
                }
            },
            (err) => {
                console.error('GPS error:', err);
                setGpsStatus('denied');
                setError('Location permission denied or unavailable. Please pick on map or enter manually.');
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    const handleAddressBlur = async () => {
        if (!address.trim() || !isAddressEdited) return;
        setCheckingGeocode(true);
        setError('');
        try {
            const res = await api.get('/public/geocode', { params: { address } });
            if (res.data.success && res.data.data) {
                setLatitude(res.data.data.latitude);
                setLongitude(res.data.data.longitude);
                setIsAddressEdited(false);
            }
        } catch (err) {
            console.error('Geocoding error on blur:', err);
        } finally {
            setCheckingGeocode(false);
        }
    };

    const [availableSlots, setAvailableSlots] = useState<Record<string, boolean>>({});
    const [loadingSlots, setLoadingSlots] = useState(false);

    const addonsDuration = addons?.filter(a => selectedAddonIds.includes(a.id)).reduce((s, a) => s + (a.duration || 0), 0) || 0;
    const totalDuration = baseDuration + addonsDuration;

    const formatDuration = (mins: number) => {
        const hrs = Math.floor(mins / 60);
        const remMins = mins % 60;
        if (hrs > 0) {
            return `${hrs} hr${hrs > 1 ? 's' : ''}${remMins > 0 ? ` ${remMins} min${remMins > 1 ? 's' : ''}` : ''}`;
        }
        return `${mins} min${mins > 1 ? 's' : ''}`;
    };

    useEffect(() => {
        if (!date) {
            setAvailableSlots({});
            return;
        }

        async function checkAvailability() {
            setLoadingSlots(true);
            setError('');

            try {
                const response = await api.get(`/services/${serviceId}/slots-availability`, {
                    params: { date, addonIds: selectedAddonIds.join(',') }
                });
                if (response.data.success) {
                    const slots = response.data.data;
                    setAvailableSlots(slots);
                    // Clear selected time only if it is no longer available
                    setTime((prevTime) => (prevTime && !slots[prevTime] ? '' : prevTime));
                } else {
                    setError('Failed to fetch slot availability');
                }
            } catch (err: any) {
                console.error('Failed to fetch slot availability:', err);
                setError(err.response?.data?.error || 'Failed to check slot availability. Please try again.');
            } finally {
                setLoadingSlots(false);
            }
        }

        checkAvailability();
    }, [date, serviceId, selectedAddonIds]);

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const minDate = tomorrow.toISOString().split('T')[0];

    const generateTimeSlots = () => {
        const slots = [];
        for (let i = 9; i <= 18; i++) {
            slots.push(`${i.toString().padStart(2, '0')}:00`);
            if (i !== 18) slots.push(`${i.toString().padStart(2, '0')}:30`);
        }
        return slots;
    };

    async function handleNext() {
        if (step === 1 && (!date || !time)) {
            setError('Please select both date and time');
            return;
        }
        if (step === 2 && !address.trim()) {
            setError('Please provide a service address');
            return;
        }
        
        if (step === 2) {
            // Geocode manual address if edited or coordinates missing
            if (isAddressEdited || latitude === null || longitude === null) {
                setCheckingGeocode(true);
                setError('');
                try {
                    const res = await api.get('/public/geocode', { params: { address } });
                    if (res.data.success && res.data.data) {
                        setLatitude(res.data.data.latitude);
                        setLongitude(res.data.data.longitude);
                        setIsAddressEdited(false);
                    } else {
                        if (latitude === null || longitude === null) {
                            setError('Unable to verify service location. Please select on map or enter a more accurate address.');
                            setCheckingGeocode(false);
                            return;
                        }
                    }
                } catch (err) {
                    if (latitude === null || longitude === null) {
                        setError('Unable to verify service location. Please select on map or enter a more accurate address.');
                        setCheckingGeocode(false);
                        return;
                    }
                } finally {
                    setCheckingGeocode(false);
                }
            }
        }

        setError('');
        setStep(step + 1);
    }

    function handleBack() {
        setError('');
        setStep(step - 1);
    }

    async function handleSubmit() {
        if (!isAuthenticated) {
            router.push('/login?redirect=/book');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await api.post('/bookings', {
                customerId: customer?.id,
                serviceId,
                scheduledDate: new Date(date).toISOString(),
                scheduledTime: time,
                serviceAddress: address,
                landmark,
                locationSource,
                addonIds: selectedAddonIds,
                serviceLatitude: latitude, 
                serviceLongitude: longitude,
                paymentMode
            });

            if (response.data.success) {
                const bookingData = response.data.data;
                if (paymentMode === 'ONLINE') {
                    // Call backend to create Razorpay payment link
                    const paymentResponse = await api.post('/payments/create-link', {
                        bookingId: bookingData.id
                    });
                    if (paymentResponse.data.success && paymentResponse.data.data.paymentLink) {
                        // Redirect to Razorpay hosted checkout page
                        window.location.href = paymentResponse.data.data.paymentLink;
                    } else {
                        throw new Error(paymentResponse.data.error || 'Failed to generate payment link');
                    }
                } else {
                    setCreatedBooking(bookingData);
                    setBookingSuccess(true);
                    setStep(5);
                }
            } else {
                throw new Error(response.data.error || 'Failed to create booking');
            }
        } catch (err: any) {
            console.error('Booking error:', err);
            const apiErrors = err.response?.data?.errors;
            const fallbackMsg = err.response?.data?.error || err.message || 'Failed to complete booking. Please try again.';
            const displayError = Array.isArray(apiErrors) && apiErrors.length > 0
                ? apiErrors.map((e: any) => `${e.field || 'Error'}: ${e.message}`).join(', ')
                : fallbackMsg;
            setError(displayError);
            setLoading(false);
        }
    }

    return (
        <div className="glass-card bg-white border border-slate-100 p-6 sm:p-10 rounded-3xl shadow-xl shadow-slate-100/50 backdrop-blur-xl">
            {/* Progress Indicator */}
            <div className="flex items-center justify-between mb-12 relative">
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-100 z-0 rounded-full"></div>
                <div 
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-[#6C63FF] z-0 rounded-full transition-all duration-500"
                    style={{ width: `${((step - 1) / 4) * 100}%` }}
                ></div>
                
                {[1, 2, 3, 4, 5].map((num) => (
                    <div 
                        key={num} 
                        className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all duration-300 ${
                            step >= num 
                                ? 'bg-[#6C63FF] text-white shadow-lg shadow-[#6C63FF]/30' 
                                : 'bg-slate-100 text-slate-400 border border-slate-200/80'
                        }`}
                    >
                        {step > num || (step === 5 && bookingSuccess) ? <CheckCircle className="w-6 h-6" /> : num}
                    </div>
                ))}
            </div>

            {error && (
                <div className="mb-6 p-5 bg-rose-50 border border-rose-100 rounded-2xl text-rose-700 text-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm shadow-rose-100/50">
                    <div className="flex-1 text-left font-medium">
                        {error}
                    </div>
                </div>
            )}

            {/* Step 1: Schedule */}
            {step === 1 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">When do you need it?</h2>
                        <p className="text-slate-600 font-medium">Select your preferred date and time for the service.</p>
                    </div>

                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-[#6C63FF]" />
                                Date
                            </label>
                            <input 
                                type="date" 
                                min={minDate}
                                value={date}
                                onChange={(e) => {
                                    setDate(e.target.value);
                                    setTime('');
                                }}
                                className="w-full bg-slate-50 border border-slate-200/80 text-slate-900 rounded-xl p-4 focus:ring-2 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] focus:bg-white outline-none transition-all font-medium"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                                <Clock className="w-4 h-4 text-[#6C63FF]" />
                                Time
                            </label>

                            {!date ? (
                                <div className="border border-dashed border-slate-200 bg-slate-50/50 rounded-2xl p-6 text-center">
                                    <p className="text-sm font-medium text-slate-500">
                                        Please select a preferred date above to check slot availability.
                                    </p>
                                </div>
                            ) : loadingSlots ? (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                                    {Array.from({ length: 12 }).map((_, idx) => (
                                        <div key={idx} className="py-4 bg-slate-50 rounded-xl border border-slate-200/40 animate-pulse flex justify-center items-center">
                                            <div className="h-4 w-12 bg-slate-200 rounded"></div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-60 overflow-y-auto p-1 scrollbar-hide">
                                        {generateTimeSlots().map(t => {
                                            const isAvailable = availableSlots[t];
                                            return (
                                                <button
                                                    key={t}
                                                    disabled={!isAvailable}
                                                    onClick={() => setTime(t)}
                                                    className={`py-3 rounded-xl border transition-all font-bold relative flex flex-col items-center justify-center gap-0.5 ${
                                                        !isAvailable
                                                            ? 'bg-slate-100/50 border-dashed border-slate-200 text-slate-400 opacity-45 cursor-not-allowed pointer-events-none line-through decoration-slate-300 decoration-2'
                                                            : time === t
                                                            ? 'bg-[#6C63FF] border-[#6C63FF] text-white shadow-md shadow-[#6C63FF]/20 scale-100'
                                                            : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-[#6C63FF]/80 hover:scale-[1.02]'
                                                    }`}
                                                >
                                                    <span className="text-sm sm:text-base">{t}</span>
                                                    {isAvailable && (
                                                        <span className={`w-1.5 h-1.5 rounded-full ${time === t ? 'bg-white' : 'bg-emerald-500 animate-pulse'}`}></span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Visual Design Legend */}
                                    <div className="mt-5 flex flex-wrap gap-4 text-xs font-semibold text-slate-500 border-t border-slate-100 pt-4">
                                        <div className="flex items-center gap-2">
                                            <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center text-[8px] text-emerald-600 font-bold">✓</span>
                                            <span>Available Time Slot</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="w-3.5 h-3.5 rounded-full bg-slate-100 border border-dashed border-slate-300 text-[8px] text-slate-400 flex items-center justify-center font-bold">✕</span>
                                            <span className="line-through decoration-slate-300 text-slate-400">Unavailable / Fully Booked</span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Step 2: Location */}
            {step === 2 && (
                <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">Where do you need it?</h2>
                        <p className="text-slate-600 font-medium">Select location using GPS, picking on a map, or manual entry.</p>
                    </div>

                    {/* Location Source Selector */}
                    <div className="grid grid-cols-3 gap-3">
                        <button
                            type="button"
                            onClick={handleUseGPS}
                            className={`py-3 px-2 rounded-xl border text-center font-bold text-sm transition-all flex flex-col items-center justify-center gap-1.5 ${
                                locationSource === 'GPS'
                                    ? 'bg-[#6C63FF] border-[#6C63FF] text-white shadow-md shadow-[#6C63FF]/20'
                                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <Sparkles className="w-4 h-4" />
                            <span>GPS Location</span>
                        </button>
                        
                        <button
                            type="button"
                            onClick={() => {
                                setLocationSource('MAP');
                                setError('');
                            }}
                            className={`py-3 px-2 rounded-xl border text-center font-bold text-sm transition-all flex flex-col items-center justify-center gap-1.5 ${
                                locationSource === 'MAP'
                                    ? 'bg-[#6C63FF] border-[#6C63FF] text-white shadow-md shadow-[#6C63FF]/20'
                                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <MapPin className="w-4 h-4" />
                            <span>Pick on Map</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setLocationSource('MANUAL');
                                setError('');
                            }}
                            className={`py-3 px-2 rounded-xl border text-center font-bold text-sm transition-all flex flex-col items-center justify-center gap-1.5 ${
                                locationSource === 'MANUAL'
                                    ? 'bg-[#6C63FF] border-[#6C63FF] text-white shadow-md shadow-[#6C63FF]/20'
                                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <MapPin className="w-4 h-4" />
                            <span>Manual Entry</span>
                        </button>
                    </div>

                    {/* Loading State Banner */}
                    {(gpsStatus === 'detecting' || checkingGeocode) && (
                        <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-800 text-sm font-semibold flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-[#6C63FF]" />
                            <span>{gpsStatus === 'detecting' ? 'Requesting GPS location and reverse geocoding...' : 'Verifying address location...'}</span>
                        </div>
                    )}

                    {/* Interactive Map Picker Container */}
                    {locationSource === 'MAP' && (
                        <div className="space-y-2">
                            <label className="block text-sm font-semibold text-slate-700">
                                Click or Drag marker to set your service location:
                            </label>
                            <div 
                                id="map-container" 
                                className="w-full h-[250px] bg-slate-100 border border-slate-200 rounded-2xl overflow-hidden shadow-inner relative z-20"
                                style={{ minHeight: '250px' }}
                            />
                            {!leafletLoaded && (
                                <p className="text-xs text-slate-500 animate-pulse">Loading Map assets...</p>
                            )}
                        </div>
                    )}

                    {/* Address Text Area */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-[#6C63FF]" />
                            Service Address
                        </label>
                        <textarea 
                            value={address}
                            onChange={(e) => {
                                setAddress(e.target.value);
                                setIsAddressEdited(true);
                            }}
                            onBlur={handleAddressBlur}
                            placeholder="Enter your full address (Door No, Street, Landmark, City)"
                            rows={3}
                            className="w-full bg-slate-50 border border-slate-200/80 text-slate-900 rounded-xl p-4 focus:ring-2 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] focus:bg-white outline-none resize-none transition-all font-medium placeholder:text-gray-400 placeholder:font-normal"
                        />
                    </div>

                    {/* Landmark Text Input */}
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-[#6C63FF]" />
                            Flat / Building / Landmark Details
                        </label>
                        <input 
                            type="text"
                            value={landmark}
                            onChange={(e) => setLandmark(e.target.value)}
                            placeholder="e.g. Flat 4B, Blue Sapphire Apartments, Near Central Park"
                            className="w-full bg-slate-50 border border-slate-200/80 text-slate-900 rounded-xl p-4 focus:ring-2 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] focus:bg-white outline-none transition-all font-medium placeholder:text-gray-400"
                        />
                    </div>

                    {/* Coordinate Badge */}
                    {latitude !== null && longitude !== null && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-100 rounded-lg text-emerald-800 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span>Service Location Verified ({latitude.toFixed(5)}, {longitude.toFixed(5)}) via {locationSource}</span>
                        </div>
                    )}
                </div>
            )}

            {/* Step 3: Customization */}
            {step === 3 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">Customize your service</h2>
                        <p className="text-slate-600 font-medium">Select any add-ons for your booking.</p>
                    </div>

                    <div className="space-y-8">
                        {/* Add-ons */}
                        {addons && addons.length > 0 ? (
                            <div>
                                <label className="block text-sm font-semibold text-slate-700 mb-4">Available Add-ons</label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {Array.from(new Map(addons.map(addon => [addon.id, addon])).values()).map(addon => (
                                        <button
                                            key={addon.id}
                                            onClick={() => {
                                                if (selectedAddonIds.includes(addon.id)) {
                                                    setSelectedAddonIds(selectedAddonIds.filter(id => id !== addon.id));
                                                } else {
                                                    setSelectedAddonIds([...selectedAddonIds, addon.id]);
                                                }
                                            }}
                                            className={`p-4 rounded-2xl border text-left transition-all flex justify-between items-center ${
                                                selectedAddonIds.includes(addon.id)
                                                    ? 'bg-[#6C63FF]/5 border-[#6C63FF] text-[#6C63FF] shadow-sm shadow-[#6C63FF]/10 scale-[1.01]'
                                                    : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100/60'
                                            }`}
                                        >
                                            <div>
                                                <p className={`font-semibold ${selectedAddonIds.includes(addon.id) ? 'text-[#6C63FF]' : 'text-slate-800'}`}>{addon.name}</p>
                                                <p className="text-xs text-gray-500">{addon.description}</p>
                                            </div>
                                            <p className="font-bold text-[#6C63FF] ml-4 flex-shrink-0">₹{addon.price}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="text-slate-500 py-8 font-medium">
                                No additional add-ons available for this service. Click Next to continue.
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Step 4: Review */}
            {step === 4 && (
                <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">Review your booking</h2>
                        <p className="text-slate-600 font-medium">Please confirm your details before submitting.</p>
                    </div>

                    <div className="bg-slate-50/50 border border-slate-100 rounded-2xl p-6 space-y-6">
                        <div className="flex justify-between items-start pb-6 border-b border-slate-200/60">
                            <div>
                                <p className="text-sm text-slate-500 font-medium">Service</p>
                                <p className="text-xl font-bold text-slate-900">{serviceName}</p>
                                {selectedAddonIds.length > 0 && (
                                    <div className="mt-2 space-y-1">
                                        {addons?.filter(a => selectedAddonIds.includes(a.id)).map(a => (
                                            <p key={a.id} className="text-xs text-slate-600 font-semibold">+ {a.name} (₹{a.price})</p>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="text-right">
                                <p className="text-sm text-slate-500 font-medium">Total Price</p>
                                <p className="text-2xl font-black text-[#6C63FF]">
                                    ₹{basePrice + (addons?.filter(a => selectedAddonIds.includes(a.id)).reduce((s, a) => s + a.price, 0) || 0)}
                                </p>
                                 <div className="mt-2 text-xs text-slate-500 font-semibold space-y-1">
                                     <p>Rate: ₹{basePrice}/hour</p>
                                     <p>Base Duration: {baseDuration} mins</p>
                                     {addonsDuration > 0 && <p className="text-emerald-600 font-bold">Addons: +{addonsDuration} mins</p>}
                                     <p className="text-slate-900 font-bold mt-1 text-sm bg-slate-100/80 px-2.5 py-1 rounded-xl">Estimated Time: {formatDuration(totalDuration)}</p>
                                 </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <p className="text-sm text-slate-500 flex items-center gap-2 mb-1 font-semibold">
                                    <Calendar className="w-4 h-4 text-[#6C63FF]" /> Schedule
                                </p>
                                <p className="text-slate-900 font-bold">{new Date(date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                                <p className="text-slate-800 font-bold">{time}</p>
                            </div>

                            <div className="md:col-span-2">
                                <p className="text-sm text-slate-500 flex items-center gap-2 mb-1 font-semibold">
                                    <MapPin className="w-4 h-4 text-[#6C63FF]" /> Location
                                </p>
                                <p className="text-slate-900 whitespace-pre-line font-medium">{address}</p>
                                {landmark && (
                                    <p className="text-slate-700 text-sm mt-1 font-semibold bg-slate-100 px-3 py-1 rounded-lg inline-block">Landmark: {landmark}</p>
                                )}
                                <p className="text-slate-500 text-xs mt-1">Source: {locationSource} ({latitude?.toFixed(5) || 'N/A'}, {longitude?.toFixed(5) || 'N/A'})</p>
                            </div>
                        </div>
                    </div>

                    {/* Payment Method Selector */}
                    <div className="space-y-4 pt-4 border-t border-slate-100">
                        <div>
                            <h3 className="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
                                <CreditCard className="w-5 h-5 text-[#6C63FF]" />
                                Payment Method
                            </h3>
                            <p className="text-sm text-slate-500 font-medium">Choose how you would like to pay for your service.</p>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setPaymentMode('ONLINE')}
                                className={`p-5 rounded-2xl border text-left transition-all flex items-start gap-4 ${
                                    paymentMode === 'ONLINE'
                                        ? 'bg-[#6C63FF]/5 border-[#6C63FF] text-[#6C63FF] shadow-sm shadow-[#6C63FF]/10 scale-[1.01]'
                                        : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100/60'
                                }`}
                            >
                                <div className={`p-3 rounded-xl ${paymentMode === 'ONLINE' ? 'bg-[#6C63FF] text-white' : 'bg-slate-200 text-slate-600'} transition-colors`}>
                                    <CreditCard className="w-6 h-6" />
                                </div>
                                <div className="space-y-1">
                                    <p className={`font-bold ${paymentMode === 'ONLINE' ? 'text-[#6C63FF]' : 'text-slate-800'}`}>Pay Online</p>
                                    <p className="text-xs text-slate-500 leading-relaxed font-medium">Secure checkout via Cards, UPI, Netbanking or Wallets using Razorpay.</p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setPaymentMode('OFFLINE')}
                                className={`p-5 rounded-2xl border text-left transition-all flex items-start gap-4 ${
                                    paymentMode === 'OFFLINE'
                                        ? 'bg-[#6C63FF]/5 border-[#6C63FF] text-[#6C63FF] shadow-sm shadow-[#6C63FF]/10 scale-[1.01]'
                                        : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100/60'
                                }`}
                            >
                                <div className={`p-3 rounded-xl ${paymentMode === 'OFFLINE' ? 'bg-[#6C63FF] text-white' : 'bg-slate-200 text-slate-600'} transition-colors`}>
                                    <Banknote className="w-6 h-6" />
                                </div>
                                <div className="space-y-1">
                                    <p className={`font-bold ${paymentMode === 'OFFLINE' ? 'text-[#6C63FF]' : 'text-slate-800'}`}>Pay Offline</p>
                                    <p className="text-xs text-slate-500 leading-relaxed font-medium">Pay via Cash/UPI directly to your technician after service completion.</p>
                                </div>
                            </button>
                        </div>
                    </div>
                    
                    {!isAuthenticated && (
                        <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl text-amber-800 text-sm font-semibold shadow-sm shadow-amber-100/50">
                            You will be asked to log in or create an account to confirm this booking.
                        </div>
                    )}
                </div>
            )}

            {/* Step 5: Success */}
            {step === 5 && bookingSuccess && (
                <div className="text-center py-8 animate-in zoom-in duration-500">
                    <div className="w-20 h-20 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle className="w-12 h-12 text-emerald-500" />
                    </div>
                    <h2 className="text-3xl font-extrabold text-slate-900 mb-2">Booking Confirmed!</h2>
                    <p className="text-slate-600 font-medium mb-8">Your booking #{createdBooking?.bookingNumber} has been successfully placed.</p>

                    <div className="bg-slate-50/60 border border-slate-100 rounded-3xl p-8 max-w-md mx-auto text-left space-y-6 shadow-md shadow-slate-100/50">
                        <div className="flex items-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#6C63FF]/20 to-[#FF6B6B]/20 flex items-center justify-center flex-shrink-0 animate-pulse">
                                <Sparkles className="w-8 h-8 text-[#6C63FF]" />
                            </div>
                            <div>
                                <p className="text-sm text-slate-500 font-medium">Order Out for Bidding</p>
                                <p className="text-xl font-bold text-slate-900">Finding the Best Pro</p>
                                <p className="text-[#6C63FF] text-sm mt-1 font-semibold">We are notifying available technicians nearby.</p>
                            </div>
                        </div>

                        <div className="pt-6 border-t border-slate-200 grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">Date</p>
                                <p className="text-slate-900 font-black">{new Date(date).toLocaleDateString()}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 uppercase tracking-wider font-bold">Time</p>
                                <p className="text-slate-900 font-black">{time}</p>
                            </div>
                        </div>

                        <button 
                            onClick={() => {
                                if (createdBooking) {
                                    useBookingStore.getState().setActiveBooking(createdBooking.id);
                                }
                                useBookingStore.getState().clearBookingState();
                                router.push('/status');
                            }}
                            className="w-full btn-primary py-4 rounded-2xl font-bold text-white shadow-lg shadow-[#6C63FF]/20 hover:shadow-[#6C63FF]/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-none"
                        >
                            Track Booking Progress
                        </button>
                    </div>
                </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between mt-12 pt-6 border-t border-slate-100">
                {step > 1 && step < 5 ? (
                    <button 
                        onClick={handleBack}
                        disabled={loading}
                        className="px-6 py-3 rounded-xl border border-slate-200/80 text-slate-700 hover:bg-slate-100 font-semibold transition-all disabled:opacity-50"
                    >
                        Back
                    </button>
                ) : <div></div>}

                {step < 4 ? (
                    <button 
                        onClick={handleNext}
                        disabled={loading}
                        className="btn-primary px-8 py-3 rounded-xl flex items-center gap-2 font-bold text-white shadow-md shadow-[#6C63FF]/20 hover:shadow-[#6C63FF]/30 transition-all hover:scale-[1.01]"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Next Step <ArrowRight className="w-4 h-4" /></>}
                    </button>
                ) : step === 4 ? (
                    <button 
                        onClick={handleSubmit}
                        disabled={loading}
                        className="btn-primary px-10 py-3 rounded-xl flex items-center gap-2 font-bold text-white shadow-lg shadow-[#6C63FF]/20 hover:shadow-[#6C63FF]/40 hover:scale-[1.02] transition-all cursor-pointer"
                    >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (paymentMode === 'ONLINE' ? 'Confirm & Pay Online' : 'Confirm Booking')}
                    </button>
                ) : null}
            </div>
        </div>
    );
}

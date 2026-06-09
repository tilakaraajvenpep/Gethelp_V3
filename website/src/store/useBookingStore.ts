'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface BookingWizardData {
    date: string;
    time: string;
    address: string;
    landmark: string;
    locationSource: 'GPS' | 'MAP' | 'MANUAL';
    latitude: number | null;
    longitude: number | null;
}

interface BookingStoreState {
    selectedServiceId: string | null;
    selectedAddonIds: string[];
    activeBookingId: string | null;
    categoryFilter: string | null;
    searchQuery: string;
    bookingWizardStep: number;
    bookingWizardData: BookingWizardData;
    setSelectedService: (serviceId: string | null) => void;
    setSelectedAddons: (addonIds: string[]) => void;
    setActiveBooking: (bookingId: string | null) => void;
    setFilters: (category: string | null, search: string) => void;
    setBookingWizardStep: (step: number) => void;
    setBookingWizardData: (data: Partial<BookingWizardData>) => void;
    clearBookingState: () => void;
}

const initialWizardData: BookingWizardData = {
    date: '',
    time: '',
    address: '',
    landmark: '',
    locationSource: 'MANUAL',
    latitude: null,
    longitude: null,
};

export const useBookingStore = create<BookingStoreState>()(
    persist(
        (set) => ({
            selectedServiceId: null,
            selectedAddonIds: [],
            activeBookingId: null,
            categoryFilter: null,
            searchQuery: '',
            bookingWizardStep: 1,
            bookingWizardData: initialWizardData,
            setSelectedService: (serviceId) => set({ selectedServiceId: serviceId }),
            setSelectedAddons: (addonIds) => set({ selectedAddonIds: addonIds }),
            setActiveBooking: (bookingId) => set({ activeBookingId: bookingId }),
            setFilters: (category, search) => set({ categoryFilter: category, searchQuery: search }),
            setBookingWizardStep: (step) => set({ bookingWizardStep: step }),
            setBookingWizardData: (data) => set((state) => ({
                bookingWizardData: { ...state.bookingWizardData, ...data }
            })),
            clearBookingState: () => set({
                selectedServiceId: null,
                selectedAddonIds: [],
                bookingWizardStep: 1,
                bookingWizardData: initialWizardData,
            }),
        }),
        {
            name: 'gethelp-booking-store',
            storage: createJSONStorage(() => sessionStorage),
        }
    )
);

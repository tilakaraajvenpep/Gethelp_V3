import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import Modal from '../components/Modal'

interface TechnicianFormProps {
    isOpen: boolean
    onClose: () => void
    technician?: any
    services: any[]
}

export default function TechnicianForm({ isOpen, onClose, technician, services }: TechnicianFormProps) {
    const queryClient = useQueryClient()
    const [selectedServices, setSelectedServices] = useState<string[]>(
        technician?.services?.map((s: any) => s.service.id) || []
    )

    const { register, handleSubmit, watch, formState: { errors } } = useForm({
        defaultValues: technician ? {
            ...technician,
            maxTravelDistanceKm: technician.maxTravelDistanceKm ?? 20,
            maxTravelMinutes: technician.maxTravelMinutes ?? 45,
        } : {
            firstName: '',
            lastName: '',
            phone: '',
            email: '',
            latitude: 19.0760,
            longitude: 72.8777,
            serviceRadius: 10,
            maxTravelDistanceKm: 20,
            maxTravelMinutes: 45,
            status: 'ACTIVE',
            isAvailable: true,
            isVerified: true,
        }
    })

    const watchedLat = watch('latitude')
    const watchedLng = watch('longitude')

    const mutation = useMutation({
        mutationFn: async (data: any) => {
            if (technician) {
                return api.put(`/admin/technicians/${technician.id}`, data)
            } else {
                return api.post('/admin/technicians', data)
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['technicians'] })
            onClose()
        },
    })

    const onSubmit = (data: any) => {
        mutation.mutate({
            ...data,
            latitude: data.latitude !== '' && data.latitude !== undefined && data.latitude !== null ? parseFloat(data.latitude) : null,
            longitude: data.longitude !== '' && data.longitude !== undefined && data.longitude !== null ? parseFloat(data.longitude) : null,
            serviceRadius: parseFloat(data.serviceRadius),
            maxTravelDistanceKm: parseFloat(data.maxTravelDistanceKm),
            maxTravelMinutes: parseInt(data.maxTravelMinutes),
            serviceIds: selectedServices,
        })
    }

    const toggleService = (serviceId: string) => {
        setSelectedServices(prev =>
            prev.includes(serviceId)
                ? prev.filter(id => id !== serviceId)
                : [...prev, serviceId]
        )
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={technician ? 'Edit Technician' : 'Add Technician'}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            First Name *
                        </label>
                        <input
                            {...register('firstName', { required: 'First name is required' })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        {errors.firstName && <p className="text-red-500 text-sm mt-1">{errors.firstName.message as string}</p>}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Last Name *
                        </label>
                        <input
                            {...register('lastName', { required: 'Last name is required' })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        {errors.lastName && <p className="text-red-500 text-sm mt-1">{errors.lastName.message as string}</p>}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Phone *
                        </label>
                        <input
                            {...register('phone', { required: 'Phone is required' })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        {errors.phone && <p className="text-red-500 text-sm mt-1">{errors.phone.message as string}</p>}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Email *
                        </label>
                        <input
                            type="email"
                            {...register('email', { required: 'Email is required' })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        {errors.email && <p className="text-red-500 text-sm mt-1">{errors.email.message as string}</p>}
                    </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Status
                        </label>
                        <select
                            {...register('status')}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        >
                            <option value="ACTIVE">Active</option>
                            <option value="PENDING">Pending</option>
                            <option value="INACTIVE">Inactive</option>
                            <option value="SUSPENDED">Suspended</option>
                        </select>
                    </div>

                    <div className="flex items-center space-x-4 pt-6">
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input
                                type="checkbox"
                                {...register('isAvailable')}
                                className="w-4 h-4 text-blue-600 border-gray-300 rounded"
                            />
                            <span className="text-sm font-medium text-gray-700">Available</span>
                        </label>
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input
                                type="checkbox"
                                {...register('isVerified')}
                                className="w-4 h-4 text-green-600 border-gray-300 rounded"
                            />
                            <span className="text-sm font-medium text-gray-700">Verified</span>
                        </label>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Latitude
                        </label>
                        <input
                            type="number"
                            step="any"
                            {...register('latitude')}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Longitude
                        </label>
                        <input
                            type="number"
                            step="any"
                            {...register('longitude')}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>
                </div>

                {watchedLat && watchedLng && (
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Home Base Location Map
                        </label>
                        <iframe
                            src={`https://maps.google.com/maps?q=${watchedLat},${watchedLng}&z=14&output=embed`}
                            className="w-full h-40 border border-gray-200 rounded-xl shadow-sm"
                            allowFullScreen
                            loading="lazy"
                            title="Home Base Location Map"
                        />
                    </div>
                )}

                <div className="grid grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Service Radius (km) *
                        </label>
                        <input
                            type="number"
                            {...register('serviceRadius', { required: 'Service radius is required', min: 1 })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1" title="Maximum travel distance in km allowed for assignment">
                            Max Travel (km) *
                        </label>
                        <input
                            type="number"
                            {...register('maxTravelDistanceKm', { required: 'Required', min: 1 })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1" title="Maximum travel time in minutes allowed for assignment">
                            Max Travel Time (min) *
                        </label>
                        <input
                            type="number"
                            {...register('maxTravelMinutes', { required: 'Required', min: 1 })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                    </div>
                </div>

                {technician && (
                    <div className="bg-gray-50 border border-gray-150 rounded-xl p-4 space-y-2 text-xs">
                        <h4 className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">
                            Live GPS Pinging Status
                        </h4>
                        {technician.lastLocationAt ? (
                            <div className="space-y-2 text-gray-600">
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <span className="font-semibold text-gray-500 block">Last Active Fix</span>
                                        <span className="font-bold">{new Date(technician.lastLocationAt).toLocaleString()}</span>
                                    </div>
                                    <div>
                                        <span className="font-semibold text-gray-500 block">Live Coordinates</span>
                                        <span className="font-bold">{technician.lastLatitude?.toFixed(5)}, {technician.lastLongitude?.toFixed(5)}</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="font-semibold text-gray-500 block mb-1">Live Map Preview</span>
                                    <iframe
                                        src={`https://maps.google.com/maps?q=${technician.lastLatitude},${technician.lastLongitude}&z=14&output=embed`}
                                        className="w-full h-32 border border-gray-200 rounded-lg shadow-sm"
                                        allowFullScreen
                                        loading="lazy"
                                        title="Live GPS Location Map"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center gap-1.5 text-gray-500 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                                No live GPS pings received yet. Ensure technician is Online in their app.
                            </div>
                        )}
                    </div>
                )}

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Services *
                    </label>
                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-3">
                        {services.map((service) => (
                            <label key={service.id} className="flex items-center space-x-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={selectedServices.includes(service.id)}
                                    onChange={() => toggleService(service.id)}
                                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                                />
                                <span className="text-sm text-gray-700">{service.name}</span>
                            </label>
                        ))}
                    </div>
                </div>

                <div className="flex gap-3 pt-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={mutation.isPending}
                        className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
                    >
                        {mutation.isPending ? 'Saving...' : (technician ? 'Update' : 'Create')}
                    </button>
                </div>

                {mutation.isError && (
                    <p className="text-red-500 text-sm text-center">
                        {(mutation.error as any)?.response?.data?.error || 'An error occurred'}
                    </p>
                )}
            </form>
        </Modal>
    )
}

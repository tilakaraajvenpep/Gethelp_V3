'use client'

import { useState } from 'react'
import { X, Loader2 } from 'lucide-react'

import { getTenantSlugClient } from '../utils/tenantClient'

interface BookingModalProps {
    isOpen: boolean
    onClose: () => void
    service: any
}

export default function BookingModal({ isOpen, onClose, service }: BookingModalProps) {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState(false)

    const [formData, setFormData] = useState({
        customerName: '',
        customerPhone: '',
        serviceAddress: '',
        scheduledDate: '',
        scheduledTime: '',
        customerNotes: '',
        addonIds: [] as string[]
    })

    if (!isOpen) return null

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1'
            const tenantId = getTenantSlugClient()

            const response = await fetch(`${apiUrl}/bookings`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': 'sk_demo', // Using API Key for public/guest access
                    'X-Tenant-ID': tenantId
                },
                body: JSON.stringify({
                    ...formData,
                    serviceId: service.id,
                    addonIds: formData.addonIds,
                    // Default coordinates for demo
                    serviceLatitude: 19.0760,
                    serviceLongitude: 72.8777
                })
            })
            console.log('Booking response status:', response.status)

            const data = await response.json()
            console.log('Booking response data:', data)

            if (!response.ok) {
                throw new Error(data.error || 'Failed to create booking')
            }

            setSuccess(true)

            // Redirect to status tracking page after 2 seconds
            setTimeout(() => {
                if (data.data?.id) {
                    window.location.href = `/status?id=${data.data.id}`
                } else {
                    onClose()
                    setSuccess(false)
                    setFormData({
                        customerName: '',
                        customerPhone: '',
                        serviceAddress: '',
                        scheduledDate: '',
                        scheduledTime: '',
                        customerNotes: '',
                        addonIds: []
                    })
                }
            }, 2000)
        } catch (err: any) {
            console.error('Booking error:', err)
            setError(err.message || 'Failed to create booking. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl animate-in fade-in zoom-in duration-200">
                <div className="flex justify-between items-center p-6 border-b">
                    <h2 className="text-xl font-bold text-gray-900">Book {service.name}</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <div className="p-6">
                    {success ? (
                        <div className="text-center py-8">
                            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Booking Confirmed!</h3>
                            <p className="text-gray-600">We will contact you shortly.</p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                                <input
                                    required
                                    type="text"
                                    value={formData.customerName}
                                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="Your Name"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                                <input
                                    required
                                    type="tel"
                                    value={formData.customerPhone}
                                    onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="+91 98765 43210"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                                <textarea
                                    required
                                    rows={2}
                                    value={formData.serviceAddress}
                                    onChange={(e) => setFormData({ ...formData, serviceAddress: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="Full address with landmark"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                                    <input
                                        required
                                        type="date"
                                        value={formData.scheduledDate}
                                        onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        min={new Date().toISOString().split('T')[0]}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Time</label>
                                    <input
                                        required
                                        type="time"
                                        value={formData.scheduledTime}
                                        onChange={(e) => setFormData({ ...formData, scheduledTime: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                                <textarea
                                    rows={2}
                                    value={formData.customerNotes}
                                    onChange={(e) => setFormData({ ...formData, customerNotes: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    placeholder="Any specific instructions..."
                                />
                            </div>

                            {service.addons && service.addons.length > 0 && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Add-ons</label>
                                    <div className="space-y-2">
                                        {service.addons.map((addon: any) => (
                                            <button
                                                key={addon.id}
                                                type="button"
                                                onClick={() => {
                                                    const newAddons = formData.addonIds.includes(addon.id)
                                                        ? formData.addonIds.filter(id => id !== addon.id)
                                                        : [...formData.addonIds, addon.id];
                                                    setFormData({ ...formData, addonIds: newAddons });
                                                }}
                                                className={`w-full p-3 border rounded-lg flex justify-between items-center transition-all ${
                                                    formData.addonIds.includes(addon.id)
                                                        ? 'bg-blue-50 border-blue-500'
                                                        : 'bg-gray-50 border-gray-200'
                                                }`}
                                            >
                                                <div className="text-left">
                                                    <p className="text-sm font-medium">{addon.name}</p>
                                                    <p className="text-xs text-gray-500">₹{addon.price}</p>
                                                </div>
                                                {formData.addonIds.includes(addon.id) && (
                                                    <div className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                                                        <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    </div>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="pt-4 border-t">
                                <div className="flex justify-between items-center mb-4">
                                    <span className="text-gray-600 font-medium">Total Amount</span>
                                    <span className="text-2xl font-bold text-blue-600">
                                        ₹{service.basePrice + (service.addons?.filter((a: any) => formData.addonIds.includes(a.id)).reduce((s: number, a: any) => s + a.price, 0) || 0)}
                                    </span>
                                </div>
                            </div>

                            {error && (
                                <p className="text-red-500 text-sm bg-red-50 p-3 rounded-lg">{error}</p>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        Processing...
                                    </>
                                ) : (
                                    'Confirm Booking'
                                )}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    )
}

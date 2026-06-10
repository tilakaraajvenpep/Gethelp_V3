'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'

export default function CustomerProfilePage() {
    const router = useRouter()
    const { customer, isAuthenticated, logout } = useCustomerAuth()
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!isAuthenticated) {
            router.push('/customer/login')
        } else {
            setLoading(false)
        }
    }, [isAuthenticated, router])

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center">Loading...</div>
    }

    return (
        <div className="min-h-screen bg-gray-50 p-4">
            <div className="max-w-4xl mx-auto py-8">
                <div className="bg-white rounded-2xl shadow-lg p-8">
                    <div className="flex justify-between items-center mb-8">
                        <h1 className="text-3xl font-bold text-gray-800">My Profile</h1>
                        <button
                            onClick={() => {
                                logout()
                                router.push('/customer/login')
                            }}
                            className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition"
                        >
                            Logout
                        </button>
                    </div>

                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-2">Name</label>
                            <p className="text-lg text-gray-900">
                                {customer?.firstName} {customer?.lastName}
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-2">Phone</label>
                            <p className="text-lg text-gray-900">{customer?.phone}</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-2">Email</label>
                            <p className="text-lg text-gray-900">{customer?.email || 'Not provided'}</p>
                        </div>

                        <div className="pt-6 border-t">
                            <a
                                href="/customer/bookings"
                                className="inline-block bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-lg transition"
                            >
                                View My Bookings
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

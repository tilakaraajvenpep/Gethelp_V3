'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'
import { getTenantFromHost } from '@/utils/tenantResolver'

export default function CustomerLoginPage() {
    const router = useRouter()
    const { login } = useCustomerAuth()
    const [phone, setPhone] = useState('')
    const [otp, setOtp] = useState('')
    const [step, setStep] = useState<'phone' | 'otp'>('phone')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [generatedOtp, setGeneratedOtp] = useState('')

    const tenantId = (typeof window !== 'undefined' && getTenantFromHost()) || 'demo'

    const handleSendOTP = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const response = await fetch('/api/v1/auth/customer/send-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId, 'X-API-Key': 'sk_test_key' },
                body: JSON.stringify({ phone }),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to send OTP')
            }

            // Store OTP for development (shown in console)
            if (data.data.otp) {
                setGeneratedOtp(data.data.otp)
            }

            setStep('otp')
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    const handleVerifyOTP = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const response = await fetch('/api/v1/auth/customer/verify-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId, 'X-API-Key': 'sk_test_key' },
                body: JSON.stringify({ phone, otp }),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Invalid OTP')
            }

            // Since it sets cookies on verification, we can bootstrap csrf token or read returned csrfToken!
            if (data.csrfToken) {
                const { setCsrfToken } = await import('@/api/client')
                setCsrfToken(data.csrfToken)
            } else if (data.data?.csrfToken) {
                const { setCsrfToken } = await import('@/api/client')
                setCsrfToken(data.data.csrfToken)
            }

            login(data.data.customer)
            router.push('/customer/profile')
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-bold text-gray-800 mb-2">Customer Login</h1>
                    <p className="text-gray-600">
                        {step === 'phone' ? 'Enter your phone number' : 'Enter the OTP sent to your phone'}
                    </p>
                </div>

                {step === 'phone' ? (
                    <form onSubmit={handleSendOTP} className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Phone Number
                            </label>
                            <input
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="9876543210"
                                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none transition"
                                required
                            />
                        </div>

                        {error && (
                            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3 px-4 rounded-lg transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {loading ? 'Sending...' : 'Send OTP'}
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleVerifyOTP} className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Enter OTP
                            </label>
                            <input
                                type="text"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value)}
                                placeholder="123456"
                                maxLength={6}
                                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none transition text-center text-2xl tracking-widest"
                                required
                            />
                            {generatedOtp && (
                                <p className="mt-2 text-sm text-gray-600">
                                    Development OTP: <span className="font-mono font-bold">{generatedOtp}</span>
                                </p>
                            )}
                        </div>

                        {error && (
                            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                                {error}
                            </div>
                        )}

                        <div className="space-y-3">
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold py-3 px-4 rounded-lg transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? 'Verifying...' : 'Verify OTP'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setStep('phone')
                                    setOtp('')
                                    setError('')
                                }}
                                className="w-full bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold py-3 px-4 rounded-lg transition duration-200"
                            >
                                Change Phone Number
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    )
}

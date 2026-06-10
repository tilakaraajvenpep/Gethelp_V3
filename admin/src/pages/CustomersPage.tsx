import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import { useAlert } from '../hooks/useAlert'
import {
    User,
    Phone,
    Mail,
    Search,
    MapPin,
    Ban,
    Unlock
} from 'lucide-react'

export default function CustomersPage() {
    const { showAlert, showConfirm } = useAlert()
    const [search, setSearch] = useState('')
    const queryClient = useQueryClient()

    const { data: customers, isLoading } = useQuery({
        queryKey: ['admin-customers'],
        queryFn: async () => {
            const res = await api.get('/admin/customers')
            return res.data.data
        }
    })

    const blockMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.patch(`/admin/customers/${id}/block`)
        },
        onSuccess: (res: any) => {
            queryClient.invalidateQueries({ queryKey: ['admin-customers'] })
            showAlert({
                type: 'success',
                title: 'Success',
                message: res.data?.message || 'Customer blocked successfully'
            })
        },
        onError: (err: any) => {
            showAlert({
                type: 'error',
                title: 'Error',
                message: err.response?.data?.error || 'Failed to block customer'
            })
        }
    })

    const unblockMutation = useMutation({
        mutationFn: async (id: string) => {
            return api.patch(`/admin/customers/${id}/unblock`)
        },
        onSuccess: (res: any) => {
            queryClient.invalidateQueries({ queryKey: ['admin-customers'] })
            showAlert({
                type: 'success',
                title: 'Success',
                message: res.data?.message || 'Customer unblocked successfully'
            })
        },
        onError: (err: any) => {
            showAlert({
                type: 'error',
                title: 'Error',
                message: err.response?.data?.error || 'Failed to unblock customer'
            })
        }
    })

    const filtered = (customers || []).filter((c: any) => {
        return (
            !search ||
            `${c.firstName} ${c.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
            c.phone?.includes(search) ||
            c.email?.toLowerCase().includes(search.toLowerCase())
        )
    })

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground animate-pulse font-medium">Loading customers...</p>
            </div>
        )
    }

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Customers</h1>
                    <p className="text-muted-foreground mt-1">
                        Manage customer accounts and details.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="px-4 py-2 bg-card border border-border rounded-xl text-sm font-bold shadow-sm">
                        {customers?.length || 0} Total
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder="Search by name, phone or email..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none"
                    />
                </div>
            </div>

            {/* Customer Table */}
            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border bg-muted/30">
                                <th className="text-left px-6 py-4 font-black text-xs uppercase tracking-widest text-muted-foreground">Customer</th>
                                <th className="text-left px-6 py-4 font-black text-xs uppercase tracking-widest text-muted-foreground">Contact</th>
                                <th className="text-left px-6 py-4 font-black text-xs uppercase tracking-widest text-muted-foreground">City</th>
                                <th className="text-center px-6 py-4 font-black text-xs uppercase tracking-widest text-muted-foreground">Status</th>
                                <th className="text-right px-6 py-4 font-black text-xs uppercase tracking-widest text-muted-foreground">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {filtered.map((customer: any) => (
                                <tr key={customer.id} className="hover:bg-muted/20 transition-colors">
                                    {/* Customer Info */}
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/10 flex items-center justify-center text-primary font-black text-sm flex-shrink-0">
                                                {customer.firstName?.[0]}{customer.lastName?.[0] || ''}
                                            </div>
                                            <div>
                                                <p className="font-bold">{customer.firstName} {customer.lastName || ''}</p>
                                                <p className="text-xs text-muted-foreground">ID: {customer.id.slice(0, 8)}...</p>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Contact */}
                                    <td className="px-6 py-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                <Phone className="w-3 h-3" />
                                                {customer.phone}
                                            </div>
                                            {customer.email && (
                                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                    <Mail className="w-3 h-3" />
                                                    {customer.email}
                                                </div>
                                            )}
                                        </div>
                                    </td>

                                    {/* City */}
                                    <td className="px-6 py-4">
                                        {customer.city ? (
                                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                <MapPin className="w-3 h-3" />
                                                {customer.city}
                                            </div>
                                        ) : (
                                            <span className="text-xs text-muted-foreground/40 italic">—</span>
                                        )}
                                    </td>

                                    {/* Status */}
                                    <td className="px-6 py-4 text-center">
                                        {customer.isBlocked ? (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500/10 text-red-500 border border-red-500/20">
                                                Blocked
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                                Active
                                            </span>
                                        )}
                                    </td>

                                    {/* Actions */}
                                    <td className="px-6 py-4 text-right">
                                        {customer.isBlocked ? (
                                            <button
                                                onClick={() => {
                                                    showConfirm({
                                                        title: 'Unblock Customer',
                                                        message: `Are you sure you want to unblock ${customer.firstName}?`,
                                                        confirmLabel: 'Unblock',
                                                        type: 'info',
                                                        onConfirm: () => unblockMutation.mutate(customer.id)
                                                    })
                                                }}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 border border-emerald-500/20 hover:bg-[#E8F8F2]/30 text-emerald-500 text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                                                disabled={unblockMutation.isPending}
                                            >
                                                <Unlock className="w-3 h-3" />
                                                Unblock
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => {
                                                    showConfirm({
                                                        title: 'Block Customer',
                                                        message: `Are you sure you want to block ${customer.firstName}? Blocked customers cannot log in or make bookings.`,
                                                        confirmLabel: 'Block',
                                                        type: 'warning',
                                                        onConfirm: () => blockMutation.mutate(customer.id)
                                                    })
                                                }}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-500/20 hover:bg-red-500/10 text-red-500 text-xs font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                                                disabled={blockMutation.isPending}
                                            >
                                                <Ban className="w-3 h-3" />
                                                Block
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}

                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center">
                                        <User className="w-12 h-12 mx-auto mb-3 text-muted-foreground/20" />
                                        <p className="text-muted-foreground font-medium">No customers found</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}

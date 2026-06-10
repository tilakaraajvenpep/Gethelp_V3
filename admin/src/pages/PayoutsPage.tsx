import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import { Wallet, IndianRupee, Calendar, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react'

export default function PayoutsPage() {
    const queryClient = useQueryClient()
    const [filter, setFilter] = useState('PENDING')

    const { data: tenantSettings, isLoading: isSettingsLoading } = useQuery({
        queryKey: ['tenantSettings'],
        queryFn: async () => {
            try {
                const response = await api.get('/admin/tenant-settings')
                return response.data.data
            } catch (e) {
                return null
            }
        },
    })

    const { data: payouts, isLoading } = useQuery({
        queryKey: ['payouts', filter],
        queryFn: async () => {
            try {
                const response = await api.get(`/admin/payouts?status=${filter}`)
                return response.data.data
            } catch (e) {
                return []
            }
        },
    })

    // Admin force-confirm a payout (e.g. if technician paid but didn't mark it in app)
    const confirmMutation = useMutation({
        mutationFn: (id: string) => api.post(`/admin/payouts/${id}/approve`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['payouts'] })
        },
    })

    const rejectMutation = useMutation({
        mutationFn: (id: string) => api.post(`/admin/payouts/${id}/reject`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['payouts'] })
        },
    })

    if (isLoading || isSettingsLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground font-medium">Loading payouts...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Payouts</h1>
                    <p className="text-muted-foreground mt-1 font-medium">
                        Technicians collect payments directly. Track and confirm platform fee settlements.
                    </p>
                </div>
                <div className="flex bg-muted p-1.5 rounded-2xl border border-border">
                    {['PENDING', 'COMPLETED', 'REJECTED'].map((status) => (
                        <button
                            key={status}
                            onClick={() => setFilter(status)}
                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                                filter === status
                                    ? 'bg-card text-primary shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                             }`}
                        >
                            {status}
                        </button>
                    ))}
                </div>
            </div>

            {/* Info Banner */}
            <div className="flex items-start gap-3 bg-primary/5 border border-primary/20 rounded-2xl p-4">
                <ShieldAlert className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div className="text-sm">
                    <p className="font-bold text-foreground">Direct Payment Model</p>
                    <p className="text-muted-foreground mt-0.5">
                        Customers pay technicians directly. A <strong>{tenantSettings?.platformFeePercentage ?? 5}% platform fee</strong> is owed by each technician per completed job.
                        Technicians mark their own payouts as paid — admins can also confirm manually.
                    </p>
                </div>
            </div>

            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Technician</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Job Earned</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Platform Fee ({tenantSettings?.platformFeePercentage ?? 5}%)</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Date</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Status</th>
                                <th className="px-6 py-5 text-right text-xs font-black text-muted-foreground uppercase tracking-widest">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {payouts?.map((payout: any) => (
                                <tr key={payout.id} className="hover:bg-muted/30 transition-colors group">
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-muted-foreground font-bold group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                                {payout.technician.firstName[0]}
                                            </div>
                                            <div>
                                                <div className="text-sm font-black tracking-tight">
                                                    {payout.technician.firstName} {payout.technician.lastName}
                                                </div>
                                                <div className="text-[10px] text-muted-foreground font-bold tracking-tighter">{payout.technician.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    {/* Total amount technician received from customer */}
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-1.5 text-base font-black tracking-tight text-foreground">
                                            <IndianRupee className="w-3.5 h-3.5 text-muted-foreground" />
                                            {payout.amount.toLocaleString()}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-0.5">
                                            Tech keeps ₹{payout.netAmount.toLocaleString()}
                                        </div>
                                    </td>
                                    {/* Platform fee owed */}
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-1.5 text-lg font-black tracking-tight text-primary">
                                            <IndianRupee className="w-4 h-4 text-primary" />
                                            {payout.platformFee.toLocaleString()}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-0.5">
                                            {payout.status === 'COMPLETED' ? 'Settled ✓' : 'Awaiting payment'}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {new Date(payout.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' })}
                                        </div>
                                        {payout.payment?.booking?.bookingNumber && (
                                            <div className="text-[10px] text-muted-foreground mt-0.5">
                                                #{payout.payment.booking.bookingNumber}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border ${
                                            payout.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                                            payout.status === 'PENDING'   ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                            payout.status === 'REJECTED'  ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                            'bg-muted text-muted-foreground border-border'
                                        }`}>
                                            {payout.status === 'COMPLETED' ? '✓ Paid' :
                                             payout.status === 'PENDING'   ? 'Awaiting' :
                                             payout.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap text-right">
                                        {payout.status === 'PENDING' ? (
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    onClick={() => confirmMutation.mutate(payout.id)}
                                                    disabled={confirmMutation.isPending}
                                                    className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all shadow-sm disabled:opacity-50"
                                                    title="Confirm fee received (admin override)"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => rejectMutation.mutate(payout.id)}
                                                    disabled={rejectMutation.isPending}
                                                    className="p-2 rounded-xl bg-red-500/10 text-red-600 hover:bg-red-600 hover:text-white transition-all shadow-sm disabled:opacity-50"
                                                    title="Reject"
                                                >
                                                    <XCircle className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : payout.status === 'COMPLETED' ? (
                                            <div className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">
                                                {payout.transferMethod === 'admin_confirmed' ? 'Admin confirmed' : 'Self-settled'}
                                            </div>
                                        ) : (
                                            <div className="text-[10px] font-black text-muted-foreground uppercase tracking-widest italic opacity-50">Locked</div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {(!payouts || payouts.length === 0) && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-20 text-center text-muted-foreground font-medium italic">
                                        <div className="flex flex-col items-center gap-3">
                                            <Wallet className="w-10 h-10 opacity-20" />
                                            No platform fee records found for this status.
                                        </div>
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

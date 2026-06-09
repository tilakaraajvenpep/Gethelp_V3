import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import api from '../api/client'
import Modal from '../components/Modal'
import { Webhook, Plus, Trash2, Link2, Bell, ShieldCheck, RefreshCw, Key, AlertCircle } from 'lucide-react'
import { useAlert } from '../hooks/useAlert'

export default function WebhooksPage() {
    const queryClient = useQueryClient()
    const { showConfirm } = useAlert()
    const [isModalOpen, setIsModalOpen] = useState(false)
    const { register, handleSubmit, reset, formState: { errors } } = useForm()

    const { data: webhooks, isLoading } = useQuery({
        queryKey: ['webhooks'],
        queryFn: async () => {
            try {
                const response = await api.get('/admin/webhooks')
                return response.data.data
            } catch (e) {
                return []
            }
        },
    })

    const createMutation = useMutation({
        mutationFn: (data: any) => api.post('/admin/webhooks', data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] })
            setIsModalOpen(false)
            reset()
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.delete(`/admin/webhooks/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['webhooks'] })
        },
    })

    const onSubmit = (data: any) => {
        createMutation.mutate({
            ...data,
            events: data.events.split(',').map((e: string) => e.trim()),
            isActive: true
        })
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <RefreshCw className="w-10 h-10 text-primary animate-spin" />
                <p className="text-muted-foreground font-medium">Fetching active hooks...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Real-time Pipes</h1>
                    <p className="text-muted-foreground mt-1 font-medium">Configure outbound webhooks for event-driven integrations.</p>
                </div>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="btn-primary shadow-lg shadow-primary/20"
                >
                    <Plus className="w-5 h-5" />
                    Configure Hook
                </button>
            </div>

            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Endpoint URL</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Subscription Events</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Status</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Auth Secret</th>
                                <th className="px-6 py-5 text-right text-xs font-black text-muted-foreground uppercase tracking-widest">Operations</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {webhooks?.map((webhook: any) => (
                                <tr key={webhook.id} className="hover:bg-muted/30 transition-colors group">
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-muted text-primary">
                                                <Link2 className="w-4 h-4" />
                                            </div>
                                            <span className="text-sm font-bold tracking-tight">{webhook.url}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="flex flex-wrap gap-1.5">
                                            {webhook.events.map((event: string) => (
                                                <span key={event} className="bg-primary/5 text-primary border border-primary/10 px-2 py-0.5 rounded-md text-[10px] font-black uppercase">
                                                    {event}
                                                </span>
                                            ))}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <span className={`px-2.5 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border ${
                                            webhook.isActive 
                                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                : 'bg-muted text-muted-foreground border-border'
                                        }`}>
                                            {webhook.isActive ? 'Streaming' : 'Paused'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap">
                                        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground bg-muted/30 px-3 py-1 rounded-lg w-fit">
                                            <Key className="w-3 h-3 opacity-50" />
                                            {webhook.secret.substring(0, 8)}••••••••
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 whitespace-nowrap text-right">
                                        <button
                                            onClick={() => {
                                                showConfirm({
                                                    title: 'Delete Webhook',
                                                    message: 'Are you sure you want to delete this webhook endpoint?',
                                                    type: 'error',
                                                    confirmLabel: 'Delete',
                                                    onConfirm: () => deleteMutation.mutate(webhook.id)
                                                })
                                            }}
                                            className="p-2 rounded-xl text-red-500 hover:bg-red-500 hover:text-white transition-all"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {(!webhooks || webhooks.length === 0) && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center text-muted-foreground font-medium italic">
                                        <div className="flex flex-col items-center gap-3">
                                            <Webhook className="w-10 h-10 opacity-20" />
                                            No active webhook listeners detected.
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Add Integration Hook">
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex gap-3 mb-4">
                        <Bell className="w-5 h-5 text-primary shrink-0" />
                        <p className="text-xs text-primary font-bold leading-relaxed">
                            Webhooks will send POST requests to your URL whenever the selected events occur in your tenant.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                Destination Endpoint URL
                            </label>
                            <div className="relative group">
                                <Link2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <input
                                    {...register('url', { required: 'URL is required', pattern: /^https?:\/\// })}
                                    placeholder="https://your-api.com/webhooks/receive"
                                    className="w-full bg-muted/30 border border-border rounded-2xl pl-12 pr-4 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                />
                            </div>
                            {errors.url && <div className="flex items-center gap-1.5 text-red-500 text-[10px] font-black mt-1 uppercase tracking-tighter"><AlertCircle className="w-3 h-3" /> Valid URL Required</div>}
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                Event Subscriptions (comma separated)
                            </label>
                            <input
                                {...register('events', { required: 'Events are required' })}
                                placeholder="booking.created, booking.completed, technician.assigned"
                                className="w-full bg-muted/30 border border-border rounded-2xl px-5 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                            />
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                Signing Secret Key
                            </label>
                            <div className="relative group">
                                <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <input
                                    {...register('secret', { required: 'Secret is required' })}
                                    placeholder="your_secure_random_string"
                                    className="w-full bg-muted/30 border border-border rounded-2xl pl-12 pr-4 py-3 font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4 pt-6">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="flex-1 px-4 py-3 text-sm font-black text-muted-foreground hover:text-foreground transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={createMutation.isPending}
                            className="flex-1 btn-primary py-3 shadow-lg shadow-primary/20 disabled:opacity-50"
                        >
                            {createMutation.isPending ? 'Provisioning...' : 'Provision Hook'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    )
}

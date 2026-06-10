import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import Modal from './Modal';
import { Mail, Phone, MapPin, Calendar, Clock, User as UserIcon } from 'lucide-react';

interface CustomerDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    customerId: string | null;
}

export default function CustomerDetailsModal({ isOpen, onClose, customerId }: CustomerDetailsModalProps) {
    const { data: customer, isLoading, error } = useQuery({
        queryKey: ['customer', customerId],
        queryFn: async () => {
            if (!customerId) return null;
            const response = await api.get(`/admin/customers/${customerId}`);
            return response.data.data;
        },
        enabled: !!customerId && isOpen,
    });

    const getStatusColor = (status: string) => {
        const colors: any = {
            PENDING: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/10 dark:text-yellow-400',
            ASSIGNED: 'bg-blue-100 text-blue-800 dark:bg-blue-500/10 dark:text-blue-400',
            CONFIRMED: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-400',
            TECHNICIAN_REACHED: 'bg-purple-100 text-purple-800 dark:bg-purple-500/10 dark:text-purple-400',
            IN_PROGRESS: 'bg-orange-100 text-orange-800 dark:bg-orange-500/10 dark:text-orange-400',
            COMPLETED: 'bg-green-100 text-green-800 dark:bg-green-500/10 dark:text-green-400',
            CANCELLED: 'bg-red-100 text-red-800 dark:bg-red-500/10 dark:text-red-400',
        };
        return colors[status] || 'bg-muted text-muted-foreground';
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Customer Details">
            {isLoading ? (
                <div className="flex justify-center items-center py-12">
                    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
            ) : error ? (
                <div className="text-center py-8 text-red-500">
                    Failed to load customer details.
                </div>
            ) : customer ? (
                <div className="space-y-6">
                    {/* Header Info */}
                    <div className="flex items-center gap-4 pb-6 border-b border-border/60">
                        <div className="h-16 w-16 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-2xl shadow-inner">
                            {customer.firstName[0]}{customer.lastName ? customer.lastName[0] : ''}
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-foreground">{customer.firstName} {customer.lastName}</h2>
                            <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                                <Calendar className="w-4 h-4" /> 
                                Joined {new Date(customer.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                            </p>
                        </div>
                    </div>

                    {/* Contact Info */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-muted/30 p-4 rounded-xl border border-border/50">
                            <div className="flex items-center gap-2 text-muted-foreground mb-1 text-sm font-medium">
                                <Phone className="w-4 h-4" /> Phone Number
                            </div>
                            <p className="text-foreground font-semibold">{customer.phone}</p>
                            {customer.whatsappNumber && customer.whatsappNumber !== customer.phone && (
                                <p className="text-sm text-green-600 dark:text-green-400 mt-1">WhatsApp: {customer.whatsappNumber}</p>
                            )}
                        </div>
                        <div className="bg-muted/30 p-4 rounded-xl border border-border/50">
                            <div className="flex items-center gap-2 text-muted-foreground mb-1 text-sm font-medium">
                                <Mail className="w-4 h-4" /> Email Address
                            </div>
                            <p className="text-foreground font-semibold">{customer.email || 'Not provided'}</p>
                        </div>
                        <div className="bg-muted/30 p-4 rounded-xl border border-border/50 md:col-span-2">
                            <div className="flex items-center gap-2 text-muted-foreground mb-1 text-sm font-medium">
                                <MapPin className="w-4 h-4" /> Saved Address
                            </div>
                            <p className="text-foreground font-medium">
                                {customer.address ? (
                                    <>
                                        {customer.address}
                                        {(customer.city || customer.state || customer.pincode) && (
                                            <span className="block text-muted-foreground text-sm mt-1">
                                                {[customer.city, customer.state, customer.pincode].filter(Boolean).join(', ')}
                                            </span>
                                        )}
                                    </>
                                ) : 'No address saved'}
                            </p>
                        </div>
                    </div>

                    {/* Booking History */}
                    <div>
                        <h3 className="text-lg font-bold text-foreground mb-4">Booking History ({customer.bookings?.length || 0})</h3>
                        {customer.bookings && customer.bookings.length > 0 ? (
                            <div className="space-y-3 max-h-80 overflow-y-auto pr-2 custom-scrollbar">
                                {customer.bookings.map((booking: any) => (
                                    <div key={booking.id} className="border border-border/60 rounded-xl p-4 hover:shadow-md transition-shadow bg-card">
                                        <div className="flex justify-between items-start mb-2">
                                            <div>
                                                <h4 className="font-bold text-foreground">{booking.service?.name}</h4>
                                                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                                                    <Clock className="w-3 h-3" />
                                                    {new Date(booking.scheduledDate).toLocaleDateString()} at {booking.scheduledTime}
                                                </p>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider ${getStatusColor(booking.status)}`}>
                                                {booking.status}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-end mt-3 pt-3 border-t border-border/40">
                                            <div className="text-sm">
                                                {booking.technician ? (
                                                    <span className="flex items-center gap-1 text-muted-foreground">
                                                        <UserIcon className="w-4 h-4" /> 
                                                        {booking.technician.firstName} {booking.technician.lastName}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground/60 italic text-xs">No technician assigned</span>
                                                )}
                                            </div>
                                            <span className="font-bold text-foreground">₹{booking.totalAmount}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 bg-muted/20 rounded-xl border border-dashed border-border/60">
                                <p className="text-muted-foreground">No bookings found for this customer.</p>
                            </div>
                        )}
                    </div>
                </div>
            ) : null}
        </Modal>
    );
}

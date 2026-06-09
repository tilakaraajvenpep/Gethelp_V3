import { useState, useRef } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import Modal from '../components/Modal'
import { Plus, Trash2, Package, Info, CircleDollarSign, ImagePlus, X, Loader2, Clock } from 'lucide-react'

interface ServiceFormProps {
    isOpen: boolean
    onClose: () => void
    service?: any
    categories: any[]
}

export default function ServiceForm({ isOpen, onClose, service, categories }: ServiceFormProps) {
    const queryClient = useQueryClient()
    const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm({
        defaultValues: service ? {
            ...service,
            bufferTime: service.bufferTime || 0
        } : {
            name: '',
            description: '',
            categoryId: '',
            basePrice: 0,
            baseDuration: 60,
            bufferTime: 0,
            hourlyRate: 0,
            requiresDeposit: false,
            depositAmount: 0,
            imageUrl: '',
            addons: []
        }
    })

    const { fields, append, remove } = useFieldArray({
        control,
        name: "addons"
    });

    const requiresDeposit = watch('requiresDeposit');
    const baseDuration = watch('baseDuration') || 0;
    const watchedAddons = watch('addons') || [];
    const totalAddonsDuration = watchedAddons.reduce((sum: number, addon: any) => {
        const d = parseInt(addon?.duration || 0);
        return sum + (isNaN(d) ? 0 : d);
    }, 0);
    const totalDuration = parseInt(baseDuration as string || '0') + totalAddonsDuration;

    // Image upload state
    const [imagePreview, setImagePreview] = useState<string>(service?.imageUrl || '')
    const [isUploading, setIsUploading] = useState(false)
    const [uploadError, setUploadError] = useState('')
    const fileInputRef = useRef<HTMLInputElement>(null)

    const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setUploadError('')
        setIsUploading(true)

        try {
            const formData = new FormData()
            formData.append('file', file)
            const res = await api.post('/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            })
            const url: string = res.data.data.url
            setImagePreview(url)
            setValue('imageUrl', url)
        } catch (err: any) {
            setUploadError(err?.response?.data?.error || 'Image upload failed')
        } finally {
            setIsUploading(false)
        }
    }

    const clearImage = () => {
        setImagePreview('')
        setValue('imageUrl', '')
        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    const mutation = useMutation({
        mutationFn: async (data: any) => {
            if (service) {
                return api.put(`/admin/services/${service.id}`, data)
            } else {
                return api.post('/admin/services', data)
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['services'] })
            onClose()
        },
    })

    const onSubmit = (data: any) => {
        mutation.mutate({
            ...data,
            basePrice: parseFloat(data.basePrice),
            baseDuration: parseInt(data.baseDuration),
            bufferTime: parseInt(data.bufferTime || 0),
            hourlyRate: parseFloat(data.hourlyRate || 0),
            depositAmount: data.requiresDeposit ? parseFloat(data.depositAmount) : 0,
            addons: data.addons.map((addon: any) => ({
                ...addon,
                price: parseFloat(addon.price),
                duration: parseInt(addon.duration || 0)
            }))
        })
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={service ? 'Edit Service Architecture' : 'Initialize New Service'}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-h-[80vh] overflow-y-auto px-1">
                {/* Hidden input to carry imageUrl into react-hook-form data */}
                <input type="hidden" id="serviceImageUrl" {...register('imageUrl')} />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Core Identity</h3>
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                Service Name *
                            </label>
                            <input
                                {...register('name', { required: 'Name is required' })}
                                className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                placeholder="e.g. Deep Cleaning"
                            />
                            {errors.name && <p className="text-red-500 text-[10px] font-bold mt-1 uppercase">{errors.name.message as string}</p>}
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                Category *
                            </label>
                            <select
                                {...register('categoryId', { required: 'Category is required' })}
                                className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none"
                            >
                                <option value="">Select a taxonomy</option>
                                {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                ))}
                            </select>
                            {errors.categoryId && <p className="text-red-500 text-[10px] font-bold mt-1 uppercase">{errors.categoryId.message as string}</p>}
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                Description
                            </label>
                            <textarea
                                {...register('description')}
                                rows={4}
                                className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none"
                                placeholder="Provide technical specifications..."
                            />
                        </div>

                        {/* ── Service Image Upload ── */}
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                Service Image
                            </label>

                            {imagePreview ? (
                                <div className="relative rounded-2xl overflow-hidden border border-border group">
                                    <img
                                        src={imagePreview}
                                        alt="Service preview"
                                        className="w-full h-40 object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={clearImage}
                                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-red-500 transition-all opacity-0 group-hover:opacity-100"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-3 py-2">
                                        <p className="text-[10px] text-white font-bold truncate">✅ Image uploaded</p>
                                    </div>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploading}
                                    className="w-full h-36 rounded-2xl border-2 border-dashed border-border hover:border-primary hover:bg-primary/5 transition-all flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-primary cursor-pointer disabled:opacity-50"
                                >
                                    {isUploading ? (
                                        <>
                                            <Loader2 className="w-7 h-7 animate-spin" />
                                            <span className="text-[10px] font-black uppercase tracking-widest">Uploading...</span>
                                        </>
                                    ) : (
                                        <>
                                            <ImagePlus className="w-7 h-7" />
                                            <span className="text-[10px] font-black uppercase tracking-widest">Click to upload image</span>
                                            <span className="text-[9px] opacity-60">JPEG, PNG, WebP · Max 5MB</span>
                                        </>
                                    )}
                                </button>
                            )}

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleImageSelect}
                                className="hidden"
                            />

                            {uploadError && (
                                <p className="text-red-500 text-[10px] font-bold mt-1 uppercase">{uploadError}</p>
                            )}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-primary mb-2">Pricing & Logistics</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                    Base Price (₹) *
                                </label>
                                <input
                                    type="number"
                                    {...register('basePrice', { required: 'Base price is required', min: 0 })}
                                    className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                />
                            </div>

                             <div>
                                 <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 flex items-center justify-between">
                                     <span>Duration (min) *</span>
                                     {totalAddonsDuration > 0 && (
                                         <span className="text-[9px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full lowercase">
                                             {baseDuration}+{totalAddonsDuration} = {totalDuration}mins
                                         </span>
                                     )}
                                 </label>
                                 <input
                                     type="number"
                                     {...register('baseDuration', { required: 'Duration is required', min: 1 })}
                                     className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                 />
                             </div>
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                Buffer Time (min)
                            </label>
                            <input
                                type="number"
                                {...register('bufferTime', { min: 0 })}
                                className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                placeholder="e.g. 15"
                            />
                        </div>

                        <div className="p-4 rounded-2xl bg-muted/20 border border-border space-y-4">
                            <div className="flex items-center justify-between">
                                <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                                    Require Security Deposit
                                </label>
                                <input
                                    type="checkbox"
                                    {...register('requiresDeposit')}
                                    className="w-5 h-5 text-primary border-border rounded-lg focus:ring-primary transition-all"
                                />
                            </div>

                            {requiresDeposit && (
                                <div className="animate-fade-in">
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5">
                                        Deposit Amount (₹)
                                    </label>
                                    <input
                                        type="number"
                                        {...register('depositAmount', { min: 0 })}
                                        className="w-full bg-card border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Extensions Section */}
                <div className="space-y-4 pt-4 border-t border-border">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Package className="w-4 h-4 text-primary" />
                            <h3 className="text-[10px] font-black uppercase tracking-widest text-primary">Service Extensions (Addons)</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => append({ name: '', price: 0, duration: 0 })}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all"
                        >
                            <Plus className="w-3 h-3" />
                            Add Extension
                        </button>
                    </div>

                    {fields.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-muted/20 border border-dashed border-border text-center">
                            <Info className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">No extensions configured for this service.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {fields.map((field, index) => (
                                <div key={field.id} className="flex items-center gap-3 animate-slide-up group">
                                    <div className="flex-1 grid grid-cols-3 gap-3">
                                        <div className="relative">
                                            <input
                                                {...register(`addons.${index}.name` as const, { required: true })}
                                                placeholder="Extension name"
                                                className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                            />
                                        </div>
                                        <div className="relative">
                                            <CircleDollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                            <input
                                                type="number"
                                                {...register(`addons.${index}.price` as const, { required: true, min: 0 })}
                                                placeholder="Price"
                                                className="w-full bg-muted/30 border border-border rounded-2xl pl-10 pr-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                            />
                                        </div>
                                        <div className="relative">
                                            <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                            <input
                                                type="number"
                                                {...register(`addons.${index}.duration` as const, {
                                                    required: true,
                                                    min: { value: 0, message: "Min 0" },
                                                    max: { value: 480, message: "Max 480" }
                                                })}
                                                placeholder="Time (min)"
                                                className="w-full bg-muted/30 border border-border rounded-2xl pl-10 pr-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                            />
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => remove(index)}
                                        className="p-2.5 rounded-xl text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex gap-3 pt-6 sticky bottom-0 bg-card/80 backdrop-blur-md pb-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-4 py-3 text-xs font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
                    >
                        Discard
                    </button>
                    <button
                        type="submit"
                        disabled={mutation.isPending}
                        className="flex-[2] btn-primary py-3 shadow-lg shadow-primary/20 disabled:opacity-50"
                    >
                        {mutation.isPending ? 'Processing...' : (service ? 'Apply Changes' : 'Initialize Service')}
                    </button>
                </div>

                {mutation.isError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] font-black uppercase tracking-widest text-center animate-pulse">
                        {(mutation.error as any)?.response?.data?.error || 'System fault detected'}
                    </div>
                )}
            </form>
        </Modal>
    )
}

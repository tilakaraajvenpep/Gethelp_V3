import { useState, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../api/client'
import Modal from '../components/Modal'
import { ImagePlus, X, Loader2 } from 'lucide-react'

interface CategoryFormProps {
    isOpen: boolean
    onClose: () => void
    category?: any
}

export default function CategoryForm({ isOpen, onClose, category }: CategoryFormProps) {
    const queryClient = useQueryClient()
    const { register, handleSubmit, setValue, formState: { errors } } = useForm({
        defaultValues: {
            name: category?.name || '',
            description: category?.description || '',
            isActive: category ? category.isActive : true,
            iconUrl: category?.iconUrl || ''
        }
    })

    // Image upload state
    const [imagePreview, setImagePreview] = useState<string>(category?.iconUrl || '')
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
            setValue('iconUrl', url)
        } catch (err: any) {
            setUploadError(err?.response?.data?.error || 'Image upload failed')
        } finally {
            setIsUploading(false)
        }
    }

    const clearImage = () => {
        setImagePreview('')
        setValue('iconUrl', '')
        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    const mutation = useMutation({
        mutationFn: async (data: any) => {
            if (category) {
                return api.put(`/admin/categories/${category.id}`, data)
            } else {
                return api.post('/admin/categories', data)
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories'] })
            onClose()
        },
    })

    const onSubmit = (data: any) => {
        mutation.mutate(data)
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={category ? 'Edit Category' : 'Create Category'}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Category Name *
                    </label>
                    <input
                        {...register('name', { required: 'Name is required' })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-medium"
                    />
                    {errors.name && <p className="text-red-500 text-sm mt-1">{errors.name.message as string}</p>}
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Description
                    </label>
                    <textarea
                        {...register('description')}
                        rows={3}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-medium"
                    />
                </div>

                {/* Category Image Upload */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Category Image / Icon
                    </label>
                    <input type="hidden" {...register('iconUrl')} />

                    {imagePreview ? (
                        <div className="relative rounded-lg overflow-hidden border border-gray-300 group">
                            <img
                                src={imagePreview}
                                alt="Category preview"
                                className="w-full h-32 object-cover"
                            />
                            <button
                                type="button"
                                onClick={clearImage}
                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-red-500 transition-all opacity-0 group-hover:opacity-100"
                            >
                                <X className="w-4 h-4" />
                            </button>
                            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-3 py-2">
                                <p className="text-xs text-white font-semibold">✓ Image uploaded</p>
                            </div>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            className="w-full h-32 rounded-lg border-2 border-dashed border-gray-300 hover:border-blue-500 hover:bg-blue-50/30 transition-all flex flex-col items-center justify-center gap-2 text-gray-500 hover:text-blue-600 cursor-pointer disabled:opacity-50"
                        >
                            {isUploading ? (
                                <>
                                    <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                                    <span className="text-xs font-semibold">Uploading...</span>
                                </>
                            ) : (
                                <>
                                    <ImagePlus className="w-6 h-6" />
                                    <span className="text-xs font-semibold font-sans">Click to upload category image</span>
                                    <span className="text-[10px] opacity-60">JPEG, PNG, WebP · Max 5MB</span>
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
                        <p className="text-red-500 text-xs mt-1">{uploadError}</p>
                    )}
                </div>

                <div className="flex items-center">
                    <input
                        type="checkbox"
                        {...register('isActive')}
                        className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <label className="ml-2 text-sm text-gray-700 font-medium">
                        Active
                    </label>
                </div>

                <div className="flex gap-3 pt-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition font-medium"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={mutation.isPending}
                        className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 font-medium"
                    >
                        {mutation.isPending ? 'Saving...' : (category ? 'Update' : 'Create')}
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


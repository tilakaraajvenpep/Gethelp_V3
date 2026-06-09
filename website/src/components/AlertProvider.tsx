'use client';

import React, { createContext, useState, useCallback, useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, XCircle, X } from 'lucide-react';

export type AlertType = 'info' | 'success' | 'warning' | 'error';

export interface ShowAlertOptions {
    title: string;
    message: string;
    type?: AlertType;
    autoCloseMs?: number;
}

export interface ShowConfirmOptions {
    title: string;
    message: string;
    type?: AlertType;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
}

export interface ShowToastOptions {
    message: string;
    type?: AlertType;
    durationMs?: number;
}

interface AlertContextType {
    showAlert: (options: ShowAlertOptions) => void;
    showConfirm: (options: ShowConfirmOptions) => void;
    showToast: (options: ShowToastOptions) => void;
}

export const AlertContext = createContext<AlertContextType | undefined>(undefined);

export function AlertProvider({ children }: { children: React.ReactNode }) {
    const [alertState, setAlertState] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        type: AlertType;
    } | null>(null);

    const [confirmState, setConfirmState] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        type: AlertType;
        confirmLabel: string;
        cancelLabel: string;
        onConfirm: () => void | Promise<void>;
        onCancel?: () => void;
    } | null>(null);

    const [toasts, setToasts] = useState<{
        id: string;
        message: string;
        type: AlertType;
    }[]>([]);

    const alertTimeoutRef = useRef<any | null>(null);

    const showAlert = useCallback((options: ShowAlertOptions) => {
        if (alertTimeoutRef.current) {
            clearTimeout(alertTimeoutRef.current);
            alertTimeoutRef.current = null;
        }

        setAlertState({
            isOpen: true,
            title: options.title,
            message: options.message,
            type: options.type || 'info',
        });

        if (options.autoCloseMs) {
            alertTimeoutRef.current = setTimeout(() => {
                setAlertState(null);
            }, options.autoCloseMs);
        }
    }, []);

    const showConfirm = useCallback((options: ShowConfirmOptions) => {
        setConfirmState({
            isOpen: true,
            title: options.title,
            message: options.message,
            type: options.type || 'warning',
            confirmLabel: options.confirmLabel || 'Confirm',
            cancelLabel: options.cancelLabel || 'Cancel',
            onConfirm: options.onConfirm,
            onCancel: options.onCancel,
        });
    }, []);

    const showToast = useCallback((options: ShowToastOptions) => {
        const id = Math.random().toString(36).substring(2, 9);
        setToasts((prev) => [...prev, { id, message: options.message, type: options.type || 'info' }]);

        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, options.durationMs || 3000);
    }, []);

    // Accessibility - Escape key support
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (confirmState?.isOpen) {
                    if (confirmState.onCancel) confirmState.onCancel();
                    setConfirmState(null);
                } else if (alertState?.isOpen) {
                    setAlertState(null);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [alertState, confirmState]);

    const colors = {
        success: {
            text: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/30',
            border: 'border-emerald-100 dark:border-emerald-900/50',
            icon: CheckCircle2,
            btn: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
        },
        error: {
            text: 'text-rose-600 dark:text-rose-400',
            bg: 'bg-rose-50 dark:bg-rose-950/30',
            border: 'border-rose-100 dark:border-rose-900/50',
            icon: XCircle,
            btn: 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
        },
        warning: {
            text: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/30',
            border: 'border-amber-100 dark:border-amber-900/50',
            icon: AlertCircle,
            btn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
        },
        info: {
            text: 'text-[#6C63FF]',
            bg: 'bg-indigo-50 dark:bg-indigo-950/30',
            border: 'border-indigo-100 dark:border-indigo-900/50',
            icon: Info,
            btn: 'bg-[#6C63FF] hover:bg-[#5b54e5] shadow-[#6C63FF]/20'
        }
    };

    return (
        <AlertContext.Provider value={{ showAlert, showConfirm, showToast }}>
            {children}

            {/* Alert Modal */}
            {alertState && (
                <div role="dialog" aria-modal="true" aria-labelledby="alert-title" className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity" onClick={() => setAlertState(null)} />
                    <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 text-center z-10">
                        <div className={`mx-auto w-12 h-12 rounded-full ${colors[alertState.type].bg} ${colors[alertState.type].text} flex items-center justify-center mb-4 border ${colors[alertState.type].border}`}>
                            {React.createElement(colors[alertState.type].icon, { className: 'w-6 h-6' })}
                        </div>
                        <h3 id="alert-title" className="text-lg font-bold text-slate-900 dark:text-white mb-2">{alertState.title}</h3>
                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-6 leading-relaxed whitespace-pre-wrap">{alertState.message}</p>
                        <button
                            onClick={() => setAlertState(null)}
                            className={`w-full py-3 rounded-2xl text-white font-extrabold text-sm uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg ${colors[alertState.type].btn}`}
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            {/* Confirm Modal */}
            {confirmState && (
                <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity" onClick={() => {
                        if (confirmState.onCancel) confirmState.onCancel();
                        setConfirmState(null);
                    }} />
                    <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 text-center z-10">
                        <div className={`mx-auto w-12 h-12 rounded-full ${colors[confirmState.type].bg} ${colors[confirmState.type].text} flex items-center justify-center mb-4 border ${colors[confirmState.type].border}`}>
                            {React.createElement(colors[confirmState.type].icon, { className: 'w-6 h-6' })}
                        </div>
                        <h3 id="confirm-title" className="text-lg font-bold text-slate-900 dark:text-white mb-2">{confirmState.title}</h3>
                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-6 leading-relaxed whitespace-pre-wrap">{confirmState.message}</p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    if (confirmState.onCancel) confirmState.onCancel();
                                    setConfirmState(null);
                                }}
                                className="flex-1 py-3 border border-slate-200 dark:border-slate-800 text-slate-950 dark:text-white font-extrabold text-sm uppercase tracking-wider rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-all hover:scale-[1.02] active:scale-[0.98]"
                            >
                                {confirmState.cancelLabel}
                            </button>
                            <button
                                onClick={async () => {
                                    await confirmState.onConfirm();
                                    setConfirmState(null);
                                }}
                                className={`flex-1 py-3 text-white font-extrabold text-sm uppercase tracking-wider rounded-2xl transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg ${colors[confirmState.type].btn}`}
                            >
                                {confirmState.confirmLabel}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Toasts Container */}
            <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className="pointer-events-auto flex items-center justify-between p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl animate-in slide-in-from-bottom-4 duration-300"
                    >
                        <div className="flex items-center gap-3">
                            <div className={`${colors[toast.type].text}`}>
                                {React.createElement(colors[toast.type].icon, { className: 'w-5 h-5' })}
                            </div>
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">{toast.message}</span>
                        </div>
                        <button
                            onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>
        </AlertContext.Provider>
    );
}

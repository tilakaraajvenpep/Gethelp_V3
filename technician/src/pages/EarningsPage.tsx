import { useState, useEffect } from 'react';
import {
    Loader2, AlertCircle, CheckCircle,
    Clock, IndianRupee, TrendingUp, RefreshCw,
} from 'lucide-react';
import { useTechnicianStore } from '../store/technicianStore';
import apiClient from '../api/client';
import Layout from '../components/Layout';

export default function EarningsPage() {
    const { technician } = useTechnicianStore();
    const [period, setPeriod] = useState('This Week');
    const [loading, setLoading] = useState(true);
    const [markingId, setMarkingId] = useState<string | null>(null);
    const [stats, setStats] = useState({
        totalEarnings: 0,
        platformFeeOwed: 0,
        platformFeePaid: 0,
        jobsCompleted: 0,
        platformFeePercentage: 5,
    });
    const [payouts, setPayouts] = useState<any[]>([]);
    const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);

    useEffect(() => {
        if (!technician) return;
        fetchData();
    }, [technician, period]);

    useEffect(() => {
        setSelectedDayIdx(null);
    }, [period, payouts]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const periodMap: Record<string, string> = {
                'Today': 'today',
                'This Week': 'week',
                'This Month': 'month',
            };
            const [statsRes, payoutsRes] = await Promise.all([
                apiClient.get(`/technicians/${technician?.id}/earnings-stats?period=${periodMap[period]}`),
                apiClient.get(`/technicians/${technician?.id}/payouts`),
            ]);
            setStats(statsRes.data.data);
            setPayouts(payoutsRes.data.data);
        } catch (error) {
            console.error('Error fetching earnings data:', error);
        } finally {
            setLoading(false);
        }
    };

    const markAsPaid = async (payoutId: string) => {
        setMarkingId(payoutId);
        try {
            await apiClient.patch(`/technicians/${technician?.id}/payouts/${payoutId}/complete`);
            await fetchData();
        } catch (error) {
            console.error('Failed to mark payout as paid:', error);
        } finally {
            setMarkingId(null);
        }
    };

    const pendingPayouts = payouts.filter(p => p.status === 'PENDING' || p.status === 'REJECTED');
    const completedPayouts = payouts.filter(p => p.status === 'COMPLETED');

    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayIndexMap = [6, 0, 1, 2, 3, 4, 5];
    const todayColIndex = dayIndexMap[new Date().getDay()];

    const dailyEarnings = [0, 0, 0, 0, 0, 0, 0];
    completedPayouts.forEach(p => {
        try {
            const d = new Date(p.createdAt);
            dailyEarnings[dayIndexMap[d.getDay()]] += p.netAmount || 0;
        } catch {}
    });
    const maxDaily = Math.max(...dailyEarnings, 1000);
    const avgPerJob = stats.jobsCompleted > 0
        ? Math.round(stats.totalEarnings / stats.jobsCompleted) : 0;

    const completedPayoutsToShow = selectedDayIdx !== null
        ? completedPayouts.filter(p => {
            try {
                const d = new Date(p.createdAt);
                return dayIndexMap[d.getDay()] === selectedDayIdx;
            } catch { return false; }
        })
        : completedPayouts;

    const selectedTotalEarned = selectedDayIdx !== null
        ? completedPayoutsToShow.reduce((sum, p) => sum + (p.netAmount || 0), 0)
        : stats.totalEarnings;

    const selectedPlatformFees = selectedDayIdx !== null
        ? completedPayoutsToShow.reduce((sum, p) => sum + (p.platformFee || 0), 0)
        : stats.platformFeePaid;

    const PeriodActions = (
        <div className="flex items-center gap-2">
            <div className="flex bg-white border border-slate-200 p-1 rounded-xl gap-0.5 shadow-sm">
                {['Today', 'This Week', 'This Month'].map(p => (
                    <button
                        key={p}
                        onClick={() => setPeriod(p)}
                        className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${period === p ? 'bg-[#1A56FF] text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        {p}
                    </button>
                ))}
            </div>
            <button
                onClick={fetchData}
                className="w-9 h-9 bg-white border border-slate-200 rounded-xl flex items-center justify-center hover:bg-slate-50 transition-all cursor-pointer"
            >
                <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
            </button>
        </div>
    );

    return (
        <Layout
            title="Earnings"
            subtitle="Track your income, payouts and platform fees"
            actions={PeriodActions}
        >
            <div className="space-y-6">

                {/* ── Hero + Mini Stats ── */}
                <div className="earn-hero">
                    <div className="flex items-start justify-between flex-wrap gap-4">
                        <div>
                            <div className="earn-hero-label">Total Earnings · {period}</div>
                            {loading ? (
                                <div className="flex items-center gap-2 py-2">
                                    <Loader2 className="w-6 h-6 animate-spin text-white/40" />
                                    <span className="text-white/40 font-medium">Loading…</span>
                                </div>
                            ) : (
                                <h2 className="earn-hero-amount">₹{stats.totalEarnings.toLocaleString()}</h2>
                            )}
                            <div className="earn-hero-sub flex items-center gap-1.5 mt-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                                <span>All cashless payouts settled automatically</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 bg-white/10 border border-white/10 rounded-2xl px-4 py-2">
                            <TrendingUp className="w-4 h-4 text-white/70" />
                            <span className="text-white/70 text-sm font-semibold">{period}</span>
                        </div>
                    </div>

                    <div className="earn-mini-grid">
                        <div className="earn-mini">
                            <div className="earn-mini-val">{loading ? '—' : stats.jobsCompleted}</div>
                            <div className="earn-mini-lbl">Jobs Completed</div>
                        </div>
                        <div className="earn-mini">
                            <div className="earn-mini-val">{loading ? '—' : `₹${avgPerJob.toLocaleString()}`}</div>
                            <div className="earn-mini-lbl">Avg per Job</div>
                        </div>
                        <div className="earn-mini">
                            <div className="earn-mini-val">{loading ? '—' : `₹${Math.round(stats.totalEarnings * 0.08).toLocaleString()}`}</div>
                            <div className="earn-mini-lbl">Tips Pool</div>
                        </div>
                    </div>
                </div>

                {/* ── Platform Fee Alert ── */}
                {!loading && stats.platformFeeOwed > 0 && (
                    <div className="bg-amber-50 border border-amber-200/60 rounded-2xl p-5 flex items-center gap-4">
                        <div className="w-11 h-11 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                            <AlertCircle className="w-6 h-6 text-amber-600" />
                        </div>
                        <div className="flex-1">
                            <p className="font-bold text-amber-800">Platform Fee Due: ₹{stats.platformFeeOwed}</p>
                            <p className="text-amber-700 text-sm mt-0.5">
                                {stats.platformFeePercentage || 5}% platform fee must be paid to continue receiving new job requests.
                            </p>
                        </div>
                    </div>
                )}

                {/* ── Two-column grid: Chart + Pending ── */}
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                    {/* Bar Chart */}
                    <div 
                        className="chart-card xl:col-span-2 cursor-default"
                        onClick={() => setSelectedDayIdx(null)}
                    >
                        <div className="chart-title flex items-center justify-between">
                            <span>Daily Earnings Breakdown</span>
                            <div className="flex items-center gap-4 text-xs font-bold text-slate-400">
                                <div className="flex items-center gap-1.5">
                                    <div className="w-3 h-3 rounded bg-[#EEF3FF] border border-[#1A56FF]/20" />
                                    Other days
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <div className="w-3 h-3 rounded bg-[#1A56FF]" />
                                    Today
                                </div>
                            </div>
                        </div>
                        <div className="bar-chart !items-stretch">
                            {weekdays.map((day, idx) => {
                                const amt = dailyEarnings[idx];
                                const heightPct = Math.min(100, Math.max(4, Math.round((amt / maxDaily) * 100)));
                                const isToday = idx === todayColIndex;
                                const isSelected = selectedDayIdx === idx;
                                const hasSelection = selectedDayIdx !== null;
                                return (
                                    <div 
                                        key={day} 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedDayIdx(prev => prev === idx ? null : idx);
                                        }}
                                        className={`bar-col ${isToday ? 'today-col' : ''} h-full justify-end cursor-pointer group transition-all duration-200 ${
                                            hasSelection && !isSelected ? 'opacity-40 hover:opacity-85' : 'opacity-100'
                                        }`}
                                    >
                                        <span className={`bar-val transition-all ${isSelected ? 'scale-110 font-extrabold text-[#1A56FF]' : 'group-hover:scale-105 font-semibold text-slate-500'}`}>
                                            {amt > 0 ? `₹${amt >= 1000 ? `${(amt / 1000).toFixed(1)}k` : amt}` : ''}
                                        </span>
                                        {/* Bar wrapper with defined dimension context */}
                                        <div className={`w-full flex-1 flex flex-col justify-end mb-1 h-0 transition-transform ${isSelected ? 'scale-x-110' : 'group-hover:scale-x-105'}`}>
                                            <div 
                                                className={`bar ${isToday ? 'today' : ''} ${
                                                    isSelected ? 'ring-2 ring-offset-2 ring-[#1A56FF]' : ''
                                                } transition-all duration-300`} 
                                                style={{ height: `${heightPct}%` }}
                                            />
                                        </div>
                                        <span className={`bar-day transition-all ${
                                            isSelected 
                                                ? 'bg-[#1A56FF] text-white px-2.5 py-0.5 rounded-full font-black text-[9px]' 
                                                : isToday 
                                                    ? 'text-[#1A56FF] font-bold' 
                                                    : 'text-slate-400 group-hover:text-slate-600'
                                        }`}>
                                            {day}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Quick Stats Panel */}
                    <div className="glass-card p-6 flex flex-col gap-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-800">
                                {selectedDayIdx !== null ? `${weekdays[selectedDayIdx]} Performance` : 'Performance Summary'}
                            </h3>
                            {selectedDayIdx !== null && (
                                <button 
                                    onClick={() => setSelectedDayIdx(null)}
                                    className="text-[10px] font-black uppercase text-[#1A56FF] hover:underline cursor-pointer"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                        {[
                            { label: 'Total Earned',    value: `₹${selectedTotalEarned.toLocaleString()}`, color: 'text-slate-900',   sub: selectedDayIdx !== null ? `${weekdays[selectedDayIdx]} Net` : period },
                            { label: 'Platform Fees',   value: `₹${selectedPlatformFees.toLocaleString()}`, color: 'text-amber-600', sub: selectedDayIdx !== null ? `${weekdays[selectedDayIdx]} Fees` : 'All time' },
                            { label: 'Net Income',       value: `₹${Math.max(0, selectedTotalEarned - selectedPlatformFees).toLocaleString()}`, color: 'text-emerald-600', sub: 'After fees' },
                        ].map(item => (
                            <div key={item.label} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                                <div>
                                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">{item.label}</div>
                                    <div className="text-[10px] text-slate-300 mt-0.5">{item.sub}</div>
                                </div>
                                {loading
                                    ? <div className="w-16 h-5 bg-slate-200 rounded-lg animate-pulse" />
                                    : <span className={`text-lg font-extrabold ${item.color}`}>{item.value}</span>
                                }
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── Pending Payouts ── */}
                {pendingPayouts.length > 0 && (
                    <div className="glass-card p-6">
                        <div className="flex items-center justify-between mb-5">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-amber-50 rounded-xl flex items-center justify-center">
                                    <Clock className="w-5 h-5 text-amber-500" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800">Pending Fee Payments</h3>
                                    <p className="text-xs text-slate-400 mt-0.5">{pendingPayouts.length} payment{pendingPayouts.length > 1 ? 's' : ''} awaiting submission</p>
                                </div>
                            </div>
                            <button onClick={fetchData} className="text-xs text-[#1A56FF] font-bold cursor-pointer hover:underline flex items-center gap-1">
                                <RefreshCw className="w-3.5 h-3.5" /> Refresh
                            </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                            {pendingPayouts.map((payout) => (
                                <div key={payout.id} className={`rounded-2xl p-5 border ${payout.status === 'REJECTED' ? 'bg-red-50/60 border-red-200/50' : 'bg-amber-50/40 border-amber-100/70'}`}>
                                    {payout.status === 'REJECTED' && (
                                        <div className="mb-3 text-xs text-red-700 bg-red-100/70 border border-red-200/40 rounded-xl p-3 flex items-start gap-2">
                                            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                                            <span>{payout.rejectedReason || 'Payment rejected. Please resubmit.'}</span>
                                        </div>
                                    )}
                                    <div className="flex items-start justify-between mb-4">
                                        <div>
                                            <p className="font-bold text-slate-900 text-sm">
                                                {payout.payment?.booking?.service?.name || 'Service Fee'}
                                            </p>
                                            <p className="text-xs text-slate-400 font-medium mt-1">
                                                {new Date(payout.createdAt).toLocaleDateString()} · #{payout.payment?.booking?.bookingNumber || ''}
                                            </p>
                                        </div>
                                        <div className="text-right flex-shrink-0 ml-3">
                                            <p className="text-amber-700 font-extrabold text-xl">₹{payout.platformFee}</p>
                                            <p className="text-[10px] text-slate-400 font-semibold mt-0.5">{stats.platformFeePercentage || 5}% platform fee</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => markAsPaid(payout.id)}
                                        disabled={markingId === payout.id}
                                        className="w-full py-2.5 bg-[#1A56FF] hover:bg-[#1040CC] text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-md shadow-blue-500/15 transition-all"
                                    >
                                        {markingId === payout.id ? (
                                            <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</>
                                        ) : (
                                            <><IndianRupee className="w-4 h-4" /> Record ₹{payout.platformFee} Payment</>
                                        )}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── Settled Transactions ── */}
                <div className="glass-card p-6">
                    <div className="flex items-center justify-between mb-5">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 bg-emerald-50 rounded-xl flex items-center justify-center">
                                <CheckCircle className="w-5 h-5 text-emerald-500" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">
                                    Settled Transactions {selectedDayIdx !== null ? `(${weekdays[selectedDayIdx]})` : ''}
                                </h3>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    {completedPayoutsToShow.length} completed payout{completedPayoutsToShow.length !== 1 ? 's' : ''}
                                    {selectedDayIdx !== null ? ` for ${weekdays[selectedDayIdx]}` : ''}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            {selectedDayIdx !== null && (
                                <button 
                                    onClick={() => setSelectedDayIdx(null)}
                                    className="text-xs text-[#1A56FF] font-bold cursor-pointer hover:underline"
                                >
                                    Show All Days
                                </button>
                            )}
                            <button onClick={fetchData} className="text-xs text-[#1A56FF] font-bold cursor-pointer hover:underline flex items-center gap-1">
                                <RefreshCw className="w-3.5 h-3.5" /> Refresh
                            </button>
                        </div>
                    </div>

                    {loading && completedPayoutsToShow.length === 0 ? (
                        <div className="flex flex-col items-center py-12 gap-3 text-slate-400">
                            <Loader2 className="w-7 h-7 animate-spin" />
                            <p className="text-sm font-medium">Syncing transactions…</p>
                        </div>
                    ) : completedPayoutsToShow.length === 0 ? (
                        <div className="text-center py-12">
                            <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                <IndianRupee className="w-7 h-7 text-slate-200" />
                            </div>
                            <p className="text-slate-500 font-semibold">No settled transactions yet</p>
                            <p className="text-slate-400 text-sm mt-1">Completed jobs will appear here after settlement</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {completedPayoutsToShow.map((payout) => (
                                <div key={payout.id} className="flex items-center justify-between py-3.5 hover:bg-slate-50 px-3 rounded-xl transition-all -mx-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center flex-shrink-0">
                                            <CheckCircle className="w-5 h-5 text-emerald-500" />
                                        </div>
                                        <div>
                                            <p className="font-bold text-slate-900 text-sm">
                                                {payout.payment?.booking?.service?.name || 'Completed Job'}
                                            </p>
                                            <p className="text-xs text-slate-400 font-medium mt-0.5">
                                                {new Date(payout.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · Settled ✓
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right flex-shrink-0">
                                        <p className="font-extrabold text-slate-900 text-base">+₹{payout.netAmount.toLocaleString()}</p>
                                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">Net payout</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

            </div>
        </Layout>
    );
}

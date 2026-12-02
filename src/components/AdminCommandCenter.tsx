import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, BellRing, Bike, Clock3, MapPin, Package, RefreshCw, Search, ShieldCheck, Utensils, X } from 'lucide-react';
import { command } from '../utils/commandApi';

type Driver = { uid: string; name: string; phone?: string; deliveryStatus: string; rideStatus: string; vehicleType?: string; location?: { lat: number; lng: number }; lastLocationAt?: number };
type Operation = { id: string; version: number; status: string; updatedAt?: string | number; createdAt?: string | number; orderType?: string; requestType?: string; parcelType?: string; parcelSize?: string; diningMode?: string; restaurantId?: string; restaurantName?: string; ownerUid?: string; customerName?: string; customerPhone?: string; riderName?: string; deliveryAddress?: string; destinationAddress?: string; pickupAddress?: string; deliveryArea?: string; deliveryFee?: number; total?: number; totalUsd?: number; assignedDriverId?: string; assignedDriverName?: string; vehicleType?: string; pickupDistanceMeters?: number; deliveryItems?: Array<{ name?: string; quantity?: number }>; items?: Array<{ name?: string; quantity?: number }> };
type Snapshot = { orders: Operation[]; rides: Operation[]; drivers: Driver[]; refreshedAt: number };
type Filter = 'all' | 'food' | 'package' | 'ride';
const activeStatuses: Record<string, string[]> = {
  received: ['preparing', 'cancelled'],
  preparing: ['plating', 'cancelled'],
  plating: ['en-route', 'completed', 'cancelled'],
  'en-route': ['completed', 'cancelled'],
};

const asMillis = (value?: string | number) => typeof value === 'number' ? value : Date.parse(value ?? '') || 0;
const ago = (value?: string | number) => {
  const ms = asMillis(value); if (!ms) return 'Time unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ${minutes % 60}m ago`;
};
const statusName = (value?: string) => (value || 'unknown').replaceAll('_', ' ').replaceAll('-', ' ');
const safeError = (error: any) => {
  const code = String(error?.code ?? '');
  if (code === 'VERSION_CONFLICT' || code === 'RIDE_CHANGED') return 'This item changed. Refresh the Command Center and retry.';
  if (code === 'RIDER_UNAVAILABLE' || code === 'DRIVER_UNAVAILABLE' || code === 'DRIVER_BUSY') return 'That rider is no longer available. Choose another rider.';
  if (code === 'RIDER_TOO_FAR' || code === 'DRIVER_TOO_FAR') return 'That rider is outside the current service area.';
  if (code === 'ALERT_COOLDOWN') return 'A kitchen alert was sent recently. Wait a minute before sending another.';
  if (code === 'FORBIDDEN' || code === 'ADMIN_REQUIRED') return 'Your admin session cannot perform this action.';
  return 'The action could not be completed. Refresh and try again.';
};

export const AdminCommandCenter: React.FC<{ onClose: () => void; embedded?: boolean }> = ({ onClose, embedded = false }) => {
  const [data, setData] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [alertMessages, setAlertMessages] = useState<Record<string, string>>({});
  const [driverSelections, setDriverSelections] = useState<Record<string, string>>({});

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setBusy(true);
    try { setData(await command<Snapshot>('/v1/admin/command-center')); setError(''); }
    catch (e) { setError(safeError(e)); }
    finally { if (!quiet) setBusy(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 20000);
    const onFocus = () => void refresh(true);
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [refresh]);

  const doAction = async (path: string, payload: Record<string, unknown>, success: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await command(path, payload); setNotice(success); await refresh(true); }
    catch (e) { setError(safeError(e)); }
    finally { setBusy(false); }
  };

  const operations = useMemo(() => {
    const rows = [
      ...(filter === 'ride' || filter === 'package' ? [] : (data?.orders ?? []).map(row => ({ ...row, _kind: 'food' as const }))),
      ...(filter === 'food' ? [] : (data?.rides ?? []).map(row => ({ ...row, _kind: row.requestType === 'delivery' ? 'package' as const : 'ride' as const }))),
    ];
    const needle = query.trim().toLowerCase();
    return rows.filter(row => (filter === 'all' || row._kind === filter) && (!needle || [row.id, row.restaurantName, row.customerName, row.deliveryAddress, row.pickupAddress, row.destinationAddress, row.assignedDriverName, row.parcelType].some(value => String(value ?? '').toLowerCase().includes(needle))))
      .sort((a, b) => asMillis(a.createdAt) - asMillis(b.createdAt));
  }, [data, filter, query]);

  const counts = useMemo(() => ({ food: data?.orders.length ?? 0, package: data?.rides.filter(r => r.requestType === 'delivery').length ?? 0, ride: data?.rides.filter(r => r.requestType !== 'delivery').length ?? 0 }), [data]);
  const updateStatus = (row: Operation, next: string) => doAction(`/v1/admin/command-center/orders/${encodeURIComponent(row.id)}/status`, { status: next, expectedVersion: row.version, reason: reasons[row.id] ?? '' }, `Order ${row.id} updated to ${statusName(next)}.`);

  const Container = embedded ? 'section' : 'main';
  return <Container className={embedded ? 'rounded-3xl border border-slate-200 bg-white text-slate-900' : 'min-h-screen bg-[#f4f6f5] text-slate-900'}>
    <header className={embedded ? 'border-b border-slate-200' : 'sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur'}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3"><div className="rounded-xl bg-slate-900 p-2 text-white"><Activity size={19} /></div><div className="min-w-0"><h1 className="truncate text-lg font-black sm:text-xl">Manual Command Center</h1><p className="text-xs text-slate-500">Orders, rider dispatch and kitchen alerts</p></div></div>
        <div className="flex shrink-0 items-center gap-2"><span className="hidden text-xs text-slate-500 sm:inline">Refreshes every 20 seconds</span><button onClick={() => void refresh()} disabled={busy} className="rounded-xl border border-slate-200 p-2.5 hover:bg-slate-50 disabled:opacity-50" aria-label="Refresh"><RefreshCw size={17} className={busy ? 'animate-spin' : ''} /></button><button onClick={onClose} className="rounded-xl border border-slate-200 p-2.5 hover:bg-slate-50" aria-label="Close command center"><X size={17} /></button></div>
      </div>
    </header>
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-7">
      <section className="grid gap-3 sm:grid-cols-3">
        {[{ key: 'food', label: 'Food orders', count: counts.food, Icon: Utensils, tint: 'bg-rose-50 text-rose-700' }, { key: 'package', label: 'Package deliveries', count: counts.package, Icon: Package, tint: 'bg-amber-50 text-amber-700' }, { key: 'ride', label: 'Ride pickups', count: counts.ride, Icon: Bike, tint: 'bg-sky-50 text-sky-700' }].map(({ key, label, count, Icon, tint }) => <button key={key} onClick={() => setFilter(key as Filter)} className={`flex items-center justify-between rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow ${filter === key ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'}`}><span className="flex items-center gap-3"><span className={`rounded-xl p-2.5 ${tint}`}><Icon size={19} /></span><span><span className="block text-sm font-bold">{label}</span><span className="text-xs text-slate-500">Active now</span></span></span><strong className="text-2xl">{count}</strong></button>)}
      </section>
      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><AlertTriangle size={17} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</div>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto">{(['all', 'food', 'package', 'ride'] as Filter[]).map(f => <button key={f} onClick={() => setFilter(f)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold capitalize ${filter === f ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{f === 'all' ? `All (${counts.food + counts.package + counts.ride})` : `${f === 'package' ? 'Packages' : f === 'ride' ? 'Ride pickups' : 'Food'} (${counts[f]})`}</button>)}</div>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 sm:w-72"><Search size={16} className="text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find order, kitchen, customer…" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
      </div>
      {!data && !error && <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">Loading live operations…</div>}
      {data && operations.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><ShieldCheck className="mx-auto mb-2 text-emerald-700" /><h2 className="font-bold">No active work needs attention</h2><p className="mt-1 text-sm text-slate-500">New orders and ride requests appear here automatically.</p></div>}
      <section className="grid gap-4 xl:grid-cols-2">
        {operations.map(row => {
          const key = `${row._kind}:${row.id}`;
          const isRide = row._kind !== 'food';
          const driverOptions = (data?.drivers ?? []).filter(d => (isRide
            ? d.rideStatus === 'available' && d.deliveryStatus !== 'busy'
            : d.deliveryStatus === 'available' && d.rideStatus !== 'busy') && (!isRide || !row.vehicleType || d.vehicleType === row.vehicleType));
          const allowed = (activeStatuses[row.status] ?? []).filter(value => !(row.status === 'plating' && row.diningMode !== 'delivery' && value === 'en-route'));
          const address = isRide ? `${row.pickupAddress || 'Pickup location unavailable'} → ${row.destinationAddress || 'Destination unavailable'}` : `${row.deliveryArea ? `${row.deliveryArea} · ` : ''}${row.deliveryAddress || 'Address unavailable'}`;
          const ageLabel = ago(row.createdAt ?? row.updatedAt);
          const ageMillis = asMillis(row.createdAt ?? row.updatedAt);
          const stale = ageMillis > 0 && Date.now() - ageMillis >= 60 * 60 * 1000;
          return <article key={key} className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${stale ? 'border-amber-300' : 'border-slate-200'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">{isRide ? row.requestType === 'delivery' ? <Package size={15} /> : <Bike size={15} /> : <Utensils size={15} />}{isRide ? row.requestType === 'delivery' ? `${row.parcelSize ?? ''} ${row.parcelType ?? 'package'} delivery` : `${row.vehicleType || 'Vehicle'} pickup` : `${row.orderType || 'food'} order`}</span><span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${stale ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>{statusName(row.status)}</span></div>
            <div className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-extrabold">{isRide ? `Request ${row.id}` : row.restaurantName || 'Kitchen order'}</h2><p className="mt-0.5 text-xs text-slate-500">{isRide ? row.requestType === 'delivery' ? 'Parcel delivery' : 'Ride pickup' : `Order ${row.id}`} · {ageLabel}</p></div><span className="rounded-lg bg-slate-50 px-2.5 py-1 text-sm font-extrabold">${Number(row.totalUsd ?? row.total ?? 0).toFixed(2)}</span></div>
              <div className="flex items-start gap-2 text-sm text-slate-700"><MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" /><span className="line-clamp-2">{address}</span></div>
              <div className="flex items-center justify-between gap-3 text-xs text-slate-500"><span>{row.customerName || row.customerPhone || row.riderName || 'Customer'}{row.customerPhone ? ` · ${row.customerPhone}` : ''}</span><span className="inline-flex items-center gap-1"><Clock3 size={13} /> Updated {ago(row.updatedAt)}</span></div>
              {isRide && row.requestType === 'delivery' && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Parcel: {row.parcelType || 'unspecified'} · {row.parcelSize || 'size not set'}</p>}
              {row.assignedDriverName && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">Rider: {row.assignedDriverName}</p>}
              <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
                {isRide ? <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 sm:col-span-2"><p className="font-bold text-slate-800">Send a driver offer</p><p className="mt-1">The driver must accept the offer in the app. Their availability and location are checked again by the server.</p></div> : <label className="text-xs font-bold text-slate-600">Update food order status<select value="" onChange={e => { if (e.target.value) void updateStatus(row, e.target.value); }} disabled={busy || allowed.length === 0} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"><option value="">Choose a status…</option>{allowed.map(value => <option key={value} value={value}>{statusName(value)}</option>)}</select></label>}
                <label className="text-xs font-bold text-slate-600">Manual action reason<input value={reasons[key] ?? reasons[row.id] ?? ''} onChange={e => setReasons(old => ({ ...old, [key]: e.target.value, [row.id]: e.target.value }))} maxLength={300} placeholder="Required for audit trail" className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label>
                {isRide ? <div className="flex gap-2 sm:col-span-2"><select value={driverSelections[key] ?? ''} onChange={e => setDriverSelections(old => ({ ...old, [key]: e.target.value }))} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Choose available {row.vehicleType || 'driver'}…</option>{driverOptions.map(d => <option key={d.uid} value={d.uid}>{d.name} · {d.vehicleType || 'vehicle'} · GPS {ago(d.lastLocationAt)}</option>)}</select><button disabled={busy || !driverSelections[key] || (reasons[key] ?? '').trim().length < 5} onClick={() => void doAction(`/v1/admin/command-center/rides/${encodeURIComponent(row.id)}/assign`, { driverId: driverSelections[key], expectedVersion: row.version, reason: reasons[key] }, 'Driver offer sent. The rider must accept in app.')} className="shrink-0 rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-bold text-white disabled:opacity-40">Offer</button></div> : row.diningMode !== 'pickup' && row.diningMode !== 'dine-in' && <div className="flex gap-2 sm:col-span-2"><select value={driverSelections[key] ?? ''} onChange={e => setDriverSelections(old => ({ ...old, [key]: e.target.value }))} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Choose available nearby rider…</option>{driverOptions.map(d => <option key={d.uid} value={d.uid}>{d.name} · {d.vehicleType || 'vehicle'} · GPS {ago(d.lastLocationAt)}</option>)}</select><button disabled={busy || !driverSelections[key] || (reasons[key] ?? '').trim().length < 5} onClick={() => void doAction(`/v1/admin/command-center/orders/${encodeURIComponent(row.id)}/assign`, { driverId: driverSelections[key], expectedVersion: row.version, reason: reasons[key] }, 'Rider assigned and customer notified.')} className="shrink-0 rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-bold text-white disabled:opacity-40">Assign</button></div>}
                {!isRide && row.orderType === 'food' && <div className="space-y-2 sm:col-span-2"><input value={alertMessages[key] ?? ''} onChange={e => setAlertMessages(old => ({ ...old, [key]: e.target.value }))} maxLength={240} placeholder="Optional kitchen alert (e.g. please confirm this order)" className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" /><button disabled={busy || (alertMessages[key] ?? '').trim().length < 3 || (reasons[key] ?? '').trim().length < 5} onClick={() => void doAction(`/v1/admin/command-center/orders/${encodeURIComponent(row.id)}/alert`, { message: alertMessages[key], reason: reasons[key] }, 'Kitchen alert sent to active kitchen contacts.')} className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900 disabled:opacity-40"><BellRing size={15} /> Alert kitchen</button></div>}
              </div>
              {row.status === 'driver_notified' && <p className="text-xs font-semibold text-sky-700">Driver response pending — decline or timeout will return the request to matching.</p>}
            </div>
          </article>;
        })}
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Manual actions are version-checked and written to the admin audit log.</span><span>Last refresh: {data?.refreshedAt ? new Date(data.refreshedAt).toLocaleTimeString() : '—'}</span></footer>
    </div>
  </Container>;
};

import React, { useEffect, useState } from 'react';
import { Star, Phone, MessageSquare, MapPin, Navigation, Clock } from 'lucide-react';
import type { DriverRequestItem } from '../types/ride';
const fmtTime=(ts?:number)=>ts?new Date(ts).toLocaleString('en-PK',{hour:'numeric',minute:'2-digit',second:'2-digit',day:'numeric',month:'short'}):'—';
const fmtDur=(ms:number)=>{const s=Math.max(0,Math.floor(ms/1000));return `${Math.floor(s/3600)>0?`${Math.floor(s/3600)} ghante `:''}${Math.floor((s%3600)/60)} minute ${s%60} second`;};
const pkr=(n:number)=>`PKR ${Math.round(n).toLocaleString('en-PK')}`;
export default function DriverAcceptedCustomerCard({request}:{request:DriverRequestItem}){
const [now,setNow]=useState(Date.now()); const completed=request.tripPhase==='completed';
useEffect(()=>{if(completed)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[completed]);
const phone=request.riderPhone||(request as any).customerPhone||(request as any).phone||'';
const photo=request.riderPhotoUrl||(request as any).customerPhotoUrl||(request as any).photoUrl||'';
const fare=request.myBidFare??(request.offeredFare||request.recommendedFare||0);
const pickupAddress=request.pickupAddress||request.pickupName||''; const dropAddress=request.dropAddress||request.dropName||'';
const startTs=request.startedAt||request.acceptedAt||0; const endTs=request.completedAt||0;
const durationMs=startTs?(completed&&endTs?endTs-startTs:now-startTs):0;
const commission=request.commissionDeducted??0; const tax=request.taxDeducted??0;
const driverNet=request.netDriverEarning??Math.max(0,fare-commission-tax);
const hasBreakdown=request.commissionDeducted!==undefined||request.taxDeducted!==undefined||request.netDriverEarning!==undefined;
return(<div className="m-4 rounded-3xl bg-white p-4 shadow-sm border-2 border-emerald-200">
<div className="text-xs font-black uppercase tracking-wide text-emerald-700">{completed?'Ride complete — Poori detail':'Ride accepted — Customer detail'}</div>
<div className="mt-3 flex items-center gap-3">{photo?<img src={photo} alt={request.riderName} className="h-16 w-16 rounded-full object-cover border-2 border-emerald-100"/>:<div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-2xl font-black text-white">{(request.riderName||'C').charAt(0).toUpperCase()}</div>}
<div className="min-w-0 flex-1"><div className="truncate text-lg font-black text-slate-900">{request.riderName}</div>
<div className="mt-0.5 flex items-center gap-1 text-sm font-bold text-slate-600"><Star className="h-4 w-4 fill-amber-400 text-amber-400"/>{(request.riderRating||5).toFixed(1)} rating · {request.riderTrips||0} trips</div>
<div className="mt-0.5 text-base font-black text-emerald-700">Kiraya / Fare: {pkr(fare)}</div></div></div>
<div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-100 p-3">
<div className="flex items-center gap-2 text-sm font-black text-slate-900"><Clock className="h-4 w-4 text-emerald-600"/>{completed?'Ride ka kul time':'Ride timer chal raha hai'}: {startTs?fmtDur(durationMs):'Ride shuru honay par timer chalega'}</div>
<div className="mt-2 grid grid-cols-2 gap-2 text-sm">
<div><div className="text-[11px] font-black uppercase text-slate-500">Ride shuru honay ka time</div><div className="font-bold text-slate-900">{fmtTime(startTs||undefined)}</div></div>
<div><div className="text-[11px] font-black uppercase text-slate-500">Complete honay ka time</div><div className="font-bold text-slate-900">{completed?fmtTime(endTs||undefined):'Abhi chal rahi hai'}</div></div>
<div><div className="text-[11px] font-black uppercase text-slate-500">Kul safar</div><div className="font-bold text-slate-900">{(request.distanceKm||0).toFixed(1)} kilometre</div></div>
<div><div className="text-[11px] font-black uppercase text-slate-500">Kul time laga</div><div className="font-bold text-slate-900">{startTs?fmtDur(durationMs):'—'}</div></div>
</div></div>
<div className="mt-4 space-y-3">
<div className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"/><div><div className="text-xs font-black uppercase tracking-wide text-slate-500">Pickup address — yahan se pick karein</div><div className="text-sm font-bold leading-relaxed text-slate-900">{pickupAddress}</div></div></div>
<div className="flex gap-3"><Navigation className="mt-0.5 h-5 w-5 shrink-0 text-red-500"/><div><div className="text-xs font-black uppercase tracking-wide text-slate-500">Drop address — yahan drop karein</div><div className="text-sm font-bold leading-relaxed text-slate-900">{dropAddress}</div></div></div></div>
{completed && (
<div className="mt-4 border-t border-slate-100 pt-4"><div className="text-xs font-black uppercase tracking-wide text-slate-500">Paisay ki poori tafseel</div>
<div className="mt-2 space-y-1.5 text-sm">
<div className="flex justify-between"><span className="font-semibold text-slate-600">Accept kiya gaya fare (kul kiraya)</span><span className="font-black text-slate-900">{pkr(fare)}</span></div>
<div className="flex justify-between"><span className="font-semibold text-slate-600">Company ko gaya (commission)</span><span className="font-black text-red-600">− {pkr(commission)}</span></div>
<div className="flex justify-between"><span className="font-semibold text-slate-600">Government tax (PRA + WHT + FED)</span><span className="font-black text-red-600">− {pkr(tax)}</span></div>
<div className="flex justify-between border-t border-slate-100 pt-2"><span className="font-black text-slate-900">Driver ko baqaya bache</span><span className="font-black text-emerald-700">{pkr(driverNet)}</span></div>
<div className="flex justify-between text-xs"><span className="font-semibold text-slate-500">Jama check: commission + tax + driver</span><span className="font-bold text-slate-700">{pkr(commission+tax+driverNet)}</span></div>
{!hasBreakdown&&<p className="text-xs font-semibold text-slate-500">Commission/tax ka hisaab Admin rates se calculate nahi mila.</p>}
</div></div>
)}
<div className="mt-4 border-t border-slate-100 pt-4"><div className="text-xs font-black uppercase tracking-wide text-slate-500">Customer phone number</div>
<div className="mt-1 text-lg font-black tracking-wide text-slate-900">{phone||'Number available nahi'}</div>
{phone&&<div className="mt-3 flex gap-3"><a href={`tel:${phone}`} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-black text-white"><Phone className="h-4 w-4"/>Call</a><a href={`sms:${phone}`} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-black text-white"><MessageSquare className="h-4 w-4"/>SMS</a></div>}
</div></div>);}

import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileCheck2,
  Headphones,
  MessageCircle,
  MessageSquare,
  Phone,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DriverDocumentKey, DriverRegistrationData, VehicleId } from '../types/ride';
import { captureVideoFrame, compressImageFile } from '../utils/imageCompress';

export type DriverHubTab = 'register' | 'support';

interface DriverProfileHubProps {
  profile: DriverRegistrationData;
  initialTab: DriverHubTab;
  onUpdateProfile: (next: DriverRegistrationData) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

interface DocSlotConfig {
  key: DriverDocumentKey;
  label: string;
  hint: string;
  capture?: 'user' | 'environment';
}

const CNIC_SLOTS: DocSlotConfig[] = [
  { key: 'cnicFront', label: 'CNIC Front', hint: 'Clear front side', capture: 'environment' },
  { key: 'cnicBack', label: 'CNIC Back', hint: 'Clear back side', capture: 'environment' },
];

const LICENSE_SLOTS: DocSlotConfig[] = [
  { key: 'licenseFront', label: 'License Front', hint: 'Valid driving license', capture: 'environment' },
  { key: 'licenseBack', label: 'License Back', hint: 'Back side details', capture: 'environment' },
];

const VEHICLE_PHOTO_SLOTS: DocSlotConfig[] = [
  { key: 'vehiclePhotoFront', label: 'Vehicle Front', hint: 'Number plate visible', capture: 'environment' },
  { key: 'vehiclePhotoSide', label: 'Vehicle Side', hint: 'Clean side angle', capture: 'environment' },
];

const CATEGORY_VEHICLES: Record<string, string[]> = { Car: ['Suzuki Mehran','Suzuki Alto','Suzuki Cultus','Suzuki Wagon R','Suzuki Swift','Suzuki Bolan','Suzuki Ravi','Suzuki Every','Suzuki APV','Toyota Corolla','Toyota Yaris','Toyota Camry','Toyota Fortuner','Toyota Hilux','Toyota Land Cruiser','Toyota Prado','Toyota Aqua','Toyota Prius','Toyota Vitz','Honda Civic','Honda City','Honda Accord','Honda BR-V','Honda HR-V','Honda CR-V','Honda Vezel','Honda Fit','Kia Picanto','Kia Sportage','Kia Stonic','Kia Sorento','Kia Carnival','Hyundai Tucson','Hyundai Elantra','Hyundai Sonata','Hyundai Santro','Hyundai Shehzore','Changan Alsvin','Changan Karvaan','Changan Oshan X7','Proton Saga','Proton X70','MG HS','MG ZS','Haval Jolion','Haval H6','Daihatsu Cuore','Daihatsu Mira','Daihatsu Move','Nissan Dayz','Nissan Note','Mitsubishi Mirage','FAW V2','FAW XPV','United Bravo','United Alpha','Prince Pearl','Other Car'], 'Auto Rickshaw': ['Qingqi Rickshaw','New Asia Rickshaw','Tez Raftar Rickshaw','United Rickshaw','Road Prince Rickshaw','Super Asia Rickshaw','Metro Rickshaw','Sazgar Rickshaw','Crown Rickshaw','ZXMCO Rickshaw','Other Auto Rickshaw'], Bike: ['Honda CD 70','Honda CD 70 Dream','Honda Pridor','Honda CG 125','Honda CG 125S','Honda CB 125F','Honda CB 150F','Yamaha YBR 125','Yamaha YBR 125G','Yamaha YB 125Z','Yamaha YB 125Z DX','Suzuki GD 110S','Suzuki GS 150','Suzuki GR 150','Suzuki GSX 125','Road Prince 70','Road Prince 125','United US 70','United US 125','Super Power 70','Super Power 125','Unique 70','Unique 125','Metro 70','Metro 125','Hi-Speed 70','Hi-Speed 125','Crown 70','Crown 125','ZXMCO 70','ZXMCO 125','Other Bike'], Courier: ['Honda CD 70 Courier Bike','Honda CG 125 Courier Bike','Yamaha YBR 125 Courier Bike','Suzuki GD 110S Courier Bike','Road Prince Courier Bike','United Courier Bike','Suzuki Bolan Courier Van','Suzuki Ravi Courier Pickup','Suzuki Every Courier Van','Changan Karvaan Courier Van','Hyundai Shehzore Courier Pickup','Toyota Hilux Courier Pickup','Other Courier Vehicle'] }; const CATEGORY_DOCUMENTS: Record<string, string[]> = { Car: ['CNIC Front & Back','Valid Driving License (Car) Front & Back','Vehicle Registration Smart Card / Registration Book','Vehicle Fitness Certificate (commercial use)','Route Permit (commercial use)','Vehicle Insurance','Car Front Photo (number plate visible)','Car Side Photo','Driver Live Photo (Live Selfie)','Live Photo Holding Licence Card','Live Photo With Vehicle'], 'Auto Rickshaw': ['CNIC Front & Back','Valid Driving License (Rickshaw) Front & Back','Rickshaw Registration Smart Card / Registration Book','Rickshaw Fitness Certificate','Route Permit','Vehicle Insurance','Auto Rickshaw Front Photo (number plate visible)','Auto Rickshaw Side Photo','Driver Live Photo (Live Selfie)','Live Photo Holding Licence Card','Live Photo With Vehicle'], Bike: ['CNIC Front & Back','Valid Motorcycle Driving License Front & Back','Bike Registration Smart Card / Registration Book','Vehicle Insurance','Bike Front Photo (number plate visible)','Bike Side Photo','Driver Live Photo (Live Selfie)','Live Photo Holding Licence Card','Live Photo With Vehicle'], Courier: ['CNIC Front & Back','Valid Driving License Front & Back','Courier Vehicle Registration Smart Card / Registration Book','Vehicle Fitness Certificate (commercial use)','Route Permit (commercial use)','Vehicle Insurance','Courier Vehicle Front Photo (number plate visible)','Courier Vehicle Side Photo','Driver Live Photo (Live Selfie)','Live Photo Holding Licence Card','Live Photo With Vehicle'] }; const SUPPORT_PHONE = '03081467153';

export function DriverProfileHub({
  profile,
  initialTab,
  onUpdateProfile,
  onBack,
  onNotify,
}: DriverProfileHubProps) {
  const [vehicleStep, setVehicleStep] = useState(1); const [vehicleCategory, setVehicleCategory] = useState(''); const [categoryVehicleName, setCategoryVehicleName] = useState(''); const [vehicleClassName, setVehicleClassName] = useState(''); const [vehicleModelYear, setVehicleModelYear] = useState(''); const [vehiclePlate, setVehiclePlate] = useState(''); const [vehicleCityToCity, setVehicleCityToCity] = useState(false); const [activeTab, setActiveTab] = useState<DriverHubTab>(initialTab);
  const [draft, setDraft] = useState<DriverRegistrationData>(profile);
  const [uploadingKey, setUploadingKey] = useState<DriverDocumentKey | null>(null);

  // Live front-camera selfie state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleOpenLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera not available in this browser — use Upload Selfie below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission blocked — please allow camera or tap Take / Upload Selfie.');
    }
  };

  const handleCaptureSelfie = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, 480, 0.78);
    if (!dataUrl) {
      onNotify('Could not capture selfie — please try again');
      return;
    }
    const next: DriverRegistrationData = {
      ...draft,
      documents: { ...draft.documents, liveSelfie: dataUrl },
    };
    setDraft(next);
    onUpdateProfile(next);
    stopCamera();
    onNotify('Live driver selfie captured and saved');
  };

  const handleFileChange = async (key: DriverDocumentKey, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please choose a valid image file');
      return;
    }

    setUploadingKey(key);
    try {
      const compressed = await compressImageFile(file, 640, 0.7);
      const next: DriverRegistrationData = {
        ...draft,
        documents: { ...draft.documents, [key]: compressed },
      };
      setDraft(next);
      onUpdateProfile(next);
      onNotify('Document photo saved');
    } catch {
      onNotify('Could not process image — try a smaller photo');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleRemoveDoc = (key: DriverDocumentKey) => {
    const nextDocs = { ...draft.documents };
    delete nextDocs[key];
    const next: DriverRegistrationData = {
      ...draft,
      documents: nextDocs,
      registrationStatus: 'draft',
    };
    setDraft(next);
    onUpdateProfile(next);
  };

  const handleFieldChange = <K extends keyof DriverRegistrationData>(
    key: K,
    value: DriverRegistrationData[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  // Mandatory 5-section verification checklist
  const hasCnic = Boolean(draft.documents.cnicFront && draft.documents.cnicBack);
  const hasLicense = Boolean(draft.documents.licenseFront && draft.documents.licenseBack);
  const hasVehiclePhotos = Boolean(
    draft.documents.vehiclePhotoFront && draft.documents.vehiclePhotoSide
  );
  const hasVehicleDoc = Boolean(draft.documents.vehicleDocument);
  const hasLiveSelfie = Boolean(draft.documents.liveSelfie);

  const checklist = [
    { id: 'cnic', label: 'Shanakhti Card (CNIC Front & Back)', done: hasCnic },
    { id: 'license', label: 'Driving License (Front & Back)', done: hasLicense },
    { id: 'vehiclePhotos', label: 'Gadi ki Tasveerein (Front & Side)', done: hasVehiclePhotos },
    { id: 'vehicleDoc', label: 'Gadi ke Documents (Registration)', done: hasVehicleDoc },
    { id: 'selfie', label: 'Live Driver Selfie (Lazmi)', done: hasLiveSelfie },
  ];
  const completedCount = checklist.filter((c) => c.done).length;
  const allDocsComplete = completedCount === checklist.length;

  const handleSubmitRegistration = () => {
    if (!draft.fullName.trim() || !draft.phone.trim() || !draft.plateNumber.trim()) {
      onNotify('Please enter Name, Phone number, and Vehicle Plate number');
      return;
    }
    if (!allDocsComplete) {
      onNotify(`Please complete all 5 required documents (${completedCount}/5 done)`);
      return;
    }
    const next: DriverRegistrationData = {
      ...draft,
      registrationStatus: 'submitted',
      submittedAt: Date.now(),
    };
    setDraft(next);
    onUpdateProfile(next);
    onNotify('Online registration submitted! All required documents saved.');
  };

  const renderUploadSlot = (slot: DocSlotConfig) => {
    const src = draft.documents[slot.key];
    const isBusy = uploadingKey === slot.key;

    return (
      <div
        key={slot.key}
        className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-2.5"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-slate-800">{slot.label}</span>
          {src && (
            <button
              type="button"
              onClick={() => handleRemoveDoc(slot.key)}
              aria-label={`Remove ${slot.label}`}
              className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {src ? (
          <div className="relative mt-2 h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
            <img
              src={src}
              alt={slot.label}
              className="h-full w-full object-cover"
            />
          </div>
        ) : (
          <div className="mt-2 flex h-24 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-2 text-center">
            <Upload className="h-4 w-4 text-slate-400" />
            <span className="mt-1 text-[10px] text-slate-500">{slot.hint}</span>
          </div>
        )}

        <label className="mt-2 flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-900 hover:text-[#A7F432]">
          <Camera className="h-3 w-3" />
          {isBusy ? 'Saving…' : src ? 'Replace' : 'Upload Photo'}
          <input
            type="file"
            accept="image/*"
            capture={slot.capture}
            onChange={(e) => handleFileChange(slot.key, e)}
            className="sr-only"
          />
        </label>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Requests
        </button>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'register'
                ? 'bg-slate-900 text-[#A7F432]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Docs &amp; Register
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('support');
            }}
            className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'support'
                ? 'bg-slate-900 text-[#A7F432]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Support &amp; SMS
          </button>
        </div>
      </div>

      {activeTab === 'register' ? (
        <div className="space-y-4">
          <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
<button type="button" onClick={() => onNotify('Wallet: open Wallet from the driver side menu.')} className="flex w-full items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-left text-sm font-black text-slate-900">Wallet<span className="text-xs font-bold text-slate-400"></span></button>
<button type="button" onClick={() => onNotify('My vehicles: add your vehicle documents below.')} className="flex w-full items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-left text-sm font-black text-slate-900">My vehicles<span className="text-xs font-bold text-slate-400"></span></button>
<button type="button" onClick={() => setActiveTab('register')} className="flex w-full items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-left text-sm font-black text-slate-900">Change documents<span className="text-xs font-bold text-slate-400"></span></button>
<button type="button" onClick={() => onNotify('Verification: complete CNIC, license and selfie documents below.')} className="flex w-full items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-left text-sm font-black text-slate-900">Verification<span className="text-xs font-bold text-slate-400"></span></button>
<div className="flex w-full items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 font-black text-slate-900">City<input defaultValue="" placeholder="" aria-label="City" className="w-32 bg-transparent text-right text-sm font-bold outline-none" /></div>
</div>
<div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
<div className="mb-2 flex items-center justify-between"><span className="text-xs font-black text-slate-900">My vehicles</span><span className="text-[10px] font-bold text-slate-400">Step {vehicleStep}/4</span></div>
<div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4"><h3 className="text-lg font-black text-slate-900">Driver Category Select Karein</h3><p className="text-xs font-semibold text-slate-600">Car, Auto Rickshaw, Bike ya Courier — apni category chunein. Sirf model 2005 se upar (2006 ya naya) vehicle qabool hoga.</p><div className="mt-3 grid grid-cols-2 gap-2">{['Car','Auto Rickshaw','Bike','Courier'].map((cat) => (<button key={cat} type="button" onClick={() => { setVehicleCategory(cat); setCategoryVehicleName(''); }} className={vehicleCategory === cat ? 'min-h-[52px] rounded-2xl bg-emerald-600 px-3 py-3 text-base font-black text-white shadow' : 'min-h-[52px] rounded-2xl bg-white px-3 py-3 text-base font-black text-slate-800 border border-slate-200'}>{cat}</button>))}</div>{vehicleCategory && CATEGORY_VEHICLES[vehicleCategory] && (<div className="mt-3 space-y-3"><label className="block text-xs font-black uppercase tracking-wide text-slate-600">{vehicleCategory} Vehicle Naam / Model</label><select value={categoryVehicleName} onChange={(e) => setCategoryVehicleName(e.target.value)} className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-sm font-bold"><option value="">Vehicle select karein</option>{CATEGORY_VEHICLES[vehicleCategory].map((v) => (<option key={v} value={v}>{v}</option>))}</select>{vehicleCategory === 'Car' && (<div><label className="block text-xs font-black uppercase tracking-wide text-slate-600">Vehicle Class</label><select value={vehicleClassName} onChange={(e) => setVehicleClassName(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-sm font-bold"><option value="">Class select karein</option><option value="Economy">Economy</option><option value="Comfort">Comfort</option><option value="Business">Business</option></select><p className="mt-2 rounded-2xl bg-amber-100 p-3 text-sm font-black text-amber-900">Comfort Policy: Comfort gaadi sirf model 2016 ya us se upar ki leni hai. model 2016 se neeche ki gaadi Comfort mein nahi leni — woh Economy class mein register hogi.</p>{vehicleClassName === 'Comfort' && (<p className="mt-2 rounded-2xl bg-red-100 p-3 text-sm font-black text-red-800">Comfort select ho gaya: gaadi ka model 2016 ya us se upar hona lazmi hai, 2020 se neeche Comfort qabool nahi.</p>)}<p className="mt-2 rounded-2xl bg-blue-100 p-3 text-sm font-black text-blue-900">Business Policy: Business class mein badi gaadiyan lagengi, jaise Toyota aur Honda ki badi gaadiyan (Corolla, Camry, Fortuner, Hilux, Land Cruiser, Prado, Civic, Accord, BR-V, HR-V, CR-V waghera). Business ke liye model 2016 ya us se upar hona chahiye — 2016 se upar wali badi gaadi Business mein lag jayegi, 2016 se neeche Business nahi leni.</p>{vehicleClassName === 'Business' && (<p className="mt-2 rounded-2xl bg-red-100 p-3 text-sm font-black text-red-800">Business select ho gaya: badi gaadi (Toyota/Honda waghera) aur model 2016 ya us se upar hona lazmi hai.</p>)}</div>)}<div className="rounded-2xl bg-white p-3"><p className="text-sm font-black text-slate-900">{vehicleCategory} Documents (Sarkari Policy)</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-semibold text-slate-700">{CATEGORY_DOCUMENTS[vehicleCategory].map((d) => (<li key={d}>{d}</li>))}</ul><div className="mt-3 grid gap-2"><label className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-black text-slate-800">Licence Pakdi Hui Live Tasveer<input type="file" accept="image/*" capture="user" className="mt-2 block w-full text-xs font-semibold" /></label><label className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-black text-slate-800">Gaadi Ke Saath Live Tasveer<input type="file" accept="image/*" capture="environment" className="mt-2 block w-full text-xs font-semibold" /></label></div><p className="mt-2 text-xs font-semibold text-slate-500">Licence card, gaadi documents, gaadi tasveerein aur driver live tasveer neeche wale fields mein bhi upload karein. Model 2005 se upar (2006 ya naya) hona chahiye.</p></div></div>)}</div> {vehicleStep === 1 && (<div><label className="mb-1 block text-[11px] font-black text-slate-600">Vehicle category</label><select value={vehicleCategory} onChange={(e) => setVehicleCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold outline-none"><option value=""></option>{['Suzuki Mehran','Suzuki Cultus','Suzuki Wagon R','Suzuki Alto','Suzuki Bolan','Suzuki Ravi','Suzuki Swift','Suzuki Jimny','Suzuki APV','Toyota Corolla','Toyota Yaris','Toyota Camry','Toyota Fortuner','Toyota Hilux','Toyota Hiace','Honda City','Honda Civic','Honda BR-V','Honda HR-V','Honda CR-V','Honda Accord','Kia Picanto','Kia Sportage','Kia Sorento','Kia Stonic','Kia Carnival','Hyundai Tucson','Hyundai Elantra','Hyundai Sonata','Hyundai Santa Fe','Hyundai Porter','Changan Alsvin','Changan Karvaan','Changan M9','Changan Oshan X7','MG HS','MG ZS','Haval H6','Haval Jolion','Proton Saga','Proton X70','Prince Pearl','DFSK Glory','United Bravo','United Alpha','Rickshaw','Moto Bike','Loader','City to City'].map((car) => <option key={car} value={car}>{car}</option>)}</select></div>)}
{vehicleStep === 2 && (<div><label className="mb-1 block text-[11px] font-black text-slate-600">Model year (2005+)</label><select value={vehicleModelYear} onChange={(e) => setVehicleModelYear(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold outline-none"><option value=""></option>{Array.from({ length: 21 }, (_, i) => String(2006 + i)).map((year) => <option key={year} value={year}>{year}</option>)}</select></div>)}
{vehicleStep === 3 && (<div><label className="mb-1 block text-[11px] font-black text-slate-600">Number plate</label><input value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())} placeholder="" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold uppercase outline-none" /></div>)}
{vehicleStep === 4 && (<div className="space-y-2"><button type="button" onClick={() => setVehicleCityToCity((v) => !v)} className={vehicleCityToCity ? 'w-full rounded-xl bg-lime-400 px-3 py-2 text-xs font-black text-black' : 'w-full rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-900'}>City to City option {vehicleCityToCity ? 'ON' : 'OFF'}</button><p className="text-[11px] font-bold text-slate-500">{vehicleCategory} {vehicleModelYear} {vehiclePlate}</p></div>)}
<div className="mt-3 flex justify-between gap-2"><button type="button" disabled={vehicleStep === 1} onClick={() => setVehicleStep((s) => Math.max(1, s - 1))} className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-900 disabled:opacity-40">Back</button>{vehicleStep < 4 ? <button type="button" onClick={() => setVehicleStep((s) => Math.min(4, s + 1))} className="rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white">Next</button> : <button type="button" onClick={() => onNotify('Vehicle saved: ' + vehicleCategory + ' ' + vehicleModelYear + ' ' + vehiclePlate + (vehicleCityToCity ? ' City to City' : ''))} className="rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-black">Save</button>}</div>
</div>
{/* Legal & Security Warning Notice */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <strong>⚠️ Qanooni Intibah:</strong> Fake registrations ya jhuthi documents par sakht qanooni karvayi ho sakti hai.
          </div>

          {/* Status Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-emerald-700">
                  Welcome to Arifwala
                </p>
                <h2 className="mt-0.5 font-display text-base font-bold text-slate-900">
                  Online Driver Registration
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  CNIC, Driving License, Vehicle photos, Vehicle documents &amp; Live Selfie are mandatory.
                </p>
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  draft.registrationStatus === 'submitted' ||
                  draft.registrationStatus === 'verified'
                    ? 'bg-[#ECFCCB] text-emerald-900'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {draft.registrationStatus === 'verified'
                  ? 'Verified'
                  : draft.registrationStatus === 'submitted'
                  ? 'Submitted'
                  : `${completedCount}/5 Ready`}
              </span>
            </div>

            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      item.done ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                  <span className={item.done ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Driver Personal & Vehicle Info */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Driver &amp; Vehicle Details
              </h3>
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Model 2005+ Required
              </span>
            </div>

            {/* Vehicle Model & Cancellation Warning Notice */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900 space-y-1">
              <p className="font-bold">🚗 Vehicle Policy (Model 2005 ya is se latest / Nayi Gadi):</p>
              <p>Tamam registered gadiyan Model 2005 ya is se oopar (latest model) ki honi chahiyein. Purani ya kharab halat ki gadi accept nahi ki jayegi.</p>
              <p className="pt-1 font-bold">⚠️ Ride Cancellation Warning &amp; Jurmana (Penalty Policy):</p>
              <p>Ride accept karne ke baad be-waja cancel karne par <strong>Rs. 200 jurmana (penalty)</strong> wallet balance se deduct hoga aur baar-baar cancel karne par driver account block ho sakta hai.</p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="drv-name" className="block text-[11px] font-medium text-slate-500">
                  Full Name *
                </label>
                <input
                  id="drv-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder="e.g. Bilal Ahmed"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-phone" className="block text-[11px] font-medium text-slate-500">
                  Mobile Number *
                </label>
                <input
                  id="drv-phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="+92 300 1234567"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-cnic" className="block text-[11px] font-medium text-slate-500">
                  CNIC Number
                </label>
                <input
                  id="drv-cnic"
                  type="text"
                  value={draft.cnicNumber}
                  onChange={(e) => handleFieldChange('cnicNumber', e.target.value)}
                  placeholder="36401-1234567-1"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-lic" className="block text-[11px] font-medium text-slate-500">
                  License Number
                </label>
                <input
                  id="drv-lic"
                  type="text"
                  value={draft.licenseNumber}
                  onChange={(e) => handleFieldChange('licenseNumber', e.target.value)}
                  placeholder="PK-SWL-2026-441"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="drv-veh-type" className="block text-[11px] font-medium text-slate-500">
                  Service Type
                </label>
                <select
                  id="drv-veh-type"
                  value={draft.vehicleType}
                  onChange={(e) => handleFieldChange('vehicleType', e.target.value as VehicleId)}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                >
                  <option value="mini">Ride Economy (Car)</option>
                  <option value="sedan">Ride Comfort (Car)</option>
                  <option value="auto">Rickshaw</option>
                  <option value="moto">Moto Bike</option>
                  <option value="freight">Loader / Courier</option>
                  <option value="intercity">City to City AC</option>
                </select>
              </div>
              <div>
                <label htmlFor="drv-plate" className="block text-[11px] font-medium text-slate-500">
                  Number Plate *
                </label>
                <input
                  id="drv-plate"
                  type="text"
                  value={draft.plateNumber}
                  onChange={(e) => handleFieldChange('plateNumber', e.target.value)}
                  placeholder="ARF 24 8812"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold uppercase text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="drv-model" className="block text-[11px] font-medium text-slate-500">
                  Vehicle Model &amp; Color (Model 2005 or Latest)
                </label>
                <input
                  id="drv-model"
                  type="text"
                  value={draft.vehicleModel}
                  onChange={(e) => handleFieldChange('vehicleModel', e.target.value)}
                  placeholder="Suzuki WagonR 2018 AC · White"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {/* 1. Mandatory Live Driver Selfie */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Driver Live Selfie (Lazmi)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Clear face photo taken live for verification &amp; profile icon.
                </p>
              </div>
              {hasLiveSelfie && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
            </div>

            {cameraOpen ? (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-xl border border-slate-900 bg-slate-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-52 w-full -scale-x-100 object-cover"
                  />
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Close camera"
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureSelfie}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Capture Live Photo
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100">
                  {draft.documents.liveSelfie ? (
                    <img
                      src={draft.documents.liveSelfie}
                      alt="Driver live selfie"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Camera className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleOpenLiveCamera}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Open Live Camera
                  </button>

                  <label className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Selfie
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={(e) => handleFileChange('liveSelfie', e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}

            {cameraError && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                {cameraError}
              </p>
            )}
          </div>

          {/* 2. Shanakhti Card (CNIC) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Shanakhti Card (CNIC) *
              </h3>
              {hasCnic && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CNIC_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 3. Driving License */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Driving License *
              </h3>
              {hasLicense && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {LICENSE_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 4. Vehicle Photos */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Gadi ki Tasveerein (Vehicle Photos) *
              </h3>
              {hasVehiclePhotos && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {VEHICLE_PHOTO_SLOTS.map(renderUploadSlot)}
            </div>
          </div>

          {/* 5. Vehicle Documents */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Gadi ke Documents (Smart Card / Copy) *
              </h3>
              {hasVehicleDoc && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>
            {renderUploadSlot({
              key: 'vehicleDocument',
              label: 'Registration Document',
              hint: 'Smart card or registration book',
              capture: 'environment',
            })}
          </div>

          {/* Submit CTA */}
          <button
            type="button"
            onClick={handleSubmitRegistration}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4" />
            {draft.registrationStatus === 'submitted'
              ? 'Update Online Registration'
              : `Submit Online Registration (${completedCount}/5)`}
          </button>
        </div>
      ) : (
        /* Support & SMS View */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-[#A7F432]">
                <Headphones className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Driver Support &amp; Helpline
                </h2>
                <p className="text-xs text-slate-500">
                  Arifwala PK 24/7 registration, payment &amp; courier helpdesk
                </p>
              </div>
            </div>

            <a
              href={`https://wa.me/${SUPPORT_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
                `Assalam-o-Alaikum Arifwala PK Driver Support! Name: ${
                  draft.fullName || 'Driver'
                }, Phone: ${draft.phone || 'N/A'}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-[#1ebe5d]"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={2.4} />
              WhatsApp Driver Support
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`tel:${SUPPORT_PHONE}`}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition-colors hover:bg-slate-800"
              >
                <Phone className="h-4 w-4 text-[#A7F432]" />
                Call Helpline
              </a>
              <a
                href={`sms:${SUPPORT_PHONE}?body=${encodeURIComponent(
                  `Assalam-o-Alaikum Arifwala Driver Support (${draft.fullName || 'Driver'})`
                )}`}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-3 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F]"
              >
                <MessageSquare className="h-4 w-4" />
                Open SMS App
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { LifeBuoy, MessageSquare, Mic, PhoneCall, ShieldCheck, Square, X } from 'lucide-react';

interface SafetyPanelProps { open: boolean; onClose: () => void; onNotify: (msg: string) => void; role: 'Driver' | 'Customer'; onOpenSupport?: () => void; }

export default function SafetyPanel({ open, onClose, onNotify, role, onOpenSupport }: SafetyPanelProps) {
  const [autoRecording, setAutoRecording] = useState(true);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [locationText, setLocationText] = useState('Location will be added to the SMS when available.');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const stopRecording = () => { if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop(); };

  const startRecording = async () => {
    if (recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setAudioUrl(URL.createObjectURL(blob));
        setRecording(false);
        streamRef.current?.getTracks().forEach((track) => track.stop());
        onNotify('Safety audio recording saved. You can play it below.');
      };
      recorder.start();
      setSeconds(0);
      setRecording(true);
      onNotify(role + ' city ride audio recording started.');
    } catch {
      onNotify('Microphone permission is needed for safety audio recording. Please allow microphone access.');
    }
  };

  useEffect(() => {
    if (!open) { stopRecording(); return; }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocationText('Live location: https://maps.google.com/?q=' + pos.coords.latitude + ',' + pos.coords.longitude),
        () => setLocationText('Location permission is off. SMS will be sent without live location.'),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
    if (autoRecording) { void startRecording(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  if (!open) return null;
  const timeText = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  const smsBody = encodeURIComponent('Emergency! I need help. I am a BidDrive ' + role + ' on a city ride. ' + locationText);

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-3 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[#111827] p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xl font-black"><ShieldCheck className="text-lime-300" /> Safety</div>
            <p className="mt-1 text-xs text-slate-300">{role} safety for city rides. Support, emergency call, audio recording and SMS in one place.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Safety" className="rounded-full bg-white/10 p-2"><X size={18} /></button>
        </div>

        {role === 'Customer' && (
          <button type="button" onClick={() => { if (onOpenSupport) { onClose(); onOpenSupport(); } else { onNotify('BidDrive Support: please describe your safety issue. Support will help you on this ride.'); } }} className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-white/10 p-4 text-left font-bold hover:bg-white/15 cursor-pointer">
            <LifeBuoy className="text-lime-300" /> Message Support <span className="ml-auto text-xs font-semibold text-slate-300">24/7 in-app</span>
          </button>
        )}

        <a href="tel:15" className="mb-3 flex w-full items-center gap-3 rounded-2xl bg-red-600 p-4 font-black text-white">
          <PhoneCall /> Emergency Call 15 <span className="ml-auto text-xs">Police</span>
        </a>

        <div className="mb-3 rounded-2xl bg-white/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-black">Auto audio recording</div>
              <div className="text-xs text-slate-300">{role} city ride recording starts automatically when Safety opens.</div>
            </div>
            <button type="button" onClick={() => setAutoRecording((value) => !value)} className={autoRecording ? 'rounded-full bg-lime-400 px-3 py-1 text-xs font-black text-black' : 'rounded-full bg-white/15 px-3 py-1 text-xs font-black'}>{autoRecording ? 'ON' : 'OFF'}</button>
          </div>
          <button type="button" onClick={() => (recording ? stopRecording() : void startRecording())} className={recording ? 'mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-red-600 text-white shadow-lg' : 'mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-lime-400 text-black shadow-lg'} aria-label={recording ? 'Stop audio recording' : 'Start audio recording'}>
            {recording ? <Square size={30} /> : <Mic size={34} />}
          </button>
          <div className="mt-2 text-center text-sm font-black">{recording ? 'Recording ' + timeText : 'Tap mic to record'}</div>
          {audioUrl && <audio controls src={audioUrl} className="mt-3 w-full" />}
        </div>

        <a href={'sms:?&body=' + smsBody} className="flex w-full items-center gap-3 rounded-2xl bg-sky-600 p-4 font-black text-white">
          <MessageSquare /> Send Emergency SMS
        </a>
        <p className="mt-3 text-xs leading-5 text-slate-300">{locationText}</p>
      </div>
    </div>
  );
}

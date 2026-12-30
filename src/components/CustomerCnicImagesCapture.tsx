import { ChangeEvent, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import { compressImageFile } from '../utils/imageCompress';

interface CustomerCnicImagesCaptureProps {
  frontDataUrl?: string;
  backDataUrl?: string;
  onFrontChange: (dataUrl: string | undefined) => void;
  onBackChange: (dataUrl: string | undefined) => void;
  frontError?: string;
  backError?: string;
  onNotify?: (msg: string) => void;
}

/**
 * Mandatory CNIC Card Front & Back capture/upload fields for customer signup.
 * Privacy: images are strictly for Admin review and must never be attached to
 * rides, bookings, or driver/public-facing profiles.
 */
export function CustomerCnicImagesCapture({
  frontDataUrl,
  backDataUrl,
  onFrontChange,
  onBackChange,
  frontError,
  backError,
  onNotify,
}: CustomerCnicImagesCaptureProps) {
  const [processingSlot, setProcessingSlot] = useState<'front' | 'back' | null>(null);
  const [slotReadError, setSlotReadError] = useState<{ front?: string; back?: string }>({});

  const bothReady = Boolean(frontDataUrl && backDataUrl);

  const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB limit

  const handleFileChange = async (
    slot: 'front' | 'back',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setSlotReadError((prev) => ({
        ...prev,
        [slot]: 'Please select a valid image file (JPG, PNG, or WebP).',
      }));
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSlotReadError((prev) => ({
        ...prev,
        [slot]: 'Image file is too large (maximum 10MB). Please select a smaller photo.',
      }));
      return;
    }

    setSlotReadError((prev) => ({ ...prev, [slot]: undefined }));
    setProcessingSlot(slot);
    try {
      const compressed = await compressImageFile(file, 720, 0.72);

      // Verify that Front and Back are distinct images
      if (slot === 'back' && frontDataUrl && compressed === frontDataUrl) {
        setSlotReadError((prev) => ({
          ...prev,
          back: 'CNIC Front and Back photos cannot be the same image. Please upload a separate photo of the back side.',
        }));
        onNotify?.('Error: Front and Back photos cannot be the same image');
        return;
      }

      if (slot === 'front' && backDataUrl && compressed === backDataUrl) {
        setSlotReadError((prev) => ({
          ...prev,
          front: 'CNIC Front and Back photos cannot be the same image. Please upload a separate photo of the front side.',
        }));
        onNotify?.('Error: Front and Back photos cannot be the same image');
        return;
      }

      if (slot === 'front') {
        onFrontChange(compressed);
        onNotify?.('CNIC Card Front photo saved');
      } else {
        onBackChange(compressed);
        onNotify?.('CNIC Card Back photo saved');
      }
    } catch {
      setSlotReadError((prev) => ({
        ...prev,
        [slot]: 'Could not process image — please try another photo.',
      }));
    } finally {
      setProcessingSlot(null);
    }
  };

  const slots: Array<{
    slot: 'front' | 'back';
    inputId: string;
    label: string;
    url?: string;
    error?: string;
    onClear: () => void;
  }> = [
    {
      slot: 'front',
      inputId: 'cust-cnic-front-input',
      label: 'CNIC Card Front *',
      url: frontDataUrl,
      error: slotReadError.front || frontError,
      onClear: () => {
        setSlotReadError((prev) => ({ ...prev, front: undefined }));
        onFrontChange(undefined);
      },
    },
    {
      slot: 'back',
      inputId: 'cust-cnic-back-input',
      label: 'CNIC Card Back *',
      url: backDataUrl,
      error: slotReadError.back || backError,
      onClear: () => {
        setSlotReadError((prev) => ({ ...prev, back: undefined }));
        onBackChange(undefined);
      },
    },
  ];

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-neutral-700 dark:bg-neutral-800/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-800 dark:text-neutral-100">
          CNIC Card Photos (Front &amp; Back) *
        </span>
        {bothReady ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-[#A7F432]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Both Ready
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
            Required
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {slots.map(({ slot, inputId, label, url, error, onClear }) => (
          <div
            key={slot}
            className={`flex flex-col rounded-xl border bg-white p-2.5 dark:bg-neutral-900 ${
              error
                ? 'border-red-400 dark:border-red-700'
                : url
                ? 'border-emerald-400 dark:border-emerald-700'
                : 'border-slate-200 dark:border-neutral-700'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor={inputId}
                className="truncate text-[10px] font-bold text-slate-800 dark:text-neutral-100"
              >
                {label}
              </label>
              {url && (
                <button
                  type="button"
                  onClick={onClear}
                  aria-label={`Remove ${label.replace(' *', '')}`}
                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {url ? (
              <img
                src={url}
                alt={label.replace(' *', '')}
                className="mt-2 h-22 w-full rounded-lg border border-emerald-500/40 bg-slate-100 object-cover dark:bg-neutral-800"
              />
            ) : (
              <div className="mt-2 flex h-22 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-1 text-center dark:border-neutral-600 dark:bg-neutral-800/70">
                <Upload className="h-4 w-4 text-slate-400" />
                <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-neutral-400">
                  {slot === 'front' ? 'Front side' : 'Back side'}
                </span>
              </div>
            )}

            <label
              htmlFor={inputId}
              className="mt-2 flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-800 transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-[#A7F432] dark:hover:text-slate-950"
            >
              <Camera className="h-3 w-3 shrink-0" />
              <span>
                {processingSlot === slot
                  ? 'Saving…'
                  : url
                  ? 'Retake / Replace'
                  : 'Capture / Upload'}
              </span>
              <input
                id={inputId}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => void handleFileChange(slot, e)}
                className="sr-only"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="mt-1.5 flex items-start gap-1 text-[10px] font-semibold leading-tight text-red-600 dark:text-red-400"
              >
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{error}</span>
              </p>
            )}
          </div>
        ))}
      </div>

      <p className="flex items-start gap-1.5 text-[10px] leading-snug text-slate-500 dark:text-neutral-400">
        <Lock className="mt-0.5 h-3 w-3 shrink-0 text-emerald-700 dark:text-[#A7F432]" />
        <span>
          Stored securely in restricted Firestore identity records — readable only by you
          and Admin for verification. Never shown to other drivers, passengers, or public
          screens.
        </span>
      </p>
    </div>
  );
}

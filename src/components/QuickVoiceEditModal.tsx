import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, Square, X } from 'lucide-react';
import type { BrandConfig, ParsedVoiceEntry } from '../types/kode';

export type QuickEditTarget =
  | {
      kind: 'kpi_note';
      brandId: string;
      brandName: string;
      label: string;
      currentText: string;
    }
  | {
      kind: 'approval';
      id: string;
      label: string;
      item: string;
      mlrOwner: string;
      agency: string;
      status: 'In MLR' | 'Approved' | 'Changes' | 'Pending';
      brandNames: string[];
    }
  | {
      kind: 'ask';
      id: string;
      label: string;
      team: 'Medical' | 'Regulatory' | 'Supply' | 'Sales' | 'Finance';
      text: string;
      brandNames: string[];
    }
  | {
      kind: 'decision';
      id: string;
      label: string;
      decision: string;
      why: string;
      agreedBy: string;
      brandNames: string[];
    }
  | {
      kind: 'action';
      id: string;
      label: string;
      text: string;
      owner: string;
      dueDate: string;
      brandNames: string[];
    };

interface QuickVoiceEditModalProps {
  target: QuickEditTarget | null;
  brands: BrandConfig[];
  onClose: () => void;
  onApplyParsed: (target: QuickEditTarget, parsed: ParsedVoiceEntry) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

function buildSeedPayload(target: QuickEditTarget): ParsedVoiceEntry {
  const empty: ParsedVoiceEntry = {
    priority: '',
    kpis: [],
    approvals: [],
    budgetCommitted: { amountInr: 0, appliedTo: '', brandNames: [], brandUncertain: false },
    asks: [],
    decisions: [],
    fieldFeedback: '',
    kolInsight: '',
    actions: [],
    waitingOn: '',
    wrapUpSummary: '',
    flaggedTerms: [],
  };

  if (target.kind === 'kpi_note') {
    return {
      ...empty,
      kpis: [
        {
          brandName: target.brandName,
          whatMovedAndWhy: target.currentText,
          competitorMove: 'None',
          competitorDetail: '',
          confidenceFlag: '',
        },
      ],
    };
  }
  if (target.kind === 'approval') {
    return {
      ...empty,
      approvals: [
        {
          item: target.item,
          brandNames: target.brandNames,
          brandUncertain: false,
          mlrStatus: target.mlrOwner,
          agency: target.agency,
          status: target.status,
        },
      ],
    };
  }
  if (target.kind === 'ask') {
    return {
      ...empty,
      asks: [
        {
          team: target.team,
          text: target.text,
          brandNames: target.brandNames,
          brandUncertain: false,
        },
      ],
    };
  }
  if (target.kind === 'decision') {
    return {
      ...empty,
      decisions: [
        {
          decision: target.decision,
          why: target.why,
          agreedBy: target.agreedBy,
          brandNames: target.brandNames,
          brandUncertain: false,
        },
      ],
    };
  }
  return {
    ...empty,
    actions: [
      {
        text: target.text,
        owner: target.owner,
        ownerUncertain: false,
        dueDate: target.dueDate,
        brandNames: target.brandNames,
        brandUncertain: false,
      },
    ],
  };
}

function getHintForTarget(target: QuickEditTarget): string {
  switch (target.kind) {
    case 'kpi_note':
      return 'e.g. "Mention that West zone stock-out eased after Pune dispatch"';
    case 'approval':
      return 'e.g. "Mark as Changes requested by Dr. Menon" or "Agency is In-house"';
    case 'ask':
      return 'e.g. "Move to Regulatory and ask for UCPMP sign-off"';
    case 'decision':
      return 'e.g. "Agreed by VP Marketing, revise why to protect Q1 margin"';
    case 'action':
      return 'e.g. "Change owner to Meera and move due date to Monday"';
  }
}

function getCurrentSummary(target: QuickEditTarget): string {
  switch (target.kind) {
    case 'kpi_note':
      return target.currentText || 'No note yet';
    case 'approval':
      return `${target.item} · ${target.mlrOwner} · ${target.agency} · ${target.status}`;
    case 'ask':
      return `${target.team}: ${target.text}`;
    case 'decision':
      return `${target.decision} — ${target.why} (${target.agreedBy})`;
    case 'action':
      return `${target.text} · ${target.owner} · Due ${target.dueDate}`;
  }
}

export const QuickVoiceEditModal: React.FC<QuickVoiceEditModalProps> = ({
  target,
  brands,
  onClose,
  onApplyParsed,
}) => {
  const [instruction, setInstruction] = useState('');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setInstruction('');
    setError('');
    setBusy(false);
    setRecording(false);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recRef.current?.stop();
    };
  }, [target]);

  if (!target) return null;

  const stopRecording = () => {
    recRef.current?.stop();
    recRef.current = null;
    setRecording(false);
  };

  const toggleRecording = () => {
    if (recording) {
      stopRecording();
      return;
    }
    setError('');
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setSpeechSupported(false);
      setError('Voice dictation is unavailable in this browser. Type your correction below.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;
      const base = instruction.trim();

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) finalText += res[0].transcript;
          else interimText += res[0].transcript;
        }
        const combined = [base, finalText.trim(), interimText.trim()].filter(Boolean).join(' ');
        setInstruction(combined);
      };
      recognition.onerror = (evt) => {
        if (evt.error && evt.error !== 'no-speech' && evt.error !== 'aborted') {
          setError('Microphone capture failed. You can type your correction below.');
        }
        setRecording(false);
      };
      recognition.onend = () => {
        setRecording(false);
      };

      recRef.current = recognition;
      recognition.start();
      setRecording(true);
    } catch {
      setError('Could not access microphone. Please type your correction below.');
      setRecording(false);
    }
  };

  const handleApply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (recording) stopRecording();
    const text = instruction.trim();
    if (!text) {
      setError('Speak or type the change you want to make.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/correct-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentParsed: buildSeedPayload(target),
          instruction: text,
          brands: brands.map((b) => b.name),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.parsed) {
        throw new Error(data?.error || 'Could not apply voice correction.');
      }
      onApplyParsed(target, data.parsed as ParsedVoiceEntry);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply correction.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#081224]/60 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Voice edit ${target.label}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FAF7F1] border border-[#E4DDD0] shadow-2xl p-5 space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1E4072]">
              Quick voice edit · {target.label}
            </div>
            <p className="text-xs text-[#5A6678] mt-1 leading-relaxed">
              Current: <span className="text-[#102038] font-medium">{getCurrentSummary(target)}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close voice edit"
            className="w-8 h-8 rounded-lg hover:bg-[#EFEAE0] flex items-center justify-center text-[#5A6678] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleApply} className="space-y-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleRecording}
              disabled={busy}
              className={`h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0 ${
                recording
                  ? 'bg-[#0C1A30] text-white'
                  : 'bg-[#0C1A30] text-[#F1ECE0] hover:bg-[#172B4D]'
              }`}
            >
              {recording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  Speak edit
                </>
              )}
            </button>
            <span className="text-[11px] text-[#5A6678] leading-snug">
              {recording
                ? 'Listening (en-IN)… speak your change clearly.'
                : speechSupported
                  ? 'Tap mic to dictate or type your correction below.'
                  : 'Type your correction below (mic dictation unavailable).'}
            </span>
          </div>

          <textarea
            rows={3}
            value={instruction}
            onChange={(e) => {
              setInstruction(e.target.value);
              setError('');
            }}
            placeholder={getHintForTarget(target)}
            className="w-full rounded-xl bg-white border border-[#E4DDD0] p-3 text-xs text-[#102038] focus:outline-none focus:border-[#2C528C]"
          />

          {error && (
            <div className="rounded-xl bg-[#E3EAF4] border border-[#8FA8C8] p-2.5 text-xs text-[#081224] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 h-9 rounded-lg text-xs font-medium text-[#5A6678] hover:text-[#102038] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !instruction.trim()}
              className="px-4 h-9 rounded-xl text-xs font-semibold text-[#0C1A30] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
            >
              <Check className="w-3.5 h-3.5" />
              {busy ? 'Applying…' : 'Apply edit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

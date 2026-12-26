import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  COVER_THEMES,
  type BrandConfig,
  type CoverThemeId,
  type ParsedVoiceEntry,
  type TeamContacts,
} from '../types/kode';
import { SAMPLE_VOICE_PROMPTS, formatInr } from '../data/seedData';
import { downsampleTo16kInt16, fileToBase64, int16ToBase64 } from '../lib/audioPcm';
import { KodeEmblem } from './KodeEmblem';

type VoiceStep = 'start' | 'guided' | 'recording' | 'parsing' | 'review' | 'saved';
type LiveStatus = 'idle' | 'connecting' | 'live' | 'error';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB audio upload cap

const GUIDED_PROMPTS = [
  {
    key: 'priority',
    label: "Today's one priority",
    hint: 'What single outcome matters most across your brands today?',
    example: 'e.g. "Lock MLR sign-off on the Q1 KOL detailing deck."',
  },
  {
    key: 'k',
    label: 'KPIs & Market Pulse',
    hint: 'Any sales shifts, stock-outs, Rx lift, or competitor moves?',
    example: 'e.g. "Glucora sales dipped in West zone on stock-outs; Metforza SR launched a 750 mg pack."',
  },
  {
    key: 'o',
    label: 'Operations & Approvals',
    hint: 'Say the item, who has it, status, budget committed, and team asks.',
    example: 'e.g. "Cardiozen leave-behind is with MLR. Committed 50k for the Pune CME. Ask Supply for restock date."',
  },
  {
    key: 'd',
    label: 'Decisions & Insights',
    hint: 'Decision · why · who agreed, plus field or KOL feedback.',
    example: 'e.g. "Agreed with Karthik to move 90k to Pune CME. Dr. Rao asked for Indian HbA1c data."',
  },
  {
    key: 'e',
    label: 'Execution & Follow-ups',
    hint: 'Who does what by when, and what are you waiting on?',
    example: 'e.g. "Need Sales feedback on sample kits by Friday. Waiting on Ogilvy for revised mailer."',
  },
  {
    key: 'wrap',
    label: 'Wrap-up',
    hint: 'What went well, what got stuck, and tomorrow’s focus.',
    example: 'e.g. "Leaflet v3 approved, mailer stuck in MLR, chase restock ETA tomorrow."',
  },
];

interface VoiceFlowModalProps {
  open: boolean;
  initialMode: 'free' | 'guided';
  coverTheme: CoverThemeId;
  brands: BrandConfig[];
  teamContacts: TeamContacts;
  currentDateLabel: string;
  onClose: () => void;
  onCommitParsed: (
    parsed: ParsedVoiceEntry,
    rawTranscript: string,
    durationSec: number,
    loggedInSeconds: number
  ) => void;
  onViewWeeklyReport: () => void;
}

export const VoiceFlowModal: React.FC<VoiceFlowModalProps> = ({
  open,
  initialMode,
  coverTheme,
  brands,
  teamContacts,
  currentDateLabel,
  onClose,
  onCommitParsed,
  onViewWeeklyReport,
}) => {
  const theme = COVER_THEMES[coverTheme];
  const [step, setStep] = useState<VoiceStep>(initialMode === 'guided' ? 'guided' : 'start');
  const [handsFree, setHandsFree] = useState(true);
  const [guidedIndex, setGuidedIndex] = useState(0);

  // Audio / transcript state
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [micWarning, setMicWarning] = useState('');
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('idle');
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [uploadLabel, setUploadLabel] = useState('');
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(24).fill(0.3));

  // Parsing / review state
  const [parseError, setParseError] = useState('');
  const [parsed, setParsed] = useState<ParsedVoiceEntry | null>(null);
  const [correctionInput, setCorrectionInput] = useState('');
  const [isCorrecting, setIsCorrecting] = useState(false);
  const [correctionNotice, setCorrectionNotice] = useState('');
  const [correctionError, setCorrectionError] = useState('');
  const [sessionStartMs, setSessionStartMs] = useState<number>(Date.now());
  const [loggedSeconds, setLoggedSeconds] = useState(0);
  const [savedSnapshot, setSavedSnapshot] = useState<{
    parsed: ParsedVoiceEntry;
    durationSec: number;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const manualCloseRef = useRef(false);

  const stopAudioCapture = () => {
    manualCloseRef.current = true;
    isPausedRef.current = false;

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ stop: true }));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
    }
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setLiveStatus('idle');
  };

  useEffect(() => {
    if (open) {
      setStep(initialMode === 'guided' ? 'guided' : 'start');
      setGuidedIndex(0);
      setTranscript('');
      setInterimText('');
      setElapsedSec(0);
      setIsPaused(false);
      isPausedRef.current = false;
      setMicWarning('');
      setLiveStatus('idle');
      setIsUploadingAudio(false);
      setUploadLabel('');
      setParseError('');
      setParsed(null);
      setCorrectionInput('');
      setCorrectionNotice('');
      setCorrectionError('');
      setSavedSnapshot(null);
      setSessionStartMs(Date.now());
    } else {
      stopAudioCapture();
    }
    return () => stopAudioCapture();
  }, [open, initialMode]);

  const startLiveRecording = async () => {
    stopAudioCapture();
    manualCloseRef.current = false;
    setMicWarning('');
    setParseError('');
    setUploadLabel('');
    setStep('recording');
    setIsPaused(false);
    isPausedRef.current = false;
    setLiveStatus('connecting');

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    // 1. Capture microphone audio via Web Audio API
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setLiveStatus('error');
        setMicWarning('Microphone unavailable here — upload an audio file or type your note below.');
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch {
      setLiveStatus('error');
      setMicWarning('Mic permission declined — upload an audio file, type below, or pick a sample.');
      return;
    }

    // 2. Open WebSocket bridge to Gemini Live API (gemini-3.5-transcribe-live)
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live-transcribe`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch {
      setLiveStatus('error');
      setMicWarning('Could not connect to live transcription — upload audio or type below.');
      return;
    }

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          ready?: boolean;
          transcript?: string;
          interimTranscript?: string;
          error?: string;
        };
        if (msg.ready) {
          setLiveStatus('live');
        }
        if (msg.error) {
          setLiveStatus('error');
          setMicWarning(msg.error);
        }
        if (typeof msg.interimTranscript === 'string') {
          setInterimText(msg.interimTranscript);
        }
        if (typeof msg.transcript === 'string' && msg.transcript.trim()) {
          const piece = msg.transcript.trim();
          setTranscript((prev) => (prev.trim() ? `${prev.trim()} ${piece}` : piece));
          setInterimText('');
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onerror = () => {
      if (!manualCloseRef.current) {
        setLiveStatus('error');
        setMicWarning('Live transcription connection failed — edit below or upload an audio file.');
      }
    };

    ws.onclose = () => {
      if (!manualCloseRef.current) {
        setLiveStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      }
    };

    // 3. Drive waveform visualizer and stream 16kHz Int16 PCM chunks
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setLiveStatus('error');
      setMicWarning('Web Audio is not supported in this browser — upload an audio file or type below.');
      return;
    }

    try {
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        ctx = new AudioCtx();
      }
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 24 }, (_, idx) => {
          const v = data[idx % data.length] ?? 40;
          return Math.max(0.18, Math.min(1, v / 200));
        });
        setWaveLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      // Connect processor through a silent gain node so onaudioprocess fires without echo
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (e) => {
        if (isPausedRef.current) return;
        const activeWs = wsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const pcm16 = downsampleTo16kInt16(input, ctx.sampleRate);
        if (pcm16.length === 0) return;
        activeWs.send(JSON.stringify({ audio: int16ToBase64(pcm16) }));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
    } catch {
      setLiveStatus('error');
      setMicWarning('Could not start audio streaming — upload an audio file or type below.');
    }
  };

  const togglePause = () => {
    if (isPaused) {
      setIsPaused(false);
      isPausedRef.current = false;
      audioCtxRef.current?.resume().catch(() => {});
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
    } else {
      setIsPaused(true);
      isPausedRef.current = true;
      audioCtxRef.current?.suspend().catch(() => {});
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handleAudioFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_UPLOAD_BYTES) {
      setMicWarning('Audio file is too large. Please upload a file under 15 MB.');
      setStep('recording');
      return;
    }

    stopAudioCapture();
    setMicWarning('');
    setParseError('');
    setInterimText('');
    setIsUploadingAudio(true);
    setUploadLabel(file.name);
    setStep('recording');

    try {
      const { base64, mimeType } = await fileToBase64(file);
      const response = await fetch('/api/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          fileName: file.name,
        }),
      });
      const data = (await response.json()) as { transcript?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Could not transcribe audio file.');
      }
      const clean = (data.transcript ?? '').trim();
      if (!clean) {
        setMicWarning('No speech was detected in that audio file. Try another recording or type below.');
      } else {
        setTranscript((prev) => (prev.trim() ? `${prev.trim()}\n\n${clean}` : clean));
        setMicWarning(`Transcribed "${file.name}" — review below or tap Done · Parse.`);
      }
    } catch (err) {
      setMicWarning(
        err instanceof Error ? err.message : 'Unable to transcribe audio right now. Please try again.'
      );
    } finally {
      setIsUploadingAudio(false);
    }
  };

  const triggerAudioUpload = () => {
    fileInputRef.current?.click();
  };

  const handleParse = async (overrideText?: string) => {
    const combined = `${transcript.trim()} ${interimText.trim()}`.trim();
    const finalTranscript = (overrideText ?? combined).trim();
    if (!finalTranscript) {
      setMicWarning('Speak, upload audio, or type a short update before parsing.');
      return;
    }
    stopAudioCapture();
    setTranscript(finalTranscript);
    setInterimText('');
    setParseError('');
    setStep('parsing');

    try {
      const response = await fetch('/api/parse-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: finalTranscript,
          brands: brands.map((b) => ({
            name: b.name,
            molecule: b.molecule,
            skus: b.skus,
            therapyArea: b.therapyArea,
          })),
          teamContacts,
          currentDateLabel,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not parse voice entry.');
      }
      setParsed(data.parsed as ParsedVoiceEntry);
      setStep('review');
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the AI parser right now. Please try again.'
      );
    }
  };

  const handleApplyCorrection = async (customText?: string) => {
    const instruction = (customText ?? correctionInput).trim();
    if (!instruction || !parsed) return;
    setIsCorrecting(true);
    setCorrectionError('');
    setCorrectionNotice('');
    try {
      const res = await fetch('/api/correct-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentParsed: parsed,
          instruction,
          brands: brands.map((b) => b.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not apply correction.');
      setParsed(data.parsed as ParsedVoiceEntry);
      setCorrectionNotice(`Updated via voice: "${instruction}"`);
      setCorrectionInput('');
    } catch (err) {
      setCorrectionError(err instanceof Error ? err.message : 'Correction failed.');
    } finally {
      setIsCorrecting(false);
    }
  };

  const setBudgetBrand = (selection: string[]) => {
    setParsed((prev) =>
      prev
        ? {
            ...prev,
            budgetCommitted: {
              ...prev.budgetCommitted,
              brandNames: selection,
              brandUncertain: false,
            },
          }
        : prev
    );
  };

  const setApprovalBrand = (idx: number, selection: string[]) => {
    setParsed((prev) =>
      prev
        ? {
            ...prev,
            approvals: prev.approvals.map((a, i) =>
              i === idx ? { ...a, brandNames: selection, brandUncertain: false } : a
            ),
          }
        : prev
    );
  };

  const setAskBrand = (idx: number, selection: string[]) => {
    setParsed((prev) =>
      prev
        ? {
            ...prev,
            asks: prev.asks.map((a, i) =>
              i === idx ? { ...a, brandNames: selection, brandUncertain: false } : a
            ),
          }
        : prev
    );
  };

  const setActionBrand = (idx: number, selection: string[]) => {
    setParsed((prev) =>
      prev
        ? {
            ...prev,
            actions: prev.actions.map((a, i) =>
              i === idx ? { ...a, brandNames: selection, brandUncertain: false } : a
            ),
          }
        : prev
    );
  };

  const handleSaveEntry = () => {
    if (!parsed) return;
    const totalSec = Math.max(12, Math.round((Date.now() - sessionStartMs) / 1000));
    setLoggedSeconds(totalSec);
    setSavedSnapshot({ parsed, durationSec: elapsedSec || 38 });
    onCommitParsed(parsed, transcript, elapsedSec || 38, totalSec);
    setStep('saved');
  };

  // Highlight unclear terms safely using React nodes (zero raw HTML injection)
  const renderHighlightedTranscript = (raw: string, terms: string[]) => {
    if (!terms || terms.length === 0) return raw;
    const escaped = terms
      .filter((t) => t && t.trim().length >= 2)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escaped.length === 0) return raw;
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = raw.split(regex);
    return parts.map((part, idx) => {
      const matched = terms.some((t) => t.toLowerCase() === part.toLowerCase());
      return matched ? (
        <mark key={idx} className="term-highlight">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      );
    });
  };

  const formatClock = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const renderBrandCheckChips = (
    selected: string[],
    onSelect: (names: string[]) => void
  ) => (
    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
      {brands.map((b) => {
        const active = selected.length === 1 && selected[0] === b.name;
        return (
          <button
            key={b.id}
            onClick={() => onSelect([b.name])}
            className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
              active
                ? 'bg-[#0C1A30] text-white'
                : 'bg-white border border-[#E4DDD0] text-[#102038] hover:border-[#2C528C]'
            }`}
          >
            {active ? `✓ ${b.name}` : b.name}
          </button>
        );
      })}
      {brands.length > 1 && (
        <button
          onClick={() => onSelect(brands.map((b) => b.name))}
          className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
            selected.length > 1
              ? 'bg-[#0C1A30] text-white'
              : 'bg-white border border-[#E4DDD0] text-[#102038] hover:border-[#2C528C]'
          }`}
        >
          {selected.length > 1 ? '✓ All' : 'Both'}
        </button>
      )}
    </div>
  );

  if (!open) return null;

  const uncertainCount = parsed
    ? (parsed.budgetCommitted.brandUncertain && parsed.budgetCommitted.amountInr > 0 ? 1 : 0) +
      parsed.approvals.filter((a) => a.brandUncertain).length +
      parsed.asks.filter((a) => a.brandUncertain).length +
      parsed.actions.filter((a) => a.brandUncertain || a.ownerUncertain).length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#081224]/75 backdrop-blur-sm">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac,.flac"
        onChange={handleAudioFileSelected}
        className="hidden"
        aria-label="Upload audio recording to transcribe"
      />
      <div className="w-full sm:max-w-xl h-[94vh] sm:h-auto sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col animate-sheet-up shadow-2xl">
        {/* Screens 11, 12, 13: Dark Navy Leather Voice Interface */}
        {(step === 'start' || step === 'guided' || step === 'recording') && (
          <div
            className="flex-1 flex flex-col justify-between leather-surface text-[#F5EFE2] overflow-y-auto kode-scroll-dark"
            style={{ backgroundColor: theme.bg }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                {(step === 'guided' || step === 'recording') && (
                  <button
                    onClick={() => {
                      stopAudioCapture();
                      setStep(step === 'recording' ? (initialMode === 'guided' ? 'guided' : 'start') : 'start');
                    }}
                    aria-label="Go to previous voice screen"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#F1ECE0] hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                )}
                <div className="text-xs text-[#F1ECE0]">
                  {step === 'recording'
                    ? isUploadingAudio
                      ? `Transcribing audio…`
                      : liveStatus === 'live'
                        ? `Live · ${formatClock(elapsedSec)}`
                        : liveStatus === 'connecting'
                          ? `Connecting… ${formatClock(elapsedSec)}`
                          : `Transcript · ${formatClock(elapsedSec)}`
                    : step === 'guided'
                      ? 'Guided wrap-up · All brands'
                      : currentDateLabel}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {step === 'guided' && (
                  <button
                    onClick={() => setStep('start')}
                    className="text-xs text-[#F1ECE0] hover:underline cursor-pointer"
                  >
                    Free talk
                  </button>
                )}
                <button
                  onClick={() => {
                    stopAudioCapture();
                    onClose();
                  }}
                  aria-label="Close voice session"
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Step 11: Start Voice Session */}
            {step === 'start' && (
              <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                <div className="text-center space-y-2 pt-2">
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white">
                    Start your day log
                  </h2>
                  <p className="text-sm text-[#B7C3D6] max-w-sm mx-auto">
                    Talk naturally. Mix topics freely. KODE sorts it into K, O, D and E.
                  </p>
                </div>

                {/* Primary Mic Trigger */}
                <div className="flex flex-col items-center gap-4 my-2">
                  <button
                    onClick={startLiveRecording}
                    aria-label="Tap to start speaking"
                    className="w-24 h-24 rounded-full flex items-center justify-center text-[#0C1A30] shadow-xl cursor-pointer transition-transform hover:scale-105 active:scale-95 ring-8 ring-[#F1ECE0]/20"
                    style={{ background: 'linear-gradient(180deg, #FDFBF6 0%, #2C528C 100%)' }}
                  >
                    <Mic className="w-9 h-9" />
                  </button>
                  <span className="text-sm font-medium text-[#F1ECE0]">
                    Tap to speak
                  </span>
                  <button
                    onClick={triggerAudioUpload}
                    disabled={isUploadingAudio}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/8 border border-white/15 hover:border-[#F1ECE0]/60 text-xs font-medium text-[#F5EFE2] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isUploadingAudio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F1ECE0]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[#F1ECE0]" />
                    )}
                    Upload audio note (.mp3, .wav, .m4a)
                  </button>
                </div>

                {/* Quick sample transcript chips for instant demo/no-mic flow */}
                <div className="space-y-2">
                  <div className="text-[11px] text-[#9AA8BE] text-center">
                    Or try a sample brand manager voice note
                  </div>
                  <div className="space-y-2">
                    {SAMPLE_VOICE_PROMPTS.map((sample) => (
                      <button
                        key={sample.label}
                        onClick={() => handleParse(sample.text)}
                        className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:border-[#F1ECE0]/50 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[#F1ECE0]">{sample.label}</div>
                        <div className="text-xs text-[#CBD5E1] mt-0.5 line-clamp-1">
                          &ldquo;{sample.text}&rdquo;
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-white">Hands-free</div>
                      <div className="text-[11px] text-[#9AA8BE]">
                        Say &ldquo;Hey KODE, start daily wrap-up&rdquo;
                      </div>
                    </div>
                    <button
                      role="switch"
                      aria-checked={handsFree}
                      onClick={() => setHandsFree((v) => !v)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                        handsFree ? 'bg-[#F1ECE0]' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-[#0C1A30] transition-transform ${
                          handsFree ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-4 text-xs text-[#F1ECE0]/90">
                    <button onClick={() => setStep('guided')} className="hover:underline cursor-pointer">
                      Daily wrap-up template
                    </button>
                    <span>·</span>
                    <button
                      onClick={() => {
                        setStep('recording');
                        setMicWarning('Type your quick note below and tap Done · Parse.');
                      }}
                      className="hover:underline cursor-pointer"
                    >
                      Type note instead
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 12: Guided Wrap-Up Template */}
            {step === 'guided' && (
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <h2 className="font-display text-3xl font-semibold text-white">
                    Talk me through your day
                  </h2>
                  <p className="text-xs text-[#B7C3D6]">
                    Step through each section or jump ahead anytime.
                  </p>
                </div>

                <div className="space-y-2">
                  {GUIDED_PROMPTS.map((item, idx) => {
                    const isCurrent = idx === guidedIndex;
                    const isDone = idx < guidedIndex;
                    return (
                      <button
                        key={item.key}
                        onClick={() => setGuidedIndex(idx)}
                        className={`w-full text-left rounded-xl p-3.5 border transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-white/10 border-[#F1ECE0]'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white inline-flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                                isDone
                                  ? 'bg-[#143A6B] text-white'
                                  : isCurrent
                                    ? 'bg-[#F1ECE0] text-[#0C1A30]'
                                    : 'bg-white/10 text-[#9AA8BE]'
                              }`}
                            >
                              {isDone ? <Check className="w-3 h-3" /> : idx + 1}
                            </span>
                            {item.label}
                          </span>
                          {isDone && <span className="text-[11px] text-[#F1ECE0]">Captured</span>}
                        </div>
                        {isCurrent && (
                          <div className="mt-2 pl-7 space-y-1">
                            <p className="text-xs text-[#E3E8F0]">{item.hint}</p>
                            <p className="text-[11px] text-[#F1ECE0]/85 italic">{item.example}</p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  {guidedIndex < GUIDED_PROMPTS.length - 1 && (
                    <button
                      onClick={() => setGuidedIndex((i) => i + 1)}
                      className="flex-1 h-12 rounded-xl border border-white/20 text-sm font-medium text-white hover:bg-white/5 cursor-pointer"
                    >
                      Next prompt
                    </button>
                  )}
                  <button
                    onClick={startLiveRecording}
                    className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] inline-flex items-center justify-center gap-2 cursor-pointer"
                    style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                  >
                    <Mic className="w-4 h-4" />
                    Speak now
                  </button>
                </div>
              </div>
            )}

            {/* Step 13: Active Recording + Live Transcript */}
            {step === 'recording' && (
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                {/* Live Waveform Visualizer */}
                <div className="py-5 flex items-center justify-center gap-1 h-24">
                  {waveLevels.map((lvl, idx) => (
                    <div
                      key={idx}
                      className={`w-1.5 rounded-full bg-[#F1ECE0] transition-all duration-100 ${
                        !isPaused && !streamRef.current ? 'wave-bar' : ''
                      }`}
                      style={{
                        height: `${Math.round(lvl * 72)}px`,
                        animationDelay: `${idx * 45}ms`,
                        opacity: isPaused ? 0.3 : 0.9,
                      }}
                    />
                  ))}
                </div>

                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9AA8BE]">
                    <span className="inline-flex items-center gap-2">
                      {liveStatus === 'live'
                        ? 'Live transcript · Gemini'
                        : isUploadingAudio
                          ? `Transcribing ${uploadLabel || 'audio'}…`
                          : 'Transcript'}
                      {isUploadingAudio && <Loader2 className="w-3 h-3 animate-spin text-[#F1ECE0]" />}
                    </span>
                    <button
                      onClick={triggerAudioUpload}
                      disabled={isUploadingAudio}
                      className="inline-flex items-center gap-1 normal-case tracking-normal text-[#F1ECE0] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3 h-3" />
                      Upload audio
                    </button>
                  </div>
                  <textarea
                    value={transcript + (interimText ? (transcript.trim() ? ` ${interimText}` : interimText) : '')}
                    onChange={(e) => {
                      setTranscript(e.target.value);
                      setInterimText('');
                    }}
                    disabled={isUploadingAudio}
                    rows={6}
                    placeholder="Start speaking… upload a voice note, or type your day here (e.g. 'Met with Medical on the KOL deck, committed 50k for the campaign, and need Sales feedback on sample kits by Friday.')"
                    className="w-full flex-1 min-h-[150px] rounded-2xl bg-[#081224]/75 border border-white/15 p-4 text-sm text-white leading-relaxed placeholder:text-[#7D8EA7] focus:outline-none focus:border-[#F1ECE0] disabled:opacity-60"
                  />
                  {micWarning && (
                    <p className="text-xs text-[#F1ECE0]/90">{micWarning}</p>
                  )}
                </div>

                {/* Control Actions: Cancel, Pause, Done · Parse */}
                <div className="grid grid-cols-3 gap-3 pt-2">
                  <button
                    onClick={() => {
                      stopAudioCapture();
                      setStep('start');
                    }}
                    className="h-12 rounded-xl border border-white/20 text-xs font-medium text-[#CBD5E1] inline-flex flex-col items-center justify-center gap-0.5 hover:bg-white/5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    Cancel
                  </button>
                  <button
                    onClick={togglePause}
                    disabled={!streamRef.current || isUploadingAudio}
                    className="h-12 rounded-xl border border-white/20 text-xs font-medium text-white inline-flex flex-col items-center justify-center gap-0.5 hover:bg-white/5 cursor-pointer disabled:opacity-45"
                  >
                    {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    onClick={() => handleParse()}
                    disabled={isUploadingAudio}
                    className="h-12 rounded-xl font-semibold text-xs text-[#0C1A30] inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-50"
                    style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Done · Parse
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Screen 14: AI Filing into KODE */}
        {step === 'parsing' && (
          <div className="flex-1 bg-[#FAF7F1] p-8 flex flex-col items-center justify-center text-center gap-5">
            <KodeEmblem size={76} variant="blue" className={parseError ? '' : 'animate-pulse'} />
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#102038]">
                {parseError ? 'Parsing paused' : 'Filing into KODE'}
              </h2>
              <p className="text-xs text-[#5A6678] mt-1">
                {parseError
                  ? 'We could not finish extracting your entry.'
                  : `Reading ${formatClock(elapsedSec)} of speech into structured fields`}
              </p>
            </div>

            {parseError ? (
              <div className="w-full max-w-md rounded-2xl bg-[#E3EAF4] border border-[#8FA8C8] p-4 text-left space-y-3">
                <div className="flex items-start gap-2.5 text-sm text-[#081224]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setStep('recording')}
                    className="px-4 py-2 rounded-lg bg-white border border-[#E4DDD0] text-xs font-medium text-[#102038] cursor-pointer"
                  >
                    Edit transcript
                  </button>
                  <button
                    onClick={() => handleParse(transcript)}
                    className="px-4 py-2 rounded-lg bg-[#0C1A30] text-white text-xs font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-sm space-y-2.5 text-left">
                {[
                  { letter: 'K', title: 'KPIs & Market Pulse', status: 'Scanning brand signals…' },
                  { letter: 'O', title: 'Operations & Approvals', status: 'Checking MLR, budget & asks…' },
                  { letter: 'D', title: 'Decisions & Insights', status: 'Sorting rationale & KOL notes…' },
                  { letter: 'E', title: 'Execution & Follow-ups', status: 'Matching owners & due dates…' },
                ].map((row) => (
                  <div
                    key={row.letter}
                    className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#E4DDD0]"
                  >
                    <div className="w-7 h-7 rounded-full bg-[#0C1A30] text-[#F1ECE0] font-display text-sm font-bold flex items-center justify-center shrink-0">
                      {row.letter}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[#102038]">{row.title}</div>
                      <div className="text-[11px] text-[#5A6678]">{row.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Screens 15, 16, 17: Review Entry + Confidence Highlighting + Brand Check + Voice Correction */}
        {step === 'review' && parsed && (
          <div className="flex-1 bg-[#FAF7F1] flex flex-col min-h-0">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4DDD0] bg-white">
              <button
                onClick={() => setStep('recording')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5A6678] hover:text-[#102038] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <h2 className="text-base font-semibold text-[#102038]">Review entry</h2>
              <span className="text-xs font-medium text-[#1E4072]">
                {uncertainCount > 0 ? `${uncertainCount} to check` : 'Ready'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto kode-scroll p-5 space-y-4">
              {/* Raw Transcript with Confidence Highlights */}
              <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#5A6678]">
                  <span>Your words</span>
                  <span>{parsed.flaggedTerms.length} highlighted</span>
                </div>
                <p className="text-sm text-[#102038] leading-relaxed">
                  &ldquo;{renderHighlightedTranscript(transcript, parsed.flaggedTerms)}&rdquo;
                </p>
              </div>

              {correctionNotice && (
                <div className="rounded-xl bg-[#0C1A30] text-[#F1ECE0] px-4 py-2.5 text-xs font-medium">
                  {correctionNotice}
                </div>
              )}
              {correctionError && (
                <div className="rounded-xl bg-[#E3EAF4] border border-[#8FA8C8] px-4 py-2 text-xs text-[#081224]">
                  {correctionError}
                </div>
              )}

              {/* O · Budget + Brand Check */}
              {(parsed.budgetCommitted.amountInr > 0 || parsed.approvals.length > 0 || parsed.asks.length > 0) && (
                <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#0C1A30] text-[#F1ECE0] font-display text-xs font-bold flex items-center justify-center">
                      O
                    </span>
                    <h3 className="text-sm font-semibold text-[#102038]">Operations & Approvals</h3>
                  </div>

                  {parsed.approvals.map((apr, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 border text-xs space-y-1 ${
                        apr.brandUncertain
                          ? 'bg-[#F1F5FB] border-[#C7D5E8]'
                          : 'bg-[#FAF7F1] border-[#EFEAE0]'
                      }`}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[#102038]">{apr.item}</span>
                        <span className="font-medium text-[#143A6B]">{apr.status}</span>
                      </div>
                      <div className="text-[#5A6678]">
                        {apr.mlrStatus} · {apr.agency}
                      </div>
                      {apr.brandUncertain ? (
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E4072]">
                            Brand? · check
                          </div>
                          {renderBrandCheckChips(apr.brandNames, (names) =>
                            setApprovalBrand(idx, names)
                          )}
                        </div>
                      ) : (
                        <div className="text-[11px] font-medium text-[#5A6678]">
                          Brand: {apr.brandNames.join(' · ') || 'Portfolio'}
                        </div>
                      )}
                    </div>
                  ))}

                  {parsed.budgetCommitted.amountInr > 0 && (
                    <div
                      className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                        parsed.budgetCommitted.brandUncertain
                          ? 'bg-[#F1F5FB] border-[#C7D5E8]'
                          : 'bg-[#FAF7F1] border-[#EFEAE0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#102038]">
                          Budget committed · {formatInr(parsed.budgetCommitted.amountInr)}
                        </span>
                        <input
                          type="number"
                          value={parsed.budgetCommitted.amountInr}
                          onChange={(e) =>
                            setParsed((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    budgetCommitted: {
                                      ...prev.budgetCommitted,
                                      amountInr: Number(e.target.value) || 0,
                                    },
                                  }
                                : prev
                            )
                          }
                          aria-label="Edit committed budget"
                          className="w-24 text-right font-mono tabular-nums bg-white border border-[#E4DDD0] rounded px-2 py-0.5 text-xs"
                        />
                      </div>
                      {parsed.budgetCommitted.appliedTo && (
                        <div className="text-[#5A6678]">
                          Applied to: {parsed.budgetCommitted.appliedTo}
                        </div>
                      )}
                      {parsed.budgetCommitted.brandUncertain ? (
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E4072]">
                            Brand? · check
                          </div>
                          {renderBrandCheckChips(parsed.budgetCommitted.brandNames, setBudgetBrand)}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#5A6678]">
                          Brand: {parsed.budgetCommitted.brandNames.join(' · ') || 'All brands'}
                        </div>
                      )}
                    </div>
                  )}

                  {parsed.asks.map((ask, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 border text-xs space-y-1 ${
                        ask.brandUncertain
                          ? 'bg-[#F1F5FB] border-[#C7D5E8]'
                          : 'bg-[#FAF7F1] border-[#EFEAE0]'
                      }`}
                    >
                      <div className="font-semibold text-[#102038]">Ask · {ask.team}</div>
                      <div className="text-[#102038]">{ask.text}</div>
                      {ask.brandUncertain && (
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E4072]">
                            Brand? · check
                          </div>
                          {renderBrandCheckChips(ask.brandNames, (names) =>
                            setAskBrand(idx, names)
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* E · Execution & Follow-ups */}
              {(parsed.actions.length > 0 || parsed.waitingOn || parsed.wrapUpSummary) && (
                <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#0C1A30] text-[#F1ECE0] font-display text-xs font-bold flex items-center justify-center">
                      E
                    </span>
                    <h3 className="text-sm font-semibold text-[#102038]">Execution & Follow-ups</h3>
                  </div>
                  {parsed.actions.map((act, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 border text-xs space-y-1 ${
                        act.brandUncertain || act.ownerUncertain
                          ? 'bg-[#F1F5FB] border-[#C7D5E8]'
                          : 'bg-[#FAF7F1] border-[#EFEAE0]'
                      }`}
                    >
                      <div className="font-semibold text-[#102038]">{act.text}</div>
                      <div className="text-[#5A6678]">
                        Owner: {act.owner || 'Unassigned'}
                        {act.ownerUncertain && (
                          <span className="text-[#1E4072] font-semibold"> · check</span>
                        )}
                        {' · '}Due: {act.dueDate || 'TBD'}
                      </div>
                      {act.brandUncertain && (
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E4072]">
                            Brand? · check
                          </div>
                          {renderBrandCheckChips(act.brandNames, (names) =>
                            setActionBrand(idx, names)
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* D · Decisions & Insights */}
              {(parsed.decisions.length > 0 || parsed.fieldFeedback || parsed.kolInsight) && (
                <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#0C1A30] text-[#F1ECE0] font-display text-xs font-bold flex items-center justify-center">
                      D
                    </span>
                    <h3 className="text-sm font-semibold text-[#102038]">Decisions & Insights</h3>
                  </div>
                  {parsed.decisions.map((d, idx) => (
                    <div key={idx} className="text-xs border-b border-[#F3EFE6] pb-2 last:border-b-0">
                      <div className="font-semibold text-[#102038]">{d.decision}</div>
                      <div className="text-[#5A6678]">
                        Why: {d.why || '—'} · Agreed by: {d.agreedBy || '—'}
                      </div>
                    </div>
                  ))}
                  {parsed.fieldFeedback && (
                    <div className="text-xs text-[#102038]">
                      <span className="font-semibold text-[#5A6678]">Field feedback:</span>{' '}
                      {parsed.fieldFeedback}
                    </div>
                  )}
                  {parsed.kolInsight && (
                    <div className="text-xs text-[#102038]">
                      <span className="font-semibold text-[#5A6678]">KOL insight:</span>{' '}
                      {parsed.kolInsight}
                    </div>
                  )}
                </div>
              )}

              {/* Voice Correction Bar (Screen 17) */}
              <div className="rounded-2xl bg-[#0C1A30] text-[#F5EFE2] p-3.5 space-y-2">
                <div className="text-[11px] font-semibold tracking-wider uppercase text-[#F1ECE0]">
                  Voice correction
                </div>
                <div className="flex gap-2">
                  <input
                    value={correctionInput}
                    onChange={(e) => setCorrectionInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleApplyCorrection()}
                    placeholder='e.g. "Change budget to 60k" or "That was for Cardiozen"'
                    className="flex-1 h-9 rounded-lg bg-white/10 border border-white/15 px-3 text-xs text-white placeholder:text-[#9AA8BE] focus:outline-none focus:border-[#F1ECE0]"
                  />
                  <button
                    disabled={isCorrecting || !correctionInput.trim()}
                    onClick={() => handleApplyCorrection()}
                    className="px-3 h-9 rounded-lg bg-[#F1ECE0] text-[#0C1A30] text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isCorrecting ? '…' : 'Apply'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Change budget to 60k', `That was for ${brands[1]?.name ?? brands[0]?.name ?? 'Glucora XR'}`].map(
                    (chip) => (
                      <button
                        key={chip}
                        disabled={isCorrecting}
                        onClick={() => handleApplyCorrection(chip)}
                        className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] text-[#F1ECE0] cursor-pointer"
                      >
                        &ldquo;{chip}&rdquo;
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#E4DDD0] bg-white pb-safe">
              <button
                onClick={handleSaveEntry}
                className="w-full h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer transition-transform active:scale-[0.98]"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Save to Journal
              </button>
            </div>
          </div>
        )}

        {/* Screen 18: Saved + Auto-Updates */}
        {step === 'saved' && savedSnapshot && (
          <div className="flex-1 bg-[#FAF7F1] p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-y-auto">
            <div className="space-y-5 max-w-md mx-auto w-full my-auto">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-[#E3ECF7] text-[#143A6B] mx-auto flex items-center justify-center">
                  <Check className="w-7 h-7" />
                </div>
                <h2 className="font-display text-3xl font-semibold text-[#102038]">
                  Logged in {loggedSeconds} seconds
                </h2>
                <p className="text-xs text-[#5A6678]">Saved to {currentDateLabel}</p>
              </div>

              <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102038]">Weekly update</span>
                  <span className="text-[#143A6B] font-medium">Auto-updated</span>
                </div>
                <ul className="space-y-1 text-xs text-[#5A6678] list-disc pl-4">
                  {savedSnapshot.parsed.budgetCommitted.amountInr > 0 && (
                    <li>
                      {formatInr(savedSnapshot.parsed.budgetCommitted.amountInr)} committed
                      {savedSnapshot.parsed.budgetCommitted.appliedTo
                        ? ` to ${savedSnapshot.parsed.budgetCommitted.appliedTo}`
                        : ''}
                    </li>
                  )}
                  {savedSnapshot.parsed.asks.map((a, i) => (
                    <li key={`ask-${i}`}>
                      {a.team}: {a.text}
                    </li>
                  ))}
                  {savedSnapshot.parsed.actions.map((a, i) => (
                    <li key={`act-${i}`}>
                      {a.text} ({a.dueDate})
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => {
                    onClose();
                    onViewWeeklyReport();
                  }}
                  className="text-xs font-semibold text-[#1E4072] hover:underline pt-1 cursor-pointer"
                >
                  Preview weekly update →
                </button>
              </div>

              {savedSnapshot.parsed.actions.length > 0 && (
                <div className="rounded-2xl bg-white border border-[#E4DDD0] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#102038]">Deadlines flagged</span>
                    <span className="text-[#1E4072] font-medium">
                      {savedSnapshot.parsed.actions.length} item(s)
                    </span>
                  </div>
                  <div className="divide-y divide-[#F3EFE6]">
                    {savedSnapshot.parsed.actions.map((act, i) => (
                      <div key={i} className="py-1.5 flex justify-between gap-2 text-xs">
                        <span className="text-[#102038]">{act.text}</span>
                        <span className="font-semibold text-[#1E4072] whitespace-nowrap">
                          {act.dueDate}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[#F2EDE3] border border-[#E4DDD0] p-3.5 text-xs text-[#5A6678]">
                <strong className="text-[#102038]">Searchable now:</strong> Find it anytime under
                Search by brand, decision, or team.
              </div>
            </div>

            <div className="w-full max-w-md mx-auto flex gap-2.5">
              <button
                onClick={() => setStep('review')}
                className="px-4 h-12 rounded-xl border border-[#E4DDD0] bg-white text-sm font-medium text-[#102038] hover:border-[#2C528C] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Review
              </button>
              <button
                onClick={onClose}
                className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#0C1A30] cursor-pointer"
                style={{ background: 'linear-gradient(180deg, #FCF9F2 0%, #E5DDD0 100%)' }}
              >
                Back to Day Page
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

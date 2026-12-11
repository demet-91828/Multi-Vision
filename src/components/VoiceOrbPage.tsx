import { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, Square, VolumeX, X, Loader2 } from 'lucide-react';
import type { ChatTurn, NodeContribution, SoulProfile } from '../types/mindstone';
import { VoiceOrbCanvas, type OrbState } from './VoiceOrbCanvas';

interface VoiceOrbPageProps {
  soulProfile: SoulProfile;
  turns: ChatTurn[];
  isSynthesizing: boolean;
  phase: 'idle' | 'subminds' | 'soul';
  liveContributions: NodeContribution[];
  activeNodeCount: number;
  streamingText: string;
  isSpeaking: boolean;
  speakingLevel: number;
  voiceNotice: string | null;
  errorMessage: string | null;
  voiceOptions: Array<{ id: string; name: string }>;
  selectedVoiceId: string;
  onSelectVoiceId: (voiceId: string) => void;
  onSendPrompt: (prompt: string, fromVoice?: boolean) => void;
  onStopSynthesis: () => void;
  onStopSpeaking: () => void;
}

export function VoiceOrbPage({
  soulProfile,
  turns,
  isSynthesizing,
  phase,
  liveContributions,
  activeNodeCount,
  streamingText,
  isSpeaking,
  speakingLevel,
  voiceNotice,
  errorMessage,
  voiceOptions,
  selectedVoiceId,
  onSelectVoiceId,
  onSendPrompt,
  onStopSynthesis,
  onStopSpeaking,
}: VoiceOrbPageProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelRecordingRef = useRef(false);

  const cleanupAudioGraph = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => cleanupAudioGraph();
  }, [cleanupAudioGraph]);

  const startRecording = async () => {
    if (isSynthesizing || isTranscribing || activeNodeCount === 0) return;
    setMicError(null);
    onStopSpeaking();
    cancelRecordingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setMicLevel(Math.min(100, Math.round((avg / 85) * 100)));
        rafRef.current = requestAnimationFrame(updateLevel);
      };
      rafRef.current = requestAnimationFrame(updateLevel);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        cleanupAudioGraph();
        setIsRecording(false);

        if (cancelRecordingRef.current) {
          chunksRef.current = [];
          return;
        }

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];

        if (blob.size < 600) {
          setMicError('Ses kaydı çok kısa; lütfen küreye basıp tekrar konuşun.');
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = typeof reader.result === 'string' ? reader.result : '';
              const comma = res.indexOf(',');
              resolve(comma >= 0 ? res.slice(comma + 1) : res);
            };
            reader.onerror = () => reject(new Error('Ses okunamadı.'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });

          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok || !data.text) {
            throw new Error(data.error || 'Ses yazıya dökülemedi.');
          }

          onSendPrompt(data.text, true);
        } catch (err) {
          setMicError(
            err instanceof Error ? err.message : 'Ses işlenirken hata oluştu.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(200);
      setIsRecording(true);
    } catch (err) {
      cleanupAudioGraph();
      setMicError(
        err instanceof Error
          ? `Mikrofon erişimi alınamadı: ${err.message}`
          : 'Mikrofon erişimi reddedildi.'
      );
    }
  };

  const stopRecordingAndSend = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      cleanupAudioGraph();
      setIsRecording(false);
    }
  };

  const orbState: OrbState = isRecording
    ? 'listening'
    : isTranscribing || isSynthesizing
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : 'idle';

  const orbAudioLevel = isRecording
    ? micLevel
    : isSpeaking
      ? speakingLevel
      : 0;

  const handleOrbClick = () => {
    if (isRecording) {
      stopRecordingAndSend();
    } else if (isSpeaking) {
      onStopSpeaking();
    } else if (isSynthesizing) {
      onStopSynthesis();
    } else if (!isTranscribing) {
      startRecording();
    }
  };

  const lastUserTurn = [...turns].reverse().find((t) => t.role === 'user');
  const lastSoulTurn = [...turns].reverse().find((t) => t.role === 'soul');

  const statusHeadline = isRecording
    ? 'Dinliyorum...'
    : isTranscribing
      ? 'Sesiniz çözümleniyor...'
      : isSynthesizing
        ? phase === 'subminds'
          ? `Alt loblar düşünüyor (${liveContributions.length}/${activeNodeCount})`
          : 'Multi Vision yanıtını hazırlıyor...'
        : isSpeaking
          ? 'Multi Vision konuşuyor'
          : 'Konuşmak için küreye dokunun';

  const displaySoulText = isSynthesizing
    ? streamingText
    : lastSoulTurn?.content || '';

  return (
    <div className="flex-1 flex flex-col items-center justify-between px-5 sm:px-8 py-8 bg-[#05070B] overflow-y-auto">
      {/* Top Status Strip */}
      <div className="w-full max-w-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <span>{soulProfile.name}</span>
        {voiceOptions.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Ses:</span>
            <select
              value={selectedVoiceId}
              onChange={(e) => onSelectVoiceId(e.target.value)}
              aria-label="Ses Seçimi"
              className="bg-[#0B0F18] border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
            >
              {voiceOptions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name.split(' - ')[0]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Central Interactive Colorful Orb */}
      <div className="flex flex-col items-center justify-center my-auto py-4 w-full max-w-2xl text-center">
        <VoiceOrbCanvas
          state={orbState}
          audioLevel={orbAudioLevel}
          onClick={handleOrbClick}
          ariaLabel={statusHeadline}
        />

        <p className="mt-2 font-display text-lg font-medium text-slate-100">
          {statusHeadline}
        </p>

        {/* Primary Action Row */}
        <div className="mt-5 flex items-center justify-center gap-3">
          {isRecording ? (
            <>
              <button
                type="button"
                onClick={cancelRecording}
                className="px-4 py-2.5 rounded-full border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-4 h-4" />
                <span>İptal</span>
              </button>
              <button
                type="button"
                onClick={stopRecordingAndSend}
                className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Bitir ve Gönder</span>
              </button>
            </>
          ) : isTranscribing || isSynthesizing ? (
            <button
              type="button"
              onClick={onStopSynthesis}
              disabled={isTranscribing}
              className="px-5 py-2.5 rounded-full border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              <span>{isTranscribing ? 'Çözümleniyor' : 'Durdur'}</span>
            </button>
          ) : isSpeaking ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="px-6 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <VolumeX className="w-4 h-4 text-amber-400" />
              <span>Sustur</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={activeNodeCount === 0}
              className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>Konuşmaya Başla</span>
            </button>
          )}
        </div>

        {(micError || errorMessage || voiceNotice) && (
          <p className="mt-4 text-xs text-amber-300/90 max-w-md">
            {micError || errorMessage || voiceNotice}
          </p>
        )}

        {/* Live Subtitle / Dialogue Transcript */}
        {(lastUserTurn || displaySoulText) && (
          <div className="mt-8 w-full max-w-xl border-t border-slate-800/80 pt-5 space-y-3 text-left">
            {lastUserTurn && (
              <p className="text-xs text-slate-400 leading-relaxed">
                <span className="font-medium text-slate-300">Siz:</span>{' '}
                {lastUserTurn.content}
              </p>
            )}
            {displaySoulText && (
              <p className="text-sm text-slate-200 leading-relaxed line-clamp-5">
                <span className="font-medium text-amber-400">Multi Vision:</span>{' '}
                {displaySoulText.replace(/[*#`>]/g, '')}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="text-[11px] font-mono text-slate-500 text-center">
        {activeNodeCount} aktif bilişsel lob · Konuşma bittiğinde doğrudan sesli yanıt verir
      </div>
    </div>
  );
}

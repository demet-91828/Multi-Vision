import { useState, useRef, useEffect, useCallback } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Square,
  AlertCircle,
  ShieldCheck,
  Mic,
  Volume2,
  VolumeX,
  Loader2,
  X,
} from 'lucide-react';
import type {
  ChatTurn,
  NeuralNode,
  NodeContribution,
  ProviderInfo,
  SoulProfile,
} from '../types/mindstone';
import { SOUL_PROFILE_PRESETS, STARTER_PROMPTS } from '../data/presets';
import { NeuralMatrixSvg } from './NeuralMatrixSvg';
import { MarkdownRenderer } from './MarkdownRenderer';

interface SynthesisWorkspaceProps {
  nodes: NeuralNode[];
  soulProfile: SoulProfile;
  providers: ProviderInfo[];
  turns: ChatTurn[];
  isSynthesizing: boolean;
  phase: 'idle' | 'subminds' | 'soul';
  firingNodeIds: string[];
  liveContributions: NodeContribution[];
  streamingText: string;
  errorMessage: string | null;
  autoSpeak: boolean;
  isSpeaking: boolean;
  speakingTurnId: string | null;
  voiceNotice: string | null;
  voiceOptions: Array<{ id: string; name: string }>;
  selectedVoiceId: string;
  onSelectVoiceId: (voiceId: string) => void;
  onToggleAutoSpeak: () => void;
  onSpeakText: (text: string, turnId: string) => void;
  onStopSpeaking: () => void;
  onUpdateNode: (nodeId: string, patch: Partial<NeuralNode>) => void;
  onSelectSoulProfile: (profile: SoulProfile) => void;
  onSendPrompt: (prompt: string, fromVoice?: boolean) => void;
  onStopSynthesis: () => void;
  onNavigateArchitecture: (nodeId?: string) => void;
}

export function SynthesisWorkspace({
  nodes,
  soulProfile,
  providers,
  turns,
  isSynthesizing,
  phase,
  firingNodeIds,
  liveContributions,
  streamingText,
  errorMessage,
  autoSpeak,
  isSpeaking,
  speakingTurnId,
  voiceNotice,
  voiceOptions,
  selectedVoiceId,
  onSelectVoiceId,
  onToggleAutoSpeak,
  onSpeakText,
  onStopSpeaking,
  onUpdateNode,
  onSelectSoulProfile,
  onSendPrompt,
  onStopSynthesis,
  onNavigateArchitecture,
}: SynthesisWorkspaceProps) {
  const [input, setInput] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelRecordingRef = useRef(false);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, streamingText, phase, liveContributions.length]);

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
    return () => {
      cleanupAudioGraph();
    };
  }, [cleanupAudioGraph]);

  const activeNodes = nodes.filter((n) => n.enabled && n.weight > 0);
  const totalWeight = activeNodes.reduce((sum, n) => sum + n.weight, 0) || 1;
  const completedNodeIds = liveContributions.map((c) => c.nodeId);

  const toggleTrace = (turnId: string) => {
    setExpandedTraceIds((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSynthesizing || isTranscribing || activeNodes.length === 0) return;
    setInput('');
    onSendPrompt(trimmed, false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const startRecording = async () => {
    if (isSynthesizing || isTranscribing || activeNodes.length === 0) return;
    setMicError(null);
    onStopSpeaking();
    cancelRecordingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Live mic level meter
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
        setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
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
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        cleanupAudioGraph();
        setIsRecording(false);

        if (cancelRecordingRef.current) {
          chunksRef.current = [];
          return;
        }

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];

        if (blob.size < 600) {
          setMicError('Kayıt çok kısa; lütfen tekrar konuşun.');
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
            reader.onerror = () => reject(new Error('Ses dosyası okunamadı.'));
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
            throw new Error(data.error || 'Ses metne dönüştürülemedi.');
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

  const getProviderShortName = (providerId: string) => {
    const found = providers.find((p) => p.id === providerId);
    if (!found) return providerId;
    return found.name
      .replace('Google ', '')
      .replace('Multi Vision ', '');
  };

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0 max-w-[1440px] w-full mx-auto">
      {/* Left Control & Neural Topology Column */}
      <aside className="w-full lg:w-[370px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#0A0E17] flex flex-col overflow-y-auto">
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Bilinç Çekirdeği Ağı
            </h2>
            <button
              type="button"
              onClick={() => onNavigateArchitecture(selectedNodeId ?? undefined)}
              className="text-xs text-slate-400 hover:text-amber-400 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Lobları Düzenle</span>
            </button>
          </div>

          <NeuralMatrixSvg
            nodes={nodes}
            firingNodeIds={firingNodeIds}
            completedNodeIds={completedNodeIds}
            phase={phase}
            selectedNodeId={selectedNodeId}
            onSelectNode={(id) => setSelectedNodeId((prev) => (prev === id ? null : id))}
          />

          {/* Proportional Synaptic Balance Bar */}
          {activeNodes.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-800/60">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>Ruh Baskınlık Dağılımı</span>
                <span className="font-mono text-slate-500">
                  {activeNodes
                    .slice()
                    .sort((a, b) => b.weight - a.weight)
                    .slice(0, 2)
                    .map((n) => n.name)
                    .join(' + ')}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-900">
                {activeNodes.map((n) => (
                  <div
                    key={n.id}
                    title={`${n.name}: %${Math.round((n.weight / totalWeight) * 100)}`}
                    style={{
                      width: `${(n.weight / totalWeight) * 100}%`,
                      backgroundColor: n.accentHex,
                    }}
                    className="h-full transition-all duration-200"
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Soul Profile & Depth Controls */}
        <div className="p-5 border-b border-slate-800/80 space-y-4">
          <div>
            <label
              htmlFor="soul-preset-select"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              Multi Vision Ruh Profili
            </label>
            <select
              id="soul-preset-select"
              value={soulProfile.id}
              onChange={(e) => {
                const preset = SOUL_PROFILE_PRESETS.find((p) => p.id === e.target.value);
                if (preset) {
                  onSelectSoulProfile({
                    ...preset,
                    allowFailover: soulProfile.allowFailover,
                  });
                }
              }}
              className="w-full bg-[#101624] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
            >
              {SOUL_PROFILE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
              {!SOUL_PROFILE_PRESETS.some((p) => p.id === soulProfile.id) && (
                <option value={soulProfile.id}>{soulProfile.name}</option>
              )}
            </select>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              {soulProfile.subtitle}
            </p>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-400 mb-1.5">
              Sentez Derinliği
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#101624] border border-slate-800 rounded-lg">
              {(['fast', 'balanced', 'deep'] as const).map((depth) => {
                const labels = { fast: 'Hızlı', balanced: 'Dengeli', deep: 'Derin' };
                const active = soulProfile.synthesisDepth === depth;
                return (
                  <button
                    key={depth}
                    type="button"
                    onClick={() =>
                      onSelectSoulProfile({ ...soulProfile, synthesisDepth: depth })
                    }
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {labels[depth]}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={soulProfile.allowFailover}
              onChange={(e) =>
                onSelectSoulProfile({
                  ...soulProfile,
                  allowFailover: e.target.checked,
                })
              }
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-[#101624] accent-amber-500 cursor-pointer shrink-0"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              <strong className="font-medium text-slate-100">
                Kesintisiz Bilinç (Telafi Modu)
              </strong>
              <span className="block text-[11px] text-slate-400">
                Bir API kota/hata verirse diğer motor veya Yerel Çekirdek devreye girer
              </span>
            </span>
          </label>
        </div>

        {/* Neural Node Weights */}
        <div className="p-5 flex-1">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-medium text-slate-400">
              Bilişsel Loblar & API Dağılımı
            </h3>
            <span className="text-xs font-mono text-slate-500">
              {activeNodes.length} aktif
            </span>
          </div>

          <div className="divide-y divide-slate-800/70">
            {nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isFiring = firingNodeIds.includes(node.id);
              const isDone = completedNodeIds.includes(node.id);

              return (
                <div
                  key={node.id}
                  className={`py-3 first:pt-1 transition-colors ${
                    isSelected ? 'bg-slate-800/25 -mx-2 px-2 rounded-md' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={node.enabled}
                        onChange={(e) =>
                          onUpdateNode(node.id, { enabled: e.target.checked })
                        }
                        className="w-4 h-4 rounded border-slate-700 bg-[#101624] accent-amber-500 cursor-pointer shrink-0"
                      />
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: node.enabled ? node.accentHex : '#334155',
                        }}
                        aria-hidden="true"
                      />
                      <span
                        className={`text-sm font-medium truncate ${
                          node.enabled ? 'text-slate-100' : 'text-slate-500'
                        }`}
                      >
                        {node.name}
                      </span>
                    </label>

                    <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
                      {isFiring && <span className="text-amber-400">Ateşleniyor</span>}
                      {!isFiring && isDone && isSynthesizing && (
                        <span className="text-emerald-400">Tamam</span>
                      )}
                      <span className={node.enabled ? 'text-slate-300' : 'text-slate-600'}>
                        %{node.weight}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pl-6">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={!node.enabled}
                      value={node.weight}
                      onChange={(e) =>
                        onUpdateNode(node.id, { weight: Number(e.target.value) })
                      }
                      aria-label={`${node.name} sinaptik ağırlık`}
                      className="mind-slider flex-1 disabled:opacity-40"
                    />
                  </div>

                  <div className="pl-6 mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">
                      {getProviderShortName(node.provider)} · {node.model}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateArchitecture(node.id)}
                      className="text-slate-500 hover:text-slate-300 transition-colors shrink-0 ml-2"
                    >
                      Düzenle
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Synthesis Stage */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#05070B]">
        <div className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-12 py-8">
          <div className="max-w-3xl mx-auto">
            {turns.length === 0 && !isSynthesizing ? (
              <div className="py-8 sm:py-14">
                <p className="text-xs font-mono text-amber-400/90 mb-3">
                  Çoklu Yapay Zeka Bilinç Çekirdeği
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-100 tracking-tight mb-4">
                  Farklı motorlardan doğan tek ve özgün bir ruh.
                </h1>
                <p className="text-base text-slate-400 leading-relaxed max-w-2xl mb-8">
                  Gemini, Groq ve Cohere motorlarına bağlı altı bilişsel lob aynı anda
                  paralel düşünür. Alt kısımdaki <strong>Konuş</strong> butonuna basarak
                  Multi Vision ile doğrudan sesli konuşabilir, sentezlenen cevabı sesli
                  dinleyebilirsiniz.
                </p>

                {/* Active Architecture Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-800/80 py-5 mb-8 text-xs">
                  <div>
                    <div className="text-slate-500 mb-1">Bağlı Motorlar</div>
                    <div className="font-mono text-slate-200">
                      {providers
                        .filter((p) => p.configured && p.id !== 'local')
                        .map((p) => getProviderShortName(p.id))
                        .join(' · ') || 'Yerel Çekirdek'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Sesli Diyalog</div>
                    <div className="text-slate-200">
                      Bas-Konuş Mikrofon + Sesli Yanıt
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Çevrimdışı Güvence</div>
                    <div className="text-slate-200 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Ana Beyin Hazır</span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-400 mb-3">
                    Sentezi Denemek İçin Bir Başlangıç Seçin
                  </p>
                  <div className="grid grid-cols-1 gap-3">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => onSendPrompt(item.prompt, false)}
                        className="text-left p-4 rounded-xl bg-[#0B0F18] border border-slate-800/90 hover:border-amber-500/50 transition-colors group"
                      >
                        <div className="text-xs font-medium text-amber-400 mb-1">
                          {item.label}
                        </div>
                        <div className="text-sm text-slate-300 group-hover:text-slate-100 leading-relaxed">
                          {item.prompt}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {turns.map((turn) => {
                  if (turn.role === 'user') {
                    return (
                      <div key={turn.id} className="flex justify-end">
                        <div className="max-w-[85%] bg-[#111726] border border-slate-800 rounded-xl px-5 py-3.5 text-sm sm:text-[15px] text-slate-100 leading-relaxed whitespace-pre-wrap">
                          {turn.content}
                        </div>
                      </div>
                    );
                  }

                  const traceOpen = Boolean(expandedTraceIds[turn.id]);
                  const isThisSpeaking = isSpeaking && speakingTurnId === turn.id;

                  return (
                    <article
                      key={turn.id}
                      className="border-t border-slate-800/70 pt-6 first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-display font-semibold text-amber-400 text-sm">
                            Multi Vision
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{turn.soulProfileName || soulProfile.name}</span>
                          {turn.synthesizerUsed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-500">
                                {turn.synthesizerUsed}
                              </span>
                            </>
                          )}
                          {turn.totalLatencyMs !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                {(turn.totalLatencyMs / 1000).toFixed(2)} sn
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              isThisSpeaking
                                ? onStopSpeaking()
                                : onSpeakText(turn.content, turn.id)
                            }
                            className={`flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                              isThisSpeaking
                                ? 'text-amber-400 font-medium'
                                : 'text-slate-400 hover:text-amber-400'
                            }`}
                          >
                            {isThisSpeaking ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>Sustur</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Dinle</span>
                              </>
                            )}
                          </button>

                          {turn.contributions && turn.contributions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleTrace(turn.id)}
                              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
                            >
                              <span>
                                Sinaptik İz ({turn.contributions.length} lob)
                              </span>
                              {traceOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {turn.fallbackNotice && (
                        <div className="mb-3 px-3.5 py-2 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs text-amber-200/90">
                          {turn.fallbackNotice}
                        </div>
                      )}

                      <MarkdownRenderer content={turn.content} />

                      {traceOpen && turn.contributions && (
                        <div className="mt-5 border-t border-slate-800/80 pt-4 space-y-4">
                          <p className="text-xs text-slate-400">
                            Multi Vision ruh sentezinden önce alt lobların paralel ürettiği
                            ham içgörüler:
                          </p>
                          <div className="divide-y divide-slate-800/70 border border-slate-800/90 rounded-lg bg-[#0A0E17]">
                            {turn.contributions.map((c) => (
                              <div key={c.nodeId} className="p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="font-semibold text-slate-100 text-sm">
                                      {c.name}
                                    </span>
                                    <span aria-hidden="true" className="text-slate-600">
                                      ·
                                    </span>
                                    <span className="text-slate-400">{c.role}</span>
                                  </div>
                                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                                    <span>%{c.weight} ağırlık</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {c.actualProvider} / {c.actualModel}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{c.latencyMs} ms</span>
                                  </div>
                                </div>

                                {c.fallbackNote && (
                                  <p className="text-[11px] text-amber-400/90 mb-1.5">
                                    Telafi: {c.fallbackNote}
                                  </p>
                                )}

                                {c.error ? (
                                  <p className="text-xs text-rose-400">{c.error}</p>
                                ) : c.impulse ? (
                                  <div className="space-y-1.5 text-sm">
                                    <p className="text-slate-200 leading-relaxed">
                                      {c.impulse.stance}
                                    </p>
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                      <span className="text-amber-400/90 font-medium">
                                        Gerilim / Kör Nokta:
                                      </span>{' '}
                                      {c.impulse.tension}
                                    </p>
                                    <div className="text-[11px] font-mono text-slate-500 pt-0.5">
                                      Ton: {c.impulse.tone} · Güven: %{c.impulse.confidence}
                                    </div>
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}

                {/* Active Live Streaming State */}
                {isSynthesizing && (
                  <div className="border-t border-slate-800/70 pt-6">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-amber-400">
                          {phase === 'subminds'
                            ? `Aşama 1/2 — Bilişsel loblar paralel ateşleniyor (${liveContributions.length}/${activeNodes.length})`
                            : 'Aşama 2/2 — Multi Vision kendi özgün ruhunu sentezliyor'}
                        </span>
                      </div>
                    </div>

                    {liveContributions.length > 0 && phase === 'subminds' && (
                      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-slate-400">
                        {liveContributions.map((c) => (
                          <span key={c.nodeId}>
                            {c.name} ({c.actualProvider}):{' '}
                            {c.error ? 'Hata' : `${c.latencyMs} ms`}
                          </span>
                        ))}
                      </div>
                    )}

                    {streamingText ? (
                      <MarkdownRenderer content={streamingText} />
                    ) : (
                      <div className="space-y-2 py-2">
                        <div className="h-3.5 bg-slate-800/70 rounded w-3/4 animate-pulse" />
                        <div className="h-3.5 bg-slate-800/50 rounded w-1/2 animate-pulse" />
                      </div>
                    )}
                  </div>
                )}

                {errorMessage && (
                  <div className="flex items-start gap-3 p-4 rounded-lg border border-rose-500/40 bg-rose-950/20 text-sm text-rose-200">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-rose-300 mb-0.5">Sentez Hatası</p>
                      <p className="text-xs text-rose-200/90 leading-relaxed">
                        {errorMessage}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div ref={streamEndRef} />
          </div>
        </div>

        {/* Bottom Prompt & Voice Composer */}
        <div className="border-t border-slate-800/80 bg-[#0A0E17] px-5 sm:px-8 lg:px-12 py-4">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
            {(micError || voiceNotice) && (
              <div className="mb-2.5 px-3.5 py-2 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs text-amber-200 flex items-center justify-between gap-2">
                <span>{micError || voiceNotice}</span>
                {micError && (
                  <button
                    type="button"
                    onClick={() => setMicError(null)}
                    className="text-amber-300 hover:text-amber-100 shrink-0"
                    aria-label="Uyarıyı kapat"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {isRecording ? (
              <div className="flex items-center justify-between gap-4 bg-[#121827] border border-amber-500/60 rounded-xl px-4 py-3.5">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-amber-300 mb-1.5">
                      Sizi dinliyorum... Konuşmanız bitince Gönder&apos;e basın.
                    </div>
                    <div className="h-1.5 w-full max-w-xs bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-75"
                        style={{ width: `${Math.max(8, micLevel)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={cancelRecording}
                    className="px-3 py-2 rounded-lg border border-slate-700 hover:border-slate-600 text-xs text-slate-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={stopRecordingAndSend}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Bitir & Gönder</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-end gap-2.5 bg-[#101624] border border-slate-800 focus-within:border-amber-500/60 rounded-xl p-2.5 transition-colors">
                <button
                  type="button"
                  onClick={startRecording}
                  disabled={isSynthesizing || isTranscribing || activeNodes.length === 0}
                  title="Bas ve Multi Vision ile sesli konuş"
                  className="px-3 py-2 rounded-lg border border-slate-700/90 bg-[#151E30] hover:border-amber-500/70 hover:text-amber-300 disabled:opacity-40 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-center"
                >
                  {isTranscribing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Çözümleniyor</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-amber-400" />
                      <span>Konuş</span>
                    </>
                  )}
                </button>

                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    activeNodes.length === 0
                      ? 'Sentez için sol panelden en az bir lobu aktifleştirin...'
                      : 'Multi Vision’a yazın veya Konuş butonuna basıp sesli sorun...'
                  }
                  disabled={isSynthesizing || isTranscribing}
                  className="flex-1 bg-transparent text-sm sm:text-[15px] text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none px-2 py-1 max-h-40"
                />

                {isSynthesizing ? (
                  <button
                    type="button"
                    onClick={onStopSynthesis}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-center"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Durdur</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() || isTranscribing || activeNodes.length === 0}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-center"
                  >
                    <span>Sentezle</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
              <span>
                {activeNodes.length} aktif lob · Ruh Çekirdeği:{' '}
                {getProviderShortName(soulProfile.synthesizerProvider)} (
                {soulProfile.synthesizerModel})
              </span>

              <div className="flex items-center gap-4">
                {voiceOptions.length > 0 && (
                  <select
                    value={selectedVoiceId}
                    onChange={(e) => onSelectVoiceId(e.target.value)}
                    aria-label="ElevenLabs Ses Seçimi"
                    className="bg-[#101624] border border-slate-800 rounded px-2 py-0.5 text-[11px] text-slate-300 focus:outline-none focus:border-amber-500/60 max-w-[150px] truncate"
                  >
                    {voiceOptions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name.split(' - ')[0]}
                      </option>
                    ))}
                  </select>
                )}
                {isSpeaking && (
                  <button
                    type="button"
                    onClick={onStopSpeaking}
                    className="text-amber-400 hover:text-amber-300 flex items-center gap-1"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Sesi Durdur</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleAutoSpeak}
                  className={`flex items-center gap-1 transition-colors ${
                    autoSpeak ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {autoSpeak ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>Sesli Yanıt: {autoSpeak ? 'Açık' : 'Kapalı'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

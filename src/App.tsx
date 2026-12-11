import { useState, useEffect, useRef, useCallback } from 'react';
import type {
  ChatTurn,
  NeuralNode,
  NodeContribution,
  ProviderInfo,
  SoulProfile,
} from './types/mindstone';
import { DEFAULT_NEURAL_NODES, SOUL_PROFILE_PRESETS } from './data/presets';
import { SynthesisWorkspace } from './components/SynthesisWorkspace';
import { VoiceOrbPage } from './components/VoiceOrbPage';
import { MindArchitectureView } from './components/MindArchitectureView';
import { ProvidersView } from './components/ProvidersView';

type ActiveView = 'console' | 'voice' | 'architecture' | 'providers';

export interface VoiceStatusState {
  elevenlabsConfigured: boolean;
  elevenlabsReady: boolean;
  elevenlabsMessage: string;
  elevenlabsVoices: Array<{ id: string; name: string }>;
  geminiTtsReady: boolean;
  groqSttReady: boolean;
}

const STORAGE_KEYS = {
  NODES: 'multivision_nodes_v2',
  SOUL: 'multivision_soul_v2',
  TURNS: 'multivision_turns_v2',
  AUTO_SPEAK: 'multivision_autospeak_v1',
  VOICE_ID: 'multivision_voice_id_v2',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const ALLOWED_PROVIDERS = new Set(['gemini', 'groq', 'cohere', 'local']);

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('console');
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  const [nodes, setNodes] = useState<NeuralNode[]>(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.NODES, DEFAULT_NEURAL_NODES);
    return loaded.map((n) =>
      ALLOWED_PROVIDERS.has(n.provider)
        ? n
        : { ...n, provider: 'gemini', model: 'gemini-3.5-flash-lite' }
    );
  });
  const [soulProfile, setSoulProfile] = useState<SoulProfile>(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.SOUL, SOUL_PROFILE_PRESETS[0]);
    const validProvider = ALLOWED_PROVIDERS.has(loaded.synthesizerProvider);
    return {
      ...loaded,
      allowFailover: loaded.allowFailover ?? true,
      synthesizerProvider: validProvider ? loaded.synthesizerProvider : 'gemini',
      synthesizerModel: validProvider
        ? loaded.synthesizerModel
        : 'gemini-3.5-flash-lite',
    };
  });
  const [turns, setTurns] = useState<ChatTurn[]>(() =>
    loadFromStorage(STORAGE_KEYS.TURNS, [])
  );

  const [autoSpeak, setAutoSpeak] = useState<boolean>(() =>
    loadFromStorage(STORAGE_KEYS.AUTO_SPEAK, true)
  );
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() =>
    loadFromStorage(STORAGE_KEYS.VOICE_ID, 'cjVigY5qzO86Huf0OWal')
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingTurnId, setSpeakingTurnId] = useState<string | null>(null);
  const [speakingLevel, setSpeakingLevel] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatusState | null>(null);

  const [providers, setProviders] = useState<ProviderInfo[]>([
    {
      id: 'gemini',
      name: 'Google Gemini',
      description: 'Yüksek muhakeme kapasiteli ana bilişsel katman ve sentez motoru.',
      configured: true,
      envHint: ['GEMINI_API_KEY'],
      defaultModel: 'gemini-3.5-flash-lite',
      models: [
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
        { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
      ],
    },
    {
      id: 'groq',
      name: 'Groq LPU',
      description: 'Ultra düşük gecikmeli paralel çıkarım.',
      configured: true,
      envHint: ['GROQ_API_KEY'],
      defaultModel: 'openai/gpt-oss-20b',
      models: [
        { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (Hızlı)' },
        { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Derin)' },
        { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
      ],
    },
    {
      id: 'cohere',
      name: 'Cohere',
      description: 'Command A ve Command R+ ile derin bağlam.',
      configured: true,
      envHint: ['COHERE_API_KEY'],
      defaultModel: 'command-a-03-2025',
      models: [
        { id: 'command-a-03-2025', label: 'Command A (03-2025)' },
        { id: 'command-r-plus-08-2024', label: 'Command R+' },
      ],
    },
    {
      id: 'local',
      name: 'Multi Vision Ana Beyni',
      description: 'Harici API olmadığında veya kesinti anında doğrudan düşünen yerleşik çekirdek.',
      configured: true,
      envHint: [],
      defaultModel: 'sovereign-lite-v1',
      models: [{ id: 'sovereign-lite-v1', label: 'Multi Vision Yerel Çekirdek' }],
    },
  ]);
  const [providersLoading, setProvidersLoading] = useState(false);

  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'subminds' | 'soul'>('idle');
  const [firingNodeIds, setFiringNodeIds] = useState<string[]>([]);
  const [liveContributions, setLiveContributions] = useState<NodeContribution[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const playbackRafRef = useRef<number | null>(null);
  const fallbackWaveRafRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NODES, JSON.stringify(nodes));
    } catch {
      // Ignore storage quota errors
    }
  }, [nodes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SOUL, JSON.stringify(soulProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [soulProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TURNS, JSON.stringify(turns));
    } catch {
      // Ignore storage quota errors
    }
  }, [turns]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.AUTO_SPEAK, JSON.stringify(autoSpeak));
    } catch {
      // Ignore storage quota errors
    }
  }, [autoSpeak]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VOICE_ID, JSON.stringify(selectedVoiceId));
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedVoiceId]);

  const fetchProviders = useCallback(async () => {
    setProvidersLoading(true);
    try {
      const [provRes, voiceRes] = await Promise.all([
        fetch('/api/providers'),
        fetch('/api/voice/status'),
      ]);
      if (provRes.ok) {
        const data = (await provRes.json()) as { providers: ProviderInfo[] };
        if (Array.isArray(data.providers) && data.providers.length > 0) {
          setProviders(data.providers);
        }
      }
      if (voiceRes.ok) {
        const vData = (await voiceRes.json()) as VoiceStatusState;
        setVoiceStatus(vData);
      }
    } catch {
      // Keep current catalog if network is transiently unavailable
    } finally {
      setProvidersLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  const cleanupPlaybackVisualizer = useCallback(() => {
    if (playbackRafRef.current !== null) {
      cancelAnimationFrame(playbackRafRef.current);
      playbackRafRef.current = null;
    }
    if (fallbackWaveRafRef.current !== null) {
      cancelAnimationFrame(fallbackWaveRafRef.current);
      fallbackWaveRafRef.current = null;
    }
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    setSpeakingLevel(0);
  }, []);

  const stopSpeaking = useCallback(() => {
    cleanupPlaybackVisualizer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingTurnId(null);
  }, [cleanupPlaybackVisualizer]);

  const speakText = useCallback(
    async (text: string, turnId: string) => {
      stopSpeaking();
      setIsSpeaking(true);
      setSpeakingTurnId(turnId);

      try {
        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voiceId: selectedVoiceId }),
        });

        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          fallbackNotice?: string;
          error?: string;
        };

        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'Ses verisi üretilemedi.');
        }

        setVoiceNotice(data.fallbackNotice ?? null);

        const audioSrc = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        const audio = new Audio(audioSrc);
        audioRef.current = audio;

        try {
          const ctx = new AudioContext();
          playbackCtxRef.current = ctx;
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          const source = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const samplePlayback = () => {
            if (!audioRef.current) return;
            analyser.getByteFrequencyData(freqData);
            let sum = 0;
            for (let i = 0; i < freqData.length; i++) {
              sum += freqData[i];
            }
            const avg = sum / freqData.length;
            setSpeakingLevel(Math.min(100, Math.round((avg / 75) * 100)));
            playbackRafRef.current = requestAnimationFrame(samplePlayback);
          };
          playbackRafRef.current = requestAnimationFrame(samplePlayback);
        } catch {
          // Graceful synthetic pulse if Web Audio context is blocked
          const startTs = performance.now();
          const pulse = () => {
            if (!audioRef.current) return;
            const elapsed = (performance.now() - startTs) / 1000;
            const level = Math.round(38 + Math.sin(elapsed * 7) * 20 + Math.cos(elapsed * 11) * 12);
            setSpeakingLevel(Math.max(10, Math.min(85, level)));
            fallbackWaveRafRef.current = requestAnimationFrame(pulse);
          };
          fallbackWaveRafRef.current = requestAnimationFrame(pulse);
        }

        audio.onended = () => {
          cleanupPlaybackVisualizer();
          setIsSpeaking(false);
          setSpeakingTurnId(null);
          audioRef.current = null;
        };
        audio.onerror = () => {
          cleanupPlaybackVisualizer();
          setIsSpeaking(false);
          setSpeakingTurnId(null);
          audioRef.current = null;
        };

        await audio.play();
      } catch {
        // Safety fallback to browser native Turkish speech synthesis
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const startTs = performance.now();
          const pulse = () => {
            const elapsed = (performance.now() - startTs) / 1000;
            const level = Math.round(36 + Math.sin(elapsed * 6.5) * 20);
            setSpeakingLevel(Math.max(10, Math.min(80, level)));
            fallbackWaveRafRef.current = requestAnimationFrame(pulse);
          };
          fallbackWaveRafRef.current = requestAnimationFrame(pulse);

          const utterance = new SpeechSynthesisUtterance(
            text.replace(/[*#`>]/g, ' ').slice(0, 1000)
          );
          utterance.lang = 'tr-TR';
          utterance.onend = () => {
            cleanupPlaybackVisualizer();
            setIsSpeaking(false);
            setSpeakingTurnId(null);
          };
          utterance.onerror = () => {
            cleanupPlaybackVisualizer();
            setIsSpeaking(false);
            setSpeakingTurnId(null);
          };
          window.speechSynthesis.speak(utterance);
        } else {
          cleanupPlaybackVisualizer();
          setIsSpeaking(false);
          setSpeakingTurnId(null);
        }
      }
    },
    [stopSpeaking, cleanupPlaybackVisualizer, selectedVoiceId]
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const handleUpdateNode = (nodeId: string, patch: Partial<NeuralNode>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, ...patch } : n))
    );
  };

  const handleAddNode = (newNode: NeuralNode) => {
    setNodes((prev) => [...prev, newNode]);
  };

  const handleDeleteNode = (nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
  };

  const handleResetDefaults = () => {
    setNodes(DEFAULT_NEURAL_NODES);
    setSoulProfile(SOUL_PROFILE_PRESETS[0]);
  };

  const handleNewSession = () => {
    if (isSynthesizing) {
      abortRef.current?.abort();
    }
    stopSpeaking();
    setTurns([]);
    setStreamingText('');
    setLiveContributions([]);
    setFiringNodeIds([]);
    setPhase('idle');
    setIsSynthesizing(false);
    setErrorMessage(null);
    setActiveView((prev) => (prev === 'voice' ? 'voice' : 'console'));
  };

  const handleStopSynthesis = () => {
    abortRef.current?.abort();
    setIsSynthesizing(false);
    setPhase('idle');
    setFiringNodeIds([]);
  };

  const handleSendPrompt = async (promptText: string, fromVoice = false) => {
    stopSpeaking();
    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: promptText,
      timestamp: Date.now(),
    };

    const historyForApi = turns.map((t) => ({
      role: t.role,
      content: t.content,
    }));

    setTurns((prev) => [...prev, userTurn]);
    setErrorMessage(null);
    setStreamingText('');
    setLiveContributions([]);
    setFiringNodeIds([]);
    setIsSynthesizing(true);
    setPhase('subminds');

    const controller = new AbortController();
    abortRef.current = controller;

    let collectedText = '';
    const collectedContributions: NodeContribution[] = [];
    let totalLatencyMs: number | undefined;
    let synthesizerUsed: string | undefined;
    let fallbackNotice: string | undefined;

    try {
      const response = await fetch('/api/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          history: historyForApi,
          soulProfile,
          nodes,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        let serverError = `HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) serverError = errJson.error;
        } catch {
          // Ignore non-JSON body
        }
        throw new Error(serverError);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processBlock = (block: string) => {
        const lines = block.split('\n');
        let eventType = 'message';
        const dataLines: string[] = [];

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }

        if (dataLines.length === 0) return;
        const payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;

        if (eventType === 'phase') {
          const nextPhase = payload.phase as 'subminds' | 'soul';
          setPhase(nextPhase);
          if (nextPhase === 'soul') {
            setFiringNodeIds([]);
          }
        } else if (eventType === 'node_start') {
          const nodeId = String(payload.nodeId);
          setFiringNodeIds((prev) => (prev.includes(nodeId) ? prev : [...prev, nodeId]));
        } else if (eventType === 'node_complete') {
          const contribution = payload as unknown as NodeContribution;
          collectedContributions.push(contribution);
          setLiveContributions([...collectedContributions]);
          setFiringNodeIds((prev) => prev.filter((id) => id !== contribution.nodeId));
        } else if (eventType === 'soul_chunk') {
          const chunkText = typeof payload.text === 'string' ? payload.text : '';
          collectedText += chunkText;
          setStreamingText(collectedText);
        } else if (eventType === 'complete') {
          totalLatencyMs =
            typeof payload.totalLatencyMs === 'number'
              ? payload.totalLatencyMs
              : undefined;
          synthesizerUsed =
            typeof payload.synthesizerUsed === 'string'
              ? payload.synthesizerUsed
              : undefined;
          fallbackNotice =
            typeof payload.fallbackNotice === 'string'
              ? payload.fallbackNotice
              : undefined;
        } else if (eventType === 'error') {
          throw new Error(
            typeof payload.message === 'string'
              ? payload.message
              : 'Sentez sırasında hata oluştu.'
          );
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';
        for (const part of parts) {
          if (part.trim()) {
            processBlock(part);
          }
        }
      }

      if (buffer.trim()) {
        processBlock(buffer);
      }

      const finalText = collectedText.trim();
      if (finalText) {
        const soulTurnId = `soul-${Date.now()}`;
        const soulTurn: ChatTurn = {
          id: soulTurnId,
          role: 'soul',
          content: finalText,
          timestamp: Date.now(),
          soulProfileName: soulProfile.name,
          synthesizerUsed,
          fallbackNotice,
          contributions: collectedContributions,
          totalLatencyMs,
        };
        setTurns((prev) => [...prev, soulTurn]);

        if (fromVoice || autoSpeak) {
          speakText(finalText, soulTurnId);
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        if (collectedText.trim()) {
          setTurns((prev) => [
            ...prev,
            {
              id: `soul-${Date.now()}`,
              role: 'soul',
              content: collectedText.trim(),
              timestamp: Date.now(),
              soulProfileName: soulProfile.name,
              synthesizerUsed,
              fallbackNotice,
              contributions: collectedContributions,
            },
          ]);
        }
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Beklenmeyen bir hata oluştu.'
        );
      }
    } finally {
      setIsSynthesizing(false);
      setPhase('idle');
      setFiringNodeIds([]);
      setStreamingText('');
      setLiveContributions([]);
      abortRef.current = null;
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#05070B] text-slate-100 overflow-hidden">
      {/* Three-Zone Top Bar */}
      <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#05070B] px-5 sm:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('console')}
          className="font-display text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          Multi Vision
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="flex items-center gap-6 sm:gap-8 text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveView('console')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'console'
                ? 'border-amber-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Sentez Konsolu
          </button>
          <button
            type="button"
            onClick={() => setActiveView('voice')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'voice'
                ? 'border-amber-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Sesli Sohbet
          </button>
          <button
            type="button"
            onClick={() => {
              setFocusedNodeId(null);
              setActiveView('architecture');
            }}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'architecture'
                ? 'border-amber-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Zihin Mimarisi
          </button>
          <button
            type="button"
            onClick={() => setActiveView('providers')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'providers'
                ? 'border-amber-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Sağlayıcılar
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleNewSession}
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Yeni Oturum
          </button>
        </div>
      </header>

      {/* Active View */}
      {activeView === 'console' && (
        <SynthesisWorkspace
          nodes={nodes}
          soulProfile={soulProfile}
          providers={providers}
          turns={turns}
          isSynthesizing={isSynthesizing}
          phase={phase}
          firingNodeIds={firingNodeIds}
          liveContributions={liveContributions}
          streamingText={streamingText}
          errorMessage={errorMessage}
          autoSpeak={autoSpeak}
          isSpeaking={isSpeaking}
          speakingTurnId={speakingTurnId}
          voiceNotice={voiceNotice}
          voiceOptions={voiceStatus?.elevenlabsReady ? voiceStatus.elevenlabsVoices : []}
          selectedVoiceId={selectedVoiceId}
          onSelectVoiceId={setSelectedVoiceId}
          onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
          onSpeakText={speakText}
          onStopSpeaking={stopSpeaking}
          onUpdateNode={handleUpdateNode}
          onSelectSoulProfile={setSoulProfile}
          onSendPrompt={handleSendPrompt}
          onStopSynthesis={handleStopSynthesis}
          onNavigateArchitecture={(nodeId) => {
            setFocusedNodeId(nodeId ?? null);
            setActiveView('architecture');
          }}
        />
      )}

      {activeView === 'voice' && (
        <VoiceOrbPage
          soulProfile={soulProfile}
          turns={turns}
          isSynthesizing={isSynthesizing}
          phase={phase}
          liveContributions={liveContributions}
          activeNodeCount={nodes.filter((n) => n.enabled).length}
          streamingText={streamingText}
          isSpeaking={isSpeaking}
          speakingLevel={speakingLevel}
          voiceNotice={voiceNotice}
          errorMessage={errorMessage}
          voiceOptions={voiceStatus?.elevenlabsReady ? voiceStatus.elevenlabsVoices : []}
          selectedVoiceId={selectedVoiceId}
          onSelectVoiceId={setSelectedVoiceId}
          onSendPrompt={handleSendPrompt}
          onStopSynthesis={handleStopSynthesis}
          onStopSpeaking={stopSpeaking}
        />
      )}

      {activeView === 'architecture' && (
        <MindArchitectureView
          nodes={nodes}
          soulProfile={soulProfile}
          providers={providers}
          initialNodeId={focusedNodeId}
          onUpdateNode={handleUpdateNode}
          onAddNode={handleAddNode}
          onDeleteNode={handleDeleteNode}
          onUpdateSoulProfile={setSoulProfile}
          onResetDefaults={handleResetDefaults}
          onNavigateProviders={() => setActiveView('providers')}
        />
      )}

      {activeView === 'providers' && (
        <ProvidersView
          providers={providers}
          voiceStatus={voiceStatus}
          isLoading={providersLoading}
          onRefresh={fetchProviders}
        />
      )}
    </div>
  );
}

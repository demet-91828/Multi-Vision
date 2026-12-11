import { CheckCircle2, AlertTriangle, RefreshCw, ShieldCheck, Volume2 } from 'lucide-react';
import type { ProviderInfo } from '../types/mindstone';
import type { VoiceStatusState } from '../App';

interface ProvidersViewProps {
  providers: ProviderInfo[];
  voiceStatus: VoiceStatusState | null;
  isLoading: boolean;
  onRefresh: () => void;
}

export function ProvidersView({
  providers,
  voiceStatus,
  isLoading,
  onRefresh,
}: ProvidersViewProps) {
  const cloudProviders = providers.filter((p) => p.id !== 'local');
  const activeCloudCount = cloudProviders.filter((p) => p.configured).length;

  return (
    <div className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-12 py-10 bg-[#05070B]">
      <div className="max-w-4xl mx-auto space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div>
            <p className="text-xs font-mono text-amber-400 mb-2">
              Aktif Çoklu Yapay Zeka Beyin Bağlantıları
            </p>
            <h1 className="font-display text-3xl font-semibold text-slate-100">
              Bağlı Motorlar ve Ses Sistemi
            </h1>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl leading-relaxed">
              Multi Vision yalnızca sizin tanımladığınız Gemini, Groq ve Cohere API’leri,
              yerleşik Ana Beyni ve sesli konuşma motorları üzerinden çalışır.
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="px-4 py-2 rounded-lg border border-slate-800 hover:border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Durumu Yenile</span>
          </button>
        </div>

        {/* Summary Line */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-b border-slate-800/80 pb-8">
          <div>
            <div className="text-xs text-slate-400 mb-1">Bağlı API Motorları</div>
            <div className="text-2xl font-mono font-semibold text-slate-100">
              {activeCloudCount} / {cloudProviders.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">Konuşma Çözümleme (Mikrofon)</div>
            <div className="text-sm text-slate-200 leading-snug">
              {voiceStatus?.groqSttReady
                ? 'Groq Whisper Turbo + Gemini Transcribe'
                : 'Gemini Transcribe'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">Sesli Yanıt Motoru</div>
            <div className="text-sm text-slate-200 leading-snug">
              {voiceStatus?.elevenlabsReady
                ? 'ElevenLabs Aktif'
                : 'Gemini Ses Motoru (Otomatik Yedek)'}
            </div>
          </div>
        </div>

        {/* Voice Engine Status */}
        <div className="border border-slate-800/90 rounded-xl bg-[#0A0E17] p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Sesli Konuşma Motoru (ElevenLabs &amp; Gemini Ses)
              </h2>
            </div>

            {voiceStatus?.elevenlabsReady ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>ElevenLabs Aktif</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Gemini Ses Devrede</span>
              </span>
            )}
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            {voiceStatus?.elevenlabsMessage ||
              'Ses motoru durumu kontrol ediliyor...'}
          </p>
        </div>

        {/* Provider List */}
        <div className="divide-y divide-slate-800/80 border border-slate-800/90 rounded-xl bg-[#0A0E17]">
          {providers.map((provider) => (
            <div
              key={provider.id}
              className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-semibold text-slate-100">
                    {provider.name}
                  </h3>
                  {provider.id === 'local' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Yerleşik Ana Beyin</span>
                    </span>
                  ) : provider.configured ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Aktif</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Anahtar Bekleniyor</span>
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-400 leading-relaxed">
                  {provider.description}
                </p>

                <div className="text-xs text-slate-500 pt-1">
                  Modeller:{' '}
                  <span className="font-mono text-slate-400">
                    {provider.models.map((m) => m.id).join(' · ')}
                  </span>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                {provider.envHint.length > 0 ? (
                  <>
                    <div className="text-[11px] text-slate-500 mb-1">
                      Ortam Değişkeni
                    </div>
                    <div className="font-mono text-xs text-amber-400/90">
                      {provider.envHint.join(' · ')}
                    </div>
                  </>
                ) : (
                  <div className="text-xs font-mono text-sky-400/90">
                    Her Zaman Hazır
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Plus, RotateCcw, Trash2, AlertTriangle } from 'lucide-react';
import type {
  NeuralNode,
  ProviderId,
  ProviderInfo,
  SoulProfile,
} from '../types/mindstone';

interface MindArchitectureViewProps {
  nodes: NeuralNode[];
  soulProfile: SoulProfile;
  providers: ProviderInfo[];
  initialNodeId?: string | null;
  onUpdateNode: (nodeId: string, patch: Partial<NeuralNode>) => void;
  onAddNode: (node: NeuralNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpdateSoulProfile: (profile: SoulProfile) => void;
  onResetDefaults: () => void;
  onNavigateProviders: () => void;
}

const NODE_COLORS = [
  '#F59E0B',
  '#38BDF8',
  '#A78BFA',
  '#EF4444',
  '#10B981',
  '#FB923C',
  '#EC4899',
  '#14B8A6',
];

export function MindArchitectureView({
  nodes,
  soulProfile,
  providers,
  initialNodeId,
  onUpdateNode,
  onAddNode,
  onDeleteNode,
  onUpdateSoulProfile,
  onResetDefaults,
  onNavigateProviders,
}: MindArchitectureViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    initialNodeId && nodes.some((n) => n.id === initialNodeId)
      ? initialNodeId
      : nodes[0]?.id || 'soul-core'
  );

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  const handleCreateNode = () => {
    const idx = nodes.length + 1;
    const newId = `lobe-${Date.now()}`;
    const preferredProvider =
      providers.find((p) => p.configured && p.id !== 'local') ||
      providers.find((p) => p.id === 'local');

    const newNode: NeuralNode = {
      id: newId,
      name: `Lob ${idx}`,
      role: 'Özel Bilişsel Katman',
      archetype: 'Özel Uzman',
      directive:
        'Bu bilişsel lobun bakış açısını, önceliklerini ve eleştirel süzgecini buraya tanımlayın.',
      weight: 70,
      provider: preferredProvider?.id || 'gemini',
      model: preferredProvider?.defaultModel || 'gemini-3.5-flash-lite',
      enabled: true,
      accentHex: NODE_COLORS[nodes.length % NODE_COLORS.length],
    };
    onAddNode(newNode);
    setSelectedId(newId);
  };

  const handleProviderChange = (nodeId: string, nextProvider: ProviderId) => {
    const providerInfo = providers.find((p) => p.id === nextProvider);
    onUpdateNode(nodeId, {
      provider: nextProvider,
      model: providerInfo?.defaultModel || 'gemini-3.5-flash-lite',
    });
  };

  const handleSoulProviderChange = (nextProvider: ProviderId) => {
    const providerInfo = providers.find((p) => p.id === nextProvider);
    onUpdateSoulProfile({
      ...soulProfile,
      synthesizerProvider: nextProvider,
      synthesizerModel: providerInfo?.defaultModel || 'gemini-3.5-flash-lite',
    });
  };

  const selectedProviderInfo = selectedNode
    ? providers.find((p) => p.id === selectedNode.provider)
    : providers.find((p) => p.id === soulProfile.synthesizerProvider);

  return (
    <div className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
      {/* Lobe & Core Selector List */}
      <aside className="w-full lg:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#0A0E17] p-5 flex flex-col overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Bilişsel Mimari
          </h2>
          <button
            type="button"
            onClick={handleCreateNode}
            className="text-xs font-medium text-amber-400 hover:text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Lob Ekle</span>
          </button>
        </div>

        {/* Multi Vision Core Entry */}
        <button
          type="button"
          onClick={() => setSelectedId('soul-core')}
          className={`w-full text-left p-3 rounded-lg border mb-4 transition-colors ${
            selectedId === 'soul-core'
              ? 'bg-[#121928] border-amber-500/60'
              : 'bg-[#0E131D] border-slate-800/80 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-semibold text-amber-400">
              Multi Vision Ruh Çekirdeği
            </span>
          </div>
          <p className="text-xs text-slate-400 truncate">
            {soulProfile.name} · {soulProfile.synthesizerModel}
          </p>
        </button>

        <div className="text-xs font-medium text-slate-500 mb-2">
          Alt Bilişsel Loblar ({nodes.length})
        </div>

        <div className="space-y-1.5 flex-1">
          {nodes.map((node) => {
            const active = selectedId === node.id;
            const pInfo = providers.find((p) => p.id === node.provider);
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedId(node.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#121928] border-amber-500/60'
                    : 'bg-transparent border-slate-800/70 hover:bg-[#0E131D]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: node.enabled ? node.accentHex : '#334155',
                      }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {node.name}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-400 shrink-0">
                    %{node.weight}
                  </span>
                </div>
                <div className="pl-4 flex items-center justify-between text-xs text-slate-500">
                  <span className="truncate">{node.role}</span>
                  {pInfo && !pInfo.configured && (
                    <span className="text-amber-400 shrink-0 ml-2">Anahtar Yok</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-4 mt-4 border-t border-slate-800/80">
          <button
            type="button"
            onClick={onResetDefaults}
            className="w-full py-2 px-3 rounded-lg border border-slate-800 hover:border-slate-700 text-xs text-slate-300 hover:text-slate-100 flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılan Multi Vision Loblarına Dön</span>
          </button>
        </div>
      </aside>

      {/* Inspector / Editor Stage */}
      <main className="flex-1 overflow-y-auto p-6 sm:p-10 bg-[#05070B]">
        <div className="max-w-2xl mx-auto">
          {selectedId === 'soul-core' || !selectedNode ? (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-mono text-amber-400 mb-1">
                  Merkez Sentez Çekirdeği
                </p>
                <h1 className="font-display text-2xl font-semibold text-slate-100">
                  Multi Vision — Özgün Ruh Tanımı
                </h1>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                  Tüm alt loblardan gelen içgörüleri kendi bilincinde eriterek yeni ve
                  tekil bir ruh üreten merkez çekirdeği ve sentez motorunu ayarlayın.
                </p>
              </div>

              <div className="space-y-4 border-t border-slate-800/80 pt-6">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Ruh Profili Adı
                  </label>
                  <input
                    type="text"
                    value={soulProfile.name}
                    onChange={(e) =>
                      onUpdateSoulProfile({
                        ...soulProfile,
                        id: 'custom-soul',
                        name: e.target.value,
                      })
                    }
                    className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Ruh Sentez Direktifi
                  </label>
                  <textarea
                    rows={4}
                    value={soulProfile.directive}
                    onChange={(e) =>
                      onUpdateSoulProfile({
                        ...soulProfile,
                        id: 'custom-soul',
                        directive: e.target.value,
                      })
                    }
                    className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500/70"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Sentezleyici Motor
                    </label>
                    <select
                      value={soulProfile.synthesizerProvider}
                      onChange={(e) =>
                        handleSoulProviderChange(e.target.value as ProviderId)
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.configured ? '(Aktif)' : '(Secrets Gerekli)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Model
                    </label>
                    <select
                      value={soulProfile.synthesizerModel}
                      onChange={(e) =>
                        onUpdateSoulProfile({
                          ...soulProfile,
                          synthesizerModel: e.target.value,
                        })
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {(
                        providers.find((p) => p.id === soulProfile.synthesizerProvider)
                          ?.models ?? []
                      ).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedProviderInfo && !selectedProviderInfo.configured && (
                  <div className="flex items-start gap-3 p-3.5 rounded-lg border border-amber-500/40 bg-amber-950/20 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p>
                        <strong>{selectedProviderInfo.name}</strong> için sunucu Secrets
                        anahtarı henüz tanımlı değil (
                        <span className="font-mono">
                          {selectedProviderInfo.envHint.join(', ')}
                        </span>
                        ).
                      </p>
                      <button
                        type="button"
                        onClick={onNavigateProviders}
                        className="text-amber-400 underline hover:text-amber-300"
                      >
                        Sağlayıcı bağlantı durumunu görüntüle
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-slate-400 mb-1">
                    Alt Bilişsel Lob
                  </p>
                  <h1 className="font-display text-2xl font-semibold text-slate-100">
                    {selectedNode.name}
                  </h1>
                </div>

                {nodes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = nodes.filter((n) => n.id !== selectedNode.id);
                      onDeleteNode(selectedNode.id);
                      setSelectedId(remaining[0]?.id || 'soul-core');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-800 hover:border-rose-500/50 text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Lobunu Sil</span>
                  </button>
                )}
              </div>

              <div className="space-y-5 border-t border-slate-800/80 pt-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Lob Adı
                    </label>
                    <input
                      type="text"
                      value={selectedNode.name}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, { name: e.target.value })
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Bilişsel Rol
                    </label>
                    <input
                      type="text"
                      value={selectedNode.role}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, { role: e.target.value })
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Sinaptik Ağırlık
                    </label>
                    <span className="text-xs font-mono text-amber-400">
                      %{selectedNode.weight}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={selectedNode.weight}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { weight: Number(e.target.value) })
                    }
                    className="mind-slider w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Bilişsel Sistem Direktifi (Düşünme Biçimi)
                  </label>
                  <textarea
                    rows={4}
                    value={selectedNode.directive}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { directive: e.target.value })
                    }
                    className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500/70"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Bağlı Yapay Zeka Motoru
                    </label>
                    <select
                      value={selectedNode.provider}
                      onChange={(e) =>
                        handleProviderChange(
                          selectedNode.id,
                          e.target.value as ProviderId
                        )
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.configured ? '(Aktif)' : '(Secrets Gerekli)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Model
                    </label>
                    <select
                      value={selectedNode.model}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, { model: e.target.value })
                      }
                      className="w-full bg-[#0B0F18] border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {(
                        providers.find((p) => p.id === selectedNode.provider)?.models ??
                        []
                      ).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedProviderInfo && !selectedProviderInfo.configured && (
                  <div className="flex items-start gap-3 p-3.5 rounded-lg border border-amber-500/40 bg-amber-950/20 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p>
                        <strong>{selectedProviderInfo.name}</strong> motoru için{' '}
                        <span className="font-mono">
                          {selectedProviderInfo.envHint.join(', ')}
                        </span>{' '}
                        tanımlı değil. Telafi modu açıksa diğer aktif motorlardan biri
                        veya Yerel Çekirdek devreye girer.
                      </p>
                      <button
                        type="button"
                        onClick={onNavigateProviders}
                        className="text-amber-400 underline hover:text-amber-300"
                      >
                        Sağlayıcı durumlarını incele
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
                  <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedNode.enabled}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, { enabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-slate-700 bg-[#101624] accent-amber-500 cursor-pointer"
                    />
                    <span>Bu bilişsel lob sentezlere katılsın</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    {NODE_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateNode(selectedNode.id, { accentHex: hex })}
                        aria-label={`Renk ${hex}`}
                        className={`w-5 h-5 rounded-full border transition-transform ${
                          selectedNode.accentHex === hex
                            ? 'border-white scale-110'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

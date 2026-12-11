import type { NeuralNode, SoulProfile, SubMindImpulse } from '../src/types/mindstone.ts';

type IntentKind =
  | 'decision'
  | 'architecture'
  | 'strategy'
  | 'code'
  | 'philosophical'
  | 'general';

function detectIntent(prompt: string): IntentKind {
  const lower = prompt.toLowerCase();
  if (/mimari|sistem|ölçek|altyapı|veritabanı|api|servis|modül/.test(lower)) {
    return 'architecture';
  }
  if (/kod|hata|bug|fonksiyon|typescript|react|python|algoritma/.test(lower)) {
    return 'code';
  }
  if (/seçim|karar|ikilem|mı|mi|yoksa|hangisi|tercih|risk/.test(lower)) {
    return 'decision';
  }
  if (/strateji|büyüme|ürün|pazar|plan|yol haritası|girişim/.test(lower)) {
    return 'strategy';
  }
  if (/bilinç|ruh|etik|anlam|felsefe|insan|özgür|değer/.test(lower)) {
    return 'philosophical';
  }
  return 'general';
}

function extractKeyThemes(prompt: string): string[] {
  const stopWords = new Set([
    'için', 'gibi', 'daha', 'nasıl', 'neden', 'hangi', 'veya', 'ama', 'fakat',
    'ancak', 'ile', 'olan', 'olarak', 'bir', 'iki', 'ben', 'sen', 'biz', 'bu',
    'şu', 'çok', 'az', 'mı', 'mi', 'mu', 'mü', 'ne', 'kadar', 'üzerine', 'hakkında',
  ]);
  const words = prompt
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !stopWords.has(w.toLowerCase()));

  const unique: string[] = [];
  for (const w of words) {
    if (!unique.some((u) => u.toLowerCase() === w.toLowerCase())) {
      unique.push(w);
    }
    if (unique.length >= 5) break;
  }
  return unique;
}

export function runLocalSubMindImpulse(
  node: NeuralNode,
  userPrompt: string
): SubMindImpulse {
  const intent = detectIntent(userPrompt);
  const themes = extractKeyThemes(userPrompt);
  const themePhrase = themes.length > 0 ? themes.slice(0, 3).join(', ') : 'çekirdek konu';
  const roleLower = `${node.name} ${node.role} ${node.directive}`.toLowerCase();

  if (/mimar|yapı|yaratıcı|kurucu/.test(roleLower)) {
    return {
      stance: `${themePhrase} ekseninde parçaları birbirine bağlayan temiz bir omurga kurmak öncelikli. ${intent === 'architecture' || intent === 'code' ? 'Sorumlulukları net modüllere ayırıp karmaşıklığı sınırda tutmak' : 'Ana fikri sade ve ölçeklenebilir bir modele oturtmak'} en güçlü sıçramayı sağlar.`,
      tension: 'Erken aşamada gereksiz soyutlama kurmak hareket hızını yavaşlatabilir.',
      tone: 'Yapısal',
      confidence: 64,
    };
  }

  if (/kıvılcım|hız|sezgi|pragmatik|icra/.test(roleLower)) {
    return {
      stance: `${themePhrase} konusunda uzun teoriler yerine hemen test edilebilir ilk adımı seçmek gerekir. Küçük ama çalışan bir çıktıyı sahaya çıkarıp gerçek geri bildirimle yön düzeltmek belirsizliği hızla eritir.`,
      tension: 'Hızlı hareket ederken geri dönüşü zor kararların üstünden atlama riski doğabilir.',
      tone: 'Pragmatik',
      confidence: 66,
    };
  }

  if (/eleştir|denet|kör nokta|risk|mantık/.test(roleLower)) {
    return {
      stance: `${themePhrase} yaklaşımında en zayıf varsayımı şimdiden test etmek şart. Başarı senaryosu kadar başarısızlık maliyetini ve gizli bağımlılıkları da hesaba katmayan plan ilk baskıda kırılır.`,
      tension: 'Aşırı şüphecilik karar felcine yol açıp harekete geçmeyi kilitleyebilir.',
      tone: 'Sorgulayıcı',
      confidence: 68,
    };
  }

  if (/vicdan|etik|insan|denge/.test(roleLower)) {
    return {
      stance: `${themePhrase} için alınan kararın insanlar ve uzun vadeli güven üzerindeki etkisi merkezde olmalı. Kısa vadeli kazanç uğruna şeffaflıktan ve sürdürülebilirlikten ödün vermek ileride daha ağır bedel üretir.`,
      tension: 'Yalnızca uyum ve tedbir odaklı kalmak rekabetçi fırsat pencerelerini daraltabilir.',
      tone: 'Dengeli',
      confidence: 62,
    };
  }

  if (/kâşif|kasif|olasılık|strateji|öngörü/.test(roleLower)) {
    return {
      stance: `${themePhrase} yalnızca bugünkü problemi çözmemeli; ikinci ve üçüncü aşama olasılıklarını da açık tutmalı. Tek bir senaryoya kilitlenmek yerine B planını mimariye baştan yerleştirmek manevra alanı kazandırır.`,
      tension: 'Çok fazla olasılığı aynı anda açık tutmak odak dağınıklığı yaratabilir.',
      tone: 'İleri Görüşlü',
      confidence: 61,
    };
  }

  return {
    stance: `${themePhrase} başlığında farklı perspektifleri ortak bir bağlamda toplamak gerekir. ${node.role} süzgeciyle konunun ana ekseni netleştirilip tutarlı bir çerçeveye oturtulmalıdır.`,
    tension: 'Kapsam genişledikçe netlik ve odak kaybı yaşanabilir.',
    tone: 'Bütüncül',
    confidence: 60,
  };
}

export function synthesizeLocalSoulResponse(params: {
  soulProfile: SoulProfile;
  userPrompt: string;
  contributions: Array<{
    name: string;
    role: string;
    weight: number;
    impulse: SubMindImpulse;
  }>;
  apiIssues: string[];
}): string {
  const { soulProfile, userPrompt, contributions, apiIssues } = params;
  const intent = detectIntent(userPrompt);
  const themes = extractKeyThemes(userPrompt);
  const sorted = [...contributions].sort((a, b) => b.weight - a.weight);
  const lead = sorted[0];
  const secondary = sorted[1];

  const intentHeadline: Record<IntentKind, string> = {
    decision: 'Karar Ekseni',
    architecture: 'Sistem & Yapı Yaklaşımı',
    strategy: 'Stratejik Yol Haritası',
    code: 'Teknik Uygulama Çerçevesi',
    philosophical: 'Kavramsal Sentez',
    general: 'Bütüncül Değerlendirme',
  };

  const parts: string[] = [];

  if (apiIssues.length > 0) {
    parts.push(
      `> **Yerel Çekirdek Modu (Sınırlı Zeka Katmanı):** Harici bulut API motorları şu an yanıt veremediği için (${apiIssues[0]}), Multi Vision kendi yerel bilişsel çekirdeği üzerinden sentez üretti.`
    );
  } else {
    parts.push(
      `> **Yerel Çekirdek Modu:** Bu yanıt harici bulut API'si kullanılmadan Multi Vision'ın yerleşik hafif yerel sentez motoruyla üretildi.`
    );
  }

  parts.push(
    `### ${intentHeadline[intent]} — ${soulProfile.name}\n\n` +
      `${themes.length > 0 ? `**${themes.join(', ')}**` : 'Bu konu'} odağında tüm iç katmanlarımı tek bir çizgide birleştirdiğimde öne çıkan temel denge şu: ` +
      (lead ? `${lead.impulse.stance}` : 'Konuyu net bir omurga ve ölçülebilir adımlar etrafında toplamak gerekiyor.')
  );

  if (secondary) {
    parts.push(
      `Aynı anda içsel denge mekanizmam şunu da hatırlatıyor: ${secondary.impulse.stance}`
    );
  }

  const tensions = sorted
    .map((c) => c.impulse.tension)
    .filter(Boolean)
    .slice(0, 3);

  if (tensions.length > 0) {
    parts.push(
      `#### Dikkat Edilmesi Gereken Gerilimler\n` +
        tensions.map((t) => `- ${t}`).join('\n')
    );
  }

  parts.push(
    `#### Önerilen Net Adımlar\n` +
      `1. **Çekirdeği Sabitle:** En yüksek etkiyi üreten temel varsayımı ve sınırı netleştir.\n` +
      `2. **Küçük Doğrulama Kur:** Geri dönüşü pahalı kararları almadan önce dar kapsamlı bir test ile gerçeği ölç.\n` +
      `3. **Dengeyi Koru:** Hız, teknik sağlamlık ve uzun vadeli güven arasındaki gerilimi tek taraflı bozma.`
  );

  return parts.join('\n\n');
}

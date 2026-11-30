import { resolveLanguageMeta } from '../shared/types.js';

const TRADITIONAL_ONLY_CHARS =
  '體臺萬與專業東絲兩嚴喪個豐臨為麗舉麼義烏樂喬習鄉書買亂爭於虧雲亞產親億僅從倉儀們價眾優會傳傷倫偽佇佈佔何餘佛作佩來例供應俠偵側僑備傢傳僅傾動務勝勞勢勤勸區醫協單賣衛卻廠壓厭厲去參又發變口只叫台號司嘆嗎君啟吳員問啞喚喜喝喪單嚴囉囊國圖圓團圍園堅報場塊塑塗塞填境增墨壓壘壞壯壽夠夢夥夾奪獎奮婦媽嬰學孫寧實審寫寬寶寵將專對導尋層屬岡嶽嶺島峽峰崇嵐嶠川幣師帳帶幀幫廣莊慶應廬龐開異棄張強彈歸當錄彙彥彩影徹徵德憶態應懷懸戀戲戶戰擁擔據擠擬擴攝擺擾斷無時晝晉曉暈暉暫暢曆書會條來東松板極構標樣機檔檢權歡歐歲歸歷氣匯漢潔潛澤濟濱濕濾濫點煩熱燈燒營燦爐爛爭為爾牆牘牽猶獨獄獵獻獸環現產電畫當發盜監盤盧眾睜確碼磁磚磨礎礙禮禱種稱穀積穩穫窮窯窩窗簡築籌簽籃籍類糧糰緊紅約級紀紋納紐純紗紙紛素索紫累細組終結絕絡給統絲經綜綠維綱網緊緒線緣編緩緬緯練縣縮縱總繁織繞繪繳繼續網羅罰罷罵義習翻老聽職聯聲聰肅腦腫腳臉臘騰與興舉舊艙艦色藝節範圍華萬落葉著蓋蓮蔥蔣藍藏藥蘊蘇蘋果蘭處虛號虧蟲融衛補裝製複襲見觀規覺覽親計訂認討讓訓議訊記講許論設訪證評識訴診詞譯試詩誠話誕詢該詳語誤說請諸諾讀課誰調談誼謀謂講謝謠謹證識譜警譯議護譽變讓讚貝貞負財貢貧貨販貪貫責貯貴買費貼賀資賈賦質賬賭賴賺購賽贊贈贏趕趙起趨足躍跡踐踴踏身車軌軍軒軟較載輔輕輛輝輩輪輯輸轉轍轟辦辭辯農進違連運過達違遙適遭遮遲遷選遺遼邁還邊邏輯酒醫醬釋里重量針釣銀銅銘銷鋁鋒錯錢錦錫鍵鍾鎮鏡長門閃閉開閒間閔閘閣閱閹閻關闡防際陸陳陰陣階隨險隱隻雙雜雞離難雨雲電需震霧露霸青靜非面韌韓音頁頂項順須預頑頓頒頌領頻題額顏願類顧顯風飛食飯飲飾飽養餐餘館首馬駐駕驗驚體高髮鬧鬱魚魯鮮鳥鳴鴻鵬鵝鷹鹽麗麥麵黃點黨齊齋齒齡龍龜';

const SIMPLIFIED_ONLY_CHARS =
  '体万与专业东丝两严丧个丰临为丽举么义乌乐乔习乡书买乱争于亏云亚产亲亿仅从仓仪们价众优会传伤伦伪伫布占何余佛作佩来例供应侠侦侧侨备家倾动务胜劳势勤劝区医协单卖卫却厂压厌厉参发变号叹吗启吴员问哑唤喜喝啰囊国图圆团围园坚报场块塑涂塞填境增墨垒坏壮寿够梦伙夹夺奖奋妇妈婴学孙宁实审写宽宝宠将专对导寻层属冈岳岭岛峡峰崇岚峤币师帐带帧帮广庄庆应庐庞开异弃张强弹归当录汇彦彩影彻征德忆态怀悬恋戏户战拥担据挤拟扩摄摆扰断无时昼晋晓晕晖暂畅历条松板极构标样机档检权欢欧岁气汉洁潜泽济滨湿滤滥点烦热灯烧营灿炉烂尔墙牍牵犹独狱猎献兽环现电画盗监盘卢睁确码磁砖磨础碍礼祷种称谷积稳获穷窑窝窗简筑筹签篮籍类粮团紧红约级纪纹纳纽纯纱纸纷素索紫累细组终结绝络给统经综绿维纲网绪线缘编缓缅纬练县缩纵总繁织绕绘缴继续罗罚罢骂听职联声聪肃脑肿脚脸腊腾兴旧舱舰艺节范围华落叶着盖莲葱蒋蓝藏药蕴苏苹果兰处虚虫融补装制复袭见观规觉览计订认讨让训议讯记讲许论设访证评识诉诊词译试诗诚话诞询该详语误说请诸诺读课谁调谈谊谋谓谢谣谨谱警护誉赞贝贞负财贡贫货贩贪贯责贮贵费贴贺资贾赋质账赌赖赚购赛赠赢赶赵趋跃迹践踊车轨军轩软较载辅轻辆辉辈轮辑输转辙轰办辞辩农进违连运过达遥适遭遮迟迁选遗辽迈还边逻辑酱释针钓银铜铭销铝锋错钱锦锡键钟镇镜长门闪闭闲间闵闸阁阅阉阎关阐防际陆陈阴阵阶随险隐只双杂鸡离难电需震雾露霸静韧韩音页顶项顺须预顽顿颁颂领频题额颜愿顾显风飞饭饮饰饱养餐馆马驻驾验惊发闹郁鱼鲁鲜鸟鸣鸿鹏鹅鹰盐麦面黄党齐斋齿龄龙龟';

const TRAD_SET = new Set([...TRADITIONAL_ONLY_CHARS].filter((c) => !SIMPLIFIED_ONLY_CHARS.includes(c)));
const SIMP_SET = new Set([...SIMPLIFIED_ONLY_CHARS].filter((c) => !TRADITIONAL_ONLY_CHARS.includes(c)));

const LATIN_STOPWORDS: Record<string, Set<string>> = {
  en: new Set(['the', 'and', 'for', 'with', 'when', 'use', 'this', 'from', 'that', 'into', 'your', 'file', 'files', 'agent', 'user', 'asks']),
  es: new Set(['el', 'la', 'los', 'las', 'para', 'con', 'cuando', 'este', 'esta', 'como', 'del', 'por', 'una', 'unos', 'usuario']),
  fr: new Set(['le', 'la', 'les', 'pour', 'avec', 'quand', 'cette', 'dans', 'des', 'une', 'sur', 'par', 'utilisateur', 'fichier']),
  de: new Set(['der', 'die', 'das', 'und', 'für', 'mit', 'wenn', 'diese', 'ein', 'eine', 'aus', 'zum', 'zur', 'benutzer', 'datei']),
  pt: new Set(['para', 'com', 'quando', 'este', 'esta', 'uma', 'dos', 'das', 'pelo', 'pela', 'como', 'usuário', 'arquivo']),
};

function stripTechnicalTokens(text: string): string {
  return text
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:^|\s)\/[a-z0-9_.:-]+/gi, ' ')
    .replace(/(?:^|\s)--?[a-z0-9_-]+/gi, ' ')
    .replace(/[A-Za-z0-9_.-]+\.[A-Za-z0-9_.-]+/g, ' ')
    .replace(/[0-9_/*#@$%^&()[\]{}<>+=|\\~-]+/g, ' ');
}

export function normalizeLanguageCode(code: string): string {
  return resolveLanguageMeta(code).code;
}

export function detectLanguage(rawText: string): string {
  const cleaned = stripTechnicalTokens(rawText || '').trim();
  if (!cleaned) return 'unknown';

  let cjk = 0;
  let kana = 0;
  let hangul = 0;
  let cyrillic = 0;
  let latin = 0;
  let tradHits = 0;
  let simpHits = 0;

  for (const ch of cleaned) {
    const cp = ch.codePointAt(0) ?? 0;
    if ((cp >= 0x3040 && cp <= 0x309f) || (cp >= 0x30a0 && cp <= 0x30ff)) {
      kana++;
    } else if ((cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0x1100 && cp <= 0x11ff)) {
      hangul++;
    } else if (cp >= 0x4e00 && cp <= 0x9fff) {
      cjk++;
      if (TRAD_SET.has(ch)) tradHits++;
      if (SIMP_SET.has(ch)) simpHits++;
    } else if (cp >= 0x0400 && cp <= 0x04ff) {
      cyrillic++;
    } else if ((cp >= 0x0041 && cp <= 0x007a) || (cp >= 0x00c0 && cp <= 0x024f)) {
      latin++;
    }
  }

  const totalLetters = cjk + kana + hangul + cyrillic + latin;
  if (totalLetters === 0) return 'unknown';

  if (kana >= 2 || (kana >= 1 && kana + cjk >= 4 && hangul === 0)) {
    return 'ja';
  }
  if (hangul >= 2 || (hangul >= 1 && hangul / totalLetters >= 0.15)) {
    return 'ko';
  }
  if (cyrillic >= 3 && cyrillic / totalLetters >= 0.25) {
    return 'ru';
  }
  // Chinese descriptions often include English product/API names (e.g. Chrome DevTools MCP),
  // whereas long English descriptions may quote a few Chinese example phrases.
  // Requiring >= 12% CJK ratio prevents English text with occasional Chinese quotes from misclassifying.
  if (cjk >= 4 && cjk / totalLetters >= 0.12) {
    if (tradHits >= 2 && tradHits > simpHits * 1.5) {
      return 'zh-TW';
    }
    return 'zh-CN';
  }

  if (latin > 0) {
    // Check diacritics & stopwords for European languages
    const lower = cleaned.toLowerCase();
    const words = lower.match(/\p{L}+/gu) ?? [];
    const scores: Record<string, number> = { en: 0, es: 0, fr: 0, de: 0, pt: 0 };

    if (/[äöüß]/i.test(cleaned)) scores.de += 3;
    if (/[ñ¿¡]/i.test(cleaned)) scores.es += 3;
    if (/[çàâêîôûœ]/i.test(cleaned)) scores.fr += 2.5;
    if (/[ãõç]/i.test(cleaned)) scores.pt += 2.5;

    for (const w of words) {
      for (const [lang, set] of Object.entries(LATIN_STOPWORDS)) {
        if (set.has(w)) scores[lang] += 1;
      }
    }

    let bestLang = 'en';
    let bestScore = scores.en;
    for (const lang of ['es', 'fr', 'de', 'pt'] as const) {
      if (scores[lang] > bestScore && scores[lang] >= 2) {
        bestLang = lang;
        bestScore = scores[lang];
      }
    }
    return bestLang;
  }

  return 'unknown';
}

export function isSameTargetLanguage(detected: string, target: string): boolean {
  if (!detected || detected === 'unknown') return false;
  const normDetected = normalizeLanguageCode(detected);
  const normTarget = normalizeLanguageCode(target);
  return normDetected.toLowerCase() === normTarget.toLowerCase();
}

// 版本v37.6
(() => {
  if (window.__survivorAutoBotUI) {
    window.__survivorAutoBotUI.remove();
  }
  if (window.__survivorSpeedUI) {
    window.__survivorSpeedUI.remove();
  }
  if (window.__silverRateTimer) {
    clearInterval(window.__silverRateTimer);
    window.__silverRateTimer = null;
  }

  const REPLAY_TARGET_TEXT = '再戰';
  const RETURN_TOWN_TEXT = '返回揚州主城';
  const STATION_BTN_ID = 'btn-town-battle';
  const STATION_BTN_TEXT = '驛站長・出擊';
  const TOWER_BTN_PREFIX = '★ 登塔挑戰【';
  const PAUSE_BTN_ID = 'btn-pause';
  const RETREAT_BTN_ID = 'btn-pause-tower-retreat';
  const RETREAT_BTN_TEXT = '撤離並結算獎勵';

  const FLOOR_MODE_HIGHEST = 'highest';
  const FLOOR_MIN = 1;
  const FLOOR_MAX = 1501;
  const FLOOR_STEP = 5;
  const DEFAULT_FLOOR = 96;
  const DEFAULT_RETREAT_TARGET_FLOOR = 100;
  const HIGHEST_FLOOR_DETECT_DELAY_MS = 2000;

  const ARROW_DIRECTIONS = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  const ARROW_SYMBOLS = {
    UP: '↑',
    LEFT: '←',
    DOWN: '↓',
    RIGHT: '→'
  };
  // 8 方位（含單方向與斜走組合），每一步完全獨立隨機挑選
  const RANDOM_WALK_PATTERNS = [
    ['UP'],
    ['DOWN'],
    ['LEFT'],
    ['RIGHT'],
    ['UP', 'LEFT'],
    ['UP', 'RIGHT'],
    ['DOWN', 'LEFT'],
    ['DOWN', 'RIGHT']
  ];

  const MIN_ARROW_HOLD_MS = 100;
  const DEFAULT_ARROW_HOLD_MS = 500;
  const ARROW_JITTER_RATIO = 0.3; // 單鍵持續時間 ±30% 浮動
  const MIN_STEP_PAUSE_MS = 50;
  const MAX_STEP_PAUSE_MS = 250; // 兩步之間隨機短暫停頓 50ms ~ 250ms

  const MIN_SPACE_INTERVAL_MS = 100;
  const DEFAULT_SPACE_INTERVAL_MS = 1350;
  const SPACE_UPWARD_JITTER_MAX_RATIO = 0.5; // 空白鍵間隔向上浮動 0% ~ +50%（越高%權重越低）
  const KEY_REPEAT_MS = 120;

  // 低耗電排程：主城 1000ms、副本與結算偵測預設 10000ms（安全降載時 20000ms）、結算點擊緩衝 2000ms
  const TOWN_SCAN_INTERVAL_MS = 250;
  const DUNGEON_SCAN_INTERVAL_MS = 10000;
  const DUNGEON_SAFE_THROTTLE_INTERVAL_MS = 20000;
  const RESULT_CHECK_INTERVAL_MS = 10000;
  const RESULT_SAFE_THROTTLE_INTERVAL_MS = 20000;
  const RESULT_CLICK_DELAY_MS = 2000;
  const RETURN_TOWN_COOLDOWN_MS = 5000;
  const TOWN_CLICK_COOLDOWN_MS = 250;
  const TOWN_ENTRY_DELAY_MS = 500;
  const POST_STATION_FOLLOWUP_MS = 250;
  const DUNGEON_KEY_START_DELAY_MS = 500;
  const RETREAT_STEP_INTERVAL_MS = 1000;
  const RETREAT_COOLDOWN_MS = 5000;
  const LOW_HP_RETREAT_THRESHOLD_PCT = 20;
  const MIN_RETREAT_BATTLE_SECONDS = 180; // 遊戲時長需滿 3 分鐘（180 秒）才可執行撤離/低血量撤離
  const SILVER_CAP_10E = 1000000000;                     // 銀兩上限：10 億
  const SILVER_CAP_100E = 10000000000;                   // 無上限模式下的設定天花板：100 億
  const SILVER_CAP_MODE_10E = '1000000000';
  const SILVER_CAP_MODE_UNLIMITED = 'unlimited';
  const DEFAULT_SILVER_CAP_MODE = SILVER_CAP_MODE_UNLIMITED; // 預設銀兩上限改為「無上限」

  const UNLIMITED_DEFAULT_TRIGGER_SILVER = 2050000000; // 無上限模式預設觸發兌幣：20 億 5000 萬
  const UNLIMITED_DEFAULT_KEEP_SILVER = 2000000000;    // 無上限模式預設保留銀兩：20 億
  const DEFAULT_TRIGGER_SILVER = UNLIMITED_DEFAULT_TRIGGER_SILVER;
  const DEFAULT_KEEP_SILVER = UNLIMITED_DEFAULT_KEEP_SILVER;
  const SILVER_EXCHANGE_UNIT_COST = 100000;            // 每 10 萬銀兩換 1 娛樂幣
  const MAX_EXCHANGE_COINS_PER_BATCH = 5000;           // 單次兌幣最高 5,000 枚（超過則同趟分次兌幣）
  const MIN_SILVER_SETTING = 0;
  const SILVER_SETTING_STEP = 50000000;                // 每次遞增 5,000 萬


  const SPEED_OPTIONS = [
    ...Array.from({ length: 11 }, (_, i) => Number((1 + i * 0.1).toFixed(2))),
    2.25,
    2.5,
    2.75,
    3
  ];

  const KEY_SPECS = {
    UP: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38, which: 38 },
    LEFT: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37, which: 37 },
    DOWN: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40 },
    RIGHT: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39 },
    SPACE: { key: ' ', code: 'Space', keyCode: 32, which: 32 }
  };

  // --- 碼表變速器狀態與 API 備份 ---
  let speedEnabled = false;
  let speedMultiplier = 1.2; // 碼錶倍率預設值為 1.2 倍（需搭配「碼表變速」開關啟用）

  const origRAF = window.requestAnimationFrame.bind(window);
  const origPerfNow = performance.now.bind(performance);
  const origDateNow = Date.now.bind(Date);
  const origTimeout = window.setTimeout.bind(window);
  const origInterval = window.setInterval.bind(window);

  // 保留原生 Console 函式供黑底監控日誌使用
  const origLog = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  const getActiveSpeed = () => (speedEnabled ? speedMultiplier : 1.0);

  let lastRawTs = null;
  let virtualTs = null;

  const mapTimestamp = (rawTs) => {
    const rate = getActiveSpeed();
    if (lastRawTs === null) {
      lastRawTs = rawTs;
      virtualTs = rawTs;
      return virtualTs;
    }
    const delta = Math.max(0, rawTs - lastRawTs);
    virtualTs += delta * rate;
    lastRawTs = rawTs;
    return virtualTs;
  };

  let lastRealPerf = origPerfNow();
  let virtualPerf = lastRealPerf;

  let lastRealDate = origDateNow();
  let virtualDate = lastRealDate;

  const syncClocks = () => {
    const nowPerf = origPerfNow();
    const rate = getActiveSpeed();
    virtualPerf += (nowPerf - lastRealPerf) * rate;
    lastRealPerf = nowPerf;

    const nowDate = origDateNow();
    virtualDate += (nowDate - lastRealDate) * rate;
    lastRealDate = nowDate;
  };

  const applySpeedHooks = () => {
    syncClocks();
    lastRawTs = null;

    window.requestAnimationFrame = (cb) =>
      origRAF((rawTs) => {
        cb(mapTimestamp(rawTs));
      });

    performance.now = () => {
      syncClocks();
      return virtualPerf;
    };

    Date.now = () => {
      syncClocks();
      return Math.floor(virtualDate);
    };

    window.setTimeout = (fn, delay, ...args) => {
      const d = Number(delay) || 0;
      return origTimeout(fn, d / getActiveSpeed(), ...args);
    };

    window.setInterval = (fn, delay, ...args) => {
      const d = Number(delay) || 0;
      return origInterval(fn, d / getActiveSpeed(), ...args);
    };
  };

  const restoreSpeedOriginals = () => {
    syncClocks();
    lastRawTs = null;
    window.requestAnimationFrame = origRAF;
    performance.now = origPerfNow;
    Date.now = origDateNow;
    window.setTimeout = origTimeout;
    window.setInterval = origInterval;
  };

  // --- 省電防休眠（超暗最頂層遮罩 + Screen Wake Lock） ---
  let dimWakeLockEnabled = false;
  let wakeLockSentinel = null;
  let dimWakeMaskEl = null;
  let btnDimWakeLock = null;

  const ensureDimWakeMask = () => {
    if (dimWakeMaskEl) return dimWakeMaskEl;
    const mask = document.createElement('div');
    mask.id = '__survivor_dim_wake_mask__';
    mask.style.cssText = [
      'position: fixed',
      'inset: 0',
      'z-index: 2147483647',
      'background: rgba(0, 0, 0, 0.72)',
      'pointer-events: none',
      'display: none',
      'transition: opacity 0.2s ease'
    ].join(';');
    document.documentElement.appendChild(mask);
    dimWakeMaskEl = mask;
    return mask;
  };

  const requestScreenWakeLock = async () => {
    if (!dimWakeLockEnabled) return;
    if (!('wakeLock' in navigator) || !navigator.wakeLock?.request) {
      origWarn('[防休眠] 目前瀏覽器不支援 Screen Wake Lock API，已啟用超暗遮罩');
      return;
    }
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener?.('release', () => {
        wakeLockSentinel = null;
      });
      origLog('[防休眠] 已取得螢幕常亮鎖定（Screen Wake Lock）');
    } catch (err) {
      origWarn('[防休眠] 螢幕常亮申請未通過（可能為低電量或非前景分頁）：', err?.message || err);
    }
  };

  const releaseScreenWakeLock = async () => {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch (_) {}
    wakeLockSentinel = null;
  };

  const handleWakeVisibilityChange = () => {
    if (document.visibilityState === 'visible' && dimWakeLockEnabled && blackScreenEnabled) {
      requestScreenWakeLock();
    }
  };
  document.addEventListener('visibilitychange', handleWakeVisibilityChange);

  const renderDimWakeButton = () => {
    if (!btnDimWakeLock) return;
    if (dimWakeLockEnabled) {
      btnDimWakeLock.textContent = '省電防休眠：開啟中';
      btnDimWakeLock.style.background = '#059669';
      btnDimWakeLock.style.borderColor = '#34d399';
      btnDimWakeLock.style.color = '#ffffff';
    } else {
      btnDimWakeLock.textContent = '省電防休眠：已關閉';
      btnDimWakeLock.style.background = '#1e293b';
      btnDimWakeLock.style.borderColor = '#334155';
      btnDimWakeLock.style.color = '#e2e8f0';
    }
  };

  const setDimWakeLockEnabled = (enabled) => {
    dimWakeLockEnabled = Boolean(enabled);
    const mask = ensureDimWakeMask();
    mask.style.display = dimWakeLockEnabled ? 'block' : 'none';
    renderDimWakeButton();
    if (dimWakeLockEnabled) {
      requestScreenWakeLock();
    } else {
      releaseScreenWakeLock();
    }
  };

  // --- 省電黑畫面與安全降載狀態 ---
  let blackScreenEnabled = false;
  let safeThrottleEnabled = false;
  let blackScreenChatPreferredVisible = false;
  let chatOriginalParent = null;
  let chatOriginalNextSibling = null;
  let elBlackChatSection = null;
  let btnBlackChatToggle = null;
  let elBlackChatMount = null;
  const silverHistory = [];

  const CHAT_WIDGET_ID = 'town-chat-widget';
  const CHAT_EMBED_STYLE_ID = '__survivor_black_chat_style__';

  // 再戰次數、死亡次數、超時次數、低血量撤離次數分開統計
  let replayCount = 0;
  let deathCount = 0;
  let timeoutCount = 0;
  let lowHpRetreatCount = 0;

  // 累計總銀兩收入（腳本啟動掛機以來累計賺到的總銀兩）與單次副本銀兩追蹤
  let totalEarnedSilver = 0;
  let currentRunPeakSilver = 0;
  let isTrackingSilverRun = false;

  const trackAndGetSilverStats = (inTownNow) => {
    const rawSilver = parseHudSilver();
    if (inTownNow) {
      if (isTrackingSilverRun && currentRunPeakSilver > 0) {
        totalEarnedSilver += currentRunPeakSilver;
        currentRunPeakSilver = 0;
      }
      isTrackingSilverRun = false;
      return {
        currentRunSilver: 0,
        totalSilver: totalEarnedSilver
      };
    }

    isTrackingSilverRun = true;
    const validSilver = rawSilver !== null && Number.isFinite(rawSilver) && rawSilver >= 0 ? rawSilver : 0;
    if (validSilver < currentRunPeakSilver && currentRunPeakSilver > 0) {
      // 若同場中銀兩重設（例如直接點再戰開始新局），先把上一輪最高值累加入總銀兩
      totalEarnedSilver += currentRunPeakSilver;
      currentRunPeakSilver = validSilver;
    } else if (validSilver > currentRunPeakSilver) {
      currentRunPeakSilver = validSilver;
    }

    return {
      currentRunSilver: currentRunPeakSilver,
      totalSilver: totalEarnedSilver + currentRunPeakSilver
    };
  };

  // 程式總運行時間（以真實時間 origDateNow 計算，不受碼表變速影響；開始掛機或進入戰鬥後啟動）
  let totalRunStartAt = null;
  let accumulatedRunMs = 0;

  const startTotalRunTimerIfNeeded = () => {
    if (totalRunStartAt === null) {
      totalRunStartAt = origDateNow();
    }
  };

  const getTotalRunDurationText = () => {
    const elapsedMs =
      accumulatedRunMs + (totalRunStartAt !== null ? Math.max(0, origDateNow() - totalRunStartAt) : 0);
    const totalSec = Math.floor(elapsedMs / 1000);
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  };

  const isElementVisible = (el) => {
    if (!el) return false;
    if (el.hidden || el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };

  const parseHudTimerInfo = () => {
    const el = document.querySelector('#hud-timer');
    if (!el || !isElementVisible(el)) {
      return { inBattle: false, displayText: '未在戰鬥中', seconds: null };
    }
    const raw = (el.textContent || '').trim();
    const match = raw.match(/(\d+):(\d{2})/);
    if (!match) {
      return { inBattle: false, displayText: '未在戰鬥中', seconds: null };
    }
    const mins = parseInt(match[1], 10);
    const secs = parseInt(match[2], 10);
    return {
      inBattle: true,
      displayText: match[0],
      seconds: mins * 60 + secs
    };
  };

  const parseHudSeconds = () => {
    const info = parseHudTimerInfo();
    return info.seconds;
  };

  const parseHudSilver = () => {
    const el = document.querySelector('#hud-silver');
    if (!el) return null;
    const match = (el.textContent || '').match(/銀兩[：:]\s*([\d,]+)/);
    if (!match) return null;
    return parseInt(match[1].replace(/,/g, ''), 10);
  };

  let cachedWalletSilver = null;
  let cachedCasinoCoins = null;

  const parseSilverFromNodeList = (root) => {
    const chips = Array.from((root || document).querySelectorAll('.meta-pill-chip'));
    for (let i = 0; i < chips.length; i++) {
      const txt = (chips[i].textContent || '').replace(/\s+/g, ' ').trim();
      const match = txt.match(/(?:持有)?銀兩\s*[：:]?\s*([\d,]+)/);
      if (match) {
        const val = parseInt(match[1].replace(/,/g, ''), 10);
        if (Number.isFinite(val)) {
          return val;
        }
      }
    }
    return null;
  };

  const parseWalletSilver = () => {
    const dlg = document.querySelector('#casino-counter-dialog');
    const fromDlg = dlg ? parseSilverFromNodeList(dlg) : null;
    if (fromDlg !== null) {
      cachedWalletSilver = fromDlg;
      return fromDlg;
    }
    const fromDoc = parseSilverFromNodeList(document);
    if (fromDoc !== null) {
      cachedWalletSilver = fromDoc;
      return fromDoc;
    }
    return cachedWalletSilver;
  };

  const parseCasinoCoinsFromNodeList = (root) => {
    const chips = Array.from((root || document).querySelectorAll('.meta-pill-chip'));
    for (let i = 0; i < chips.length; i++) {
      const txt = (chips[i].textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt.includes('娛樂幣')) continue;
      const match = txt.match(/娛樂幣(?:（[^）]*）)?\s*[：:]?\s*([\d,]+)/);
      if (match) {
        const val = parseInt(match[1].replace(/,/g, ''), 10);
        if (Number.isFinite(val)) {
          return val;
        }
      }
    }
    return null;
  };

  const parseCasinoCoins = () => {
    const dlg = document.querySelector('#casino-counter-dialog');
    const fromDlg = dlg ? parseCasinoCoinsFromNodeList(dlg) : null;
    if (fromDlg !== null) {
      cachedCasinoCoins = fromDlg;
      return fromDlg;
    }
    const fromDoc = parseCasinoCoinsFromNodeList(document);
    if (fromDoc !== null) {
      cachedCasinoCoins = fromDoc;
      return fromDoc;
    }
    return cachedCasinoCoins;
  };

  const getRawWaveOrCalloutText = () => {
    const waveEl = document.querySelector('#hud-wave');
    if (waveEl && isElementVisible(waveEl)) {
      const waveText = (waveEl.textContent || '')
        .replace(/^["'“”]+|["'“”]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (waveText) {
        return waveText;
      }
    }

    const calloutEl = document.querySelector('#tower-floor-callout-text');
    if (calloutEl && isElementVisible(calloutEl)) {
      const calloutText = (calloutEl.textContent || '')
        .replace(/^["'“”]+|["'“”]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (calloutText) {
        return calloutText;
      }
    }

    return '';
  };

  // 解析當前層數數字（例如從 "[死守雁門關・第 82 層・塞外峽谷前哨] 剩餘 60 秒 ｜ 待破敵 160" 取出 82）
  const parseCurrentFloorNumber = () => {
    const raw = getRawWaveOrCalloutText();
    if (!raw) return null;
    const match = raw.match(/第\s*(\d+)\s*層/);
    if (!match) return null;
    const num = parseInt(match[1], 10);
    return Number.isFinite(num) ? num : null;
  };

  // 解析三行層數資訊：第 1 行層數名稱（保持單行）、第 2 行剩餘時間、第 3 行剩餘擊殺數
  const parseFloorDisplayLines = () => {
    const raw = getRawWaveOrCalloutText();
    if (!raw) {
      return {
        line1: '無層數資訊',
        line2: '',
        line3: ''
      };
    }

    const titleMatch = raw.match(/^(\[[^\]]+\])/);
    const remainTimeMatch = raw.match(/(剩餘\s*\d+\s*秒)/);
    const remainEnemyMatch = raw.match(/(待破敵\s*\d+)/);

    if (titleMatch || remainTimeMatch || remainEnemyMatch) {
      const line1 = titleMatch
        ? titleMatch[1]
        : raw.split(/剩餘|｜|\|/)[0].trim() || raw;
      const line2 = remainTimeMatch ? remainTimeMatch[1] : '';
      const line3 = remainEnemyMatch ? remainEnemyMatch[1] : '';
      return { line1, line2, line3 };
    }

    return {
      line1: raw,
      line2: '',
      line3: ''
    };
  };

  const formatLargeNumber = (num) => {
    const n = Math.floor(Number(num) || 0);
    if (n < 10000) {
      return `${n}`;
    }
    if (n < 100000000) {
      const wan = Math.floor(n / 10000);
      const remainder = n % 10000;
      return remainder === 0 ? `${wan}萬` : `${wan}萬${remainder}`;
    }
    const yi = Math.floor(n / 100000000);
    const afterYi = n % 100000000;
    if (afterYi === 0) {
      return `${yi}億`;
    }
    if (afterYi < 10000) {
      return `${yi}億${afterYi}`;
    }
    const wan = Math.floor(afterYi / 10000);
    const remWan = afterYi % 10000;
    if (remWan === 0) {
      return `${yi}億${wan}萬`;
    }
    return `${yi}億${wan}萬${remWan}`;
  };

  const formatWanSilver = (num) => formatLargeNumber(num);

  const getSilverRateText = () => {
    const seconds = parseHudSeconds();
    const silver = parseHudSilver();

    if (seconds === null || silver === null || seconds <= 0) {
      return '0銀兩/每分鐘';
    }

    const perMinute = Math.floor((silver / seconds) * 60);
    return `${formatWanSilver(perMinute)}銀兩/每分鐘`;
  };

  const getRollingSilverRateText = (silver, seconds, nowMs) => {
    const overallRate =
      silver !== null && !Number.isNaN(silver) && typeof seconds === 'number' && seconds > 0
        ? Math.floor((silver / seconds) * 60)
        : 0;

    if (silver === null || Number.isNaN(silver) || typeof seconds !== 'number' || seconds <= 0) {
      if (silverHistory.length > 0) silverHistory.length = 0;
      return '近 1 分鐘：0銀兩/每分鐘';
    }

    silverHistory.push({ ts: nowMs, silver });
    const windowStart = nowMs - 60000;
    while (silverHistory.length > 0 && silverHistory[0].ts < windowStart) {
      silverHistory.shift();
    }
    while (silverHistory.length > 70) {
      silverHistory.shift();
    }

    let rollingRate = overallRate;
    if (silverHistory.length >= 2) {
      const oldest = silverHistory[0];
      const newest = silverHistory[silverHistory.length - 1];
      const spanSec = (newest.ts - oldest.ts) / 1000;
      if (spanSec >= 1) {
        rollingRate = Math.floor(((newest.silver - oldest.silver) / spanSec) * 60);
      }
    }

    return `近 1 分鐘：${formatWanSilver(rollingRate)}銀兩/每分鐘`;
  };

  let cachedPlayerName = '';

  const parsePlayerName = () => {
    const nameEl =
      document.querySelector('#profile-identity-card .identity-locked-name') ||
      document.querySelector('.identity-locked-name');
    if (nameEl) {
      const txt = (nameEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) {
        cachedPlayerName = txt;
        return txt;
      }
    }
    return cachedPlayerName || '未知俠客';
  };

  const parsePlayerHpInfo = () => {
    const hpTextEl = document.querySelector('#hud-hp-text');
    const hpFillEl = document.querySelector('#hud-hp-fill');

    const rawHpText = (hpTextEl?.textContent || '').replace(/\s+/g, ' ').trim();
    let curHp = null;
    let maxHp = null;
    const hpMatch = rawHpText.match(/([\d,]+)\s*\/\s*([\d,]+)/);
    if (hpMatch) {
      curHp = parseInt(hpMatch[1].replace(/,/g, ''), 10);
      maxHp = parseInt(hpMatch[2].replace(/,/g, ''), 10);
    }

    let pctInt = null;
    const inlineWidth = (hpFillEl?.style?.width || '').trim();
    const widthMatch = inlineWidth.match(/([\d.]+)\s*%/);
    if (widthMatch) {
      const rawPct = parseFloat(widthMatch[1]);
      if (Number.isFinite(rawPct)) {
        pctInt = Math.max(0, Math.min(100, Math.round(rawPct)));
      }
    } else if (curHp !== null && maxHp !== null && maxHp > 0) {
      pctInt = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
    }

    const available = curHp !== null || maxHp !== null || pctInt !== null;
    const safePct = pctInt !== null ? pctInt : 0;
    const hpPairText =
      curHp !== null && maxHp !== null
        ? `${formatLargeNumber(curHp)} / ${formatLargeNumber(maxHp)}`
        : available
          ? `${safePct}%`
          : '未在戰鬥中';

    return {
      available,
      curHp,
      maxHp,
      percentInt: safePct,
      hpPairText
    };
  };

  const parseBossInfo = () => {
    const barEl = document.querySelector('#hud-boss-bar');
    if (!barEl || !isElementVisible(barEl)) {
      return { active: false };
    }

    const nameEl = document.querySelector('#hud-boss-name');
    const hpTextEl = document.querySelector('#hud-boss-hp-text');
    const fillEl = document.querySelector('#hud-boss-fill');

    const bossName = (nameEl?.textContent || '').replace(/\s+/g, ' ').trim();
    const rawHpText = (hpTextEl?.textContent || '').replace(/\s+/g, ' ').trim();

    let curHp = null;
    let maxHp = null;
    const hpMatch = rawHpText.match(/([\d,]+)\s*\/\s*([\d,]+)/);
    if (hpMatch) {
      curHp = parseInt(hpMatch[1].replace(/,/g, ''), 10);
      maxHp = parseInt(hpMatch[2].replace(/,/g, ''), 10);
    }

    let pctInt = 0;
    const inlineWidth = (fillEl?.style?.width || '').trim();
    const widthMatch = inlineWidth.match(/([\d.]+)\s*%/);
    if (widthMatch) {
      const rawPct = parseFloat(widthMatch[1]);
      if (Number.isFinite(rawPct)) {
        pctInt = Math.max(0, Math.min(100, Math.round(rawPct)));
      }
    } else if (curHp !== null && maxHp !== null && maxHp > 0) {
      pctInt = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
    }

    if (!bossName && curHp === null && maxHp === null) {
      return { active: false };
    }

    const curFormatted = curHp !== null && Number.isFinite(curHp) ? formatLargeNumber(curHp) : '0';
    const maxFormatted = maxHp !== null && Number.isFinite(maxHp) ? formatLargeNumber(maxHp) : '0';

    return {
      active: true,
      name: bossName || 'BOSS',
      hpPairText: `${curFormatted}/${maxFormatted}`,
      percentInt: pctInt
    };
  };

  let blackOverlay = null;
  let elBlackTimer = null;
  let elBlackTotalRuntime = null;
  let elBlackReplayCount = null;
  let elBlackDeathCount = null;
  let elBlackTimeoutCount = null;
  let elBlackLowHpCount = null;
  let elBlackSilverOverall = null;
  let elBlackSilverRolling = null;
  let elBlackSilverRun = null;
  let elBlackSilverTotal = null;
  let elBlackSilverWallet = null;
  let elBlackCasinoCoins = null;
  let elBlackPlayerName = null;
  let elBlackPlayerOrbLiquid = null;
  let elBlackPlayerHpText = null;
  let elBlackFloorLine1 = null;
  let elBlackFloorLine2 = null;
  let elBlackFloorLine3 = null;
  let elBlackBossName = null;
  let elBlackBossBarRow = null;
  let elBlackBossFill = null;
  let elBlackBossHpText = null;
  let elBlackBossPctText = null;
  let btnSafeThrottle = null;

  const ensureBlackChatStyle = () => {
    if (document.getElementById(CHAT_EMBED_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = CHAT_EMBED_STYLE_ID;
    style.textContent = `
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible {
        display: flex !important;
        flex-direction: column !important;
        visibility: visible !important;
        opacity: 1 !important;
        position: relative !important;
        left: auto !important;
        right: auto !important;
        top: auto !important;
        bottom: auto !important;
        inset: auto !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        box-sizing: border-box !important;
        margin: 0 !important;
        z-index: 1 !important;
        background: rgba(15, 23, 42, 0.96) !important;
        border: 1px solid rgba(255, 210, 74, 0.45) !important;
        border-radius: 10px !important;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45) !important;
      }
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-head,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-tea-bar,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-messages-wrap,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-input-row,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-hint {
        display: flex !important;
        visibility: visible !important;
        opacity: 1 !important;
        width: 100% !important;
        box-sizing: border-box !important;
      }
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-messages-wrap {
        flex: 1 1 auto !important;
        min-height: 130px !important;
        overflow: hidden !important;
      }
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-messages {
        display: block !important;
        overflow-y: auto !important;
        max-height: 26vh !important;
        width: 100% !important;
        font-size: 14px !important;
        line-height: 1.45 !important;
        -webkit-text-size-adjust: 100% !important;
        text-size-adjust: 100% !important;
      }
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-messages *,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-msg,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible .town-chat-msg * {
        font-size: 14px !important;
        line-height: 1.45 !important;
        -webkit-text-size-adjust: 100% !important;
        text-size-adjust: 100% !important;
      }
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-input,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #btn-town-chat-send,
      #${CHAT_WIDGET_ID}.tm-black-embedded-visible #town-chat-hint {
        font-size: 13px !important;
        line-height: 1.35 !important;
        -webkit-text-size-adjust: 100% !important;
        text-size-adjust: 100% !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  };

  const renderBlackChatButton = () => {
    if (!btnBlackChatToggle) return;
    if (blackScreenChatPreferredVisible) {
      btnBlackChatToggle.textContent = '茶館顯示/隱藏：顯示中（點此隱藏）';
      btnBlackChatToggle.style.background = '#b45309';
      btnBlackChatToggle.style.borderColor = '#fbbf24';
      btnBlackChatToggle.style.color = '#fef3c7';
    } else {
      btnBlackChatToggle.textContent = '茶館顯示/隱藏：已隱藏（點此顯示）';
      btnBlackChatToggle.style.background = '#1e293b';
      btnBlackChatToggle.style.borderColor = '#475569';
      btnBlackChatToggle.style.color = '#ffd24a';
    }
  };

  const restoreChatWidgetToTown = () => {
    const widget = document.getElementById(CHAT_WIDGET_ID);
    if (!widget) return;
    widget.classList.remove('tm-black-embedded-visible', 'tm-detached-visible');
    widget.style.removeProperty('display');
    widget.style.removeProperty('width');
    widget.style.removeProperty('max-width');
    widget.style.removeProperty('position');
    widget.style.removeProperty('left');
    widget.style.removeProperty('bottom');

    if (chatOriginalParent && elBlackChatMount && widget.parentElement === elBlackChatMount) {
      if (chatOriginalNextSibling && chatOriginalNextSibling.parentElement === chatOriginalParent) {
        chatOriginalParent.insertBefore(widget, chatOriginalNextSibling);
      } else {
        chatOriginalParent.appendChild(widget);
      }
    }
    if (elBlackChatMount) {
      elBlackChatMount.style.display = 'none';
    }
  };

  const embedChatWidgetIntoBlackScreen = () => {
    if (!blackScreenEnabled || !elBlackChatMount) return false;
    const widget = document.getElementById(CHAT_WIDGET_ID);
    if (!widget) return false;

    ensureBlackChatStyle();
    if (widget.parentElement !== elBlackChatMount) {
      chatOriginalParent = widget.parentElement;
      chatOriginalNextSibling = widget.nextSibling;
      elBlackChatMount.appendChild(widget);
    }

    elBlackChatMount.style.display = 'block';
    widget.hidden = false;
    widget.removeAttribute('hidden');
    widget.style.removeProperty('display');
    widget.classList.remove('is-collapsed', 'collapsed', 'hidden', 'tm-forced-hidden');
    widget.classList.add('tm-black-embedded-visible');

    const subSelectors = [
      '.town-chat-head',
      '#btn-chat-online-toggle',
      '#btn-chat-open-coop',
      '#btn-chat-collapse',
      '#town-chat-tea-bar',
      '.town-chat-messages-wrap',
      '#town-chat-messages',
      '.town-chat-input-row',
      '#town-chat-input',
      '#btn-town-chat-send',
      '#town-chat-hint'
    ];
    subSelectors.forEach((sel) => {
      const el = widget.querySelector(sel);
      if (el) {
        el.hidden = false;
        el.removeAttribute('hidden');
        el.style.removeProperty('display');
      }
    });

    const msgBox = widget.querySelector('#town-chat-messages');
    if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;
    return true;
  };

  const syncBlackChatState = () => {
    renderBlackChatButton();
    if (!blackScreenEnabled) {
      restoreChatWidgetToTown();
      return;
    }
    if (blackScreenChatPreferredVisible) {
      embedChatWidgetIntoBlackScreen();
    } else {
      restoreChatWidgetToTown();
    }
  };

  const logToAllConsoles = (level, args) => {
    const firstArg = typeof args[0] === 'string' ? args[0] : '';
    if (firstArg.includes('[Eruda] Please call "eruda.init()" first')) {
      return;
    }
    const fn = level === 'ERR' ? origError : level === 'WARN' ? origWarn : origLog;
    try {
      fn(...args);
    } catch (_) {}
  };

  console.log = (...args) => logToAllConsoles('LOG', args);
  console.warn = (...args) => logToAllConsoles('WARN', args);
  console.error = (...args) => logToAllConsoles('ERR', args);

  const renderSafeThrottleButton = () => {
    if (!btnSafeThrottle) return;
    if (safeThrottleEnabled) {
      btnSafeThrottle.textContent = '安全降載：開啟中（20s掃描）';
      btnSafeThrottle.style.background = '#0284c7';
      btnSafeThrottle.style.color = '#ffffff';
    } else {
      btnSafeThrottle.textContent = '安全降載：已關閉（20s掃描）';
      btnSafeThrottle.style.background = '#1e293b';
      btnSafeThrottle.style.color = '#e2e8f0';
    }
  };

  const setSafeThrottleEnabled = (enabled) => {
    safeThrottleEnabled = Boolean(enabled);
    renderSafeThrottleButton();
    if (typeof ensureScanLoopSpeed === 'function' && typeof isInTown === 'function') {
      ensureScanLoopSpeed(isInTown());
    }
    if (typeof updateStatus === 'function') {
      updateStatus();
    }
  };

  const createBlackScreenOverlay = () => {
    const overlay = document.createElement('div');
    overlay.id = '__survivor_black_screen__';
    overlay.style.cssText = [
      'position: fixed',
      'inset: 0',
      'z-index: 2147483640',
      'background: #05070a',
      'color: #e2e8f0',
      'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      'padding: 18px 20px',
      'display: none',
      'flex-direction: column',
      'gap: 10px',
      'overflow-y: auto',
      'overflow-x: hidden',
      'box-sizing: border-box'
    ].join(';');

    overlay.innerHTML = `
      <div style="border-bottom:1px solid #1e293b;padding-bottom:10px;flex-shrink:0;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:24px;font-weight:800;color:#34d399;line-height:1.2;">省電黑畫面監控中</div>
          <button id="__bs_dim_wake_lock__" style="border:1px solid #334155;border-radius:7px;padding:7px 12px;font-weight:700;cursor:pointer;font-size:14px;white-space:nowrap;flex-shrink:0;">
            省電防休眠：已關閉
          </button>
        </div>
        <div style="font-size:15px;color:#94a3b8;margin-top:4px;line-height:1.35;">每 1 秒更新一次｜主面板浮於最上層｜碼表計時不受影響</div>
        <div style="margin-top:8px;">
          <button id="__bs_safe_throttle__" style="border:1px solid #334155;border-radius:7px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:15px;">
            安全降載：已關閉（20s掃描）
          </button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px;">
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;justify-content:center;min-width:0;">
          <div style="font-size:13px;color:#94a3b8;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">遊戲時間</div>
          <div id="__bs_timer__" style="font-size:22px;font-weight:800;color:#f8fafc;margin-top:2px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">未在戰鬥中</div>
          <div style="font-size:12px;color:#94a3b8;font-weight:600;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">總運行時間</div>
          <div id="__bs_total_runtime__" style="font-size:16px;font-weight:800;color:#38bdf8;margin-top:2px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">00:00:00</div>
        </div>

        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;justify-content:center;min-width:0;">
          <div style="font-size:15px;color:#94a3b8;font-weight:700;margin-bottom:8px;">戰績次數統計</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;white-space:nowrap;">
            <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:0;">
              <span style="font-size:14px;color:#94a3b8;font-weight:700;">再戰</span>
              <span id="__bs_replay_count__" style="font-size:28px;font-weight:900;color:#34d399;margin-top:3px;line-height:1.15;">0次</span>
            </div>
            <span style="color:#475569;font-size:24px;font-weight:700;">｜</span>
            <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:0;">
              <span style="font-size:14px;color:#94a3b8;font-weight:700;">死亡</span>
              <span id="__bs_death_count__" style="font-size:28px;font-weight:900;color:#f87171;margin-top:3px;line-height:1.15;">0次</span>
            </div>
            <span style="color:#475569;font-size:24px;font-weight:700;">｜</span>
            <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:0;">
              <span style="font-size:14px;color:#94a3b8;font-weight:700;">超時</span>
              <span id="__bs_timeout_count__" style="font-size:28px;font-weight:900;color:#fbbf24;margin-top:3px;line-height:1.15;">0次</span>
            </div>
            <span style="color:#475569;font-size:24px;font-weight:700;">｜</span>
            <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:0;">
              <span style="font-size:14px;color:#94a3b8;font-weight:700;">低血量</span>
              <span id="__bs_low_hp_count__" style="font-size:28px;font-weight:900;color:#fb7185;margin-top:3px;line-height:1.15;">0次</span>
            </div>
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px;">
        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:12px 16px;min-width:0;display:flex;flex-direction:column;justify-content:center;">
          <div style="font-size:15px;color:#94a3b8;font-weight:600;">銀兩收益統計</div>
          <div id="__bs_silver_overall__" style="font-size:28px;font-weight:800;color:#fbbf24;margin-top:4px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">0銀兩/每分鐘</div>
          <div id="__bs_silver_rolling__" style="font-size:16px;font-weight:700;color:#38bdf8;margin-top:3px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">近 1 分鐘：0銀兩/每分鐘</div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid #1e293b;">
            <div style="font-size:14px;font-weight:700;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">單次副本：<span id="__bs_silver_run__" style="color:#fde047;">0</span></div>
            <div style="font-size:14px;font-weight:700;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">累計總銀兩：<span id="__bs_silver_total__" style="color:#4ade80;">0</span></div>
          </div>
        </div>

        <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:13px;color:#94a3b8;font-weight:600;line-height:1.15;">身上銀兩</div>
            <div id="__bs_silver_wallet__" style="font-size:24px;font-weight:800;color:#f59e0b;margin-top:2px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</div>
          </div>
          <div style="padding-top:6px;border-top:1px solid #1e293b;min-width:0;">
            <div style="font-size:13px;color:#94a3b8;font-weight:600;line-height:1.15;">娛樂幣</div>
            <div id="__bs_casino_coins__" style="font-size:24px;font-weight:800;color:#38bdf8;margin-top:2px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</div>
          </div>
        </div>
      </div>

      <div style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:12px 16px;">
        <div style="font-size:15px;color:#94a3b8;font-weight:600;margin-bottom:4px;">當前層數</div>
        <div id="__bs_floor_line1__" style="font-size:26px;font-weight:800;color:#c084fc;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">無層數資訊</div>
        <div id="__bs_floor_line2__" style="font-size:22px;font-weight:700;color:#e2e8f0;margin-top:4px;line-height:1.2;min-height:24px;"></div>
        <div id="__bs_floor_line3__" style="font-size:22px;font-weight:700;color:#38bdf8;margin-top:3px;line-height:1.2;min-height:24px;"></div>
      </div>

      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px;">
        <div id="__bs_player_hp_box__" style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:10px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;">
          <div id="__bs_player_name__" style="font-size:13px;font-weight:800;color:#f8fafc;margin-bottom:6px;line-height:1.2;text-align:center;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">未知俠客</div>
          <div id="__bs_player_orb__" style="position:relative;width:84px;height:84px;border-radius:50%;background:radial-gradient(circle at 35% 30%, #2b0909 0%, #120404 70%, #090202 100%);border:3px solid #7f1d1d;box-shadow:0 0 16px rgba(220,38,38,0.45), inset 0 0 14px rgba(0,0,0,0.95);overflow:hidden;flex-shrink:0;">
            <div id="__bs_player_orb_liquid__" style="position:absolute;left:0;right:0;bottom:0;height:100%;background:radial-gradient(circle at 38% 24%, #ff4d4d 0%, #dc2626 42%, #7f1d1d 85%, #450a0a 100%);box-shadow:inset 0 6px 12px rgba(255,180,180,0.45), 0 -2px 8px rgba(248,113,113,0.75);transition:height 0.25s ease;"></div>
            <div style="position:absolute;top:11px;left:18px;width:20px;height:11px;border-radius:50%;background:radial-gradient(circle, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 75%);transform:rotate(-22deg);pointer-events:none;"></div>
            <div style="position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 12px rgba(0,0,0,0.85);pointer-events:none;"></div>
          </div>
          <div id="__bs_player_hp_text__" style="font-size:13px;font-weight:800;color:#fecaca;margin-top:6px;line-height:1.15;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;">2200 / 2200</div>
        </div>

        <div id="__bs_boss_card__" style="background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;justify-content:center;min-width:0;">
          <div style="font-size:15px;color:#94a3b8;font-weight:600;margin-bottom:4px;">BOSS 資訊</div>
          <div id="__bs_boss_name__" style="font-size:23px;font-weight:800;color:#94a3b8;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">當前無BOSS</div>
          <div id="__bs_boss_bar_row__" style="display:none;align-items:center;gap:8px;margin-top:8px;">
            <div style="position:relative;flex:1;height:32px;background:#18121a;border:1px solid #3f2229;border-radius:999px;overflow:hidden;">
              <div id="__bs_boss_fill__" style="height:100%;width:0%;background:linear-gradient(90deg,#dc2626,#ef4444);transition:width 0.25s ease;"></div>
              <span id="__bs_boss_hp_text__" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:#ffffff;text-shadow:0 1px 2px rgba(0,0,0,0.85);white-space:nowrap;padding:0 8px;"></span>
            </div>
            <span id="__bs_boss_pct_text__" style="min-width:52px;text-align:right;font-size:20px;font-weight:800;color:#f87171;white-space:nowrap;">0%</span>
          </div>
        </div>
      </div>

      <div id="__bs_chat_section__" style="display:flex;flex-direction:column;gap:8px;width:100%;flex-shrink:0;">
        <button id="__bs_chat_toggle__" type="button" style="width:100%;border:1px solid #475569;border-radius:8px;padding:9px 14px;font-weight:800;cursor:pointer;font-size:15px;background:#1e293b;color:#ffd24a;touch-action:manipulation;">
          茶館顯示/隱藏：已隱藏（點此顯示）
        </button>
        <div id="__bs_chat_mount__" style="display:none;width:100%;min-width:0;"></div>
      </div>
    `;

    document.documentElement.appendChild(overlay);
    elBlackTimer = overlay.querySelector('#__bs_timer__');
    elBlackTotalRuntime = overlay.querySelector('#__bs_total_runtime__');
    elBlackReplayCount = overlay.querySelector('#__bs_replay_count__');
    elBlackDeathCount = overlay.querySelector('#__bs_death_count__');
    elBlackTimeoutCount = overlay.querySelector('#__bs_timeout_count__');
    elBlackLowHpCount = overlay.querySelector('#__bs_low_hp_count__');
    elBlackSilverOverall = overlay.querySelector('#__bs_silver_overall__');
    elBlackSilverRolling = overlay.querySelector('#__bs_silver_rolling__');
    elBlackSilverRun = overlay.querySelector('#__bs_silver_run__');
    elBlackSilverTotal = overlay.querySelector('#__bs_silver_total__');
    elBlackSilverWallet = overlay.querySelector('#__bs_silver_wallet__');
    elBlackCasinoCoins = overlay.querySelector('#__bs_casino_coins__');
    elBlackPlayerName = overlay.querySelector('#__bs_player_name__');
    elBlackPlayerOrbLiquid = overlay.querySelector('#__bs_player_orb_liquid__');
    elBlackPlayerHpText = overlay.querySelector('#__bs_player_hp_text__');
    elBlackFloorLine1 = overlay.querySelector('#__bs_floor_line1__');
    elBlackFloorLine2 = overlay.querySelector('#__bs_floor_line2__');
    elBlackFloorLine3 = overlay.querySelector('#__bs_floor_line3__');
    elBlackBossName = overlay.querySelector('#__bs_boss_name__');
    elBlackBossBarRow = overlay.querySelector('#__bs_boss_bar_row__');
    elBlackBossFill = overlay.querySelector('#__bs_boss_fill__');
    elBlackBossHpText = overlay.querySelector('#__bs_boss_hp_text__');
    elBlackBossPctText = overlay.querySelector('#__bs_boss_pct_text__');
    elBlackChatSection = overlay.querySelector('#__bs_chat_section__');
    btnBlackChatToggle = overlay.querySelector('#__bs_chat_toggle__');
    elBlackChatMount = overlay.querySelector('#__bs_chat_mount__');
    btnSafeThrottle = overlay.querySelector('#__bs_safe_throttle__');
    btnDimWakeLock = overlay.querySelector('#__bs_dim_wake_lock__');

    renderSafeThrottleButton();
    renderDimWakeButton();
    renderBlackChatButton();

    btnSafeThrottle?.addEventListener('click', () => {
      setSafeThrottleEnabled(!safeThrottleEnabled);
    });

    btnDimWakeLock?.addEventListener('click', () => {
      setDimWakeLockEnabled(!dimWakeLockEnabled);
    });

    let lastBlackChatToggleAt = 0;
    const handleBlackChatToggle = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      const now = origDateNow();
      if (now - lastBlackChatToggleAt < 250) return;
      lastBlackChatToggleAt = now;

      const widget = document.getElementById(CHAT_WIDGET_ID);
      if (!widget && !blackScreenChatPreferredVisible) {
        origWarn('[茶館] 找不到 #town-chat-widget，請先進入主城載入茶館介面');
        return;
      }
      blackScreenChatPreferredVisible = !blackScreenChatPreferredVisible;
      syncBlackChatState();
    };
    btnBlackChatToggle?.addEventListener('click', handleBlackChatToggle);

    return overlay;
  };

  const updateBlackScreenStats = (nowMs = Date.now()) => {
    if (!blackScreenEnabled || !blackOverlay) return;
    const timerInfo = parseHudTimerInfo();
    const silver = parseHudSilver();
    const floorLines = parseFloorDisplayLines();
    const inTownNow = isInTown();
    const silverStats = trackAndGetSilverStats(inTownNow);
    const overallText = inTownNow ? '0銀兩/每分鐘' : getSilverRateText();
    const rollingText = inTownNow
      ? '近 1 分鐘：0銀兩/每分鐘'
      : getRollingSilverRateText(silver, timerInfo.seconds, nowMs);

    if (elBlackTimer) elBlackTimer.textContent = timerInfo.displayText;
    if (elBlackTotalRuntime) elBlackTotalRuntime.textContent = getTotalRunDurationText();
    if (elBlackReplayCount) elBlackReplayCount.textContent = `${replayCount}次`;
    if (elBlackDeathCount) elBlackDeathCount.textContent = `${deathCount}次`;
    if (elBlackTimeoutCount) elBlackTimeoutCount.textContent = `${timeoutCount}次`;
    if (elBlackLowHpCount) elBlackLowHpCount.textContent = `${lowHpRetreatCount}次`;
    if (elBlackSilverOverall) elBlackSilverOverall.textContent = overallText;
    if (elBlackSilverRolling) elBlackSilverRolling.textContent = rollingText;
    const walletSilver = parseWalletSilver();
    const casinoCoins = parseCasinoCoins();
    if (elBlackSilverRun) elBlackSilverRun.textContent = formatWanSilver(silverStats.currentRunSilver);
    if (elBlackSilverTotal) elBlackSilverTotal.textContent = formatWanSilver(silverStats.totalSilver);
    if (elBlackSilverWallet) {
      elBlackSilverWallet.textContent = walletSilver !== null ? formatWanSilver(walletSilver) : '--';
    }
    if (elBlackCasinoCoins) {
      elBlackCasinoCoins.textContent = casinoCoins !== null ? formatLargeNumber(casinoCoins) : '--';
    }

    const playerName = parsePlayerName();
    if (elBlackPlayerName) {
      elBlackPlayerName.textContent = playerName;
    }

    const playerHp = parsePlayerHpInfo();
    if (elBlackPlayerOrbLiquid && elBlackPlayerHpText) {
      if (!playerHp.available || inTownNow) {
        elBlackPlayerOrbLiquid.style.height = inTownNow ? '100%' : '0%';
        elBlackPlayerHpText.textContent = inTownNow ? '主城安全區' : '未在戰鬥中';
      } else {
        elBlackPlayerOrbLiquid.style.height = `${playerHp.percentInt}%`;
        elBlackPlayerHpText.textContent = playerHp.hpPairText;
      }
    }

    if (elBlackFloorLine1) elBlackFloorLine1.textContent = floorLines.line1;
    if (elBlackFloorLine2) {
      elBlackFloorLine2.textContent = floorLines.line2;
      elBlackFloorLine2.style.display = floorLines.line2 ? 'block' : 'none';
    }
    if (elBlackFloorLine3) {
      elBlackFloorLine3.textContent = floorLines.line3;
      elBlackFloorLine3.style.display = floorLines.line3 ? 'block' : 'none';
    }

    const bossInfo = parseBossInfo();
    if (elBlackBossName && elBlackBossBarRow) {
      if (!bossInfo.active) {
        elBlackBossName.textContent = '當前無BOSS';
        elBlackBossName.style.color = '#94a3b8';
        elBlackBossBarRow.style.display = 'none';
      } else {
        elBlackBossName.textContent = bossInfo.name;
        elBlackBossName.style.color = '#fca5a5';
        elBlackBossBarRow.style.display = 'flex';
        if (elBlackBossFill) {
          elBlackBossFill.style.width = `${bossInfo.percentInt}%`;
        }
        if (elBlackBossHpText) {
          elBlackBossHpText.textContent = bossInfo.hpPairText;
        }
        if (elBlackBossPctText) {
          elBlackBossPctText.textContent = `${bossInfo.percentInt}%`;
        }
      }
    }

    if (blackScreenChatPreferredVisible && elBlackChatMount) {
      const widget = document.getElementById(CHAT_WIDGET_ID);
      if (widget && widget.parentElement !== elBlackChatMount) {
        embedChatWidgetIntoBlackScreen();
      }
    }
  };

  // --- 每分鐘銀兩計算模組（低頻每 1000ms 更新，兼顧流暢與低效能） ---
  const updateSilverRateHud = () => {
    const silverEl = document.querySelector('#hud-silver');
    if (silverEl) {
      let rateEl = document.querySelector('#hud-silver-per-min');
      if (!rateEl) {
        rateEl = document.createElement('div');
        rateEl.id = 'hud-silver-per-min';
        rateEl.className = 'hud-silver';
        if (silverEl.parentNode) {
          silverEl.parentNode.insertBefore(rateEl, silverEl.nextSibling);
        }
      }
      const nextText = isInTown() ? '0銀兩/每分鐘' : getSilverRateText();
      if (rateEl.textContent !== nextText) {
        rateEl.textContent = nextText;
      }
    }

    parsePlayerName();
    parseWalletSilver();
    trackAndGetSilverStats(isInTown());
    updateBlackScreenStats(Date.now());
  };

  let silverRateTimer = origInterval(updateSilverRateHud, 1000);
  window.__silverRateTimer = silverRateTimer;

  // --- Eruda 控制台整合（鎖定主視窗、嚴格追蹤 init 狀態並阻斷未初始化內部噪音） ---
  let erudaVisible = false;
  let erudaLoading = false;
  let erudaInitialized = false;
  let erudaTargetWin = null;
  let erudaTargetDoc = null;

  const getTargetContext = () => {
    let win = window;
    let doc = document;
    try {
      if (window.__xjHost && window.__xjHost.contentWindow && window.__xjHost.contentWindow.document) {
        win = window.__xjHost.contentWindow;
        doc = win.document;
      }
    } catch (_) {
      win = window;
      doc = document;
    }
    return { win, doc };
  };

  const isErudaInitialized = (win) => {
    if (!win?.eruda) return false;
    if (erudaInitialized && win.eruda._isInit !== false) return true;
    if (win.eruda._isInit === true) {
      erudaInitialized = true;
      return true;
    }
    return false;
  };

  const hideErudaEntryButton = (win, doc) => {
    try {
      const entryBtn = win.eruda?._entryBtn;
      if (entryBtn && typeof entryBtn.hide === 'function') {
        entryBtn.hide();
      }
      const entryDom =
        doc?.querySelector('.eruda-entry-btn') ||
        document.querySelector('.eruda-entry-btn');
      if (entryDom) {
        entryDom.style.setProperty('display', 'none', 'important');
      }
    } catch (_) {}
  };

  const ensureErudaInitialized = (win, doc) => {
    if (!win?.eruda) return false;
    if (!isErudaInitialized(win)) {
      win.eruda.init({
        tool: ['console', 'elements', 'network', 'info'],
        useShadowDom: true,
        autoScale: true
      });
      erudaInitialized = true;
      hideErudaEntryButton(win, doc);
    }
    return isErudaInitialized(win);
  };

  const setErudaVisibility = (show) => {
    const { win, doc } = getTargetContext();
    erudaTargetWin = win;
    erudaTargetDoc = doc;
    if (!win.eruda) return;

    if (!ensureErudaInitialized(win, doc)) return;
    hideErudaEntryButton(win, doc);

    try {
      if (show) {
        win.eruda.show();
        erudaVisible = true;
      } else {
        win.eruda.hide();
        erudaVisible = false;
      }
    } catch (err) {
      origWarn('[Eruda] 切換顯示狀態異常，嘗試重新初始化', err);
      erudaInitialized = false;
      if (ensureErudaInitialized(win, doc)) {
        hideErudaEntryButton(win, doc);
        if (show) {
          win.eruda.show();
          erudaVisible = true;
        } else {
          win.eruda.hide();
          erudaVisible = false;
        }
      }
    }
    renderErudaButton();
  };

  const toggleErudaConsole = async () => {
    if (erudaLoading) return;
    const { win, doc } = getTargetContext();
    erudaTargetWin = win;
    erudaTargetDoc = doc;

    if (!win.eruda) {
      erudaLoading = true;
      renderErudaButton();
      try {
        const existingScript =
          doc.querySelector('script[data-survivor-eruda="1"]') ||
          Array.from(doc.scripts || []).find((s) => (s.src || '').includes('eruda'));
        if (!existingScript) {
          await new Promise((resolve, reject) => {
            const script = doc.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/eruda';
            script.dataset.survivorEruda = '1';
            script.onload = resolve;
            script.onerror = () => reject(new Error('Eruda 載入失敗'));
            (doc.head || doc.documentElement).appendChild(script);
          });
        }
        ensureErudaInitialized(win, doc);
        hideErudaEntryButton(win, doc);
        setErudaVisibility(true);
      } catch (err) {
        origError(err);
      } finally {
        erudaLoading = false;
        renderErudaButton();
      }
      return;
    }

    setErudaVisibility(!erudaVisible);
  };

  const destroyErudaConsole = () => {
    try {
      const { win: fallbackWin, doc: fallbackDoc } = getTargetContext();
      const win = erudaTargetWin || fallbackWin;
      const doc = erudaTargetDoc || fallbackDoc;
      if (win?.eruda && isErudaInitialized(win) && typeof win.eruda.destroy === 'function') {
        win.eruda.destroy();
      }
      const rootEl =
        doc?.querySelector('#eruda') ||
        document.querySelector('#eruda');
      if (rootEl) {
        rootEl.remove();
      }
    } catch (_) {}
    erudaInitialized = false;
    erudaVisible = false;
    erudaTargetWin = null;
    erudaTargetDoc = null;
  };

  // --- 掛機機器人狀態（空白鍵與方向鍵預設為未啟用）---
  // 說明：let 代表可變動的變數；const 代表不會重新指派的常數。
  let townAutoPref = false;
  let firstEntryAfterAutoOnPending = false;
  let spaceEnabled = false;
  let arrowEnabled = false;
  let autoReturnTownEnabled = true;

  // 到達指定層數或低血量（< 20%）後自動暫停並「撤離並結算獎勵」
  let autoRetreatEnabled = false;
  let lowHpAutoRetreatEnabled = true;
  let retreatTargetFloor = DEFAULT_RETREAT_TARGET_FLOOR;
  let retreatStepTimer = null;
  let retreatInProgress = false;
  let retreatReason = ''; // 'floor' | 'low_hp' | ''
  let lastRetreatCompletedAt = 0;

  let preSettlementKeySnapshot = null;

  let floorSelection = FLOOR_MODE_HIGHEST; // 預設起始層數改為「當前最高層」
  let stepHoldMs = DEFAULT_ARROW_HOLD_MS;
  let spaceIntervalMs = DEFAULT_SPACE_INTERVAL_MS;

  let spaceRunning = false;
  let arrowRunning = false;

  let spaceRepeatTimer = null;
  let isSpaceDown = false;

  let arrowRepeatTimer = null;
  let arrowStepTimer = null;
  let arrowPauseTimer = null;
  let activeArrowKeys = [];
  let activeArrowLabel = '';

  let lastResultCheckAt = 0;
  let resultDelayTimer = null;
  let pendingResultUntil = 0;
  let lastReturnTownClickAt = 0;
  let settlementCountedForCurrentRun = false;
  let retreatTriggeredForCurrentRun = false;
  let lowHpRetreatTriggeredForCurrentRun = false;

  let townWaitTimer = null;
  let townReadyAt = 0;
  let highestFloorDelayTimer = null;
  let highestFloorReadyAt = 0;
  let wasInTown = false;
  let clickedFloorInTown = false;
  let clickedTowerInTown = false;
  let lastRangeTabClickAt = 0;
  let lastSwitchedHighestRangeLabel = '';
  let lastTownActionAt = 0;
  let awaitingDungeonEntry = false;
  let dungeonKeyStartTimer = null;
  let dungeonKeyStartReadyAt = 0;

  let mainLoopTimer = null;
  let currentScanIntervalMs = 0;

  const getDungeonScanIntervalMs = () =>
    safeThrottleEnabled ? DUNGEON_SAFE_THROTTLE_INTERVAL_MS : DUNGEON_SCAN_INTERVAL_MS;

  const getResultCheckIntervalMs = () =>
    safeThrottleEnabled ? RESULT_SAFE_THROTTLE_INTERVAL_MS : RESULT_CHECK_INTERVAL_MS;

  // 去除多餘符號與空白，方便比對按鈕或畫面上的文字
  const normalizeText = (str) =>
    (str || '')
      .replace(/[★•◆\s\n\r]+/g, '')
      .trim();

  const sanitizeArrowHoldMs = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return MIN_ARROW_HOLD_MS;
    return Math.max(MIN_ARROW_HOLD_MS, Math.round(num));
  };

  const sanitizeSpaceIntervalMs = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return MIN_SPACE_INTERVAL_MS;
    return Math.max(MIN_SPACE_INTERVAL_MS, Math.round(num));
  };

  // 判斷目前是否為「當前最高層」模式（箭頭函式 => 等於回傳布林值 true/false）
  const isHighestFloorMode = () => floorSelection === FLOOR_MODE_HIGHEST;

  const getStartFloorNumber = () => {
    if (isHighestFloorMode()) return null;
    const num = Number(floorSelection);
    return Number.isFinite(num) ? num : DEFAULT_FLOOR;
  };

  const getTargetFloorLabel = () =>
    isHighestFloorMode() ? '當前最高層' : `第 ${Number(floorSelection) || DEFAULT_FLOOR} 層起`;

  const getKeyTargets = () => {
    const targets = [window, document];
    if (document.activeElement && document.activeElement !== document.body) {
      targets.push(document.activeElement);
    }
    document.querySelectorAll('canvas').forEach((c) => targets.push(c));
    return [...new Set(targets)];
  };

  const makeKeyEvent = (type, spec, repeat = false) =>
    new KeyboardEvent(type, {
      key: spec.key,
      code: spec.code,
      keyCode: spec.keyCode,
      which: spec.which,
      charCode: type === 'keypress' ? spec.keyCode : 0,
      repeat,
      bubbles: true,
      cancelable: true
    });

  const emitDown = (spec, repeat = false) => {
    const ev = makeKeyEvent('keydown', spec, repeat);
    getKeyTargets().forEach((el) => {
      try {
        el.dispatchEvent(ev);
      } catch (_) {}
    });
  };

  const emitUp = (spec) => {
    const ev = makeKeyEvent('keyup', spec, false);
    getKeyTargets().forEach((el) => {
      try {
        el.dispatchEvent(ev);
      } catch (_) {}
    });
  };

  const isRenderedOnScreen = (el) => {
    if (!el || !(el instanceof Element)) return false;
    if (el.hidden || el.closest('[hidden]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 4 || rect.height <= 4) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) < 0.05
    ) {
      return false;
    }
    return true;
  };

  const isActuallyInteractable = (el) => {
    if (!isRenderedOnScreen(el)) return false;
    const rect = el.getBoundingClientRect();
    if (
      rect.bottom <= 0 ||
      rect.right <= 0 ||
      rect.top >= window.innerHeight ||
      rect.left >= window.innerWidth
    ) {
      return false;
    }

    let cur = el;
    while (cur && cur instanceof Element) {
      const style = window.getComputedStyle(cur);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        parseFloat(style.opacity) < 0.1 ||
        style.pointerEvents === 'none'
      ) {
        return false;
      }
      cur = cur.parentElement;
    }

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const topEl = document.elementFromPoint(centerX, centerY);
    if (!topEl) return false;

    if (
      topEl.closest('#__survivor_black_screen__') ||
      topEl.closest('#__survivor_dim_wake_mask__')
    ) {
      return true;
    }

    return el === topEl || el.contains(topEl);
  };

  const findRenderedMatch = (predicate, selectors = 'button, [role="button"]') => {
    const nodes = Array.from(document.querySelectorAll(selectors));
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!isRenderedOnScreen(el)) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;

      const text = normalizeText(el.innerText || el.textContent || '');
      if (text && predicate(text, el)) {
        return el;
      }
    }
    return null;
  };

  const fireTouchTap = (node, cx, cy) => {
    if (!node || typeof TouchEvent !== 'function') return;
    try {
      const touchInit = {
        identifier: Date.now() % 100000,
        target: node,
        clientX: cx,
        clientY: cy,
        pageX: cx + window.scrollX,
        pageY: cy + window.scrollY,
        screenX: cx,
        screenY: cy,
        radiusX: 4,
        radiusY: 4,
        rotationAngle: 0,
        force: 1
      };
      const touchObj = typeof Touch === 'function' ? new Touch(touchInit) : touchInit;
      node.dispatchEvent(
        new TouchEvent('touchstart', {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          touches: [touchObj],
          targetTouches: [touchObj],
          changedTouches: [touchObj]
        })
      );
      node.dispatchEvent(
        new TouchEvent('touchend', {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          touches: [],
          targetTouches: [],
          changedTouches: [touchObj]
        })
      );
    } catch (_) {}
  };

  const firePointerAndMouseClick = (node, opts) => {
    if (!node) return;
    const hasPointer = typeof PointerEvent === 'function';
    fireTouchTap(node, opts.clientX, opts.clientY);
    try {
      if (hasPointer) {
        node.dispatchEvent(
          new PointerEvent('pointerdown', {
            ...opts,
            pointerId: 1,
            pointerType: 'touch',
            isPrimary: true
          })
        );
      }
      node.dispatchEvent(new MouseEvent('mousedown', opts));
      if (hasPointer) {
        node.dispatchEvent(
          new PointerEvent('pointerup', {
            ...opts,
            pointerId: 1,
            pointerType: 'touch',
            isPrimary: true
          })
        );
      }
      node.dispatchEvent(new MouseEvent('mouseup', opts));
      node.dispatchEvent(new MouseEvent('click', opts));
    } catch (_) {}
  };

  const dispatchFullClick = (el) => {
    if (!el) return;
    const targetButton = el.closest('button, [role="button"], a') || el;
    try {
      targetButton.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    } catch (_) {}

    const rect = targetButton.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: cx,
      clientY: cy,
      button: 0,
      buttons: 1
    };

    const span = targetButton.querySelector('span');
    const targets = [...new Set([targetButton, span, el].filter(Boolean))];

    // 先派發合成指標/滑鼠事件，再呼叫原生 click()
    targets.forEach((node) => {
      firePointerAndMouseClick(node, opts);
    });

    if (typeof targetButton.click === 'function') {
      try {
        targetButton.click();
      } catch (_) {}
    }

    // 針對部分以元素座標命中或聚焦後 Enter/Space 觸發的按鈕補送一次點擊與鍵盤確認
    try {
      const hitEl =
        Number.isFinite(cx) && Number.isFinite(cy) && cx > 0 && cy > 0
          ? document.elementFromPoint(cx, cy)
          : null;
      if (hitEl && hitEl !== targetButton && !targetButton.contains(hitEl) && !hitEl.closest('#__survivor_black_screen__')) {
        firePointerAndMouseClick(hitEl, opts);
      }
    } catch (_) {}

    try {
      targetButton.focus?.({ preventScroll: true });
    } catch (_) {
      try {
        targetButton.focus?.();
      } catch (_) {}
    }
  };

  const findStationButton = () => {
    const byId = document.getElementById(STATION_BTN_ID);
    if (byId && isRenderedOnScreen(byId) && !byId.disabled) {
      return byId;
    }
    const targetNorm = normalizeText(STATION_BTN_TEXT);
    return findRenderedMatch((text) => text.includes(targetNorm), 'button, [role="button"], a');
  };

  const normalizeRangeText = (str) =>
    (str || '')
      .replace(/[～〜－—–－]/g, '~')
      .replace(/\s+/g, '')
      .trim();

  const toClickableElement = (el) => {
    if (!el || !(el instanceof Element)) return null;
    return el.closest('button, [role="button"], [role="tab"], a, [onclick]') || el;
  };

  const isClickableEnabled = (el) => {
    const clickable = toClickableElement(el);
    if (!clickable || !isRenderedOnScreen(clickable)) return false;
    if (clickable.disabled || clickable.getAttribute('aria-disabled') === 'true') return false;
    return true;
  };

  const getFloorRangeLabel = (floorNum) => {
    const safeFloor = Math.max(1, Number(floorNum) || 1);
    const idx = Math.floor((safeFloor - 1) / 50);
    return `${idx * 50 + 1}~${(idx + 1) * 50}`;
  };

  const parseRangeTabStart = (rawText) => {
    const norm = normalizeRangeText(rawText);
    const match = norm.match(/^(\d+)~(\d+)$/);
    if (!match) return null;
    const start = Number(match[1]);
    const end = Number(match[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
    return { start, end, label: `${start}~${end}` };
  };

  const findRangeTabCandidates = () => {
    const allEls = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (!isRenderedOnScreen(el)) return false;
      const txt = normalizeRangeText(el.textContent);
      if (!txt || txt.length > 16) return false;
      if (!parseRangeTabStart(txt)) return false;
      // 優先挑葉節點或僅包含純文字的標籤容器
      return el.children.length === 0 || el.childElementCount === 0;
    });
    return allEls;
  };

  const findHighestRangeTabElement = () => {
    const candidates = findRangeTabCandidates();
    let bestClickable = null;
    let maxStart = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const parsed = parseRangeTabStart(candidates[i].textContent);
      if (!parsed) continue;
      const clickable = toClickableElement(candidates[i]);
      if (!isClickableEnabled(clickable)) continue;
      if (parsed.start > maxStart) {
        maxStart = parsed.start;
        bestClickable = clickable;
      }
    }
    return bestClickable;
  };

  const findFloorRangeTabElement = (floorNum) => {
    const target = normalizeRangeText(getFloorRangeLabel(floorNum));
    const candidates = findRangeTabCandidates();
    for (let i = 0; i < candidates.length; i++) {
      if (normalizeRangeText(candidates[i].textContent) !== target) continue;
      const clickable = toClickableElement(candidates[i]);
      if (isClickableEnabled(clickable)) {
        return clickable;
      }
    }
    return null;
  };

  const parseSingleFloorNumber = (rawText) => {
    const raw = (rawText || '').trim();
    if (!raw || raw.includes('層起')) return null;
    const norm = normalizeText(raw);
    const match = norm.match(/^第(\d+)層$/);
    if (!match) return null;
    const num = Number(match[1]);
    return Number.isFinite(num) ? num : null;
  };

  const findHighestFloorButton = () => {
    const leaves = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (el.children.length > 0) return false;
      return isRenderedOnScreen(el);
    });
    let bestBtn = null;
    let maxFloor = -Infinity;

    for (let i = 0; i < leaves.length; i++) {
      const floorNum = parseSingleFloorNumber(leaves[i].textContent);
      if (floorNum === null) continue;
      const clickable = toClickableElement(leaves[i]);
      if (!isClickableEnabled(clickable)) continue;

      if (floorNum > maxFloor) {
        maxFloor = floorNum;
        bestBtn = clickable;
      }
    }

    return bestBtn;
  };

  const findSelectedFloorButton = () => {
    if (isHighestFloorMode()) {
      return findHighestFloorButton();
    }
    const targetFloor = Number(floorSelection) || DEFAULT_FLOOR;
    const leaves = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (el.children.length > 0) return false;
      if (!isRenderedOnScreen(el)) return false;
      return parseSingleFloorNumber(el.textContent) === targetFloor;
    });
    for (let i = 0; i < leaves.length; i++) {
      const clickable = toClickableElement(leaves[i]);
      if (isClickableEnabled(clickable)) {
        return clickable;
      }
    }
    return null;
  };

  const findTowerCandidate = () => {
    const prefixNorm = normalizeText(TOWER_BTN_PREFIX);
    return findRenderedMatch(
      (text) => text.startsWith(prefixNorm) || text.includes(prefixNorm),
      'button, [role="button"], a'
    );
  };

  const isStationButtonPresent = () => Boolean(findStationButton());

  const isFloorMapPickerOpen = () => {
    if (findRangeTabCandidates().length > 0) return true;
    const leaves = Array.from(document.querySelectorAll('*')).filter((el) => {
      if (el.children.length > 0) return false;
      if (!isRenderedOnScreen(el)) return false;
      return parseSingleFloorNumber(el.textContent) !== null;
    });
    return leaves.length > 0;
  };

  const hasLeftTownByDoubleCheck = () => {
    // 第一重：偵測出擊按鈕（#btn-town-battle / 驛站長・出擊）是否已消失
    if (isStationButtonPresent()) return false;
    // 第二重：用原本的主城元素偵測方式進行雙重確認（含「江湖大地圖選點出擊」層數分頁/層數列表）
    const hud = document.getElementById('town-hud-layer');
    if (hud && isRenderedOnScreen(hud)) return false;
    if (isFloorMapPickerOpen()) return false;
    if (findSelectedFloorButton()) return false;
    if (findTowerCandidate()) return false;
    return true;
  };

  const isInTown = () => !hasLeftTownByDoubleCheck();

  const SPACE_TAP_PRESS_MS = 45;
  let spaceTapReleaseTimer = null;

  // 空白鍵向上浮動（0% ~ +50%）：使用平方反比權重偏向較小浮動，越高 % 權重越低
  const sampleSpaceIntervalMs = () => {
    const base = sanitizeSpaceIntervalMs(spaceIntervalMs);
    const u = Math.random();
    const ratio = SPACE_UPWARD_JITTER_MAX_RATIO * Math.pow(u, 2.2);
    return Math.max(MIN_SPACE_INTERVAL_MS, Math.round(base * (1 + ratio)));
  };

  const scheduleNextSpaceTap = () => {
    if (spaceRepeatTimer !== null) {
      clearTimeout(spaceRepeatTimer);
      spaceRepeatTimer = null;
    }
    if (!spaceRunning || !spaceEnabled) return;
    const nextDelay = sampleSpaceIntervalMs();
    spaceRepeatTimer = setTimeout(() => {
      spaceRepeatTimer = null;
      if (!spaceRunning || !spaceEnabled) return;
      tapSpaceOnce();
      scheduleNextSpaceTap();
    }, nextDelay);
  };

  const tapSpaceOnce = () => {
    if (!spaceRunning || !spaceEnabled) return;
    if (spaceTapReleaseTimer !== null) {
      clearTimeout(spaceTapReleaseTimer);
      spaceTapReleaseTimer = null;
    }
    if (isSpaceDown) {
      emitUp(KEY_SPECS.SPACE);
      isSpaceDown = false;
    }
    isSpaceDown = true;
    emitDown(KEY_SPECS.SPACE, false);
    spaceTapReleaseTimer = setTimeout(() => {
      spaceTapReleaseTimer = null;
      if (isSpaceDown) {
        emitUp(KEY_SPECS.SPACE);
        isSpaceDown = false;
      }
    }, SPACE_TAP_PRESS_MS);
  };

  const stopSpaceHold = () => {
    spaceRunning = false;
    if (spaceRepeatTimer !== null) {
      clearTimeout(spaceRepeatTimer);
      spaceRepeatTimer = null;
    }
    if (spaceTapReleaseTimer !== null) {
      clearTimeout(spaceTapReleaseTimer);
      spaceTapReleaseTimer = null;
    }
    if (isSpaceDown) {
      emitUp(KEY_SPECS.SPACE);
      isSpaceDown = false;
    }
  };

  const startSpaceHold = () => {
    stopSpaceHold();
    spaceRunning = true;
    tapSpaceOnce();
    scheduleNextSpaceTap();
  };

  const sampleRandomWalkStep = () => {
    const patternIdx = Math.floor(Math.random() * RANDOM_WALK_PATTERNS.length);
    const keys = RANDOM_WALK_PATTERNS[patternIdx];
    const baseHold = sanitizeArrowHoldMs(stepHoldMs);
    const jitterFactor = 1 + (Math.random() * 2 - 1) * ARROW_JITTER_RATIO;
    const holdMs = Math.max(MIN_ARROW_HOLD_MS, Math.round(baseHold * jitterFactor));
    const pauseMs =
      MIN_STEP_PAUSE_MS +
      Math.round(Math.random() * (MAX_STEP_PAUSE_MS - MIN_STEP_PAUSE_MS));
    const label = keys.map((k) => ARROW_SYMBOLS[k] || k).join('+');
    return { keys, holdMs, pauseMs, label };
  };

  const clearArrowTimers = () => {
    if (arrowRepeatTimer !== null) {
      clearInterval(arrowRepeatTimer);
      arrowRepeatTimer = null;
    }
    if (arrowStepTimer !== null) {
      clearTimeout(arrowStepTimer);
      arrowStepTimer = null;
    }
    if (arrowPauseTimer !== null) {
      clearTimeout(arrowPauseTimer);
      arrowPauseTimer = null;
    }
  };

  const releaseActiveArrow = () => {
    if (arrowRepeatTimer !== null) {
      clearInterval(arrowRepeatTimer);
      arrowRepeatTimer = null;
    }
    if (activeArrowKeys.length > 0) {
      const toRelease = [...activeArrowKeys];
      activeArrowKeys = [];
      activeArrowLabel = '';
      toRelease.forEach((k) => {
        if (KEY_SPECS[k]) emitUp(KEY_SPECS[k]);
      });
    }
  };

  const runArrowStep = () => {
    clearArrowTimers();
    releaseActiveArrow();

    if (!arrowRunning || !arrowEnabled) {
      updateStatus();
      return;
    }

    const step = sampleRandomWalkStep();
    activeArrowKeys = [...step.keys];
    activeArrowLabel = step.label;

    step.keys.forEach((k) => {
      if (KEY_SPECS[k]) emitDown(KEY_SPECS[k], false);
    });
    updateStatus();

    arrowRepeatTimer = setInterval(() => {
      if (arrowRunning && arrowEnabled && activeArrowKeys.length > 0) {
        activeArrowKeys.forEach((k) => {
          if (KEY_SPECS[k]) emitDown(KEY_SPECS[k], true);
        });
      }
    }, KEY_REPEAT_MS);

    arrowStepTimer = setTimeout(() => {
      arrowStepTimer = null;
      releaseActiveArrow();
      updateStatus();

      if (!arrowRunning || !arrowEnabled) return;

      arrowPauseTimer = setTimeout(() => {
        arrowPauseTimer = null;
        if (arrowRunning && arrowEnabled) {
          runArrowStep();
        } else {
          updateStatus();
        }
      }, step.pauseMs);
    }, step.holdMs);
  };

  const startArrowLoop = () => {
    arrowRunning = true;
    runArrowStep();
  };

  const stopArrowLoop = () => {
    arrowRunning = false;
    clearArrowTimers();
    releaseActiveArrow();
    updateStatus();
  };

  const syncKeyOutputs = (inTown) => {
    if (inTown || !spaceEnabled) {
      if (spaceRunning) stopSpaceHold();
    } else if (!spaceRunning) {
      startSpaceHold();
    }

    if (inTown || !arrowEnabled) {
      if (arrowRunning) stopArrowLoop();
    } else if (!arrowRunning) {
      startArrowLoop();
    }

    renderButtons(inTown);
    updateStatus();
  };

  const clearResultPending = () => {
    if (resultDelayTimer !== null) {
      clearTimeout(resultDelayTimer);
      resultDelayTimer = null;
    }
    pendingResultUntil = 0;
  };

  const clearRetreatSequence = () => {
    if (retreatStepTimer !== null) {
      clearTimeout(retreatStepTimer);
      retreatStepTimer = null;
    }
    retreatInProgress = false;
  };

  const isButtonActionable = (el) => {
    if (!el || !(el instanceof Element)) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    if (el.hidden || el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return true;
  };

  const findPauseButton = () => {
    const byId = document.getElementById(PAUSE_BTN_ID);
    if (byId && isButtonActionable(byId)) {
      return byId;
    }
    return findRenderedMatch(
      (text, el) => !el.closest('#pause-dialog') && text.includes('暫停'),
      'button, [role="button"]'
    );
  };

  const findRetreatButton = () => {
    const byId = document.getElementById(RETREAT_BTN_ID);
    if (byId && isButtonActionable(byId)) {
      return byId;
    }
    const targetNorm = normalizeText(RETREAT_BTN_TEXT);
    return findRenderedMatch((text) => text.includes(targetNorm), 'button, [role="button"]');
  };

  const isPauseDialogOpen = () => {
    const dlg = document.getElementById('pause-dialog');
    if (!dlg) return false;
    if (dlg.open === true) return true;
    if (dlg.hidden || dlg.closest('[hidden]')) return false;
    const style = window.getComputedStyle(dlg);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };

  let lastEscSentAt = 0;

  const triggerPauseAction = () => {
    const now = Date.now();
    // 防止 1.2 秒內重複送出 ESC 導致暫停面板剛開就被關掉
    if (now - lastEscSentAt < 1200) {
      return;
    }
    lastEscSentAt = now;

    const escSpec = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27 };
    try {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: escSpec.key,
          code: escSpec.code,
          keyCode: escSpec.keyCode,
          which: escSpec.which,
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window
        })
      );
    } catch (_) {}
    origLog(`[撤離] 已派發單次 Escape keydown（t=${now}）`);
  };

  // 執行撤離流程（指定層數撤離 或 低血量撤離）：暫停 -> 撤離並結算獎勵
  const triggerRetreatSequence = (reasonLabel, reasonKind = 'floor') => {
    const now = Date.now();
    if (retreatInProgress || now - lastRetreatCompletedAt < RETREAT_COOLDOWN_MS) {
      return;
    }

    retreatInProgress = true;
    retreatReason = reasonKind;
    if (reasonKind === 'low_hp') {
      lowHpRetreatTriggeredForCurrentRun = true;
      origLog(`[低血量撤離] ${reasonLabel}，準備暫停並撤離`);
    } else {
      retreatTriggeredForCurrentRun = true;
      origLog(`[撤離] ${reasonLabel}，準備暫停並撤離`);
    }

    if (preSettlementKeySnapshot === null) {
      preSettlementKeySnapshot = {
        spaceEnabled,
        arrowEnabled
      };
    }
    spaceEnabled = false;
    arrowEnabled = false;
    if (spaceRunning) stopSpaceHold();
    if (arrowRunning) stopArrowLoop();
    renderButtons(isInTown());
    updateStatus();

    let escSentCount = 0;

    const stepClickRetreat = (attempt = 0) => {
      if (reasonKind === 'floor' && (!autoRetreatEnabled || isHighestFloorMode())) {
        clearRetreatSequence();
        updateStatus();
        return;
      }
      if (reasonKind === 'low_hp' && !lowHpAutoRetreatEnabled) {
        clearRetreatSequence();
        updateStatus();
        return;
      }

      const retreatBtn = findRetreatButton();
      if (retreatBtn) {
        dispatchFullClick(retreatBtn);
        lastRetreatCompletedAt = Date.now();
        origLog(`[撤離] 已點擊「${RETREAT_BTN_TEXT}」，啟動結算畫面偵測`);
        clearRetreatSequence();
        updateStatus();
        lastResultCheckAt = 0;
        checkSettlementScreen(Date.now());
        setTimeout(() => {
          lastResultCheckAt = 0;
          checkSettlementScreen(Date.now());
        }, 400);
        return;
      }

      // 單次撤離流程最多只送出 1 次 ESC，避免重複按 ESC 把面板關掉
      if (!isPauseDialogOpen() && escSentCount === 0 && Date.now() - lastEscSentAt >= 1500) {
        triggerPauseAction();
        escSentCount += 1;
      }

      if (attempt < 12) {
        retreatStepTimer = setTimeout(() => stepClickRetreat(attempt + 1), RETREAT_STEP_INTERVAL_MS);
      } else {
        origWarn('[撤離] 暫停視窗未開啟或找不到「撤離並結算獎勵」，重置流程並等待下次掃描');
        clearRetreatSequence();
        updateStatus();
      }
    };

    if (!isPauseDialogOpen()) {
      triggerPauseAction();
      escSentCount += 1;
    }

    retreatStepTimer = setTimeout(() => stepClickRetreat(0), RETREAT_STEP_INTERVAL_MS);
  };

  const checkFloorRetreatCondition = () => {
    if (!autoRetreatEnabled || isHighestFloorMode() || isInTown() || retreatInProgress) {
      return;
    }
    const startFloor = getStartFloorNumber();
    if (startFloor !== null && retreatTargetFloor < startFloor) {
      return;
    }

    const currentFloor = parseCurrentFloorNumber();
    if (currentFloor === null) return;

    // 打完第 N 層（即進入第 N + 1 層時）且遊戲時長滿 3 分鐘才觸發撤離
    if (currentFloor >= retreatTargetFloor + 1 && hasReachedMinRetreatDuration()) {
      triggerRetreatSequence(
        `已進入第 ${currentFloor} 層（完成第 ${retreatTargetFloor} 層且滿 3 分鐘）`,
        'floor'
      );
    }
  };

  const hasReachedMinRetreatDuration = () => {
    const secs = parseHudSeconds();
    return typeof secs === 'number' && Number.isFinite(secs) && secs >= MIN_RETREAT_BATTLE_SECONDS;
  };

  const getPlayerHpPercentExact = () => {
    const hpTextEl = document.querySelector('#hud-hp-text');
    const hpFillEl = document.querySelector('#hud-hp-fill');

    const rawHpText = (hpTextEl?.textContent || '').replace(/\s+/g, ' ').trim();
    let curHp = null;
    let maxHp = null;
    const hpMatch = rawHpText.match(/([\d,]+)\s*\/\s*([\d,]+)/);
    if (hpMatch) {
      curHp = parseInt(hpMatch[1].replace(/,/g, ''), 10);
      maxHp = parseInt(hpMatch[2].replace(/,/g, ''), 10);
    }

    if (curHp !== null && maxHp !== null && maxHp > 0) {
      return (curHp / maxHp) * 100;
    }

    const inlineWidth = (hpFillEl?.style?.width || '').trim();
    const widthMatch = inlineWidth.match(/([\d.]+)\s*%/);
    if (widthMatch) {
      const rawPct = parseFloat(widthMatch[1]);
      if (Number.isFinite(rawPct)) {
        return rawPct;
      }
    }

    return null;
  };

  const checkLowHpRetreatCondition = () => {
    if (!lowHpAutoRetreatEnabled || isInTown() || retreatInProgress) {
      return;
    }
    if (findSettlementButtons()) {
      return;
    }
    // 務必確保遊戲時長滿 3 分鐘（180 秒）才進行低血量偵測
    if (!hasReachedMinRetreatDuration()) {
      return;
    }
    const hpPct = getPlayerHpPercentExact();
    if (hpPct === null || !Number.isFinite(hpPct)) return;

    if (hpPct > 0 && hpPct < LOW_HP_RETREAT_THRESHOLD_PCT) {
      const pctLabel = `${hpPct.toFixed(1).replace(/\.0$/, '')}%`;
      triggerRetreatSequence(
        `低血量撤離：人物血量 ${pctLabel} 低於 ${LOW_HP_RETREAT_THRESHOLD_PCT}%（已滿 3 分鐘）`,
        'low_hp'
      );
    }
  };

  const findSettlementButtons = () => {
    const replayNorm = normalizeText(REPLAY_TARGET_TEXT);
    const returnTownNorm = normalizeText(RETURN_TOWN_TEXT);
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));

    let replayBtn = null;
    let returnTownBtn = null;

    for (let i = buttons.length - 1; i >= 0; i--) {
      const btn = buttons[i];
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
      if (!isRenderedOnScreen(btn)) continue;

      const text = normalizeText(btn.innerText || btn.textContent || '');
      if (!returnTownBtn && text.includes(returnTownNorm)) {
        returnTownBtn = btn;
      }
      if (!replayBtn && text.includes(replayNorm)) {
        replayBtn = btn;
      }
      if (replayBtn && returnTownBtn) break;
    }

    if (replayBtn && returnTownBtn) {
      return { replayBtn, returnTownBtn };
    }
    return null;
  };

  const classifyAndRecordSettlementOutcome = () => {
    if (settlementCountedForCurrentRun) return;
    settlementCountedForCurrentRun = true;

    trackAndGetSilverStats(false);

    const currentFloor = parseCurrentFloorNumber();
    const hasValidRetreatTarget = autoRetreatEnabled && !isHighestFloorMode();
    const reachedTargetFloor =
      hasValidRetreatTarget &&
      (retreatTriggeredForCurrentRun ||
        (currentFloor !== null && currentFloor >= retreatTargetFloor + 1));

    if (lowHpRetreatTriggeredForCurrentRun) {
      lowHpRetreatCount += 1;
      origLog(`[結算統計] 低血量撤離，累計低血量次數：${lowHpRetreatCount}`);
      return;
    }

    if (reachedTargetFloor) {
      replayCount += 1;
      origLog(`[結算統計] 已達指定撤離目標（第 ${retreatTargetFloor} 層），累計再戰次數：${replayCount}`);
      return;
    }

    const playerHp = parsePlayerHpInfo();
    const isDeadByHp =
      playerHp.available &&
      ((playerHp.curHp !== null && playerHp.curHp <= 0) ||
        (playerHp.curHp === null && playerHp.percentInt <= 0));

    if (isDeadByHp) {
      deathCount += 1;
      origLog(`[結算統計] 血量歸零（${playerHp.hpPairText}），判定為死亡，累計死亡次數：${deathCount}`);
    } else {
      timeoutCount += 1;
      origLog(
        `[結算統計] 結算時仍有血量（${playerHp.hpPairText}）且未達撤離層，判定為超時，累計超時次數：${timeoutCount}`
      );
    }
  };

  const handleSettlementDetected = (returnTownBtn) => {
    if (preSettlementKeySnapshot === null) {
      preSettlementKeySnapshot = {
        spaceEnabled,
        arrowEnabled
      };
    }

    classifyAndRecordSettlementOutcome();

    spaceEnabled = false;
    arrowEnabled = false;
    if (spaceRunning) stopSpaceHold();
    if (arrowRunning) stopArrowLoop();
    renderButtons(isInTown());
    updateStatus();

    const now = Date.now();
    if (now - lastReturnTownClickAt < RETURN_TOWN_COOLDOWN_MS) {
      updateStatus();
      return;
    }

    if (pendingResultUntil > now || resultDelayTimer !== null) {
      updateStatus();
      return;
    }

    pendingResultUntil = now + RESULT_CLICK_DELAY_MS;
    updateStatus();

    resultDelayTimer = setTimeout(() => {
      resultDelayTimer = null;
      pendingResultUntil = 0;

      const clickNow = Date.now();
      if (clickNow - lastReturnTownClickAt < RETURN_TOWN_COOLDOWN_MS) {
        updateStatus();
        return;
      }

      const pair = findSettlementButtons();
      const targetBtn =
        pair?.returnTownBtn ||
        (returnTownBtn && isActuallyInteractable(returnTownBtn) ? returnTownBtn : null);

      if (autoReturnTownEnabled && targetBtn) {
        lastReturnTownClickAt = clickNow;
        dispatchFullClick(targetBtn);
      }
      updateStatus();
    }, RESULT_CLICK_DELAY_MS);
  };

  const clearDungeonKeyStartDelay = () => {
    if (dungeonKeyStartTimer !== null) {
      clearTimeout(dungeonKeyStartTimer);
      dungeonKeyStartTimer = null;
    }
    dungeonKeyStartReadyAt = 0;
  };

  const restoreKeysAfterSettlementIfNeeded = () => {
    if (preSettlementKeySnapshot === null) return;
    spaceEnabled = Boolean(preSettlementKeySnapshot.spaceEnabled);
    arrowEnabled = Boolean(preSettlementKeySnapshot.arrowEnabled);
    preSettlementKeySnapshot = null;
  };

  const checkSettlementScreen = (now = Date.now()) => {
    const checkInterval = getResultCheckIntervalMs();
    if (now - lastResultCheckAt < checkInterval) {
      return;
    }
    lastResultCheckAt = now;

    const pair = findSettlementButtons();
    if (pair) {
      handleSettlementDetected(pair.returnTownBtn);
    } else if (pendingResultUntil > 0 && now >= pendingResultUntil) {
      clearResultPending();
      updateStatus();
    }
  };

  const scrollTowerContainersDown = (towerBtn) => {
    const scrolledSet = new Set();
    const tryScroll = (el) => {
      if (!el || !(el instanceof Element) || scrolledSet.has(el)) return;
      scrolledSet.add(el);
      if (el.scrollHeight > el.clientHeight + 4) {
        el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + Math.max(300, el.clientHeight * 0.85));
      }
    };

    if (towerBtn) {
      let cur = towerBtn.parentElement;
      for (let i = 0; i < 12 && cur; i++, cur = cur.parentElement) {
        tryScroll(cur);
      }
    }

    document.querySelectorAll('div, section, aside, main').forEach((el) => {
      if (el.scrollHeight > el.clientHeight + 10) {
        const style = window.getComputedStyle(el);
        if (
          style.overflowY === 'auto' ||
          style.overflowY === 'scroll' ||
          el.scrollTop > 0 ||
          el.scrollHeight > el.clientHeight
        ) {
          tryScroll(el);
        }
      }
    });
  };

  const clickTowerChallengeIfPresent = () => {
    let towerEl = findTowerCandidate();
    if (!towerEl) {
      scrollTowerContainersDown(null);
      towerEl = findTowerCandidate();
    }
    if (towerEl) {
      if (!isActuallyInteractable(towerEl)) {
        scrollTowerContainersDown(towerEl);
      }
      dispatchFullClick(towerEl);
      clickedTowerInTown = true;
      return true;
    }
    return false;
  };

  const clearHighestFloorDelay = () => {
    if (highestFloorDelayTimer !== null) {
      clearTimeout(highestFloorDelayTimer);
      highestFloorDelayTimer = null;
    }
    highestFloorReadyAt = 0;
  };

  const clearTownWaitTimer = () => {
    if (townWaitTimer !== null) {
      clearTimeout(townWaitTimer);
      townWaitTimer = null;
    }
    townReadyAt = 0;
    clearHighestFloorDelay();
  };

  const markAwaitingDungeonEntry = () => {
    awaitingDungeonEntry = true;
    clearTownWaitTimer();
  };

  const clickFloorAndTower = (floorBtn, now = Date.now()) => {
    if (!floorBtn) return false;
    lastTownActionAt = now;
    dispatchFullClick(floorBtn);
    clickedFloorInTown = true;
    if (clickTowerChallengeIfPresent()) {
      markAwaitingDungeonEntry();
      origLog('[進塔] 已點擊登塔挑戰，偵測出擊按鈕消失並雙重確認離開主城');
    }
    return true;
  };

  let autoExchangeCoinsEnabled = false; // 自動兌換娛樂幣預設為關閉（不啟動）
  let silverCapMode = DEFAULT_SILVER_CAP_MODE;
  let triggerExchangeSilverAmount = DEFAULT_TRIGGER_SILVER;
  let keepSilverAmount = DEFAULT_KEEP_SILVER;
  let exchangeInProgress = false;
  let townEntryBlockedBySilverCap = false;
  let lastExchangeCheckAt = 0;
  let exchangeCheckDoneForCurrentTownVisit = false;

  const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

  const isUnlimitedSilverCap = () => silverCapMode === SILVER_CAP_MODE_UNLIMITED;

  const getMaxAllowedSilverSetting = () =>
    isUnlimitedSilverCap() ? SILVER_CAP_100E : SILVER_CAP_10E;

  const sanitizeKeepSilver = (val) => {
    const maxAllowed = getMaxAllowedSilverSetting();
    const num = Number(val);
    if (!Number.isFinite(num)) return Math.min(DEFAULT_KEEP_SILVER, maxAllowed);
    return Math.max(MIN_SILVER_SETTING, Math.min(maxAllowed, Math.round(num)));
  };

  const sanitizeTriggerSilver = (val, currentKeep = keepSilverAmount) => {
    const maxAllowed = getMaxAllowedSilverSetting();
    const num = Number(val);
    const base = Number.isFinite(num) ? Math.round(num) : Math.min(DEFAULT_TRIGGER_SILVER, maxAllowed);
    const clampedMax = Math.max(MIN_SILVER_SETTING, Math.min(maxAllowed, base));
    return Math.max(currentKeep, clampedMax);
  };

  const openNpcCounterDialog = async () => {
    const dlg = document.querySelector('#casino-counter-dialog');
    if (!dlg) return null;
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') {
        try {
          dlg.showModal();
        } catch (_) {
          dlg.setAttribute('open', '');
        }
      } else if (typeof dlg.show === 'function') {
        dlg.show();
      } else {
        dlg.setAttribute('open', '');
      }
      await sleepMs(250);
    }
    return dlg;
  };

  const closeNpcCounterDialog = (dlg) => {
    const dialogEl = dlg || document.querySelector('#casino-counter-dialog');
    const closeBtn =
      document.querySelector('#btn-close-casino-counter') ||
      document.querySelector('#btn-close-casino-counter-x');
    if (closeBtn && !closeBtn.disabled) {
      closeBtn.click();
    } else if (dialogEl && typeof dialogEl.close === 'function') {
      dialogEl.close();
    } else if (dialogEl) {
      dialogEl.removeAttribute('open');
    }
  };

  const setExchangeQtyInputValue = (input, qty) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    if (nativeSetter) {
      nativeSetter.call(input, String(qty));
    } else {
      input.value = String(qty);
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const runPostDungeonSilverCheckAndExchange = async () => {
    if (exchangeInProgress) return false;
    exchangeInProgress = true;
    try {
      const preDlg = document.querySelector('#casino-counter-dialog');
      const currentSilver =
        parseSilverFromNodeList(preDlg) ?? parseSilverFromNodeList(document) ?? parseWalletSilver();

      if (currentSilver === null || !Number.isFinite(currentSilver)) {
        townEntryBlockedBySilverCap = false;
        return true;
      }

      if (!autoExchangeCoinsEnabled) {
        if (!isUnlimitedSilverCap() && currentSilver >= SILVER_CAP_10E) {
          townEntryBlockedBySilverCap = true;
          origWarn(
            `[銀兩上限保護] 身上銀兩 ${formatLargeNumber(currentSilver)} 已達 10億，且「自動換娛樂幣」已關閉，已停止自動進塔`
          );
          return false;
        }
        townEntryBlockedBySilverCap = false;
        return true;
      }

      if (currentSilver < triggerExchangeSilverAmount) {
        townEntryBlockedBySilverCap = false;
        return true;
      }

      townEntryBlockedBySilverCap = false;
      const dlg = await openNpcCounterDialog();
      if (!dlg) {
        origWarn('[自動換幣] 找不到 #casino-counter-dialog，略過兌換繼續進塔');
        return true;
      }

      let refreshedSilver =
        parseSilverFromNodeList(dlg) ?? parseSilverFromNodeList(document) ?? currentSilver;
      let remainingQty = Math.ceil((refreshedSilver - keepSilverAmount) / SILVER_EXCHANGE_UNIT_COST);

      if (remainingQty < 1) {
        await sleepMs(200);
        closeNpcCounterDialog(dlg);
        origLog(
          `[自動換幣] 目前銀兩 ${formatLargeNumber(refreshedSilver)} 扣除保留 ${formatLargeNumber(keepSilverAmount)} 後無需兌換（targetQty=${remainingQty}），已關閉 NPC 介面`
        );
        return true;
      }

      let batchIndex = 0;
      let totalExchanged = 0;
      const maxBatches = 30;

      while (remainingQty >= 1 && batchIndex < maxBatches) {
        const input = document.querySelector('#casino-exchange-qty');
        if (!input) {
          origWarn('[自動換幣] 找不到 #casino-exchange-qty，提前結束分次兌換');
          break;
        }

        const domMax = parseInt(input.max, 10);
        const perBatchCap =
          Number.isFinite(domMax) && domMax > 0
            ? Math.min(MAX_EXCHANGE_COINS_PER_BATCH, domMax)
            : MAX_EXCHANGE_COINS_PER_BATCH;

        const batchQty = Math.min(remainingQty, perBatchCap);
        if (batchQty < 1) break;

        setExchangeQtyInputValue(input, batchQty);
        await sleepMs(150);

        const confirmBtn = document.querySelector('#btn-casino-exchange-confirm');
        if (!confirmBtn || confirmBtn.disabled) {
          origWarn('[自動換幣] 找不到或無法點擊 #btn-casino-exchange-confirm，結束分次兌換');
          break;
        }

        batchIndex += 1;
        confirmBtn.click();
        totalExchanged += batchQty;
        origLog(
          `[自動換幣] 第 ${batchIndex} 批兌換 ${batchQty} 枚娛樂幣（單批上限 ${perBatchCap} 枚，累計 ${totalExchanged} 枚）`
        );

        await sleepMs(300);

        const latestSilver =
          parseSilverFromNodeList(dlg) ?? parseSilverFromNodeList(document);
        if (latestSilver !== null && Number.isFinite(latestSilver) && latestSilver < refreshedSilver) {
          refreshedSilver = latestSilver;
          remainingQty = Math.ceil((refreshedSilver - keepSilverAmount) / SILVER_EXCHANGE_UNIT_COST);
        } else {
          remainingQty -= batchQty;
        }
      }

      closeNpcCounterDialog(dlg);
      await sleepMs(150);
      parseWalletSilver();
      parseCasinoCoins();
      return true;
    } finally {
      exchangeInProgress = false;
      if (typeof updateStatus === 'function') updateStatus();
    }
  };

  const executeTownClickSteps = () => {
    const now = Date.now();
    if (exchangeInProgress) return;
    if (now - lastTownActionAt < TOWN_CLICK_COOLDOWN_MS) return;

    if (!exchangeCheckDoneForCurrentTownVisit) {
      lastExchangeCheckAt = now;
      exchangeCheckDoneForCurrentTownVisit = true;
      runPostDungeonSilverCheckAndExchange().then((canProceed) => {
        if (canProceed && townAutoPref && isInTown()) {
          lastTownActionAt = 0;
          const targetFloorNow = Number(floorSelection) || DEFAULT_FLOOR;
          if (!clickedFloorInTown) {
            if (isHighestFloorMode()) {
              const highestRangeBtnNow = findHighestRangeTabElement();
              const parsedHighestTab = highestRangeBtnNow
                ? parseRangeTabStart(highestRangeBtnNow.textContent)
                : null;
              const curMaxBtnNow = findHighestFloorButton();
              const curMaxNumNow = curMaxBtnNow
                ? parseSingleFloorNumber(curMaxBtnNow.textContent)
                : null;
              const needsHighestRangeSwitch =
                highestRangeBtnNow &&
                parsedHighestTab &&
                (curMaxNumNow === null ||
                  curMaxNumNow < parsedHighestTab.start ||
                  curMaxNumNow > parsedHighestTab.end ||
                  lastSwitchedHighestRangeLabel !== parsedHighestTab.label);
              if (needsHighestRangeSwitch) {
                lastRangeTabClickAt = Date.now();
                lastTownActionAt = Date.now();
                lastSwitchedHighestRangeLabel = parsedHighestTab.label;
                clearHighestFloorDelay();
                if (!isActuallyInteractable(highestRangeBtnNow)) {
                  scrollTowerContainersDown(highestRangeBtnNow);
                }
                dispatchFullClick(highestRangeBtnNow);
                origLog(`[進塔] 兌幣檢查後先切換至最高層區間分頁「${parsedHighestTab.label}」`);
                updateStatus();
                return;
              }
            } else {
              const floorBtnNow = findSelectedFloorButton();
              if (!floorBtnNow) {
                const rangeBtnNow = findFloorRangeTabElement(targetFloorNow);
                if (rangeBtnNow) {
                  lastRangeTabClickAt = Date.now();
                  lastTownActionAt = Date.now();
                  if (!isActuallyInteractable(rangeBtnNow)) {
                    scrollTowerContainersDown(rangeBtnNow);
                  }
                  dispatchFullClick(rangeBtnNow);
                  updateStatus();
                  return;
                }
              }
            }
          }
          const floorBtnNow = findSelectedFloorButton();
          const towerBtnNow = findTowerCandidate();
          if (floorBtnNow && !clickedFloorInTown && !isHighestFloorMode()) {
            clickFloorAndTower(floorBtnNow, Date.now());
          } else if ((floorBtnNow || towerBtnNow) && clickTowerChallengeIfPresent()) {
            lastTownActionAt = Date.now();
            markAwaitingDungeonEntry();
          } else {
            const stationNow = findStationButton();
            if (stationNow) {
              lastTownActionAt = Date.now();
              clickedFloorInTown = false;
              dispatchFullClick(stationNow);
            }
          }
        }
        updateStatus();
      });
      return;
    }

    if (townEntryBlockedBySilverCap) {
      if (isUnlimitedSilverCap() || autoExchangeCoinsEnabled) {
        townEntryBlockedBySilverCap = false;
      } else {
        const curSilver = parseWalletSilver();
        if (curSilver !== null && curSilver < SILVER_CAP_10E) {
          townEntryBlockedBySilverCap = false;
        } else {
          return;
        }
      }
    }

    const targetFloor = Number(floorSelection) || DEFAULT_FLOOR;
    const towerBtn = findTowerCandidate();

    // 0. 最高層模式：優先切到最大層數區間分頁，避免直接點到當前畫面上舊區間的層數
    if (!clickedFloorInTown && isHighestFloorMode()) {
      const highestRangeBtn = findHighestRangeTabElement();
      if (highestRangeBtn) {
        const currentMaxFloorBtn = findHighestFloorButton();
        const parsedTab = parseRangeTabStart(highestRangeBtn.textContent);
        const currentMaxNum = currentMaxFloorBtn
          ? parseSingleFloorNumber(currentMaxFloorBtn.textContent)
          : null;
        const needsSwitchRange =
          parsedTab &&
          (currentMaxNum === null ||
            currentMaxNum < parsedTab.start ||
            currentMaxNum > parsedTab.end ||
            lastSwitchedHighestRangeLabel !== parsedTab.label);

        if (needsSwitchRange) {
          clearHighestFloorDelay();
          if (now - lastRangeTabClickAt > 250) {
            lastRangeTabClickAt = now;
            lastTownActionAt = now;
            lastSwitchedHighestRangeLabel = parsedTab.label;
            if (!isActuallyInteractable(highestRangeBtn)) {
              scrollTowerContainersDown(highestRangeBtn);
            }
            dispatchFullClick(highestRangeBtn);
            origLog(`[進塔] 切換至最高層區間分頁「${parsedTab.label}」`);
          }
          return;
        }
      }
    }

    const floorBtn = findSelectedFloorButton();

    // 0b. 指定層數模式：若尚未看到目標層數按鈕，先切換對應的 50 層區間分頁（例如 51~100）
    if (!floorBtn && !clickedFloorInTown && !isHighestFloorMode()) {
      const rangeBtn = findFloorRangeTabElement(targetFloor);
      if (rangeBtn && now - lastRangeTabClickAt > 250) {
        lastRangeTabClickAt = now;
        lastTownActionAt = now;
        if (!isActuallyInteractable(rangeBtn)) {
          scrollTowerContainersDown(rangeBtn);
        }
        dispatchFullClick(rangeBtn);
        origLog(`[進塔] 切換層數區間分頁至「${getFloorRangeLabel(targetFloor)}」`);
        return;
      }
    }

    // 1. 若有起始層數按鈕，先點層數並接著點登塔挑戰
    if (floorBtn && !clickedFloorInTown) {
      if (isHighestFloorMode()) {
        if (highestFloorReadyAt > now) return;
        if (highestFloorDelayTimer === null) {
          highestFloorReadyAt = now + HIGHEST_FLOOR_DETECT_DELAY_MS;
          highestFloorDelayTimer = setTimeout(() => {
            highestFloorDelayTimer = null;
            highestFloorReadyAt = 0;
            const latestBtn = findHighestFloorButton();
            if (townAutoPref && isInTown() && latestBtn) {
              clickFloorAndTower(latestBtn, Date.now());
            }
            updateStatus();
          }, HIGHEST_FLOOR_DETECT_DELAY_MS);
          return;
        }
        return;
      }

      clickFloorAndTower(floorBtn, now);
      return;
    }

    clearHighestFloorDelay();

    // 2. 持續判斷是否有出現起始層數按鈕或登塔挑戰按鈕：如有，就點擊登塔挑戰按鈕
    if ((floorBtn || towerBtn) && clickTowerChallengeIfPresent()) {
      lastTownActionAt = now;
      markAwaitingDungeonEntry();
      origLog('[進塔] 已點擊登塔挑戰，偵測出擊按鈕消失並雙重確認離開主城');
      return;
    }

    // 3. 若沒有出現起始層數按鈕及登塔挑戰按鈕，才點擊驛站出擊按鈕
    const stationBtn = findStationButton();
    if (stationBtn) {
      lastTownActionAt = now;
      clickedFloorInTown = false;
      dispatchFullClick(stationBtn);
      setTimeout(() => {
        if (!townAutoPref || !isInTown()) return;
        const nextFloorBtn = findSelectedFloorButton();
        if (!nextFloorBtn && !clickedFloorInTown) {
          executeTownClickSteps();
          return;
        }
        if (nextFloorBtn && !clickedFloorInTown) {
          if (isHighestFloorMode()) {
            executeTownClickSteps();
          } else {
            clickFloorAndTower(nextFloorBtn, Date.now());
          }
        } else if (findTowerCandidate()) {
          if (clickTowerChallengeIfPresent()) {
            lastTownActionAt = Date.now();
            markAwaitingDungeonEntry();
            origLog('[進塔] 已點擊登塔挑戰，偵測出擊按鈕消失並雙重確認離開主城');
          }
        }
      }, POST_STATION_FOLLOWUP_MS);
    }
  };

  const scheduleTownEntryDelay = () => {
    if (townReadyAt > Date.now() || townWaitTimer !== null) return;

    townReadyAt = Date.now() + TOWN_ENTRY_DELAY_MS;
    updateStatus();

    townWaitTimer = setTimeout(() => {
      townWaitTimer = null;
      townReadyAt = 0;
      if (townAutoPref && isInTown()) {
        lastTownActionAt = 0;
        executeTownClickSteps();
      }
      updateStatus();
    }, TOWN_ENTRY_DELAY_MS);
  };

  const ensureScanLoopSpeed = (inTown) => {
    const desiredMs = inTown ? TOWN_SCAN_INTERVAL_MS : getDungeonScanIntervalMs();
    if (mainLoopTimer !== null && currentScanIntervalMs === desiredMs) {
      return;
    }
    if (mainLoopTimer !== null) {
      clearInterval(mainLoopTimer);
    }
    currentScanIntervalMs = desiredMs;
    mainLoopTimer = setInterval(runMainLoopTick, desiredMs);
  };

  const hasActiveSettlementDialog = () => Boolean(findSettlementButtons());

  const stepTownAutomation = () => {
    if (hasActiveSettlementDialog()) {
      ensureScanLoopSpeed(false);
      checkSettlementScreen(Date.now());
      return;
    }
    const inTown = isInTown();
    ensureScanLoopSpeed(inTown);

    if (!inTown) {
      awaitingDungeonEntry = false;
      startTotalRunTimerIfNeeded();
      if (wasInTown) {
        settlementCountedForCurrentRun = false;
        retreatTriggeredForCurrentRun = false;
        lowHpRetreatTriggeredForCurrentRun = false;
        retreatReason = '';
        clearDungeonKeyStartDelay();
        dungeonKeyStartReadyAt = Date.now() + DUNGEON_KEY_START_DELAY_MS;
        origLog('[進塔] 出擊按鈕已消失且雙重確認進入副本，500ms 後啟動按鍵');
        dungeonKeyStartTimer = setTimeout(() => {
          dungeonKeyStartTimer = null;
          dungeonKeyStartReadyAt = 0;
          if (isInTown()) return;
          restoreKeysAfterSettlementIfNeeded();
          if (townAutoPref && firstEntryAfterAutoOnPending) {
            firstEntryAfterAutoOnPending = false;
            preSettlementKeySnapshot = null;
            spaceEnabled = true;
            arrowEnabled = true;
            origLog('[自動進塔] 首次進入副本（延遲 500ms），已自動開啟空白鍵與方向鍵');
          }
          syncKeyOutputs(false);
        }, DUNGEON_KEY_START_DELAY_MS);
      }
      wasInTown = false;
      clickedFloorInTown = false;
      clickedTowerInTown = false;
      lastSwitchedHighestRangeLabel = '';
      clearTownWaitTimer();
      if (dungeonKeyStartReadyAt > Date.now() || dungeonKeyStartTimer !== null) {
        syncKeyOutputs(true);
      } else {
        syncKeyOutputs(false);
      }
      return;
    }

    const justReturnedToTown = !wasInTown;
    clearDungeonKeyStartDelay();
    clearResultPending();
    clearRetreatSequence();
    if (silverHistory.length > 0) silverHistory.length = 0;
    if (justReturnedToTown) {
      exchangeCheckDoneForCurrentTownVisit = false;
      townEntryBlockedBySilverCap = false;
      runPeriodicMemoryCleanup();
    }
    syncKeyOutputs(true);

    if (!townAutoPref) {
      clearTownWaitTimer();
      wasInTown = true;
      return;
    }

    if (!wasInTown) {
      wasInTown = true;
      clickedFloorInTown = false;
      clickedTowerInTown = false;
      scheduleTownEntryDelay();
      return;
    }

    if (townReadyAt > Date.now() || townWaitTimer !== null) {
      return;
    }

    executeTownClickSteps();
  };

  // --- 定期記憶體與狀態清理（每 60 秒執行一次輕量釋放） ---
  const runPeriodicMemoryCleanup = () => {
    const now = Date.now();
    const windowStart = now - 60000;
    while (silverHistory.length > 0 && silverHistory[0].ts < windowStart) {
      silverHistory.shift();
    }
    if (isInTown()) {
      if (silverHistory.length > 0) silverHistory.length = 0;
    }

  };
  let periodicCleanupTimer = origInterval(runPeriodicMemoryCleanup, 60000);

  const runMainLoopTick = () => {
    updateSilverRateHud();
    if (hasActiveSettlementDialog()) {
      checkSettlementScreen(Date.now());
      return;
    }
    stepTownAutomation();

    if (!isInTown()) {
      checkLowHpRetreatCondition();
      checkFloorRetreatCondition();
      checkSettlementScreen(Date.now());
    }
  };

  blackOverlay = createBlackScreenOverlay();

  const panel = document.createElement('div');
  panel.style.cssText = [
    'position: fixed',
    'top: 66px',
    'right: 12px',
    'z-index: 2147483647',
    'background: rgba(20, 24, 33, 0.94)',
    'color: #f3f4f6',
    'border: 1px solid rgba(255, 255, 255, 0.16)',
    'border-radius: 10px',
    'padding: 10px 11px',
    'font-family: system-ui, -apple-system, sans-serif',
    'font-size: 12px',
    'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35)',
    'user-select: none',
    'min-width: 230px',
    'max-width: 248px'
  ].join(';');

  const header = document.createElement('div');
  header.style.cssText = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 6px',
    'min-height: 46px',
    'padding: 4px 2px',
    'margin-bottom: 8px',
    'cursor: grab',
    'touch-action: none'
  ].join(';');

  const title = document.createElement('span');
  title.textContent = '⠿ 主控台';
  title.style.cssText = 'font-weight: 700; font-size: 18pt; line-height: 1.15; white-space: nowrap;';

  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;align-items:center;gap:4px;flex-shrink:0;';

  const headerActionBtnStyle = [
    'background: transparent',
    'color: #9ca3af',
    'border: none',
    'cursor: pointer',
    'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    'font-size: 20pt',
    'font-weight: 700',
    'line-height: 1',
    'width: 34px',
    'height: 34px',
    'display: inline-flex',
    'align-items: center',
    'justify-content: center',
    'padding: 0'
  ].join(';');

  const minimizeBtn = document.createElement('button');
  minimizeBtn.textContent = '－';
  minimizeBtn.title = '收合/展開';
  minimizeBtn.style.cssText = headerActionBtnStyle;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '✕';
  closeBtn.title = '停止所有功能、還原碼表並移除';
  closeBtn.style.cssText = headerActionBtnStyle;

  controls.append(minimizeBtn, closeBtn);
  header.append(title, controls);

  let isDragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const isInteractiveControl = (target) =>
    target === minimizeBtn ||
    target === closeBtn ||
    target === durationInput ||
    target === spaceIntervalInput ||
    target === floorSelect ||
    target === retreatFloorSelect ||
    target === silverCapSelect ||
    target === triggerSilverSelect ||
    target === keepSilverSelect ||
    target === callCounterBtn ||
    target === autoExchangeBtn ||
    target === speedSelect ||
    target === erudaBtn ||
    target === blackScreenBtn;

  const onPointerDown = (e) => {
    if (isInteractiveControl(e.target)) return;
    isDragging = true;
    const rect = panel.getBoundingClientRect();
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    panel.style.right = 'auto';

    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    header.style.cursor = 'grabbing';
    header.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!isDragging) return;
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
    const nextLeft = Math.min(Math.max(0, e.clientX - dragOffsetX), maxLeft);
    const nextTop = Math.min(Math.max(0, e.clientY - dragOffsetY), maxTop);

    panel.style.left = `${nextLeft}px`;
    panel.style.top = `${nextTop}px`;
  };

  const onPointerUp = (e) => {
    if (!isDragging) return;
    isDragging = false;
    header.style.cursor = 'grab';
    header.releasePointerCapture?.(e.pointerId);
  };

  header.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  const body = document.createElement('div');
  body.style.cssText = 'display:flex;flex-direction:column;gap:5px;';

  const btnStyle = [
    'width: 100%',
    'padding: 6px 8px',
    'border: none',
    'border-radius: 6px',
    'font-weight: 600',
    'font-size: 12px',
    'cursor: pointer',
    'text-align: center'
  ].join(';');

  const settingRowStyle = [
    'display: flex',
    'align-items: center',
    'justify-content: space-between',
    'gap: 6px',
    'background: rgba(31, 41, 55, 0.85)',
    'padding: 5px 7px',
    'border-radius: 6px',
    'border: 1px solid rgba(255, 255, 255, 0.1)'
  ].join(';');

  const numberInputStyle = [
    'width: 72px',
    'padding: 3px 5px',
    'border-radius: 4px',
    'border: 1px solid rgba(255, 255, 255, 0.22)',
    'background: #111827',
    'color: #f9fafb',
    'font-size: 12px',
    'text-align: right',
    'user-select: text'
  ].join(';');

  const selectStyle = [
    'padding: 3px 5px',
    'border-radius: 4px',
    'border: 1px solid rgba(255, 255, 255, 0.22)',
    'background: #111827',
    'color: #f9fafb',
    'font-size: 12px',
    'cursor: pointer'
  ].join(';');

  // --- 碼表變速器區塊 ---
  const speedToggleBtn = document.createElement('button');
  speedToggleBtn.style.cssText = btnStyle;

  const speedRow = document.createElement('div');
  speedRow.style.cssText = settingRowStyle;

  const speedLabel = document.createElement('label');
  speedLabel.textContent = '碼表倍率：';
  speedLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const speedSelect = document.createElement('select');
  speedSelect.style.cssText = selectStyle;
  SPEED_OPTIONS.forEach((val) => {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = `${val}x`;
    if (val === speedMultiplier) opt.selected = true;
    speedSelect.appendChild(opt);
  });

  speedRow.append(speedLabel, speedSelect);

  const renderSpeedState = () => {
    syncClocks();
    lastRawTs = null;
    if (speedEnabled) {
      applySpeedHooks();
      speedToggleBtn.textContent = `碼表變速：${speedMultiplier}x（開啟中）`;
      speedToggleBtn.style.background = '#0ea5e9';
      speedToggleBtn.style.color = '#ffffff';
    } else {
      restoreSpeedOriginals();
      speedToggleBtn.textContent = '碼表變速：已關閉（1x）';
      speedToggleBtn.style.background = '#374151';
      speedToggleBtn.style.color = '#e5e7eb';
    }
  };

  speedToggleBtn.addEventListener('click', () => {
    speedEnabled = !speedEnabled;
    renderSpeedState();
  });

  speedSelect.addEventListener('change', (e) => {
    speedMultiplier = Number(e.target.value) || 1;
    renderSpeedState();
  });

  // --- 進塔與層數區塊 ---
  const townBtn = document.createElement('button');
  townBtn.style.cssText = btnStyle;

  const floorRow = document.createElement('div');
  floorRow.style.cssText = settingRowStyle;

  const floorLabel = document.createElement('label');
  floorLabel.textContent = '起始層數：';
  floorLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const floorSelect = document.createElement('select');
  floorSelect.style.cssText = selectStyle;

  const highestOpt = document.createElement('option');
  highestOpt.value = FLOOR_MODE_HIGHEST;
  highestOpt.textContent = '當前最高層';
  if (floorSelection === FLOOR_MODE_HIGHEST) {
    highestOpt.selected = true;
  }
  floorSelect.appendChild(highestOpt);

  for (let f = FLOOR_MIN; f <= FLOOR_MAX; f += FLOOR_STEP) {
    const opt = document.createElement('option');
    opt.value = String(f);
    opt.textContent = `第 ${f} 層起`;
    if (floorSelection !== FLOOR_MODE_HIGHEST && f === DEFAULT_FLOOR) {
      opt.selected = true;
    }
    floorSelect.appendChild(opt);
  }

  floorRow.append(floorLabel, floorSelect);

  // --- 指定層數撤離區塊（1~301 下拉框，不可低於起始層數；選「當前最高層」時禁用） ---
  const retreatToggleBtn = document.createElement('button');
  retreatToggleBtn.style.cssText = btnStyle;

  const retreatFloorRow = document.createElement('div');
  retreatFloorRow.style.cssText = settingRowStyle;

  const retreatFloorLabel = document.createElement('label');
  retreatFloorLabel.textContent = '打完撤離層：';
  retreatFloorLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const retreatFloorSelect = document.createElement('select');
  retreatFloorSelect.style.cssText = selectStyle;

  for (let f = FLOOR_MIN; f <= FLOOR_MAX; f += 1) {
    const opt = document.createElement('option');
    opt.value = String(f);
    opt.textContent = `打完第 ${f} 層`;
    if (f === DEFAULT_RETREAT_TARGET_FLOOR) {
      opt.selected = true;
    }
    retreatFloorSelect.appendChild(opt);
  }

  retreatFloorRow.append(retreatFloorLabel, retreatFloorSelect);

  // --- 自動換娛樂幣、銀兩上限、觸發兌幣與保留銀兩設定區塊 ---
  // 說明：這裡建立主控台上的按鈕與下拉選單（<select>），並綁定 change / click 事件。
  const autoExchangeBtn = document.createElement('button');
  autoExchangeBtn.style.cssText = btnStyle;

  // 第一列：[呼叫] 銀兩上限：[10億 / 無上限]
  const silverCapRow = document.createElement('div');
  silverCapRow.style.cssText = settingRowStyle;

  const silverCapLeftGroup = document.createElement('div');
  silverCapLeftGroup.style.cssText = 'display:flex;align-items:center;gap:5px;min-width:0;';

  const callCounterBtn = document.createElement('button');
  callCounterBtn.type = 'button';
  callCounterBtn.textContent = '呼叫';
  callCounterBtn.title = '呼叫出帳房掌櫃（#casino-counter-dialog）';
  callCounterBtn.style.cssText = [
    'padding: 2px 6px',
    'border: 1px solid rgba(251, 191, 36, 0.45)',
    'border-radius: 4px',
    'background: #92400e',
    'color: #fef3c7',
    'font-size: 11px',
    'font-weight: 700',
    'cursor: pointer',
    'flex-shrink: 0'
  ].join(';');

  const silverCapLabel = document.createElement('label');
  silverCapLabel.textContent = '銀兩上限：';
  silverCapLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; white-space: nowrap; flex-shrink: 0;';

  silverCapLeftGroup.append(callCounterBtn, silverCapLabel);

  const silverCapSelect = document.createElement('select');
  silverCapSelect.style.cssText = selectStyle;

  // 建立「10億」選項（預設不選中）
  const capOpt10E = document.createElement('option');
  capOpt10E.value = SILVER_CAP_MODE_10E;
  capOpt10E.textContent = '10億';

  // 建立「無上限」選項並設為預設選中（selected = true）
  const capOptUnlimited = document.createElement('option');
  capOptUnlimited.value = SILVER_CAP_MODE_UNLIMITED;
  capOptUnlimited.textContent = '無上限';
  capOptUnlimited.selected = true;

  silverCapSelect.append(capOpt10E, capOptUnlimited);
  silverCapRow.append(silverCapLeftGroup, silverCapSelect);

  // 第二列：左側「觸發兌幣」、右側「保留銀兩」（從 0 到 100 億、每 5,000 萬遞增，受銀兩上限限制）
  const keepSilverRow = document.createElement('div');
  keepSilverRow.style.cssText = [
    settingRowStyle,
    'flex-direction: column',
    'align-items: stretch',
    'gap: 4px'
  ].join(';');

  const silverThresholdGrid = document.createElement('div');
  silverThresholdGrid.style.cssText =
    'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:100%;';

  const triggerSilverBox = document.createElement('div');
  triggerSilverBox.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;';

  const triggerSilverLabel = document.createElement('label');
  triggerSilverLabel.textContent = '觸發兌幣：';
  triggerSilverLabel.style.cssText = 'font-size: 11px; color: #fbbf24; white-space: nowrap;';

  const triggerSilverSelect = document.createElement('select');
  triggerSilverSelect.style.cssText = [selectStyle, 'width: 100%', 'min-width: 0'].join(';');

  triggerSilverBox.append(triggerSilverLabel, triggerSilverSelect);

  const keepSilverBox = document.createElement('div');
  keepSilverBox.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;';

  const keepSilverLabel = document.createElement('label');
  keepSilverLabel.textContent = '保留銀兩：';
  keepSilverLabel.style.cssText = 'font-size: 11px; color: #e5e7eb; white-space: nowrap;';

  const keepSilverSelect = document.createElement('select');
  keepSilverSelect.style.cssText = [selectStyle, 'width: 100%', 'min-width: 0'].join(';');

  keepSilverBox.append(keepSilverLabel, keepSilverSelect);

  silverThresholdGrid.append(triggerSilverBox, keepSilverBox);
  keepSilverRow.append(silverThresholdGrid);

  // 依目前銀兩上限重建「保留銀兩」與「觸發兌幣」下拉選單選項（每 5,000 萬一階，完整保留所有選項）
  const rebuildSilverThresholdOptions = () => {
    const maxAllowed = getMaxAllowedSilverSetting();
    keepSilverAmount = sanitizeKeepSilver(keepSilverAmount);
    triggerExchangeSilverAmount = sanitizeTriggerSilver(triggerExchangeSilverAmount, keepSilverAmount);

    keepSilverSelect.innerHTML = '';
    for (let s = MIN_SILVER_SETTING; s <= maxAllowed; s += SILVER_SETTING_STEP) {
      const opt = document.createElement('option');
      opt.value = String(s);
      opt.textContent = formatLargeNumber(s);
      if (s === keepSilverAmount) opt.selected = true;
      keepSilverSelect.appendChild(opt);
    }

    triggerSilverSelect.innerHTML = '';
    for (let s = MIN_SILVER_SETTING; s <= maxAllowed; s += SILVER_SETTING_STEP) {
      const opt = document.createElement('option');
      opt.value = String(s);
      opt.textContent = formatLargeNumber(s);
      opt.disabled = s < keepSilverAmount;
      if (s === triggerExchangeSilverAmount) opt.selected = true;
      triggerSilverSelect.appendChild(opt);
    }
  };

  rebuildSilverThresholdOptions();

  callCounterBtn.addEventListener('click', async () => {
    const dlg = await openNpcCounterDialog();
    if (!dlg) {
      origWarn('[帳房掌櫃] 找不到 #casino-counter-dialog，請確認是否已載入帳房掌櫃介面');
      return;
    }
    parseWalletSilver();
    parseCasinoCoins();
    updateSilverRateHud();
    origLog('[帳房掌櫃] 已呼叫出帳房掌櫃介面');
  });

  silverCapSelect.addEventListener('change', () => {
    silverCapMode =
      silverCapSelect.value === SILVER_CAP_MODE_UNLIMITED
        ? SILVER_CAP_MODE_UNLIMITED
        : SILVER_CAP_MODE_10E;
    if (isUnlimitedSilverCap()) {
      townEntryBlockedBySilverCap = false;
      keepSilverAmount = sanitizeKeepSilver(UNLIMITED_DEFAULT_KEEP_SILVER);
      triggerExchangeSilverAmount = sanitizeTriggerSilver(
        UNLIMITED_DEFAULT_TRIGGER_SILVER,
        keepSilverAmount
      );
    }
    rebuildSilverThresholdOptions();
    renderButtons(isInTown());
    updateStatus();
  });

  keepSilverSelect.addEventListener('change', () => {
    keepSilverAmount = sanitizeKeepSilver(keepSilverSelect.value);
    if (triggerExchangeSilverAmount < keepSilverAmount) {
      triggerExchangeSilverAmount = keepSilverAmount;
    }
    rebuildSilverThresholdOptions();
    renderButtons(isInTown());
    updateStatus();
  });

  // 當「觸發兌幣」下拉選單改變時：
  // 1. 先校正並取得新的觸發銀兩金額
  // 2. 將「保留銀兩」同步調整為上一階（減少一個 SILVER_SETTING_STEP，即低 5,000 萬；最低不低於 MIN_SILVER_SETTING）
  // 3. 重新渲染下拉框（rebuildSilverThresholdOptions 會保留所有 0~上限 的選項，只更新選中與禁用狀態）
  triggerSilverSelect.addEventListener('change', () => {
    const nextTrigger = sanitizeTriggerSilver(triggerSilverSelect.value, MIN_SILVER_SETTING);
    const prevTierKeep = Math.max(MIN_SILVER_SETTING, nextTrigger - SILVER_SETTING_STEP);
    keepSilverAmount = sanitizeKeepSilver(prevTierKeep);
    triggerExchangeSilverAmount = sanitizeTriggerSilver(nextTrigger, keepSilverAmount);
    rebuildSilverThresholdOptions();
    renderButtons(isInTown());
    updateStatus();
  });

  autoExchangeBtn.addEventListener('click', () => {
    autoExchangeCoinsEnabled = !autoExchangeCoinsEnabled;
    if (autoExchangeCoinsEnabled) {
      townEntryBlockedBySilverCap = false;
    }
    exchangeCheckDoneForCurrentTownVisit = false;
    renderButtons(isInTown());
    updateStatus();
  });

  // 同步撤離層數下拉選單的可選狀態：最高層模式時停用撤離；一般模式時低於起始層數的選項設為 disabled
  const syncRetreatOptionsWithStartFloor = () => {
    const highestMode = isHighestFloorMode();
    if (highestMode) {
      autoRetreatEnabled = false;
      clearRetreatSequence();
      retreatToggleBtn.disabled = true;
      retreatFloorSelect.disabled = true;
      retreatFloorSelect.style.opacity = '0.5';
      retreatFloorSelect.style.cursor = 'not-allowed';
      return;
    }

    retreatToggleBtn.disabled = false;
    retreatFloorSelect.disabled = false;
    retreatFloorSelect.style.opacity = '1';
    retreatFloorSelect.style.cursor = 'pointer';

    const minAllowed = getStartFloorNumber() || FLOOR_MIN;
    Array.from(retreatFloorSelect.options).forEach((opt) => {
      const val = Number(opt.value);
      opt.disabled = val < minAllowed;
    });

    if (retreatTargetFloor < minAllowed) {
      retreatTargetFloor = minAllowed;
      retreatFloorSelect.value = String(minAllowed);
    }
  };

  // 當「起始層數」下拉選單改變時：
  // 若選擇的是具體層數（非「當前最高層」），同步把「打完撤離層」調整為「起始層數 + 3」，
  // 同時保留 retreatFloorSelect 原本所有層數選項（1 ~ FLOOR_MAX）。
  floorSelect.addEventListener('change', () => {
    floorSelection = floorSelect.value || FLOOR_MODE_HIGHEST;
    clickedFloorInTown = false;
    clearHighestFloorDelay();
    if (!isHighestFloorMode()) {
      const startFloorNum = getStartFloorNumber();
      if (startFloorNum !== null) {
        const syncedRetreatFloor = Math.max(
          FLOOR_MIN,
          Math.min(FLOOR_MAX, startFloorNum + 3)
        );
        retreatTargetFloor = syncedRetreatFloor;
        retreatFloorSelect.value = String(syncedRetreatFloor);
      }
    }
    // 腳本載入完成後的初始化呼叫順序：同步層數規則 -> 渲染碼表狀態 -> 更新銀兩速率 -> 執行主城/副本步驟 -> 同步按鍵狀態
  syncRetreatOptionsWithStartFloor();
    renderButtons(isInTown());
    updateStatus();
  });

  retreatFloorSelect.addEventListener('change', () => {
    const minAllowed = getStartFloorNumber() || FLOOR_MIN;
    const chosen = Number(retreatFloorSelect.value) || minAllowed;
    retreatTargetFloor = Math.max(minAllowed, chosen);
    retreatFloorSelect.value = String(retreatTargetFloor);
    renderButtons(isInTown());
    updateStatus();
  });

  retreatToggleBtn.addEventListener('click', () => {
    if (retreatToggleBtn.disabled || isHighestFloorMode()) return;
    autoRetreatEnabled = !autoRetreatEnabled;
    if (!autoRetreatEnabled) {
      clearRetreatSequence();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  // --- 空白鍵與方向鍵區塊 ---
  const spaceBtn = document.createElement('button');
  spaceBtn.style.cssText = btnStyle;

  const spaceIntervalRow = document.createElement('div');
  spaceIntervalRow.style.cssText = settingRowStyle;

  const spaceIntervalLabel = document.createElement('label');
  spaceIntervalLabel.textContent = '空白間隔 (ms)：';
  spaceIntervalLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const spaceIntervalInput = document.createElement('input');
  spaceIntervalInput.type = 'number';
  spaceIntervalInput.min = String(MIN_SPACE_INTERVAL_MS);
  spaceIntervalInput.step = '50';
  spaceIntervalInput.value = String(spaceIntervalMs);
  spaceIntervalInput.title = '最低 100 毫秒，預設 1350 毫秒';
  spaceIntervalInput.style.cssText = numberInputStyle;

  spaceIntervalRow.append(spaceIntervalLabel, spaceIntervalInput);

  const applySpaceInterval = ({ restartIfRunning = false } = {}) => {
    const validMs = sanitizeSpaceIntervalMs(spaceIntervalInput.value);
    spaceIntervalMs = validMs;
    spaceIntervalInput.value = String(validMs);
    updateStatus();
    if (restartIfRunning && spaceRunning && spaceEnabled) {
      startSpaceHold();
    }
  };

  spaceIntervalInput.addEventListener('input', () => {
    const raw = Number(spaceIntervalInput.value);
    if (Number.isFinite(raw) && raw >= MIN_SPACE_INTERVAL_MS) {
      spaceIntervalMs = Math.round(raw);
      updateStatus();
    }
  });

  spaceIntervalInput.addEventListener('change', () => {
    applySpaceInterval({ restartIfRunning: true });
  });

  spaceIntervalInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      applySpaceInterval({ restartIfRunning: true });
      spaceIntervalInput.blur();
    }
  });

  const arrowBtn = document.createElement('button');
  arrowBtn.style.cssText = btnStyle;

  const durationRow = document.createElement('div');
  durationRow.style.cssText = settingRowStyle;

  const durationLabel = document.createElement('label');
  durationLabel.textContent = '單鍵持續 (ms)：';
  durationLabel.style.cssText = 'font-size: 12px; color: #e5e7eb; flex-shrink: 0;';

  const durationInput = document.createElement('input');
  durationInput.type = 'number';
  durationInput.min = String(MIN_ARROW_HOLD_MS);
  durationInput.step = '50';
  durationInput.value = String(stepHoldMs);
  durationInput.title = '最低 100 毫秒，預設 500 毫秒';
  durationInput.style.cssText = numberInputStyle;

  durationRow.append(durationLabel, durationInput);

  const applyDuration = ({ restartIfRunning = false } = {}) => {
    const validMs = sanitizeArrowHoldMs(durationInput.value);
    stepHoldMs = validMs;
    durationInput.value = String(validMs);
    updateStatus();
    if (restartIfRunning && arrowRunning && arrowEnabled) {
      startArrowLoop();
    }
  };

  durationInput.addEventListener('input', () => {
    const raw = Number(durationInput.value);
    if (Number.isFinite(raw) && raw >= MIN_ARROW_HOLD_MS) {
      stepHoldMs = Math.round(raw);
      updateStatus();
    }
  });

  durationInput.addEventListener('change', () => {
    applyDuration({ restartIfRunning: true });
  });

  durationInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      applyDuration({ restartIfRunning: true });
      durationInput.blur();
    }
  });

  // --- 結算自動回城、省電黑畫面、Eruda 除錯台與狀態 ---
  const returnTownBtn = document.createElement('button');
  returnTownBtn.style.cssText = btnStyle;

  const blackScreenBtn = document.createElement('button');
  blackScreenBtn.style.cssText = [
    btnStyle,
    'min-height: 52px',
    'padding: 12px 8px',
    'font-size: 13px',
    'display: flex',
    'align-items: center',
    'justify-content: center'
  ].join(';');

  const renderBlackScreenButton = () => {
    if (blackScreenEnabled) {
      blackScreenBtn.textContent = '省電黑畫面：開啟中（點此關閉）';
      blackScreenBtn.style.background = '#10b981';
      blackScreenBtn.style.color = '#052e16';
    } else {
      blackScreenBtn.textContent = '省電黑畫面';
      blackScreenBtn.style.background = '#374151';
      blackScreenBtn.style.color = '#e5e7eb';
    }
  };

  const setBlackScreenMode = (active) => {
    blackScreenEnabled = Boolean(active);
    if (blackOverlay) {
      blackOverlay.style.display = blackScreenEnabled ? 'flex' : 'none';
    }
    if (!blackScreenEnabled && dimWakeLockEnabled) {
      setDimWakeLockEnabled(false);
    }
    syncBlackChatState();
    renderBlackScreenButton();
    if (blackScreenEnabled) {
      parseWalletSilver();
      parseCasinoCoins();
      updateBlackScreenStats(Date.now());
    }
  };

  blackScreenBtn.addEventListener('click', () => {
    setBlackScreenMode(!blackScreenEnabled);
  });

  const erudaBtn = document.createElement('button');
  erudaBtn.style.cssText = btnStyle;

  const renderErudaButton = () => {
    erudaBtn.disabled = erudaLoading;
    if (erudaLoading) {
      erudaBtn.textContent = 'Eruda：載入中...';
      erudaBtn.style.background = '#374151';
      erudaBtn.style.color = '#e5e7eb';
    } else if (erudaVisible) {
      erudaBtn.textContent = 'Eruda：顯示中（再按隱藏）';
      erudaBtn.style.background = '#0d9488';
      erudaBtn.style.color = '#ffffff';
    } else {
      erudaBtn.textContent = 'Eruda：已隱藏（點擊顯示）';
      erudaBtn.style.background = '#4b5563';
      erudaBtn.style.color = '#f9fafb';
    }
  };

  erudaBtn.addEventListener('click', toggleErudaConsole);

  const statusText = document.createElement('div');
  statusText.style.cssText =
    'font-size:11px;color:#d1d5db;line-height:1.45;margin-top:2px;white-space:pre-line;';

  const updateStatus = () => {
    const inTown = isInTown();
    const scanSec = Math.round(getDungeonScanIntervalMs() / 1000);
    const checkSec = Math.round(getResultCheckIntervalMs() / 1000);
    let locText = `副本（${scanSec}s 節能）`;
    if (!inTown && (dungeonKeyStartReadyAt > Date.now() || dungeonKeyStartTimer !== null)) {
      const remainKeySec = Math.max(0.1, (dungeonKeyStartReadyAt - Date.now()) / 1000).toFixed(1);
      locText = `已進副本（${remainKeySec}s 啟動按鍵）`;
    } else if (inTown) {
      if (awaitingDungeonEntry) {
        locText = '主城（等待出擊按鈕消失）';
      } else if (townAutoPref && townReadyAt > Date.now()) {
        const remainTownSec = Math.max(0.1, (townReadyAt - Date.now()) / 1000).toFixed(1);
        locText = `主城（${remainTownSec}s 進塔）`;
      } else {
        locText = '主城（0.25s 掃描）';
      }
    }

    const arrowDisplay =
      arrowRunning && arrowEnabled
        ? activeArrowLabel || '停頓中'
        : arrowEnabled
          ? '已禁用'
          : '已關閉';

    let settlementLine = `結算：${checkSec}s偵測／${RETURN_TOWN_TEXT}`;
    if (autoReturnTownEnabled && pendingResultUntil > 0) {
      const remainSec = Math.max(0.1, (pendingResultUntil - Date.now()) / 1000).toFixed(1);
      settlementLine = `結算緩衝：${remainSec}s → 回城`;
    }

    const retreatLine = isHighestFloorMode()
      ? '撤離：已禁用（最高層模式）'
      : autoRetreatEnabled
        ? retreatInProgress
          ? `撤離：執行中（第 ${retreatTargetFloor} 層後）`
          : `撤離：打完第 ${retreatTargetFloor} 層（進 ${retreatTargetFloor + 1} 層）`
        : '撤離：已關閉';

    const lowHpLine =
      retreatInProgress && retreatReason === 'low_hp'
        ? '低血量撤離：低血量撤離中（<20%）'
        : lowHpRetreatTriggeredForCurrentRun
          ? '低血量撤離：已觸發低血量撤離'
          : `低血量撤離：${lowHpAutoRetreatEnabled ? '開啟（滿3分且<20%）' : '關閉'}`;

    statusText.textContent =
      `位置：${locText}\n` +
      `層數：${getTargetFloorLabel()}\n` +
      `${retreatLine}\n` +
      `${lowHpLine}\n` +
      `空白：${spaceIntervalMs}ms (+0~50%降權)\n` +
      `隨機走：${arrowDisplay} (${stepHoldMs}ms±30%)\n` +
      `${settlementLine}\n` +
      `再戰：${replayCount}次｜死亡：${deathCount}次\n` +
      `超時：${timeoutCount}次｜低血量：${lowHpRetreatCount}次\n` +
      `換幣：${autoExchangeCoinsEnabled ? `開(${formatLargeNumber(triggerExchangeSilverAmount)}換/留${formatLargeNumber(keepSilverAmount)})` : isUnlimitedSilverCap() ? '關(無上限不停塔)' : '關(10億停進塔)'}${townEntryBlockedBySilverCap ? '［已停進塔］' : ''}`;
  };

  const renderButtons = (inTown = isInTown()) => {
    if (autoExchangeCoinsEnabled) {
      autoExchangeBtn.textContent = '自動換娛樂幣：開啟中';
      autoExchangeBtn.style.background = '#ca8a04';
      autoExchangeBtn.style.color = '#ffffff';
    } else {
      autoExchangeBtn.textContent = '自動換娛樂幣：已關閉';
      autoExchangeBtn.style.background = '#374151';
      autoExchangeBtn.style.color = '#e5e7eb';
    }
    if (townAutoPref) {
      townBtn.textContent = '自動進塔：開啟中';
      townBtn.style.background = '#7c3aed';
      townBtn.style.color = '#ffffff';
    } else {
      townBtn.textContent = '自動進塔：已關閉';
      townBtn.style.background = '#374151';
      townBtn.style.color = '#e5e7eb';
    }

    if (isHighestFloorMode()) {
      retreatToggleBtn.textContent = '指定層撤離：已禁用（最高層）';
      retreatToggleBtn.style.background = '#1f2937';
      retreatToggleBtn.style.color = '#6b7280';
      retreatToggleBtn.style.cursor = 'not-allowed';
    } else {
      retreatToggleBtn.style.cursor = 'pointer';
      if (autoRetreatEnabled) {
        retreatToggleBtn.textContent = `指定層撤離：打完第 ${retreatTargetFloor} 層（開啟中）`;
        retreatToggleBtn.style.background = '#db2777';
        retreatToggleBtn.style.color = '#ffffff';
      } else {
        retreatToggleBtn.textContent = `指定層撤離：打完第 ${retreatTargetFloor} 層（已關閉）`;
        retreatToggleBtn.style.background = '#374151';
        retreatToggleBtn.style.color = '#e5e7eb';
      }
    }

    spaceBtn.disabled = inTown;
    arrowBtn.disabled = inTown;

    if (inTown) {
      spaceBtn.textContent = spaceEnabled ? '空白鍵：已禁用（主城）' : '空白鍵：已關閉（主城）';
      spaceBtn.style.background = '#1f2937';
      spaceBtn.style.color = '#6b7280';
      spaceBtn.style.cursor = 'not-allowed';

      arrowBtn.textContent = arrowEnabled ? '方向鍵：已禁用（主城）' : '方向鍵：已關閉（主城）';
      arrowBtn.style.background = '#1f2937';
      arrowBtn.style.color = '#6b7280';
      arrowBtn.style.cursor = 'not-allowed';
    } else {
      spaceBtn.style.cursor = 'pointer';
      if (spaceEnabled) {
        spaceBtn.textContent = '空白鍵點擊：開啟中';
        spaceBtn.style.background = '#16a34a';
        spaceBtn.style.color = '#ffffff';
      } else {
        spaceBtn.textContent = '空白鍵點擊：已關閉';
        spaceBtn.style.background = '#374151';
        spaceBtn.style.color = '#e5e7eb';
      }

      arrowBtn.style.cursor = 'pointer';
      if (arrowEnabled) {
        arrowBtn.textContent = '隨機走路(含斜走)：開啟中';
        arrowBtn.style.background = '#d97706';
        arrowBtn.style.color = '#ffffff';
      } else {
        arrowBtn.textContent = '隨機走路(含斜走)：已關閉';
        arrowBtn.style.background = '#374151';
        arrowBtn.style.color = '#e5e7eb';
      }
    }

    if (autoReturnTownEnabled) {
      returnTownBtn.textContent = '結算自動回城：開啟中';
      returnTownBtn.style.background = '#2563eb';
      returnTownBtn.style.color = '#ffffff';
    } else {
      returnTownBtn.textContent = '結算自動回城：已暫停';
      returnTownBtn.style.background = '#374151';
      returnTownBtn.style.color = '#e5e7eb';
    }

    renderBlackScreenButton();
    renderErudaButton();
  };

  townBtn.addEventListener('click', () => {
    townAutoPref = !townAutoPref;
    if (!townAutoPref) {
      firstEntryAfterAutoOnPending = false;
      awaitingDungeonEntry = false;
      clearTownWaitTimer();
    } else {
      exchangeCheckDoneForCurrentTownVisit = false;
      townEntryBlockedBySilverCap = false;
      lastExchangeCheckAt = 0;
      firstEntryAfterAutoOnPending = true;
      startTotalRunTimerIfNeeded();
      if (isInTown()) {
        wasInTown = true;
        clickedFloorInTown = false;
        clickedTowerInTown = false;
        clearTownWaitTimer();
        scheduleTownEntryDelay();
      } else {
        // 若開啟自動進塔當下已在副本內，立即觸發首次自動開啟
        firstEntryAfterAutoOnPending = false;
        preSettlementKeySnapshot = null;
        spaceEnabled = true;
        arrowEnabled = true;
      }
    }
    stepTownAutomation();
    renderButtons(isInTown());
    updateStatus();
  });

  spaceBtn.addEventListener('click', () => {
    if (spaceBtn.disabled) return;
    spaceEnabled = !spaceEnabled;
    if (spaceEnabled) {
      startSpaceHold();
    } else {
      stopSpaceHold();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  arrowBtn.addEventListener('click', () => {
    if (arrowBtn.disabled) return;
    arrowEnabled = !arrowEnabled;
    if (arrowEnabled) {
      startArrowLoop();
    } else {
      stopArrowLoop();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  returnTownBtn.addEventListener('click', () => {
    autoReturnTownEnabled = !autoReturnTownEnabled;
    if (!autoReturnTownEnabled) {
      clearResultPending();
    }
    renderButtons(isInTown());
    updateStatus();
  });

  let collapsed = false;
  minimizeBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    body.style.display = collapsed ? 'none' : 'flex';
    header.style.marginBottom = collapsed ? '0' : '8px';
    minimizeBtn.textContent = collapsed ? '＋' : '－';
  });

  const cleanup = () => {
    townAutoPref = false;
    spaceEnabled = false;
    arrowEnabled = false;
    autoReturnTownEnabled = false;
    autoRetreatEnabled = false;
    blackScreenEnabled = false;
    safeThrottleEnabled = false;
    restoreChatWidgetToTown();
    document.getElementById(CHAT_EMBED_STYLE_ID)?.remove();
    preSettlementKeySnapshot = null;
    awaitingDungeonEntry = false;
    speedEnabled = false;
    restoreSpeedOriginals();
    clearDungeonKeyStartDelay();
    clearTownWaitTimer();
    clearResultPending();
    clearRetreatSequence();
    stopSpaceHold();
    stopArrowLoop();
    destroyErudaConsole();

    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;

    silverHistory.length = 0;
    totalEarnedSilver = 0;
    currentRunPeakSilver = 0;
    isTrackingSilverRun = false;
    firstEntryAfterAutoOnPending = false;
    totalRunStartAt = null;
    accumulatedRunMs = 0;

    if (periodicCleanupTimer !== null) {
      clearInterval(periodicCleanupTimer);
      periodicCleanupTimer = null;
    }
    if (mainLoopTimer !== null) {
      clearInterval(mainLoopTimer);
      mainLoopTimer = null;
    }
    if (silverRateTimer !== null) {
      clearInterval(silverRateTimer);
      silverRateTimer = null;
    }
    if (window.__silverRateTimer) {
      clearInterval(window.__silverRateTimer);
      window.__silverRateTimer = null;
    }
    const rateEl = document.querySelector('#hud-silver-per-min');
    if (rateEl) {
      rateEl.remove();
    }
    setDimWakeLockEnabled(false);
    document.removeEventListener('visibilitychange', handleWakeVisibilityChange);
    window.removeEventListener('pagehide', handlePageUnloadCleanup);
    window.removeEventListener('beforeunload', handlePageUnloadCleanup);
    if (dimWakeMaskEl) {
      dimWakeMaskEl.remove();
      dimWakeMaskEl = null;
    }
    if (blackOverlay) {
      blackOverlay.remove();
      blackOverlay = null;
    }
    header.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    panel.remove();
    delete window.__survivorAutoBotUI;
    delete window.__survivorSpeedUI;
  };

  const handlePageUnloadCleanup = () => {
    releaseScreenWakeLock();
    clearTownWaitTimer();
    clearResultPending();
    clearRetreatSequence();
    stopSpaceHold();
    stopArrowLoop();
  };
  window.addEventListener('pagehide', handlePageUnloadCleanup);
  window.addEventListener('beforeunload', handlePageUnloadCleanup);

  closeBtn.addEventListener('click', cleanup);

  body.append(
    speedToggleBtn,
    speedRow,
    townBtn,
    floorRow,
    retreatToggleBtn,
    retreatFloorRow,
    autoExchangeBtn,
    silverCapRow,
    keepSilverRow,
    spaceBtn,
    spaceIntervalRow,
    arrowBtn,
    durationRow,
    returnTownBtn,
    erudaBtn,
    blackScreenBtn,
    statusText
  );
  panel.append(header, body);
  document.documentElement.appendChild(panel);

  syncRetreatOptionsWithStartFloor();
  renderSpeedState();
  updateSilverRateHud();
  stepTownAutomation();
  syncKeyOutputs(isInTown());

  const controllerRef = { remove: cleanup };
  window.__survivorAutoBotUI = controllerRef;
  window.__survivorSpeedUI = controllerRef;

  console.log('已載入完整整合版輔助控制台 v37.6（銀兩上限10億/無上限、觸發兌幣與保留銀兩0~100億連動、單次5000枚分批兌換、茶館字級鎖定）');
})();

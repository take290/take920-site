/* ==========================================================================
   独立モジュール：試作 携帯料金クイックシミュレーター（2026年12月公式基準）
   ※操作性評価用の試作モジュールです。不要な場合は index.html から本スクリプトと
     #tab-simulator を削除するだけで他コンテンツへ影響なく撤去できます。
   ※個人情報（氏名・電話・住所等）の入力欄・保存・外部送信は一切行いません。
   ========================================================================== */
(function () {
  "use strict";

  const CHECKED_DATE = "2026-12-13";

  // 2026年12月確認済み公式料金モデル（税込）
  const PLANS = {
    docomo_max: {
      brand: "NTTドコモ",
      name: "ドコモ MAX（段階制・無制限）",
      source: "https://www.docomo.ne.jp/charge/promotion/eraberu/",
      baseByGb: (gb) => (gb <= 1 ? 5698 : gb <= 3 ? 6798 : 8448),
      callCost: (call) => (call === "5min" ? 880 : call === "unlimited" ? 1980 : 0),
      discounts: {
        hikari: 1210,
        family: 1210, // 3回線以上目安
        card: 550 // 上位dカードお支払割目安
      },
      conflictHikariFamily: false,
      note: "家族割は3回線以上（▲1,210円）、dカードは上位カード（▲550円）で試算。2回線・通常カード時は差額に注意。"
    },
    docomo_mini2: {
      brand: "NTTドコモ",
      name: "ドコモ mini2（6GB / 12GB）",
      source: "https://www.docomo.ne.jp/charge/docomo_mini2/",
      baseByGb: (gb) => (gb <= 6 ? 3278 : 4598),
      maxGb: 12,
      callCost: (call) => (call === "5min" ? 880 : call === "unlimited" ? 1980 : 0),
      discounts: {
        hikari: 1210,
        family: 550, // 2回線以上
        card: 550 // 上位カード（通常220円）
      },
      conflictHikariFamily: false,
      note: "2026/12/1開始の新プラン。12GB超の利用には不向き。通常dカード時は▲220円（上位カードは▲550円）。60歳以上かけ放題990円は別途確認。"
    },
    ahamo: {
      brand: "ahamo",
      name: "ahamo（40 / 60 / 120GB 段階制）",
      source: "https://ahamo.com/",
      baseByGb: (gb) => (gb <= 40 ? 3135 : gb <= 60 ? 4125 : 5115),
      callCost: (call) => (call === "unlimited" ? 1100 : 0), // 5分無料込み
      discounts: { hikari: 0, family: 0, card: 0 },
      conflictHikariFamily: false,
      note: "2026/12/1改定の新段階制。5分以内通話無料込み。光セット割・家族割の適用対象外（みんなドコモ割のカウント対象にはなる）。店頭サポート原則不可。"
    },
    docomo_u15: {
      brand: "NTTドコモ",
      name: "スマホデビュープラン U15（5〜15歳・初スマホ）",
      source: "https://www.docomo.ne.jp/info/news_release/2026/08/06_00.html",
      baseByGb: (gb) => (gb <= 5 ? 2508 : 3278),
      maxGb: 20,
      callCost: (call) => (call === "5min" ? 880 : call === "unlimited" ? 1980 : 0),
      discounts: { hikari: 0, family: 0, card: 550 },
      tempDiscount: (gb) => ({
        months: 12,
        amount: gb <= 5 ? 1100 : 1870,
        label: "親子割U15（最大12か月・終了後は定常料金）"
      }),
      conflictHikariFamily: false,
      note: "5〜15歳かつ対象手続き（初スマホ新規等）限定。既存スマホMNPは対象外。通常dカード時は▲220円。さらに同グループの親回線（MAX/ahamo等）に最大12か月▲550円/回線の波及あり。"
    },
    uq_tokutoku2: {
      brand: "UQ mobile",
      name: "トクトクプラン2（〜5GB / 〜30GB）",
      source: "https://shop.uqmobile.jp/shop/lpaff/",
      baseByGb: (gb) => (gb <= 5 ? 2948 : 4048),
      maxGb: 30,
      callCost: (call) => (call === "5min" ? 880 : call === "unlimited" ? 1980 : 0),
      discounts: { hikari: 1100, family: 550, card: 220 },
      conflictHikariFamily: true,
      note: "5GB以下は単独▲1,100円反映済み。自宅セット割（▲1,100円）と家族セット割（▲550円）は併用不可（自宅セット割優先）。"
    },
    uq_komikomi: {
      brand: "UQ mobile",
      name: "コミコミプランバリュー（35GB・10分通話込）",
      source: "https://shop.uqmobile.jp/shop/lpaff/",
      baseByGb: () => 3828,
      maxGb: 35,
      callCost: (call) => (call === "unlimited" ? 1100 : 0),
      discounts: { hikari: 0, family: 0, card: 0 },
      conflictHikariFamily: false,
      note: "10分以内国内通話込み。自宅セット割・家族セット割の対象外だが単体で分かりやすい。"
    },
    ymobile_s3: {
      brand: "Y!mobile",
      name: "シンプル3（S 5GB / M 30GB / L 35GB）",
      source: "https://www.ymobile.jp/sp/price_info_2026/",
      baseByGb: (gb) => (gb <= 5 ? 3278 : gb <= 30 ? 4378 : 5478),
      maxGb: 35,
      callCost: (call, gb) => {
        if (call === "unlimited") return gb > 30 ? 1100 : 1980;
        if (call === "5min") return gb > 30 ? 0 : 880;
        return 0;
      },
      discounts: { hikari: 1650, family: 1100, card: 330 },
      conflictHikariFamily: true,
      note: "重要：おうち割 光セット(A)（▲1,650円）と家族割引（▲1,100円）は併用不可。Lは10分通話込み。PayPayカード通常▲330円（ゴールドは▲770円）。"
    },
    linemo: {
      brand: "LINEMO",
      name: "ベストプラン（3/10GB） / ベストプランV（30GB）",
      source: "https://www.linemo.jp/plan/",
      baseByGb: (gb) => (gb <= 3 ? 990 : gb <= 10 ? 2090 : 2970),
      maxGb: 30,
      callCost: (call, gb) => {
        if (gb > 10) return call === "unlimited" ? 1100 : 0; // Vは5分込
        return call === "5min" ? 550 : call === "unlimited" ? 1650 : 0;
      },
      discounts: { hikari: 0, family: 0, card: 0 },
      conflictHikariFamily: false,
      note: "オンライン専用・店頭サポートなし。セット割不要で単身・小中容量に強い。"
    },
    rakuten: {
      brand: "楽天モバイル",
      name: "Rakuten最強プラン（3 / 20GB / 無制限）",
      source: "https://network.mobile.rakuten.co.jp/fee/saikyo-plan/",
      baseByGb: (gb) => (gb <= 3 ? 1078 : gb <= 20 ? 2178 : 3278),
      callCost: (call) => (call === "unlimited" ? 1100 : 0),
      discounts: { hikari: 0, family: 110, card: 0 },
      conflictHikariFamily: false,
      note: "Rakuten Linkアプリ利用時は国内通話無料（標準電話アプリ発信は別料金・15分かけ放題1,100円）。生活圏のエリア確認が必須。"
    }
  };

  const state = {
    plan: "docomo_mini2",
    gb: 6,
    call: "none",
    hikari: "unknown", // yes | no | unknown
    family: "unknown",
    card: "unknown",
    lines: 1,
    devicePrice: 0,
    deviceDiscount: 0,
    deviceResidual: 0,
    returnDevice: "no",
    initialFee: 4950,
    storeCb: 0
  };

  function yen(n) {
    return Math.round(n).toLocaleString("ja-JP") + "円";
  }

  function render() {
    const out = document.getElementById("simResultBox");
    if (!out) return;
    const p = PLANS[state.plan];
    const base = p.baseByGb(state.gb);
    const callFee = p.callCost(state.call, state.gb);

    const applied = [];
    const unknowns = [];
    let discTotal = 0;

    // 光セット割・家族割の併用可否を厳密に制御
    const hikariAvail = p.discounts.hikari > 0;
    const familyAvail = p.discounts.family > 0;
    const cardAvail = p.discounts.card > 0;

    if (hikariAvail) {
      if (state.hikari === "yes") {
        discTotal += p.discounts.hikari;
        applied.push(`光／ホームルーターセット割：▲${yen(p.discounts.hikari)}`);
      } else if (state.hikari === "unknown") {
        unknowns.push(`光セット割（最大▲${yen(p.discounts.hikari)}）：自宅回線が未確認のため割引に含めていません`);
      }
    }

    if (familyAvail) {
      if (p.conflictHikariFamily && state.hikari === "yes") {
        if (state.family === "yes") {
          applied.push(`家族割（併用不可のため光セット割を優先適用・二重引き防止）`);
        }
      } else if (state.family === "yes") {
        discTotal += p.discounts.family;
        applied.push(`家族割：▲${yen(p.discounts.family)}`);
      } else if (state.family === "unknown") {
        unknowns.push(`家族割（最大▲${yen(p.discounts.family)}）：対象回線数が未確認のため割引に含めていません`);
      }
    }

    if (cardAvail) {
      if (state.card === "yes") {
        discTotal += p.discounts.card;
        applied.push(`指定カードお支払割：▲${yen(p.discounts.card)}`);
      } else if (state.card === "unknown") {
        unknowns.push(`カードお支払割（最大▲${yen(p.discounts.card)}）：カード有無が未確認のため割引に含めていません`);
      }
    }

    const steadyMonthly = Math.max(0, base + callFee - discTotal);
    const temp = p.tempDiscount ? p.tempDiscount(state.gb) : null;
    const duringMonthly = temp ? Math.max(0, steadyMonthly - temp.amount) : steadyMonthly;

    // 端末計算（詳細展開時のみ非ゼロ）
    const afterDiscDevice = Math.max(0, state.devicePrice - state.deviceDiscount);
    const devicePayTotal =
      state.returnDevice === "yes" ? Math.max(0, afterDiscDevice - state.deviceResidual) : afterDiscDevice;
    const deviceMonthly24 = state.returnDevice === "yes" ? Math.round(devicePayTotal / 23) : Math.round(devicePayTotal / 24);

    // 24か月総額（回線数掛け＋初期費用＋端末）
    const comm24PerLine = temp
      ? duringMonthly * temp.months + steadyMonthly * (24 - temp.months)
      : steadyMonthly * 24;
    const total24All = (comm24PerLine + state.initialFee + devicePayTotal) * state.lines;

    const capacityWarning =
      p.maxGb && state.gb > p.maxGb
        ? `<div class="sim-warn">注意：選択ギガ（${state.gb}GB）はこのプランの上限（${p.maxGb}GB）を超えています。大容量プラン（ドコモ MAX / ahamo 等）も比較してください。</div>`
        : "";

    const tempHtml = temp
      ? `<li><strong>期間限定割引：</strong>${temp.label}（▲${yen(temp.amount)}／${temp.months}か月間）→ <strong>終了後は月 ${yen(steadyMonthly)} に戻ります</strong></li>`
      : "";

    const cbNote =
      state.storeCb > 0
        ? `<li><strong>【別枠・現場独自還元（手入力）】：</strong>${yen(state.storeCb)}（毎月の請求値引きとは別計上。適用条件・付与時期は当日資料を確認）</li>`
        : "";

    out.innerHTML = `
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; align-items:baseline;">
        <div style="font-size:0.95rem; font-weight:900;">${p.brand} ／ ${p.name}（${state.lines}回線・${state.gb}GB想定）</div>
        <div style="font-family:var(--font-mono); font-size:0.7rem; color:#A8A29E;">公式確認日: ${CHECKED_DATE}</div>
      </div>

      <div class="sim-out-grid">
        <div class="sim-kpi">
          <small>${temp ? `割引中 月額（1〜${temp.months}か月目・1回線）` : "通信月額目安（1回線）"}</small>
          <strong>${yen(duringMonthly)}</strong>
        </div>
        <div class="sim-kpi">
          <small>割引終了後の定常月額（1回線）</small>
          <strong style="color:#FFFFFF;">${yen(steadyMonthly)}</strong>
        </div>
        <div class="sim-kpi">
          <small>24か月実支払総額（${state.lines}回線・初期費/端末込）</small>
          <strong style="color:#86EFAC;">${yen(total24All)}</strong>
        </div>
      </div>

      ${capacityWarning}

      <div class="sim-breakdown">
        <strong>内訳（すべて税込・未確認の割引は引いていません）</strong>
        <ul>
          <li>基本料金（${state.gb}GB段階）：${yen(base)} ＋ 通話オプション：${yen(callFee)}</li>
          ${applied.length ? `<li>適用した固定割引：${applied.join(" ／ ")}</li>` : "<li>適用した固定割引：なし（0円）</li>"}
          ${tempHtml}
          ${state.devicePrice > 0 ? `<li>端末計算：定価${yen(state.devicePrice)} − 値引${yen(state.deviceDiscount)} ＝ ${yen(afterDiscDevice)}（${state.returnDevice === "yes" ? `残価${yen(state.deviceResidual)}免除想定で端末負担 ${yen(devicePayTotal)}／月約${yen(deviceMonthly24)} ※別途プログラム利用料・故障時費用に注意` : `返却なし完済 ${yen(devicePayTotal)}`}）</li>` : ""}
          <li>初期事務手数料目安：${yen(state.initialFee)} × ${state.lines}回線（別枠計上済み）</li>
          ${cbNote}
        </ul>
      </div>

      ${
        unknowns.length
          ? `<div class="sim-warn"><strong>未確認のため未反映の割引（ヒアリングで要確認）：</strong><br>${unknowns.join("<br>")}</div>`
          : ""
      }

      <div style="margin-top:10px; font-size:0.74rem; color:#A8A29E;">
        ※概算試算です。実契約前に必ず <a href="${p.source}" target="_blank" rel="noopener noreferrer" style="color:#93C5FD;">公式料金ページ</a> と当日価格表を確認してください。${p.note}
      </div>
    `;
  }

  function bindControls() {
    const root = document.getElementById("simulatorRoot");
    if (!root) return;

    root.addEventListener("click", (e) => {
      const btn = e.target.closest(".sim-pill[data-sim-key]");
      if (!btn) return;
      const key = btn.dataset.simKey;
      const val = btn.dataset.simVal;
      state[key] = key === "gb" || key === "lines" ? Number(val) : val;
      root.querySelectorAll(`.sim-pill[data-sim-key="${key}"]`).forEach((b) => {
        b.classList.toggle("selected", b === btn);
      });
      render();
    });

    ["devicePrice", "deviceDiscount", "deviceResidual", "initialFee", "storeCb"].forEach((id) => {
      const el = document.getElementById("sim_" + id);
      if (el) {
        el.addEventListener("input", () => {
          state[id] = Math.max(0, Number(el.value) || 0);
          render();
        });
      }
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", bindControls);
})();

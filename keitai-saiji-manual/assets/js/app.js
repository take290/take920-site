(function () {
  "use strict";

  // 表記揺れ・略称正規化マップ
  const ALIAS_MAP = [
    ["かえどき", "カエドキ"],
    ["かえてき", "カエドキ"],
    ["残債", "残価"],
    ["つきさぽ", "月々サポート"],
    ["月サポ", "月々サポート"],
    ["かみくろ", "紙クロ"],
    ["紙クロージング", "紙クロ"],
    ["じへん", "事業者変更"],
    ["事変", "事業者変更"],
    ["てんよう", "転用"],
    ["dかーど", "dカード"],
    ["dcard", "dカード"],
    ["ごーるどu", "GOLD U"],
    ["あはも", "ahamo"],
    ["ほーむ5g", "home 5G"],
    ["ホーム5g", "home 5G"],
    ["おやこわり", "親子割"],
    ["きへん", "機変"],
    ["ばんぽ", "MNP"],
    ["番ポ", "MNP"],
    ["きゃくしょう", "客照"],
    ["すいんぐ", "スイング"],
    ["がいばん", "外販"],
    ["ぎょうはん", "量販"],
    ["りようしゃ", "利用者"],
    ["けいやくしゃ", "契約者"],
    ["おーるでんか", "オール電化"],
    ["でんき", "ドコモでんき"],
    ["かいやくしんき", "解約新規"],
    ["2年後に返す", "カエドキ"],
    ["みぶんしょう", "本人確認書類"],
    ["身分証", "本人確認書類"],
    ["ほけんしょう", "資格確認書"],
    ["保険証", "資格確認書"],
    ["しかくかくにんしょ", "資格確認書"],
    ["ほじょしょるい", "補助書類"],
    ["ざいりゅう", "在留カード"],
    ["こうざふりかえ", "口座振替"],
    ["しんさ", "審査"],
    ["じゅうまんえん", "10万円"],
    ["みせいねん", "未成年"],
    ["しんけんしゃ", "親権者同意書"],
    ["あんしょうばんごう", "暗証番号"]
  ];

  function normalizeText(str) {
    let s = (str || "").toLowerCase().trim();
    // 全角英数を半角へ
    s = s.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    s = s.replace(/　+/g, " ");
    return s;
  }

  function expandQuery(raw) {
    const base = normalizeText(raw);
    if (!base) return [];
    const tokens = base.split(/\s+/).filter(Boolean);
    const expanded = new Set(tokens);
    tokens.forEach((t) => {
      ALIAS_MAP.forEach(([k, v]) => {
        const nk = normalizeText(k);
        const nv = normalizeText(v);
        if (t.includes(nk) || nk.includes(t)) expanded.add(nv);
        if (t.includes(nv) || nv.includes(t)) expanded.add(nk);
      });
    });
    return Array.from(expanded);
  }

  // ── タブ切替 ──
  const tabBtns = document.querySelectorAll(".tab-btn[data-tab]");
  const tabPanels = document.querySelectorAll(".tab-panel");

  function switchTab(tabId, scrollTargetId) {
    document.body.classList.remove("show-all-mode");
    const allBtn = document.getElementById("toggleAllModeBtn");
    if (allBtn) {
      allBtn.classList.remove("is-active");
      allBtn.textContent = "すべて表示";
    }
    tabBtns.forEach((b) => {
      const isAct = b.dataset.tab === tabId;
      b.classList.toggle("active", isAct);
      if (isAct && typeof b.scrollIntoView === "function") {
        b.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    });
    tabPanels.forEach((p) => p.classList.toggle("active", p.id === tabId));

    if (scrollTargetId) {
      const el = document.getElementById(scrollTargetId);
      if (el) {
        // 重要度フィルタで隠れている場合は自動で「すべて表示」へ戻す
        if (document.body.dataset.prioFilter) {
          const hiddenSelfOrParent = el.closest('[data-prio="2"], [data-prio="3"]');
          if (hiddenSelfOrParent) setPrioFilter("all");
        }
        // 該当要素が折りたたみ(details)内なら自動で開く
        let parent = el.closest("details");
        while (parent) {
          parent.open = true;
          parent = parent.parentElement ? parent.parentElement.closest("details") : null;
        }
        if (el.tagName === "DETAILS") el.open = true;
        setTimeout(() => {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  window.switchManualTab = switchTab;

  // 重要度3段階表示フィルタ（all / core / must）
  function setPrioFilter(mode) {
    if (!mode || mode === "all") {
      delete document.body.dataset.prioFilter;
      mode = "all";
    } else {
      document.body.dataset.prioFilter = mode;
    }
    document.querySelectorAll(".prio-filter-btn[data-prio-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.prioMode === mode);
    });
  }

  document.addEventListener("click", (e) => {
    const pBtn = e.target.closest(".prio-filter-btn[data-prio-mode]");
    if (pBtn) {
      setPrioFilter(pBtn.dataset.prioMode);
    }
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // ポータルカード・ページ内ジャンプボタン
  document.addEventListener("click", (e) => {
    const jump = e.target.closest("[data-jump-tab]");
    if (jump) {
      e.preventDefault();
      switchTab(jump.dataset.jumpTab, jump.dataset.jumpId || null);
    }
  });

  // すべて表示（通読・印刷モード）
  const toggleAllBtn = document.getElementById("toggleAllModeBtn");
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener("click", () => {
      const on = document.body.classList.toggle("show-all-mode");
      toggleAllBtn.classList.toggle("is-active", on);
      toggleAllBtn.textContent = on ? "タブ表示に戻す" : "すべて表示";
      if (on) {
        document.querySelectorAll("details.acc").forEach((d) => (d.open = true));
      }
    });
  }

  // サブタブ切替（紙クロ見本・外販パターン等：デリゲーションで確実に動作）
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".subtab-btn[data-subtarget]");
    if (!btn) return;
    const group = btn.closest("[data-subtabs]");
    if (!group) return;
    const target = btn.dataset.subtarget;
    group.querySelectorAll(".subtab-btn[data-subtarget]").forEach((b) => b.classList.toggle("active", b === btn));
    group.querySelectorAll(".subtab-pane").forEach((p) => p.classList.toggle("active", p.id === target));
  });

  // ── ニュース読み込み & フィルター描画 ──
  let newsData = null;
  let activeBrand = "all";
  let activeStatus = "current"; // current(active+upcoming+ending_soon) | ended | all
  let showAllNews = false;

  function formatJst(iso) {
    if (!iso) return "未確認";
    return iso.replace("T", " ").replace("+09:00", " JST");
  }

  function renderNews() {
    if (!newsData) return;
    const container = document.getElementById("newsListContainer");
    const statusBar = document.getElementById("newsStatusBar");
    const briefList = document.getElementById("morningBriefList");

    if (statusBar) {
      const failedHtml =
        newsData.failed_brands && newsData.failed_brands.length
          ? `<span style="color:#FCA5A5;">取得失敗ブランド: ${newsData.failed_brands.join(", ")}（前回確認データを維持）</span>`
          : `<span>全対象ブランド正常確認済み</span>`;
      statusBar.innerHTML = `
        <div><strong>最終調査日時:</strong> <span class="mono">${formatJst(newsData.last_checked_at)}</span> ／ <strong>確認済み更新:</strong> <span class="mono">${formatJst(newsData.last_verified_update_at)}</span></div>
        <div>${failedHtml}</div>
      `;
    }

    if (briefList && Array.isArray(newsData.morning_brief_60s)) {
      briefList.innerHTML = newsData.morning_brief_60s.map((line) => `<li>${line}</li>`).join("");
    }

    if (!container) return;
    const filtered = (newsData.items || []).filter((item) => {
      const brandOk = activeBrand === "all" || item.brand === activeBrand;
      let statusOk = true;
      if (activeStatus === "current") {
        statusOk = item.status_group !== "ended";
      } else if (activeStatus === "upcoming") {
        statusOk = item.status_group === "upcoming" || item.status_group === "ending_soon";
      } else if (activeStatus === "ended") {
        statusOk = item.status_group === "ended";
      }
      return brandOk && statusOk;
    });

    if (!filtered.length) {
      container.innerHTML = `<div class="panel"><p style="margin:0; font-size:0.86rem; color:var(--ink-sub);">該当する条件のニュースは現在ありません。</p></div>`;
      return;
    }

    const visibleItems = showAllNews || activeBrand !== "all" || activeStatus !== "current" ? filtered : filtered.slice(0, 5);
    const hasMore = visibleItems.length < filtered.length;

    container.innerHTML =
      visibleItems
        .map((item) => {
          let cardCls = "news-card";
          let typeBadgeCls = "n-tag";
          if (item.status_group === "upcoming") {
            cardCls += " st-upcoming";
            typeBadgeCls += " t-up";
          } else if (item.status_group === "ending_soon") {
            cardCls += " st-ending";
            typeBadgeCls += " t-endsoon";
          } else if (item.status_group === "ended") {
            cardCls += " st-ended";
            typeBadgeCls += " t-ended";
          }
          const untilLabel = item.effective_until ? `${item.effective_until}（${item.end_date_status}）` : item.end_date_status || "未定";
          const links = (item.source_urls || [])
            .map((s) => `<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.label}</a>`)
            .join("");
          return `
        <article class="${cardCls}" id="news-${item.id}">
          <div class="news-card-head">
            <span class="n-tag t-brand">${item.brand_label}</span>
            <span class="n-tag">${item.category}</span>
            <span class="${typeBadgeCls}">${item.change_type}</span>
            ${item.channel_badge ? `<span class="n-tag t-ch">${item.channel_badge}</span>` : ""}
          </div>
          <h4 class="news-title">${item.title}</h4>
          <div class="news-dates">
            <span>適用開始: ${item.effective_from || "未確認"}</span>
            <span>終了: ${untilLabel}</span>
            <span>最終確認: ${item.checked_at}</span>
          </div>
          <div class="news-staff-note">
            <strong>スタッフ共有ポイント:</strong> ${item.staff_note}
          </div>
          <details class="news-detail-acc">
            <summary>変更前後の詳細・適用条件・公式出典を開く</summary>
            <div class="news-detail-body">
              <div class="news-diff">
                <div><small>変更前・旧条件</small>${item.before}</div>
                <div><small>変更後・新条件</small><strong>${item.after}</strong></div>
              </div>
              <div style="font-size:0.83rem; color:var(--ink-sub); margin-bottom:10px; line-height:1.75;">
                <strong>対象・条件:</strong> ${item.eligibility}<br>
                <strong>チャネル:</strong> ${item.channel} ／ <strong>発表日:</strong> ${item.announced_at || "未確認"}（${item.verification_status}）
              </div>
              <div class="news-foot">
                <div class="news-sources">公式出典: ${links}</div>
                <span>区分A：キャリア公式確認情報</span>
              </div>
            </div>
          </details>
        </article>
      `;
        })
        .join("") +
      (hasMore
        ? `<button type="button" id="showMoreNewsBtn" class="btn-more-news">他のニュースもすべて表示する（残り ${filtered.length - visibleItems.length} 件 / 全 ${filtered.length} 件）</button>`
        : "");

    const moreBtn = document.getElementById("showMoreNewsBtn");
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        showAllNews = true;
        renderNews();
      });
    }
  }

  document.querySelectorAll("[data-news-brand]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeBrand = btn.dataset.newsBrand;
      document.querySelectorAll("[data-news-brand]").forEach((b) => b.classList.toggle("active", b === btn));
      renderNews();
    });
  });

  document.querySelectorAll("[data-news-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeStatus = btn.dataset.newsStatus;
      document.querySelectorAll("[data-news-status]").forEach((b) => b.classList.toggle("active", b === btn));
      renderNews();
    });
  });

  // ── 用語辞典読み込み ──
  let glossaryData = [];
  let activeGlossaryCat = "all";

  function renderGlossary(filterText) {
    const listEl = document.getElementById("glossaryList");
    if (!listEl) return;
    const qTerms = expandQuery(filterText || "");
    const items = glossaryData.filter((g) => {
      const catOk = activeGlossaryCat === "all" || g.category === activeGlossaryCat;
      if (!catOk) return false;
      if (!qTerms.length) return true;
      const hay = normalizeText([g.term, ...(g.aliases || []), g.short, g.detail, g.category].join(" "));
      return qTerms.some((t) => hay.includes(t));
    });

    if (!items.length) {
      listEl.innerHTML = `<div class="panel"><p style="margin:0; font-size:0.85rem; color:var(--ink-sub);">一致する用語が見つかりませんでした。</p></div>`;
      return;
    }

    listEl.innerHTML = items
      .map(
        (g) => `
      <div class="glossary-card">
        <span class="glossary-cat">${g.category}</span>
        <h4 class="glossary-term">${g.term}</h4>
        <p class="glossary-short">${g.short}</p>
        <p class="glossary-detail">${g.detail}</p>
        <button class="glossary-jump" data-jump-tab="${g.target_tab}" data-jump-id="${g.target_id}">関連する研修章を開く -&gt;</button>
      </div>
    `
      )
      .join("");
  }

  const glossaryFilterInput = document.getElementById("glossaryFilterInput");
  if (glossaryFilterInput) {
    glossaryFilterInput.addEventListener("input", (e) => renderGlossary(e.target.value));
  }
  document.querySelectorAll("[data-glossary-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeGlossaryCat = btn.dataset.glossaryCat;
      document.querySelectorAll("[data-glossary-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      renderGlossary(glossaryFilterInput ? glossaryFilterInput.value : "");
    });
  });

  // ── サイト横断リアルタイム検索（本文セクション＋用語辞典＋最新ニュース） ──
  const searchInput = document.getElementById("globalSearchInput");
  const searchClear = document.getElementById("globalSearchClear");
  const searchPanel = document.getElementById("searchResultsPanel");

  function collectDomIndex() {
    const records = [];
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      const tabId = panel.id;
      const tabLabel = panel.dataset.tabLabel || tabId;
      panel.querySelectorAll("article[id], section[id], details[id]").forEach((node) => {
        const headingEl = node.querySelector("h2, h3, h4, summary");
        const title = headingEl ? headingEl.textContent.trim() : node.id;
        const text = node.textContent.replace(/\s+/g, " ").trim();
        records.push({
          type: "研修本文",
          badgeCls: "",
          tabId,
          tabLabel,
          targetId: node.id,
          title,
          snippet: text.slice(0, 110) + "...",
          haystack: normalizeText(title + " " + text)
        });
      });
    });
    return records;
  }

  let domIndex = [];

  function runGlobalSearch(rawQuery) {
    if (!searchPanel) return;
    const q = (rawQuery || "").trim();
    if (searchClear) searchClear.classList.toggle("visible", q.length > 0);
    if (!q) {
      searchPanel.classList.remove("open");
      return;
    }

    const terms = expandQuery(q);
    const hits = [];

    // 1. 用語辞典
    glossaryData.forEach((g) => {
      const hay = normalizeText([g.term, ...(g.aliases || []), g.short, g.detail].join(" "));
      if (terms.some((t) => hay.includes(t))) {
        hits.push({
          type: "用語辞典",
          badgeCls: "b-term",
          tabId: g.target_tab,
          targetId: g.target_id,
          title: g.term,
          snippet: g.short
        });
      }
    });

    // 2. 最新ニュース
    if (newsData && newsData.items) {
      newsData.items.forEach((n) => {
        const hay = normalizeText([n.brand_label, n.title, n.category, n.before, n.after, n.staff_note].join(" "));
        if (terms.some((t) => hay.includes(t))) {
          hits.push({
            type: "最新ニュース",
            badgeCls: "b-news",
            tabId: "tab-home",
            targetId: "news-" + n.id,
            title: `[${n.brand_label}] ${n.title}`,
            snippet: n.staff_note
          });
        }
      });
    }

    // 3. 本文セクション
    domIndex.forEach((rec) => {
      if (terms.some((t) => rec.haystack.includes(t))) {
        hits.push({
          type: rec.tabLabel,
          badgeCls: "",
          tabId: rec.tabId,
          targetId: rec.targetId,
          title: rec.title,
          snippet: rec.snippet
        });
      }
    });

    const limited = hits.slice(0, 18);
    if (!limited.length) {
      searchPanel.innerHTML = `<div class="sr-header"><span>検索結果: 0件</span><span>別の略称・キーワードでお試しください</span></div>`;
    } else {
      searchPanel.innerHTML =
        `<div class="sr-header"><span>「${q}」の横断検索結果: ${hits.length}件（上位${limited.length}件表示）</span><span>タップで該当箇所へ移動</span></div>` +
        limited
          .map(
            (h) => `
          <button class="sr-item" data-sr-tab="${h.tabId}" data-sr-id="${h.targetId}">
            <div class="sr-item-meta"><span class="sr-badge ${h.badgeCls}">${h.type}</span></div>
            <span class="sr-title">${h.title}</span>
            <span class="sr-snippet">${h.snippet}</span>
          </button>
        `
          )
          .join("");
    }
    searchPanel.classList.add("open");
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => runGlobalSearch(e.target.value));
    searchInput.addEventListener("focus", (e) => {
      if (e.target.value.trim()) runGlobalSearch(e.target.value);
    });
  }
  if (searchClear) {
    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      searchClear.classList.remove("visible");
      searchPanel.classList.remove("open");
      searchInput.focus();
    });
  }
  if (searchPanel) {
    searchPanel.addEventListener("click", (e) => {
      const btn = e.target.closest(".sr-item");
      if (!btn) return;
      searchPanel.classList.remove("open");
      // ニュース終了済みにヒットした場合は全状態を表示へ切替
      if (btn.dataset.srId && btn.dataset.srId.startsWith("news-")) {
        activeBrand = "all";
        activeStatus = "all";
        showAllNews = true;
        renderNews();
      }
      switchTab(btn.dataset.srTab, btn.dataset.srId);
    });
  }
  document.addEventListener("click", (e) => {
    if (searchPanel && !e.target.closest(".global-search")) {
      searchPanel.classList.remove("open");
    }
  });

  // 初期化
  document.addEventListener("DOMContentLoaded", () => {
    domIndex = collectDomIndex();

    // URLクエリ (?tab=tab-outbound&id=sec-outbound-patterns) または #id でのダイレクト遷移対応
    const params = new URLSearchParams(window.location.search);
    const reqTab = params.get("tab");
    const reqId = params.get("id") || (window.location.hash ? window.location.hash.slice(1) : null);
    if (reqTab && document.getElementById(reqTab)) {
      switchTab(reqTab, reqId);
    } else if (reqId && document.getElementById(reqId)) {
      const parentPanel = document.getElementById(reqId).closest(".tab-panel");
      if (parentPanel) switchTab(parentPanel.id, reqId);
    }

    fetch("./data/news.json")
      .then((r) => r.json())
      .then((d) => {
        newsData = d;
        renderNews();
      })
      .catch(() => {
        const c = document.getElementById("newsListContainer");
        if (c) c.innerHTML = `<div class="note-bar is-warn"><span class="note-bar-title">ニュースデータの読み込みエラー</span>ローカル環境または通信状況により data/news.json を取得できませんでした。</div>`;
      });

    fetch("./data/glossary.json")
      .then((r) => r.json())
      .then((d) => {
        glossaryData = d;
        renderGlossary("");
      })
      .catch(() => {});
  });
})();

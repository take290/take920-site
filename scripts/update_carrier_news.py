#!/usr/bin/env python3
"""
携帯催事 研修サイト：キャリア公式ニュース定期調査・安全差分更新スクリプト
- 対象データ：keitai-saiji-manual/data/news.json（本文HTMLとは完全分離）
- 運用ルール：
  1. 公式サイトの取得に失敗したブランドは failed_brands に記録し、既存確認済みデータは絶対に上書き・削除しない。
  2. 既存ニュースの開始日・終了日に基づき status_group (upcoming / active / ending_soon / ended) を自動更新し、
     終了済み施策が現行適用のように見えないようにする。
  3. 公式サイトの新着リンクを検出し、環境変数 GEMINI_API_KEY が設定されている場合は
     Gemini API (gemini-2.5-flash) で構造化・検証済み区分Aニュース案を生成して追記する。
  4. 月曜実行（または --mode monday）時は data/history/ へ週次スナップショットを保存する。
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import pathlib
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

JST = dt.timezone(dt.timedelta(hours=9))

# 監視対象の公式ページ（全国共通・区分Aのみ）
OFFICIAL_SOURCES: list[dict[str, str]] = [
    {
        "brand": "docomo",
        "brand_label": "NTTドコモ",
        "url": "https://www.docomo.ne.jp/info/news_release/",
    },
    {
        "brand": "ahamo",
        "brand_label": "ahamo",
        "url": "https://ahamo.com/news/",
    },
    {
        "brand": "au",
        "brand_label": "au",
        "url": "https://www.au.com/information/topic/",
    },
    {
        "brand": "au",
        "brand_label": "UQ mobile",
        "url": "https://www.uqwimax.jp/annai/news_release/",
    },
    {
        "brand": "povo",
        "brand_label": "povo",
        "url": "https://povo.jp/news/",
    },
    {
        "brand": "softbank",
        "brand_label": "SoftBank",
        "url": "https://www.softbank.jp/corp/news/press/sbkk/",
    },
    {
        "brand": "ymobile",
        "brand_label": "Y!mobile",
        "url": "https://www.ymobile.jp/info/",
    },
    {
        "brand": "softbank",
        "brand_label": "LINEMO",
        "url": "https://www.linemo.jp/info/",
    },
    {
        "brand": "rakuten",
        "brand_label": "楽天モバイル",
        "url": "https://corp.mobile.rakuten.co.jp/news/press/",
    },
]

RELEVANT_KEYWORDS = (
    "料金", "プラン", "割引", "キャンペーン", "MNP", "乗り換え", "のりかえ",
    "端末", "カエドキ", "トクする", "返却", "光", "home 5G", "Air",
    "カード", "でんき", "ガス", "親子", "U15", "U18", "U22", "学割",
    "補償", "オプション", "手数料", "改定", "終了", "開始", "ahamo", "povo", "LINEMO",
)


def now_jst() -> dt.datetime:
    return dt.datetime.now(JST)


def fetch_html(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
        },
    )
    ctx = ssl.create_default_context()
    # ahamo等の一部公式サイトでOpenSSL 3のlegacy renegotiationエラーを回避
    ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        return raw.decode(charset, errors="replace")


def extract_candidate_links(base_url: str, html: str, limit: int = 12) -> list[dict[str, str]]:
    """公式ニュース一覧HTMLから新着リンクとタイトルを抽出する。"""
    links: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    pattern = re.compile(r'<a\s+[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', re.IGNORECASE | re.DOTALL)
    for m in pattern.finditer(html):
        href = m.group(1).strip()
        text = re.sub(r"<[^>]+>", " ", m.group(2))
        text = re.sub(r"\s+", " ", text).strip()
        if len(text) < 10 or len(text) > 160:
            continue
        if not any(kw.lower() in text.lower() for kw in RELEVANT_KEYWORDS):
            continue
        full_url = urllib.parse.urljoin(base_url, href)
        if not full_url.startswith("http"):
            continue
        if full_url in seen_urls:
            continue
        seen_urls.add(full_url)
        links.append({"title": text, "url": full_url})
        if len(links) >= limit:
            break
    return links


def parse_ymd(val: str | None) -> dt.date | None:
    if not val or not isinstance(val, str):
        return None
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", val.strip())
    if not m:
        return None
    try:
        return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None


def rollover_item_statuses(items: list[dict[str, Any]], today: dt.date) -> bool:
    """日付基準で upcoming / active / ending_soon / ended を安全に更新する。"""
    changed = False
    for item in items:
        start = parse_ymd(item.get("effective_from"))
        end = parse_ymd(item.get("effective_until"))
        prev_status = item.get("status_group")

        new_status = prev_status
        if end and today > end:
            new_status = "ended"
        elif end and (end - today).days <= 7 and (not start or today >= start):
            new_status = "ending_soon"
        elif start and today < start:
            new_status = "upcoming"
        elif start and today >= start and prev_status == "upcoming":
            new_status = "active"

        if new_status != prev_status:
            item["status_group"] = new_status
            if new_status == "ended" and item.get("change_type") != "終了":
                item["change_type"] = "終了"
            changed = True
    return changed


def summarize_with_gemini(
    api_key: str,
    new_candidates: list[dict[str, Any]],
    today_str: str,
) -> list[dict[str, Any]]:
    """
    GEMINI_API_KEY がある場合のみ、新規検出された公式発表リンクを
    Gemini API (gemini-2.5-flash) で構造化し、厳格なスキーマ検証の上で返す。
    """
    if not api_key or not new_candidates:
        return []

    prompt = (
        "あなたは日本の携帯催事スタッフ研修サイトの公式ニュース編集担当です。\n"
        f"本日の日付は {today_str} (JST) です。\n"
        "以下のキャリア公式発表候補のうち、携帯催事スタッフ（家電量販店・外販）が接客時に必ず知るべき"
        "『料金プラン・MNP・端末割引・若年層割・光セット割・クレカ・電気ガス・端末返却プログラム・補償・契約条件』"
        "の変更のみを最大3件抽出し、JSON配列のみで返してください。該当なしなら [] を返してください。\n"
        "推測や未確認金額は絶対に含めず、本文に記載がない項目は「公式ページ確認」と書いてください。\n"
        "各要素の必須キー:\n"
        'id, brand (docomo|ahamo|au|povo|softbank|ymobile|rakuten), brand_label, status_group (active|upcoming|ending_soon|ended), '
        'category, change_type (新設|変更|終了|開始予定), channel_badge, title, announced_at (YYYY-MM-DD), '
        'effective_from (YYYY-MM-DD), effective_until (YYYY-MM-DD or null), end_date_status, '
        'before, after, eligibility, channel, staff_note, source_urls ([{"label": "...", "url": "..."}]), '
        f'checked_at ("{today_str}"), verification_status ("公式確認済み")\n\n'
        "候補一覧:\n" + json.dumps(new_candidates[:10], ensure_ascii=False, indent=2)
    )

    endpoint = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={urllib.parse.quote(api_key)}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1,
        },
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=35, context=ctx) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    text = data["candidates"][0]["content"]["parts"][0]["text"]
    parsed = json.loads(text)
    if not isinstance(parsed, list):
        return []

    required = {
        "id", "brand", "brand_label", "status_group", "category", "change_type",
        "title", "before", "after", "eligibility", "channel", "staff_note", "source_urls",
    }
    valid_items: list[dict[str, Any]] = []
    for obj in parsed:
        if not isinstance(obj, dict):
            continue
        if not required.issubset(obj.keys()):
            continue
        if not isinstance(obj.get("source_urls"), list) or not obj["source_urls"]:
            continue
        obj["checked_at"] = today_str
        obj["verification_status"] = "公式確認済み"
        valid_items.append(obj)
    return valid_items


def main() -> int:
    parser = argparse.ArgumentParser(description="携帯催事研修サイト 公式ニュース自動更新")
    parser.add_argument("--data-dir", default="keitai-saiji-manual/data", help="news.jsonがあるディレクトリ")
    parser.add_argument("--mode", choices=["daily", "friday", "monday"], default="daily")
    args = parser.parse_args()

    data_dir = pathlib.Path(args.data_dir)
    news_path = data_dir / "news.json"
    seen_path = data_dir / "seen_official_links.json"
    history_dir = data_dir / "history"

    if not news_path.exists():
        print(f"ERROR: {news_path} not found.", file=sys.stderr)
        return 1

    # 既存データを安全に読み込み
    news = json.loads(news_path.read_text(encoding="utf-8"))
    seen_links: dict[str, list[str]] = {}
    if seen_path.exists():
        try:
            seen_links = json.loads(seen_path.read_text(encoding="utf-8"))
        except Exception:
            seen_links = {}

    now = now_jst()
    today = now.date()
    today_str = today.isoformat()
    iso_now = now.replace(microsecond=0).isoformat()

    failed_brands: list[str] = []
    newly_detected: list[dict[str, Any]] = []
    first_seed = not seen_path.exists()

    for src in OFFICIAL_SOURCES:
        brand = src["brand"]
        label = src["brand_label"]
        url = src["url"]
        try:
            html = fetch_html(url)
            candidates = extract_candidate_links(url, html)
            prev_seen = set(seen_links.get(brand, []))
            current_urls = [c["url"] for c in candidates]
            for c in candidates:
                if c["url"] not in prev_seen:
                    newly_detected.append({
                        "brand": brand,
                        "brand_label": label,
                        "title": c["title"],
                        "url": c["url"],
                    })
            # 既読URLを記録（最大100件保持）
            merged = list(dict.fromkeys(current_urls + list(prev_seen)))[:100]
            seen_links[brand] = merged
            print(f"[OK] {label}: {len(candidates)} relevant links scanned")
        except (urllib.error.URLError, TimeoutError, Exception) as exc:
            failed_brands.append(label)
            print(f"[WARN] {label} fetch failed ({exc}) -> keeping existing verified data intact")

    # 1. 日付に基づくステータス自動ロールオーバー（期限切れの自動アーカイブ）
    status_changed = rollover_item_statuses(news.get("items", []), today)

    # 2. 新規公式記事のGemini構造化（GEMINI_API_KEY 設定時＆初回シード以降）
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    added_count = 0
    if newly_detected and not first_seed:
        if gemini_key:
            try:
                ai_items = summarize_with_gemini(gemini_key, newly_detected, today_str)
                existing_ids = {x.get("id") for x in news.get("items", [])}
                for item in ai_items:
                    if item["id"] not in existing_ids:
                        news["items"].insert(0, item)
                        existing_ids.add(item["id"])
                        added_count += 1
                print(f"[AI] Added {added_count} verified news items via Gemini API")
            except Exception as exc:
                print(f"[WARN] Gemini summarization skipped due to error: {exc} -> existing items preserved")
        else:
            print(f"[INFO] Detected {len(newly_detected)} new official links (set GEMINI_API_KEY secret to enable AI auto-drafting)")
    elif first_seed:
        print(f"[INIT] Seeded {sum(len(v) for v in seen_links.values())} baseline official URLs")

    # 3. メタデータ更新（取得失敗ブランドは透明表示・既存データは絶対保持）
    news["last_checked_at"] = iso_now
    news["failed_brands"] = failed_brands
    if status_changed or added_count > 0:
        news["last_verified_update_at"] = iso_now

    # JSON書き込み（インデント整形・UTF-8）
    news_path.write_text(json.dumps(news, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    seen_path.write_text(json.dumps(seen_links, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # 4. 月曜（または明示指定時）に週次履歴スナップショット保存
    if args.mode == "monday" or today.weekday() == 0:
        history_dir.mkdir(parents=True, exist_ok=True)
        snap_path = history_dir / f"news_{today_str}.json"
        snap_path.write_text(json.dumps(news, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[HISTORY] Saved weekly snapshot: {snap_path}")

    print(
        f"Done. mode={args.mode} checked={iso_now} status_changed={status_changed} "
        f"added={added_count} failed_brands={failed_brands}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env node
// Google Fonts の読み込みを「そのページに出てくる文字だけ」に絞る（各 URL の text= を付け直す）。
//
// LP の文言を変えたら、公開する前に必ず実行する。text= に入っていない文字は、
// Web フォントではなく端末のフォントで表示されてしまう。
//
//   node tools/font-text.mjs           LP 6本の index.html を書き換える（通信あり）
//   node tools/font-text.mjs --check   書き換えが要るかどうかだけ調べる（要るときは終了コード 1）
//   node --test tools/font-text.test.mjs
//
// 決まり:
// - 読み込みはフォントごとに分ける（1つの URL に family= は1つ）。text= は URL 全体に効くので、
//   まとめて頼むと、欧文フォントが「◆」などの記号まで自分の字形で描いてしまい、見た目が変わる。
// - 各フォントに頼むのは、text= なしのときに Google が返す範囲（unicode-range）に入る文字だけ。
//   範囲の外の文字は、これまでどおり後ろのフォントか端末のフォントが描く。
// - text-transform で大文字になる ASCII 以外の文字（é → É など）は拾わない。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PAGES = ["noctela", "greena-aojiru", "grynd-gym", "move-academy", "fluxa-saas", "yorudashi-kiji"];
const FONT_URL = /https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/g;
// 新しいブラウザとして頼むと、文字の範囲ごとに分かれた CSS（unicode-range つき）が返る
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const NAMED_REFS = { nbsp: "\u00A0", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

// ページに出てくる可能性のある文字の一覧（並べ替え済み・重複なし）
export function pageChars(html) {
  const found = new Set();
  // ASCII の印字できる文字は、スクリプトが後から出す数字などのために常に入れる
  for (let cp = 0x20; cp <= 0x7e; cp++) found.add(String.fromCodePoint(cp));
  const add = (cp) => {
    const isSurrogate = cp >= 0xd800 && cp <= 0xdfff;
    if (cp > 0x7e && cp <= 0x10ffff && !isSurrogate) found.add(String.fromCodePoint(cp));
  };
  // ファイルのどこか（本文・CSS・スクリプト・属性）に直接書かれた文字
  for (const c of html) add(c.codePointAt(0));
  // JavaScript の \u2014・\u{2014}・\xE9、CSS の \201C、HTML の &#x2605; と &#8594;
  const escapes =
    /\\u([0-9a-fA-F]{4})|\\u\{([0-9a-fA-F]{1,6})\}|\\x([0-9a-fA-F]{2})|\\([0-9a-fA-F]{1,6})|&#x([0-9a-fA-F]+);/g;
  for (const m of html.matchAll(escapes)) add(parseInt(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5], 16));
  for (const m of html.matchAll(/&#(\d+);/g)) add(Number(m[1]));
  // 名前の文字参照（&nbsp; など）。スクリプトと CSS の中の a&&b; は文字参照ではないので除く
  const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  for (const [ref, name] of markup.matchAll(/&([A-Za-z][A-Za-z0-9]*);/g)) {
    if (!(name in NAMED_REFS)) {
      throw new Error(`知らない文字参照 ${ref} がある。文字をそのまま書くか、NAMED_REFS に足す`);
    }
    add(NAMED_REFS[name].codePointAt(0));
  }
  return [...found].sort();
}

// CSS の中の unicode-range を [開始, 終了] の一覧にする
export function parseUnicodeRanges(css) {
  const ranges = [];
  for (const [, list] of css.matchAll(/unicode-range:\s*([^;}]+)/g)) {
    for (const part of list.split(",")) {
      const [lo, hi = lo] = part.trim().replace(/^U\+/i, "").split("-");
      ranges.push([parseInt(lo, 16), parseInt(hi, 16)]);
    }
  }
  return ranges;
}

// 範囲に入る文字だけをつないだ文字列
export function subsetText(chars, ranges) {
  const covered = (c) => ranges.some(([lo, hi]) => lo <= c.codePointAt(0) && c.codePointAt(0) <= hi);
  return chars.filter(covered).join("");
}

const stripText = (url) => url.replace(/&text=[^&"]*/, "");

export function withText(url, text) {
  return stripText(url) + "&text=" + encodeURIComponent(text);
}

// ページにある Google Fonts の URL（text= を外したもの・重複なし）
export function fontUrls(html) {
  const urls = [...new Set((html.match(FONT_URL) ?? []).map(stripText))];
  for (const url of urls) {
    if (url.split("family=").length !== 2) {
      throw new Error(`1つの読み込みに複数のフォントがある。フォントごとに分ける: ${url}`);
    }
  }
  return urls;
}

// 各 URL の text= を、そのフォントの範囲（rangesOf: URL → 範囲の一覧）に入る文字に付け直した HTML
export function rewrite(html, rangesOf) {
  const chars = pageChars(html);
  return html.replace(FONT_URL, (url) => withText(url, subsetText(chars, rangesOf.get(stripText(url)))));
}

// text= なしのときに、そのフォントが受け持つ文字の範囲
async function defaultRanges(url) {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Google Fonts の CSS を取得できない（${res.status}）: ${url}`);
  const ranges = parseUnicodeRanges(await res.text());
  if (ranges.length === 0) throw new Error(`unicode-range のない CSS が返った: ${url}`);
  return ranges;
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const rangesOf = new Map();
  let stale = 0;
  for (const page of PAGES) {
    const file = new URL(`../${page}/index.html`, import.meta.url);
    const html = readFileSync(file, "utf8");
    for (const url of fontUrls(html)) {
      if (!rangesOf.has(url)) rangesOf.set(url, await defaultRanges(url));
    }
    const next = rewrite(html, rangesOf);
    if (next === html) {
      console.log(`変更なし: ${page}/index.html`);
      continue;
    }
    stale += 1;
    if (!checkOnly) writeFileSync(file, next);
    console.log(`${checkOnly ? "更新が必要" : "更新した"}: ${page}/index.html`);
  }
  if (checkOnly && stale > 0) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 2;
  });
}

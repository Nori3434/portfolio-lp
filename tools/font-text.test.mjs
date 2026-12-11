// node --test tools/
import test from "node:test";
import assert from "node:assert/strict";
import { fontUrls, pageChars, parseUnicodeRanges, rewrite, subsetText, withText } from "./font-text.mjs";

test("pageChars: ASCII の印字できる文字は、ページに無くても常に入る", () => {
  const chars = pageChars("<p>あ</p>");
  assert.ok(chars.includes(" "));
  assert.ok(chars.includes("0"));
  assert.ok(chars.includes("~"));
});

test("pageChars: 本文・CSS・スクリプトに直接書かれた ASCII 以外の文字を拾う（重複なし）", () => {
  const chars = pageChars('<style>.a::before{content:"◆"}</style><p>ああ漢</p><script>x="→"</script>');
  for (const c of ["◆", "あ", "漢", "→"]) assert.equal(chars.filter((x) => x === c).length, 1);
});

test("pageChars: CSS のエスケープ（\\201C）と JavaScript のエスケープ（\\u2014）を文字に直して拾う", () => {
  const chars = pageChars('<style>q::before{content:"\\201C"}</style><script>s="\\u2014"</script>');
  assert.ok(chars.includes("\u201C"));
  assert.ok(chars.includes("\u2014"));
});

test("pageChars: 文字参照（&nbsp; と数値の参照）を文字に直して拾う", () => {
  const chars = pageChars("<p>a&nbsp;b &#8594; &#x2605; &amp;</p>");
  assert.ok(chars.includes("\u00A0"));
  assert.ok(chars.includes("\u2192"));
  assert.ok(chars.includes("\u2605"));
});

test("pageChars: 知らない名前の文字参照は、黙って落とさずにエラーにする", () => {
  assert.throws(() => pageChars("<p>次へ &rarr;</p>"), /&rarr;/);
});

test("pageChars: スクリプトの中の a&&b; は文字参照として扱わない", () => {
  assert.doesNotThrow(() => pageChars("<script>a&&b;</script><style>a{}</style>"));
});

test("parseUnicodeRanges: 複数の @font-face の unicode-range を [開始, 終了] の一覧にする", () => {
  const css = `
    @font-face { font-family: 'X'; unicode-range: U+0000-00FF, U+0131, U+2000-206F; }
    @font-face { font-family: 'X'; unicode-range: U+3042; }`;
  assert.deepEqual(parseUnicodeRanges(css), [[0x0, 0xff], [0x131, 0x131], [0x2000, 0x206f], [0x3042, 0x3042]]);
});

test("subsetText: 範囲に入る文字だけを残す（範囲の外の文字は端末のフォントに任せる）", () => {
  const ranges = [[0x0, 0xff], [0x3042, 0x3042]];
  assert.equal(subsetText(["A", "β", "あ", "◆"], ranges), "Aあ");
});

test("withText: text= を付ける。すでにあれば置き換える。属性を壊す文字は残さない", () => {
  const base = "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700&display=swap";
  const once = withText(base, 'A "あ"&');
  assert.equal(once, base + "&text=A%20%22%E3%81%82%22%26");
  assert.equal(withText(once, "B"), base + "&text=B");
});

test("pageChars: JavaScript の \\xE9 と \\u{2014}、10進の文字参照だけのページでも拾う", () => {
  const chars = pageChars('<script>a="\\xE9";b="\\u{2014}"</script><p>&#9733;</p>');
  assert.ok(chars.includes("\u00E9"));
  assert.ok(chars.includes("\u2014"));
  assert.ok(chars.includes("\u2605"));
});

test("withText: 途中にある text= も外してから付け直す", () => {
  const url = "https://fonts.googleapis.com/css2?family=Anton&text=old&display=swap";
  assert.equal(withText(url, "B"), "https://fonts.googleapis.com/css2?family=Anton&display=swap&text=B");
});

const ANTON = "https://fonts.googleapis.com/css2?family=Anton&display=swap";
const NOTO = "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700&display=swap";

test("fontUrls: text= を外した URL を、重複なしで返す", () => {
  const html = `<link href="${ANTON}&text=A"><link href="${ANTON}&text=A"><link href="${NOTO}">`;
  assert.deepEqual(fontUrls(html), [ANTON, NOTO]);
});

test("fontUrls: 1つの URL に複数のフォントがあればエラーにする", () => {
  const html = '<link href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo&display=swap">';
  assert.throws(() => fontUrls(html), /複数のフォント/);
});

test("rewrite: URL ごとに、そのフォントの範囲に入る文字だけを text= に入れる", () => {
  const html = `<link href="${ANTON}&text=old"><link href="${NOTO}"><p>Aあ◆</p>`;
  const ascii = [0x20, 0x7e];
  const rangesOf = new Map([[ANTON, [ascii]], [NOTO, [ascii, [0x3042, 0x3042]]]]);
  const asciiText = encodeURIComponent(Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i)).join(""));
  const next = rewrite(html, rangesOf);
  assert.ok(next.includes(`"${ANTON}&text=${asciiText}"`));
  assert.ok(next.includes(`"${NOTO}&text=${asciiText}${encodeURIComponent("あ")}"`));
  assert.equal(rewrite(next, rangesOf), next);
});

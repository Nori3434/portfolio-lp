# portfolio-lp

自主制作ポートフォリオ用 LP 集。クライアント案件の無断掲載を避けるため、**架空商品**で制作。

公開ページ: https://nori3434.github.io/portfolio-lp/

## 収録

| フォルダ | 内容（商品・サービスはすべて架空） | 書体（Google Fonts） |
|---|---|---|
| `noctela/` | NOCTÉLA — 夜用のリンクルケア美容液の LP（12セクション） | Cormorant Garamond / Shippori Mincho B1 / Noto Sans JP |
| `greena-aojiru/` | GREENA — 大麦若葉のグリーンスムージーの LP（9セクション） | Zen Maru Gothic / Noto Sans JP |
| `grynd-gym/` | GRYND — 完全個室パーソナルジムの LP（10セクション） | Anton / Archivo / Noto Sans JP |
| `move-academy/` | MOVÉ Academy — 動画編集のオンライン講座の LP（11セクション） | Noto Serif JP / Noto Sans JP |
| `fluxa-saas/` | FLUXA — タスク・プロジェクト管理 SaaS の LP（8セクション） | Manrope / Noto Sans JP |
| `yorudashi-kiji/` | YORUDASHI — 水出しコーヒー定期便の記事 LP（記事風の広告ページ。蛍光マーカー・本文中の CTA・比較表の横スクロール・口コミ・FAQ・追従ボタン） | Zen Kaku Gothic New / Noto Sans JP |
| `index.html` | ポートフォリオのトップ（制作物の一覧） | |
| `works/` | 制作実績の紹介ページ | |

## 実装

LP 6本は同じ方針で書いている。

- 静的 HTML 1ファイル。CSS と JavaScript はインライン。ビルドなし、外部の JavaScript ライブラリなし（外から読み込むのは Google Fonts だけ）
- レイアウトは CSS Grid と Flexbox。カスタムプロパティと `clamp()` を使い、`@media` でスマホ・タブレット・PC に対応
- 図版はインライン SVG（LP 内に画像ファイルなし）
- JavaScript は各 100行ほど: IntersectionObserver でのスクロール表示、FAQ のアコーディオン（`aria-expanded` / `aria-controls`）、スマホ用の固定 CTA
- `prefers-reduced-motion` の指定あり
- `header` / `main` / `footer` のランドマークと `aria-label` を付けている

## 表示

静的 HTML だが scroll-reveal が IntersectionObserver 依存 + Google Fonts 読込のため、
`file://` ではなくローカルサーバ推奨:

```bash
cd noctela && python3 -m http.server 8801   # http://localhost:8801
```

# N-Guard 2X Adaptive v7

[現行の運用ルール](RULES-v7.md)

米国の終値と月末のインフレ判定から目標配分を表示します。インフレ枠は月末の円建て200日線乖離率でSBIパワー・金・円から選択。金を含む残高は端末内にのみ保存。注文は手動です。受渡を確認してから調整済みの目標を記録してください。

Deployment: public GitHub Pages (generic market data and rules only). Personal holdings and contribution CSVs remain in browser-local storage. [Cloudflare setup](PRIVATE-DEPLOY.md) retained as an optional alternative; not active.

## ルール改定時の手順

毎回、現行の判定・画面・テストを同時に更新し、旧ルール専用のワークフロー、テスト、不要なファイルを参照確認後に削除する。旧版はGit履歴で参照する。市場データ更新、全テスト、Pages公開、アプリの基準日まで確認する。

# 非公開配信セットアップ（Cloudflare Workers）
GitHub の rt3-monitor を Private のまま運用。GitHub Pages への公開処理は廃止。個人の資産・積立計画は端末の localStorage のみ。

## 初回のみ（所有者の操作）
1. https://dash.cloudflare.com/ にログイン。Workers & Pages → Create application → Import a repository（GitHub連携）。GitHubでこのリポジトリだけへのアクセスを許可し、rt3-monitor の main を選択。
2. Worker 名 rt3-monitor、ルートディレクトリ /、Build command は空欄、Deploy command は `npx wrangler deploy`。リポジトリの wrangler.json の build.command が配信ファイルを生成する。Preview builds は無効にする。初回デプロイ時は OWNER_EMAIL 未設定なので全員に503、アプリ内容は公開しない。
3. Worker の Access タブ → Protect this Worker behind Access → All traffic → Cloudflare account（本人だけがメンバーの場合）を選択、Apply Access。Zero Trust の Access controls > Applications でこの Worker の Allow ポリシーを本人のメールアドレス（Emails / 完全一致）に限定する。メール認証を使う場合は One-time PIN を有効にし、Bypass や Everyone は使用しない。
4. Worker → Settings → Variables and Secrets → Add → Secret、名前 OWNER_EMAIL、値は本人が認証に使うメールアドレス。保存してデプロイ。実際のメールアドレスはリポジトリ・チャットへ書かない。
5. Worker の workers.dev URL を Safari で開いて認証。未認証、別のメールアドレス、/market.json、/rt3.js が本人以外からアクセス不可であることを確認。URLをホーム画面に追加可能。
6. GitHub Pages の Unpublish 済みを確認。旧 URL の Safari サイトデータは削除しない。新 URL には localStorage が自動移行しないため、初回に残高・積立CSVを再設定する（旧データが取得可能な場合のみ別途移行）。

## 自動更新
GitHub Actions は市場データ更新とテストのみを実行。Cloudflare の Git 連携で main の変更（市場データ更新含む）を再デプロイ。初回接続後に実際の自動デプロイを確認する。ビルド失敗・市場データの鮮度不足時はアプリの売買判断を保留。

## セキュリティ
Static Assets の内部ルーターは使用せず、Worker 内で許可された4ファイルだけを返す。Cloudflare が認証済みの invocation に渡す ctx.access からメールを取得し、OWNER_EMAIL と一致したときだけ配信する。未設定時・認証失敗時は拒否。メールヘッダーだけではアクセス不可。プレビューURL無効、no-store、同一オリジン市場データ取得。Cloudflare上の実際の認証動作は初回設定後の確認が必要。

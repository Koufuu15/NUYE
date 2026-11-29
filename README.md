# NUYE（ニュイェ）

**知識を、伝わるかたちに。** NUYEは、技術を学びたい人と伝えたい人のための記事プラットフォームです。文章だけでなく、図やコード、吹き出しを組み合わせて、自分らしい記事をつくれます。

[English version](./README.en.md)

## NUYEでできること

### 読む・探す

- 公開された記事を一覧から読めます。キーワードやタグで記事を検索できます。
- 記事の冒頭で要約を確認し、本文中のコードや図解、表、クイズを見ながら学べます。
- 読んだ記事は閲覧履歴に表示されるので、あとから読み返せます。
- テンプレートを選べば、「技術解説」「コードチュートリアル」「図解・まとめ」の構成からすぐに書き始められます。

### 書く・伝える

- ボタン操作のエディタで、見出し、本文、引用、リスト、表、コード、画像を組み合わせられます。Markdownを覚えなくても記事を書けます。
- 自由配置キャンバスにテキスト、吹き出し、図形、手書き、画像、コード、クイズを置き、移動やサイズ変更をしてレイアウトできます。キャンバス内のテキストはMarkdownにも対応しています。
- タイトル、概要、カテゴリ、タグ、カバー画像を設定し、プレビューで読者からの見え方を確認してから公開できます。
- 編集内容は自動保存されます。公開すると記事のURLが作成され、共有できます。

### 読んだ記事を活用する

- 記事ページからコメント、いいね、フォロー、保存、共有を試せます。
- 用語辞典の用語をマイページに保存できます。
- 記事のクイズは選択式と短答式に対応しています。

## はじめかた

1. 記事を読む場合は「記事を読む」、書く場合は「記事を書く」を選びます。
2. 新規登録またはログインすると、マイページから自分の記事や閲覧履歴、保存した用語を確認できます。
3. 新しい記事は、テンプレートを選ぶか、エディタで自由に作成します。プレビューを確認してから公開してください。

スマートフォンでは、ブラウザーの共有メニュー（iPhone/iPad）またはブラウザーのメニュー（Android）から「ホーム画面に追加」を選ぶと、NUYEのアイコンをホーム画面に追加できます。

## 保存とデモ機能について

Supabaseが接続されていない環境ではデモモードで動作し、アカウント、記事、閲覧履歴などのデータはそのブラウザー内に保存されます。別の端末やブラウザーとは共有されません。デモモードのデータを残したい場合は、同じブラウザーをお使いください。

Supabase接続時は、メールアドレスとパスワード、Google、GitHub、Discordによる認証を利用できます。コメントはブラウザー内への保存で、いいね・フォロー・記事の保存・クイズの回答は現在デモ用の操作です。これらの操作は他の利用者との共有や、次回アクセス時の復元を保証しません。

## 運営・開発者向け

ローカルで試すにはNode.jsを用意し、次を実行します。

```sh
npm install
npm run dev
```

### Supabaseとソーシャルログイン

1. Supabaseプロジェクトを作成し、Project URLとPublishable/Anon keyをGitHubリポジトリのActions secretsに登録します: `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。
2. SupabaseのAuthentication設定でSite URLを本番ドメインにし、Redirect URLsに`https://YOUR_DOMAIN/auth`と`http://localhost:5173/auth`を登録します。
3. Authentication > Sign In / ProvidersでGoogle、GitHub、Discordを有効にし、各サービスの開発者コンソールでOAuthアプリを作成します。OAuthのCallback URLにはSupabaseが表示するURLを設定します。
4. ローカル開発では`supabase start`後、`.env.example`を`.env.local`に、`.dev.vars.example`を`.dev.vars`にコピーします。`.env.local`にはローカルSupabaseのURLとAnon key、`.dev.vars`には同じローカルSupabaseのURL・Anon key・Service Role Keyを設定します。本番・検証用Supabaseの値はローカルファイルへ設定しないでください。

Cloudflare Pagesにはローカルとは別のSupabase projectの`VITE_SUPABASE_URL`と`VITE_SUPABASE_ANON_KEY`をGitHub Actions secretsへ設定し、Functions variablesにもそのprojectの`SUPABASE_URL`と`SUPABASE_ANON_KEY`を登録してください。`SUPABASE_SERVICE_ROLE_KEY`はFunctions secretとして登録します。Service Role Keyをフロントエンドや`.env.local`へ設定しないでください。

### DB migrationと検証／本番環境

DBスキーマとStorage bucket・RLS policyは[`supabase/migrations/`](./supabase/migrations/)で管理します。SQL Editorで手作業の変更を加えず、変更ごとにmigrationを追加してください。

1. Supabaseで検証用と本番用のプロジェクトを別々に作成します。プロジェクトrefとDB passwordを混ぜないでください。
2. ローカル検証にはSupabase CLIとDocker Desktopを用意して、`supabase start`、`supabase db reset`を実行します。`supabase status`に表示されるAPI URLとAnon keyを`.env.local`に設定します。OAuthをローカルでも試す場合は、[`supabase/.env.example`](./supabase/.env.example)を`supabase/.env.local`へコピーし、必要なProviderの設定で`enabled = true`にしてClient ID／Secretを入力します。
3. GitHubに`staging`と`production`のEnvironmentsを作成します。それぞれにVariable `SUPABASE_PROJECT_REF`と、Secrets `SUPABASE_ACCESS_TOKEN`・`SUPABASE_DB_PASSWORD`を設定してください。参照先はEnvironmentsごとに別のSupabase projectにします。
4. `develop`ブランチへのmigration変更は検証DBに、`main`への変更は本番DBに自動適用されます。本番Environmentには必要に応じて承認者を設定してください。検証後に同じmigrationを`main`へマージします。
5. 新しい変更は`supabase migration new <説明>`でファイルを作成し、SQLと一緒にGitへコミットします。migrationは適用済み環境で編集せず、後続migrationで変更してください。

本番のメール確認・SMTPとGoogle／GitHub／Discord Provider設定は、検証・本番それぞれのSupabase Dashboardで設定します。OAuth ProviderのClient SecretはGitへ登録せず、Supabase側で管理してください。

### AIプロバイダー

AI概要生成はVercel AI SDKで統一しています。ローカルではOllamaの`qwen3.5:4b`、Cloudflare PagesではVercel AI Gatewayの`openai/gpt-5-nano`を使います。ローカルで試す場合はOllamaを起動して`ollama pull qwen3.5:4b`を実行し、`.dev.vars.example`を`.dev.vars`へコピーします。`.dev.vars`の`AI_PROVIDER=ollama`、`OLLAMA_BASE_URL`、`OLLAMA_MODEL`を使います。

Cloudflare PagesのFunctions variablesには`AI_PROVIDER=gateway`を、Functions secretには`VERCEL_AI_GATEWAY_API_KEY`を登録してください。Gateway keyはブラウザーへ公開されません。AI機能にはSupabaseへのログインも必要です。

Cloudflare Functionsをローカルで確認する場合は`npm run build`の後に`npx wrangler pages dev dist`を実行します。`.dev.vars`はローカルFunctions用で、Cloudflare Pagesの設定には使われません。

### Cloudflare Pagesと独自ドメイン

1. Cloudflare DashboardのDomain Registrationで希望のドメインを購入します。ドメインの購入・更新にはCloudflareアカウントと支払い設定が必要です。
2. Cloudflare PagesにDirect Upload project `nuye`を作成します。
3. GitHubリポジトリのActions secretsに`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`を登録します。API TokenにはCloudflare Pagesの編集権限を付与してください。
4. Cloudflare PagesのFunctions variablesに`SUPABASE_URL`、`SUPABASE_ANON_KEY`を、Functions secretsに`SUPABASE_SERVICE_ROLE_KEY`、`VERCEL_AI_GATEWAY_API_KEY`を設定します。
5. `main`へpushするとGitHub ActionsからCloudflare Pagesへデプロイされます。Cloudflare PagesのCustom domainsで購入したドメインをprojectに追加し、画面の案内に従って関連付けます。

キーやトークンはサンプルファイルでは空欄です。`.env.local`と`.dev.vars`はGitへコミットしないでください。

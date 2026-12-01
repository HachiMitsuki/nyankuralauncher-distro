# NyankuraLauncher Distribution（にゃんクラの配布一覧）

## ① これは何か

にゃんクラ専用ランチャー **NyankuraLauncher** が起動のたびに読む「配布一覧」（`distribution.json`。どのサーバーに、どの版の Minecraft・NeoForge・MOD を入れるかを書いた表）と、ランチャーが取りに来る「配る物」の置き場です。

- ランチャーは GitHub Pages（GitHub が無料でファイルを公開してくれる仕組み）の https://hachimitsuki.github.io/nyankuralauncher-distro/distribution.json を読みます。
- HachiCrauncher（Create鯖などのランチャー）の配布一覧リポジトリ `hachicrauncher-distro` とは**別のリポジトリ**です。MOD も配る物も共有しません。片方を変えても、もう片方には何も起きません。
- いまはサーバーの住所・Minecraft の版・NeoForge の版・MOD が**まだ決まっていない**ので、`distribution.json` には「準備中」の仮の鯖が 1 つだけ入っています。

## ② 中のファイルの地図

| ファイル | 何をする物か | 誰が触るか |
|---|---|---|
| `distribution.json` | 配布一覧そのもの。ランチャーが読む。今は仮の鯖が 1 つ（住所は `nyankura.invalid:25565`） | `gen_server.js` が書き換える。手では基本触らない |
| `server.config.js` | にゃんクラ側で決める値を**ここ 1 か所に集めた**設定。サーバーの住所・版・MOD の一覧など | はちみつきが埋める |
| `gen_server.js` | `server.config.js` を読んで、NeoForge と MOD を取り、中身を確かめ、`distribution.json` と `repo/` を作る道具 | `node gen_server.js` で実行 |
| `sync_mods.js` | CurseForge アプリのインスタンス（MOD を入れたフォルダ）の MOD を、配布一覧にそろえて push する道具（別のやり方） | 使うときだけ `node sync_mods.js` |
| `gh_assets.js` | 大きな jar（MOD のファイル）を GitHub の Releases（リリースに付ける添付ファイル）に置く部品。`sync_mods.js` が使う | 直接は触らない |
| `build_config_bundle.py` | MOD の設定フォルダ（config/）を、毎回同じ中身になる zip にまとめる部品。`sync_mods.js` が使う | 直接は触らない |
| `normalize_jar.py` | 壊れた形の jar を、Java が読める形に作り直す部品。`sync_mods.js` が使う | 直接は触らない |
| `repo/` | **まだ無い**。`gen_server.js` を回すと作られる。NeoForge の部品（`lib/`・`versions/`）と、この鯖の配る物（`server/` の下に影パック・MOD・`servers.dat`〈マルチプレイの一覧に最初から鯖を入れるファイル〉）が入る | `gen_server.js` が書く |
| `.gitignore` | git に入れない物（NeoForge の作業用フォルダ `neoforge_work_*/` など） | 基本触らない |

ランチャーが読む決まった名前（`hachiUserMods`・`hachiWhitelist`・`hachiApi`、共有ファイル名 `hachicrauncher-shared-options.txt`・`hachicrauncher-shared-config.zip`）は、名前に「hachi」が入っていても**変えません**。変えるとランチャーが見つけられなくなります。

## ③ にゃんクラ側で決めて書く所（`server.config.js`）

いまは空か仮の値です。`gen_server.js` は **SERVER_ADDR・MC_VER・NEO_VER のどれかが空だと、何を書けばよいかを表示して止まります**（何も書かず、何も取りに行きません）。

| 項目 | 意味 | いまの値 | 例 |
|---|---|---|---|
| `PAGES` | 配る物を公開するアドレス | `https://hachimitsuki.github.io/nyankuralauncher-distro/repo` | — |
| `UA` | Modrinth などに名乗る名前（User-Agent） | `NyankuraLauncher/1.0.0 (github.com/HachiMitsuki/NyankuraLauncher)` | — |
| `SERVER_ID` | 配布一覧の中の鯖の ID（仮の鯖と同じにしてあり、本物に置き換わる） | `nyankura-main` | — |
| `SERVER_NAME` | ランチャーに出る鯖の名前 | `にゃんクラ鯖` | — |
| `SERVER_LIST_NAME` | マルチプレイの一覧に出る名前 | `にゃんクラ` | — |
| `SERVER_ADDR` | サーバーの住所（ホスト名:ポート） | 空（未定） | `play.example.com:25565` |
| `SERVER_VERSION` | 配布の版（配り直すたびに上げる） | `1.0.0` | `1.0.1` |
| `MC_VER` | Minecraft の版 | 空（未定） | `1.21.1` |
| `NEO_VER` | NeoForge の版 | 空（未定） | `21.1.265` |
| `DESCRIPTION` | 鯖の説明（空なら「NeoForge 版 / MC 版」） | 空 | — |
| `MOD_VERSIONS` | Modrinth の MOD の version id（版ごとの 8 文字の番号）の一覧 | 空 | `'UjX6dr61'` |
| `SHADER_VERSIONS` | Modrinth の影パックの version id の一覧 | 空 | `'Bqen1mJX'` |
| `HOSTED_SHADER_PACKS` | Modrinth に無い影パック（`repo/server/shaderpacks/` から配る） | 空 | ファイル名・名前・sha256・元の URL |
| `HOSTED_CLIENT_MODS` | Modrinth に無い、遊ぶ人の PC だけで動く MOD（`repo/server/mods/` から配る） | 空 | ファイル名・名前・sha256 |
| `CURSE_MODS` | CurseForge にだけある MOD（CurseForge 公式の URL をそのまま使う） | 空 | ファイル名・名前・sha1・URL |
| `CHECKED_USER_MODS` | 遊ぶ人が自分で足してよい、確かめ済みの MOD | 空 | Mouse Tweaks |
| `SUSPICIOUS_USER_MODS` | 怪しい MOD（ずる対策）の一覧。HachiCrauncher で調べた 9 件をそのまま使う | 9 件 | — |
| `REPORT_SUSPICIOUS_MODS` | 怪しい MOD を見つけたら受付口に知らせるか | `false`（受付口が無いため） | `true` |
| `WHITELIST` | PLAY の前に名簿（参加してよい人の一覧）を確かめるか | `false` | `true` |
| `API_BASE` | にゃんクラ用の受付口のアドレス。HachiCrauncher の受付口は使わない | 空（未作成） | `https://nyankura-api.example.com` |
| `CURSEFORGE_INSTANCE` | `sync_mods.js` 用。CurseForge のインスタンスのフォルダ | 空 | `C:/Users/（自分の名前）/curseforge/minecraft/Instances/にゃんクラ` |

書き方の細かい例は `server.config.js` の中のコメントにあります。

## ④ 公開までの手順（はちみつきが行う）

1. `server.config.js` を埋める（少なくとも `SERVER_ADDR`・`MC_VER`・`NEO_VER`。配る MOD があれば `MOD_VERSIONS` など）。
2. このフォルダで `node gen_server.js` を実行する。NeoForge の installer を動かすので Java が要ります（`JAVA_HOME` → NyankuraLauncher が入れた Java → PATH の `java` の順に探します）。zip を読む部品は、隣のフォルダ `NyankuraLauncher` の `node_modules` から借ります。
3. 変わった物（`distribution.json` と `repo/`）を確かめて、`main` に取り込む。
4. GitHub のこのリポジトリの **Settings → Pages** で、`main` ブランチのいちばん上のフォルダ（`/ (root)`）から公開する。
5. https://hachimitsuki.github.io/nyankuralauncher-distro/distribution.json がブラウザで開けるか確かめる。
6. 受付口（名簿の確かめ・怪しい MOD の知らせを受ける Cloudflare Worker〈Cloudflare の上で動く小さなプログラム〉）を使うなら、HachiCrauncher の受付口を写して、**にゃんクラ用の Worker 名・データベース・アドレスで別に作り**、`server.config.js` の `API_BASE`・`WHITELIST`・`REPORT_SUSPICIOUS_MODS` を入れて、もう一度 `node gen_server.js` を回す。

## ⑤ 50 人で回るか

### 無料の枠（公式の文書より）

| 使う物 | 無料の枠 | 出典 |
|---|---|---|
| GitHub Pages | サイトは 1GB まで／帯域（月に配れる量）は月 100GB が目安（ゆるい上限）／ビルド（公開の作り直し）は 1 時間 10 回が目安／無料プランでは公開リポジトリが必要 | https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits |
| GitHub Releases | 1 ファイル 2GiB 未満／合計の大きさと帯域の上限なし | https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases |
| GitHub のリポジトリ | 100MiB を超えるファイルは受け付けない／全体は 1GB 未満を推奨 → 大きい jar は `gh_assets.js` で Releases に置く | https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github |
| Cloudflare Workers（受付口） | 無料は 1 日 10 万リクエスト | https://developers.cloudflare.com/workers/platform/limits/ |
| Cloudflare D1（受付口のデータベース） | 無料は 1 日 読み 500 万行・書き 10 万行 | https://developers.cloudflare.com/d1/platform/pricing/ |
| Modrinth API | 1 分 300 回・IP（ネット上の住所）ごと。遊ぶ人は各自の回線から Modrinth の CDN（配り口）を直接取るので、こちらの枠は使わない | https://docs.modrinth.com/api/ |
| ランチャーの自動更新 | GitHub の回数制限のある API を使わない（electron-updater の GitHubProvider.js に「do not use API for GitHub to avoid limit」とある） | electron-updater の GitHubProvider.js |

### 見積もり（2026-12-01・HachiCrauncher の Create鯖 1.4.9 の実数で計算。にゃんクラの MOD が決まったら変わる）

| 何を | どこから | 量（見積もり） |
|---|---|---|
| 初めて入れる人 1 人あたり | 配布ページ（GitHub Pages） | 約 51MB |
| 〃 | Modrinth の CDN | 約 190MB |
| 〃 | NeoForge と Minecraft の公式 | 約 17MB |
| 50 人が初めて入れる | 配布ページ | 約 2.6GB（月 100GB の 3% ほど） |
| 配布一覧（約 170KB）を 50 人が 1 日 10 回取り直す | 配布ページ | 月 約 2.5GB |
| ランチャー本体のインストーラ 約 107MB × 50 人 | GitHub Releases | 約 5.4GB（Releases なので帯域の上限にかからない） |

**結論（見積もり）**: 約 50 人なら無料の範囲で回る見込みです。

### 気をつける点

- 配布ページ（`repo/`）に大きなファイルを足しすぎない（サイト 1GB の上限）。大きい jar は Releases に置く。
- 配布一覧の push（GitHub に送ること）を 1 時間に 10 回より多くしない（ビルドの目安）。
- 無料の GitHub Pages は「商売のための無料ホスティング」には使えない決まりがある。身内向けの無料配布は通常あたらないと読めるが、規約の読み方ははちみつきが確かめる。

## ⑥ 元の `hachicrauncher-distro` から写した物と変えた物

| ファイル | 写した物（そのまま） | 変えた物 |
|---|---|---|
| `gen_server.js`（元は `gen_create.js`） | NeoForge の installer を動かす流れ、MOD を取る・sha1／sha256 で確かめる・MD5 を測る処理、jar の中の MOD の ID の読み方、`servers.dat` の作り方、`hachiUserMods` の書き方 | 設定をすべて `server.config.js` から読む／値が空なら止まる／Create鯖専用の部分（古い鯖を「停止中」にする処理、版と説明の決め打ち、配っていた MOD・影パックの一覧と個別の説明）を外した／`repo/` の中の置き場を `create/` から `server/` に／`servers.dat` の ID を `〈SERVER_ID〉:servers.dat` に／受付口のアドレス（`hachiApi`）は `API_BASE` が空でないときだけ書き、名簿の確かめ（`hachiWhitelist`）はそれに加えて `WHITELIST` が true のときだけ書く／Java と zip の部品の探し場所を、このリポジトリと NyankuraLauncher の基準に／作業用フォルダをこのリポジトリの中に／MOD も影パックも無いときは Modrinth に問い合わせない／版ごとの長い履歴のコメントを消した |
| `sync_mods.js` | 差分の見つけ方、Releases への置き方、共有ファイル名、最後の git commit／push | 名乗り・配る場所・Minecraft の版・鯖の ID・インスタンスのフォルダを `server.config.js` から読む／インスタンスのフォルダか Minecraft の版が空なら止まる／表示とコメントの名前を NyankuraLauncher に |
| `gh_assets.js` | すべて | リポジトリ名を `nyankuralauncher-distro`、名乗りを `NyankuraLauncher` に |
| `build_config_bundle.py`・`normalize_jar.py` | すべて | 変えていない |
| `server.config.js`・`distribution.json`・`.gitignore`・`README.md` | — | 新しく作った（README は書き直し） |

怪しい MOD の一覧（9 件）は、ずる対策としてにゃんクラでも使えるので、元の `gen_create.js` から `server.config.js` にそのまま移しました。

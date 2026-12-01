// server.config.js — にゃんクラ側で決める値を、ここ 1 か所に集めたもの
//
// gen_server.js（配布一覧 distribution.json を作る道具）と sync_mods.js（CurseForge のインスタンスの
// MOD を配布一覧にそろえる道具）は、どちらもこのファイルだけを読む。サーバーや MOD が決まったら、
// ここを埋めてから `node gen_server.js` を実行する。
//
// まだ決まっていない値は空（'' や []）にしてある。gen_server.js は SERVER_ADDR・MC_VER・NEO_VER の
// どれかが空なら、何を書けばよいかを表示して止まる（何も書かない・何も取りに行かない）。

module.exports = {
    // ---- 配る場所と名乗り ----

    // 配る物（repo/ フォルダ）を GitHub Pages で公開したときのアドレス。最後に / を付けない
    PAGES: 'https://hachimitsuki.github.io/nyankuralauncher-distro/repo',

    // Modrinth などにアクセスするときに名乗る名前（User-Agent）。Modrinth は連絡先の分かる名前を求めている
    UA: 'NyankuraLauncher/1.0.0 (github.com/HachiMitsuki/NyankuraLauncher)',

    // ---- サーバーの項目 ----

    // 配布一覧の中のサーバーの ID。distribution.json に今ある仮の項目と同じ ID にしてあるので、
    // gen_server.js を回すとその仮の項目が本物に置き換わる（変えると仮の項目が残るので、そのときは手で消す）
    SERVER_ID: 'nyankura-main',

    // ランチャーの画面に出るサーバーの名前
    SERVER_NAME: 'にゃんクラ鯖',

    // Minecraft の「マルチプレイ」の一覧に最初から入れておく名前（servers.dat に書く）
    SERVER_LIST_NAME: 'にゃんクラ',

    // サーバーの住所（ホスト名:ポート）。未定。例 'play.example.com:25565'
    SERVER_ADDR: '',

    // 配布の版。MOD を足したり外したりして配り直すたびに上げる（ランチャーが更新に気づく目印）
    SERVER_VERSION: '1.0.0',

    // Minecraft の版。未定。例 '1.21.1'
    MC_VER: '',

    // NeoForge（MOD を動かす土台）の版。MC_VER に合う物。未定。例 '21.1.265'
    NEO_VER: '',

    // ランチャーに出るサーバーの説明。空なら gen_server.js が「NeoForge 版 / MC 版」を入れる
    // 例 'にゃんクラの身内鯖 / NeoForge 21.1.265 / MC 1.21.1'
    DESCRIPTION: '',

    // ---- 配る MOD・影パック ----

    // Modrinth の MOD の「version id」（MOD の各版のページの URL の最後にある 8 文字）の一覧。
    // MOD 本体はこちらで預からず、Modrinth の公式の配り口（CDN）の URL をそのまま配布一覧に書く。
    // 例 'UjX6dr61',   // MOD の名前と版（何のために入れるかを一言）
    MOD_VERSIONS: [],

    // Modrinth の影パック（shaderpacks/ に置く物）の version id の一覧。書き方は MOD_VERSIONS と同じ。
    // 例 'Bqen1mJX',   // Complementary Shaders - Reimagined r5.9.3
    SHADER_VERSIONS: [],

    // Modrinth に無い影パック。repo/server/shaderpacks/ に置いて GitHub Pages から配る。
    // その場所にまだ無ければ、source の URL から一度だけ取ってきて置く。sha256 で中身を確かめる。
    // 例 { filename: 'Example-1.0.zip', name: 'Example', sha256: '（64 文字の sha256）', source: 'https://github.com/…/Example-1.0.zip' }
    HOSTED_SHADER_PACKS: [],

    // Modrinth に無いクライアント専用の MOD。先に repo/server/mods/ に jar を置いておき、GitHub Pages から配る。
    // sha256 で中身を確かめる。
    // 例 { filename: 'example-mod-1.0.0.jar', name: 'Example Mod', sha256: '（64 文字の sha256）' }
    HOSTED_CLIENT_MODS: [],

    // Modrinth に無く CurseForge にある MOD。CurseForge 公式の CurseMaven の URL をそのまま書く（本体は預からない）。
    // sha1 で中身を確かめる。
    // 例 { filename: 'catalogue-neoforge-1.21.1-1.11.2.jar', name: 'Catalogue', sha1: '（40 文字の sha1）',
    //      url: 'https://www.cursemaven.com/curse/maven/catalogue-459701/6926815/catalogue-459701-6926815.jar' }
    CURSE_MODS: [],

    // ---- 遊ぶ人が自分で足した MOD の扱い（ランチャーが配布一覧の hachiUserMods を読む） ----

    // 確かめ済みの MOD（はちみつきが自分で入れて、サーバーに入れることを確かめた物）。
    // 足すときは ① jar の中を見て、ブロック・アイテム・効果などを登録していないか確かめる
    // ② 自分のアカウントで入れてサーバーに入れるか試す ③ 配っている MOD と同じ ID は入れられない（gen_server.js が止まる）
    // 例 { modId: 'mousetweaks', name: 'Mouse Tweaks', note: 'マウスでアイテムをまとめて動かす', url: 'https://modrinth.com/mod/mouse-tweaks' }
    CHECKED_USER_MODS: [],

    // 怪しい MOD（ずる対策の一覧。見つけたら知らせる・消さない）。HachiCrauncher で 2026-11-04 に調べた 9 件をそのまま使う。
    // modIds は jar の中の MOD の ID、keywords は ID の名前の一部でも引っかける語、except は引っかけない ID。
    // level: 「ずる」＝多くの鯖で禁止／「グレー」＝鯖によって許される
    SUSPICIOUS_USER_MODS: [
        { label: '透視（地面や壁の向こうの鉱石・チェストが見える）', level: 'ずる', modIds: ['rexray'], keywords: ['xray', 'orefinder', 'oreesp', 'caveesp'], except: ['antixray'] },
        { label: '自動操作（自動で歩く・掘る bot）', level: 'ずる', modIds: ['baritone'], keywords: ['baritone'] },
        { label: 'ハッククライアント・シード解析', level: 'ずる', modIds: [], keywords: ['meteorclient', 'wurst', 'aristois', 'liquidbounce', 'killaura', 'seedcracker', 'rusherhack', 'futureclient', 'bleachhack'] },
        { label: '自動クリック', level: 'ずる', modIds: ['autoclicker', 'enthusia_autoclicker', 'clickmate'], keywords: ['autoclick'] },
        { label: '自動トーテム（死にそうなとき自動で持ち替える）', level: 'ずる', modIds: ['autototem', 'instantautototem'], keywords: ['autototem'] },
        { label: 'フリーカメラ（体を置いたまま視点だけ動かしてのぞける）', level: 'グレー', modIds: ['freecam', 'legacyfreecam', 'freecam_by_jasonzli', 'zergatulfreecam', 'smooth_freecam'], keywords: ['freecam'] },
        { label: '明るさ最大（暗い洞窟や夜でも昼のように見える）', level: 'グレー', modIds: ['fullbright', 'neofullbright', 'resource_gamma_util', 'gjeb', 'optimized_fullbright', 'fullbright_neoforged', 'gama', 'simple_gamma_1_21_1_neoforge', 'fullbrightnesstoggle'], keywords: ['fullbright', 'gamma'] },
        { label: '自動釣り', level: 'グレー', modIds: ['autofish', 'tideautofish'], keywords: ['autofish'] },
        { label: '自動建築（設計図どおりに自動でブロックを置く）', level: 'グレー', modIds: ['buildprint'], keywords: ['litematicaprinter', 'schematicprinter'] }
    ],

    // ---- 受付口（名簿の確かめ・怪しい MOD の知らせを受ける Cloudflare Worker） ----

    // 怪しい MOD を見つけたとき、受付口に知らせるか（配布一覧の hachiUserMods.report）。
    // にゃんクラ用の受付口がまだ無いので false。受付口を作って API_BASE を入れたら true にできる
    REPORT_SUSPICIOUS_MODS: false,

    // PLAY の前にサーバーの名簿（ホワイトリスト）を確かめるか（配布一覧の hachiWhitelist）。
    // true でも API_BASE が空なら、gen_server.js は名簿の確かめを書かない
    WHITELIST: false,

    // にゃんクラ用の受付口のアドレス（配布一覧の hachiApi）。まだ作っていないので空。
    // HachiCrauncher の受付口（hachicrauncher.hachimitsuki.com）は使わない。名簿も知らせも別の鯖の物になるため。
    // 作るときは HachiCrauncher の受付口を写し、にゃんクラ用の Worker 名・データベース・アドレスで別に作る。
    // 例 'https://nyankura-api.example.com'（最後に / を付けない）
    API_BASE: '',

    // ---- sync_mods.js 用 ----

    // CurseForge アプリで作ったインスタンスのフォルダ（中に mods/ と minecraftinstance.json がある所）。
    // 例 'C:/Users/（自分の名前）/curseforge/minecraft/Instances/にゃんクラ'
    CURSEFORGE_INSTANCE: ''
}

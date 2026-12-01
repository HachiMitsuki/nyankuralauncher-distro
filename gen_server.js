// gen_server.js — NyankuraLauncher 用 にゃんクラ鯖（NeoForge）の配布一覧を作るスクリプト
//
// 何をするか:
//   1. NeoForge の installer を取り、ゲームの土台（NeoForge と、それが使うライブラリ）を配布一覧に書く
//   2. server.config.js の MOD・影パックを Modrinth などから一度取り、sha1／sha256 で中身を確かめて MD5（ランチャーが照合に使う値）を測る
//      MOD 本体は自前で預からず、Modrinth の公式の配り口（CDN）の URL をそのまま参照する（再配布の決まりに合わせる）
//   3. マルチプレイの一覧に最初からにゃんクラ鯖を入れる servers.dat を作る
//   4. distribution.json の中のにゃんクラ鯖の項目（SERVER_ID が同じ物）を差し替える
//   配る物は repo/ の下（GitHub Pages で公開する所）に書く。
//
// 使い方: server.config.js の SERVER_ADDR・MC_VER・NEO_VER（と配る MOD）を埋めてから  node gen_server.js
//   作業用のフォルダ neoforge_work_〈NeoForge の版〉/ はこのリポジトリの中にできる（.gitignore で外してある）
//
// hachicrauncher-distro の gen_create.js（Create鯖 1.4.9・2026-11-19）から分けた。
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process')
const CFG = require('./server.config.js')

// まだ決まっていない値があるときは、何も書かず・何も取りに行かずに止まる
{
    const missing = [
        ['SERVER_ADDR', 'サーバーの住所（ホスト名:ポート）', "'play.example.com:25565'"],
        ['MC_VER', 'Minecraft の版', "'1.21.1'"],
        ['NEO_VER', 'NeoForge の版（MC_VER に合う物）', "'21.1.265'"]
    ].filter(([key]) => !String(CFG[key] || '').trim())
    if (missing.length) {
        console.error('server.config.js に、まだ決まっていない値があります。次の項目を書いてから、もう一度実行してください。')
        for (const [key, what, example] of missing) console.error(`  - ${key}: ${what}。例 ${key}: ${example},`)
        console.error(`  書く場所: ${path.join(__dirname, 'server.config.js')}`)
        console.error('何も書いていません（distribution.json も repo/ も変えていません）。')
        process.exit(1)
    }
}

// zip（jar）を読む道具。にゃんクラのランチャーのリポジトリ（このリポジトリの隣の NyankuraLauncher）に入っている物を借りる
let AdmZip
try {
    AdmZip = require(path.resolve(__dirname, '..', 'NyankuraLauncher', 'node_modules', 'adm-zip'))
} catch (e) {
    console.error('adm-zip が見つかりません。このリポジトリの隣に NyankuraLauncher のフォルダがあり、その中で npm install 済みか確かめてください。')
    console.error(`  探した場所: ${path.resolve(__dirname, '..', 'NyankuraLauncher', 'node_modules', 'adm-zip')}`)
    process.exit(1)
}

const {
    PAGES, UA, SERVER_ID, SERVER_NAME, SERVER_LIST_NAME, SERVER_ADDR, SERVER_VERSION, MC_VER, NEO_VER, DESCRIPTION,
    MOD_VERSIONS, SHADER_VERSIONS, HOSTED_SHADER_PACKS, HOSTED_CLIENT_MODS, CURSE_MODS,
    CHECKED_USER_MODS, SUSPICIOUS_USER_MODS, REPORT_SUSPICIOUS_MODS, WHITELIST, API_BASE
} = CFG
// 作業用のフォルダはこのリポジトリの中（.gitignore で外す）。NeoForge の版ごとに分ける
const WORK = path.join(__dirname, `neoforge_work_${NEO_VER}`)
// repo/ の中で、この鯖の配る物（影パック・MOD・servers.dat）を置く所
const SERVER_DIR = 'server'

// jar の META-INF/neoforge.mods.toml の [[mods]] にある modId（依存の欄は読まない）。ランチャーの usermods.js と同じ読み方
function jarModIds(buf){
    const zip = new AdmZip(buf)
    const entry = zip.getEntry('META-INF/neoforge.mods.toml') || zip.getEntry('META-INF/mods.toml')
    if(!entry) return []
    const ids = []; let section = '', inMultiline = null
    for(const line of zip.readAsText(entry, 'utf8').split(/\r?\n/)){
        if(inMultiline){ if(line.includes(inMultiline)) inMultiline = null; continue }
        const t = line.trim()
        const header = /^\[\[?\s*([^\]]+?)\s*\]\]?/.exec(t)
        if(header){ section = header[1]; continue }
        const id = /^modId\s*=\s*["']([^"']+)["']/.exec(t)
        if(id && section === 'mods') ids.push(id[1])
        for(const q of ["'''", '"""']){ if((t.split(q).length - 1) % 2 === 1){ inMultiline = q; break } }
    }
    return ids
}

const REPO = path.join(__dirname, 'repo')
const md5 = b => crypto.createHash('md5').update(b).digest('hex')
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex')
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex')

function pickRemoteFile(v){
    const files=(v.files||[]).filter(f=>!/(-sources|\.src)\.jar$/i.test(f.filename||''))
    if(!files.length) throw new Error(`no non-sources file for version ${v.id}`)
    return files.find(x=>x.primary)||files[0]
}
async function dl(url){ const r=await fetch(url,{headers:{'User-Agent':UA}}); if(!r.ok) throw new Error(`DL ${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()) }
async function getJson(url){ const r=await fetch(url,{headers:{'User-Agent':UA}}); if(!r.ok) throw new Error(`JSON ${r.status} ${url}`); return r.json() }
function save(rel,buf){ const d=path.join(REPO,rel); fs.mkdirSync(path.dirname(d),{recursive:true}); fs.writeFileSync(d,buf); return buf }
function mavenPath(id){ const p=id.split(':'); const cl=p[3]?('-'+p[3]):''; return `${p[0].replace(/\./g,'/')}/${p[1]}/${p[2]}/${p[1]}-${p[2]}${cl}.jar` }
// installer を動かす Java を探す。順に ① 環境変数 JAVA_HOME ② NyankuraLauncher が入れた Java ③ PATH の java
function findJava(){
    if(process.env.JAVA_HOME){
        const j=path.join(process.env.JAVA_HOME,'bin','java.exe')
        if(fs.existsSync(j)) return j
    }
    if(process.env.APPDATA){
        const root=path.join(process.env.APPDATA,'.nyankuralauncher','runtime')
        const stack=[root]; while(stack.length){ const d=stack.pop(); let es=[]; try{es=fs.readdirSync(d,{withFileTypes:true})}catch(_){continue}
            for(const e of es){ const f=path.join(d,e.name); if(e.isDirectory()) stack.push(f); else if(e.name==='java.exe') return f } }
    }
    return 'java'
}
function hostedLib(srcAbs, id, classpath){
    const rel=mavenPath(id); const buf=fs.readFileSync(srcAbs); save(path.join('lib',rel),buf)
    const m={ id, name:id, type:'Library', artifact:{ size:buf.length, MD5:md5(buf), url:`${PAGES}/lib/${rel}` } }
    if(classpath===false) m.classpath=false
    return m
}

async function main(){
    fs.mkdirSync(WORK,{recursive:true})
    const NEO=NEO_VER
    // 1) installer + version.json（版ごとに作業フォルダを分ける）
    const instJar=path.join(WORK,'installer.jar')
    if(!fs.existsSync(instJar)) fs.writeFileSync(instJar, await dl(`https://maven.neoforged.net/releases/net/neoforged/neoforge/${NEO}/neoforge-${NEO}-installer.jar`))
    const zip=new AdmZip(instJar)
    const vjText=zip.readAsText('version.json'); const vj=JSON.parse(vjText); const vjId=vj.id
    if(!vjId.includes(NEO)) throw new Error(`installer version mismatch: ${vjId}`)
    const vjBuf=save(`versions/${vjId}/${vjId}.json`, Buffer.from(vjText))
    const gargs=(vj.arguments&&vj.arguments.game)||[]
    const nf = gargs[gargs.indexOf('--fml.neoFormVersion')+1]
    const MCNF = `${MC_VER}-${nf}`
    console.log('version.json id', vjId, '| mc-neoform', MCNF, '| libs', vj.libraries.length)

    // 2) installer --installClient
    const inst=path.join(WORK,'install')
    const cli=path.join(inst,'libraries/net/neoforged/neoforge',NEO,`neoforge-${NEO}-client.jar`)
    if(!fs.existsSync(cli)){
        fs.mkdirSync(inst,{recursive:true})
        fs.writeFileSync(path.join(inst,'launcher_profiles.json'),'{"profiles":{},"selectedProfile":"","clientToken":"x"}')
        const java=findJava(); console.log('java:',java,'\nrunning --installClient ...')
        cp.execFileSync(java,['-jar',instJar,'--installClient',inst],{stdio:'inherit'})
    }
    const libDir=path.join(inst,'libraries')

    // 3) version.json libraries → Library
    const libMods=[]
    for(const lib of vj.libraries){ const a=lib.downloads&&lib.downloads.artifact; if(!a||!a.url) continue
        const buf=await dl(a.url); libMods.push({ id:lib.name, name:lib.name, type:'Library', artifact:{ size:buf.length, MD5:md5(buf), url:a.url } }) }
    console.log('version.json libs hashed:', libMods.length)

    // 4) game-layer 4ファイル
    const gameMods=[
        hostedLib(path.join(libDir,mavenPath(`net.neoforged:neoforge:${NEO}:universal`)), `net.neoforged:neoforge:${NEO}:universal`, false),
        hostedLib(path.join(libDir,mavenPath(`net.neoforged:neoforge:${NEO}:client`)),    `net.neoforged:neoforge:${NEO}:client`,    false),
        hostedLib(path.join(libDir,mavenPath(`net.minecraft:client:${MCNF}:srg`)),         `net.minecraft:client:${MCNF}:srg`,        false),
        hostedLib(path.join(libDir,mavenPath(`net.minecraft:client:${MCNF}:extra`)),       `net.minecraft:client:${MCNF}:extra`,      false),
    ]

    // 5) ForgeHosted 本体
    const uniBuf=fs.readFileSync(path.join(libDir,mavenPath(`net.neoforged:neoforge:${NEO}:universal`)))
    const forgeHosted={ id:`net.neoforged:neoforge:${NEO}`, name:`NeoForge ${NEO}`, type:'ForgeHosted',
        artifact:{ size:uniBuf.length, MD5:md5(uniBuf), url:`https://maven.neoforged.net/releases/net/neoforged/neoforge/${NEO}/neoforge-${NEO}-universal.jar` },
        subModules:[ { id:vjId, name:'NeoForge Version Manifest', type:'VersionManifest', artifact:{ size:vjBuf.length, MD5:md5(vjBuf), url:`${PAGES}/versions/${vjId}/${vjId}.json` } }, ...libMods, ...gameMods ] }

    // 6) MOD: Modrinth の version id から（公式CDN直参照・sha1 で取得物を照合してから MD5 を測る）
    //    MOD も影パックもまだ無いときは、Modrinth に問い合わせない
    const ALL_VERSIONS=[...MOD_VERSIONS, ...SHADER_VERSIONS]
    let vers=[], projs=[]
    if(ALL_VERSIONS.length){
        const ids=encodeURIComponent(JSON.stringify(ALL_VERSIONS))
        vers=await getJson(`https://api.modrinth.com/v2/versions?ids=${ids}`)
        if(vers.length!==ALL_VERSIONS.length) throw new Error(`expected ${ALL_VERSIONS.length} versions, got ${vers.length}`)
        const pids=encodeURIComponent(JSON.stringify([...new Set(vers.map(v=>v.project_id))]))
        projs=await getJson(`https://api.modrinth.com/v2/projects?ids=${pids}`)
    }
    const title={}; for(const p of projs) title[p.id]=p.title
    const modMods=[]
    const distributedModIds=new Set()
    for(const vid of MOD_VERSIONS){ const v=vers.find(x=>x.id===vid)
        const file=pickRemoteFile(v)
        const buf=await dl(file.url)
        if(sha1(buf)!==file.hashes.sha1) throw new Error(`sha1 mismatch ${file.filename}`)
        for(const id of jarModIds(buf)) distributedModIds.add(id)
        modMods.push({ id:`mod:${file.filename.replace(/[^a-z0-9]/gi,'_')}`, name:title[v.project_id]||file.filename, type:'File',
            artifact:{ size:buf.length, MD5:md5(buf), path:`mods/${file.filename}`, url:file.url } })
        console.log('mod ok:', file.filename) }
    for (const pack of CURSE_MODS) {
        const buf = await dl(pack.url)
        if (pack.sha1 && sha1(buf) !== pack.sha1) throw new Error(`sha1 mismatch ${pack.filename}`)
        for (const id of jarModIds(buf)) distributedModIds.add(id)
        modMods.push({ id:`mod:${pack.filename.replace(/[^a-z0-9]/gi,'_')}`, name:pack.name, type:'File',
            artifact:{ size:buf.length, MD5:md5(buf), path:`mods/${pack.filename}`, url:pack.url } })
        console.log('curse mod ok:', pack.filename)
    }
    for(const vid of SHADER_VERSIONS){ const v=vers.find(x=>x.id===vid)
        const file=pickRemoteFile(v)
        const buf=await dl(file.url)
        if(sha1(buf)!==file.hashes.sha1) throw new Error(`sha1 mismatch ${file.filename}`)
        modMods.push({ id:`shaderpack:${file.filename.replace(/[^a-z0-9]/gi,'_')}`, name:title[v.project_id]||file.filename, type:'File',
            artifact:{ size:buf.length, MD5:md5(buf), path:`shaderpacks/${file.filename}`, url:file.url } })
        console.log('shaderpack ok:', file.filename) }
    for (const pack of HOSTED_SHADER_PACKS) {
        const destRel = `${SERVER_DIR}/shaderpacks/${pack.filename}`
        const destAbs = path.join(REPO, destRel)
        const buf = fs.existsSync(destAbs) ? fs.readFileSync(destAbs) : await dl(pack.source)
        if (pack.sha256 && sha256(buf) !== pack.sha256) throw new Error(`sha256 mismatch ${pack.filename}`)
        save(destRel, buf)
        modMods.push({ id:`shaderpack:${pack.filename.replace(/[^a-z0-9]/gi,'_')}`, name:pack.name, type:'File',
            artifact:{ size:buf.length, MD5:md5(buf), path:`shaderpacks/${pack.filename}`, url:`${PAGES}/${SERVER_DIR}/shaderpacks/${pack.filename}` } })
        console.log('hosted shaderpack ok:', pack.filename)
    }
    for (const pack of HOSTED_CLIENT_MODS) {
        const destRel = `${SERVER_DIR}/mods/${pack.filename}`
        const destAbs = path.join(REPO, destRel)
        const buf = fs.readFileSync(destAbs)
        if (pack.sha256 && sha256(buf) !== pack.sha256) throw new Error(`sha256 mismatch ${pack.filename}`)
        save(destRel, buf)
        for (const id of jarModIds(buf)) distributedModIds.add(id)
        modMods.push({ id:`mod:${pack.filename.replace(/[^a-z0-9]/gi,'_')}`, name:pack.name, type:'File',
            artifact:{ size:buf.length, MD5:md5(buf), path:`mods/${pack.filename}`, url:`${PAGES}/${SERVER_DIR}/mods/${pack.filename}` } })
        console.log('hosted client mod ok:', pack.filename)
    }
    // 確かめ済みの MOD が配っている MOD と同じ ID だと、ランチャーが「外したMOD」へ移してしまうので止める
    const clash=CHECKED_USER_MODS.filter(c=>distributedModIds.has(c.modId))
    if(clash.length) throw new Error(`checked user mods already distributed: ${clash.map(c=>c.modId).join(',')}`)
    console.log('distributed mod ids:', distributedModIds.size)

    // 6.5) servers.dat（マルチプレイの一覧に最初からにゃんクラ鯖を入れる）
    //      Helios は File を毎回 MD5 で照合するので、本人が足した鯖や鯖アイコンの記録は起動のたびにこの内容へ戻る
    const nbtStr=s=>{ const b=Buffer.from(s,'utf8'); const l=Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l,b]) }
    const int32=n=>{ const b=Buffer.alloc(4); b.writeInt32BE(n); return b }
    const [srvHost,srvPort]=SERVER_ADDR.split(':')
    const srvIp=(srvPort==='25565')?srvHost:SERVER_ADDR
    const serversDat=Buffer.concat([
        Buffer.from([10]), nbtStr(''),
        Buffer.from([9]), nbtStr('servers'), Buffer.from([10]), int32(1),
        Buffer.from([8]), nbtStr('ip'), nbtStr(srvIp),
        Buffer.from([8]), nbtStr('name'), nbtStr(SERVER_LIST_NAME),
        Buffer.from([0]),
        Buffer.from([0])
    ])
    save(`${SERVER_DIR}/servers.dat`, serversDat)
    modMods.push({ id:`${SERVER_ID}:servers.dat`, name:'マルチプレイの鯖一覧', type:'File',
        artifact:{ size:serversDat.length, MD5:md5(serversDat), path:'servers.dat', url:`${PAGES}/${SERVER_DIR}/servers.dat` } })

    // 7) distribution.json 差し替え（SERVER_ID が同じ項目を置き換える。無ければ先頭に足す）
    const distPath=path.join(__dirname,'distribution.json')
    const dist=JSON.parse(fs.readFileSync(distPath,'utf8'))
    const entry={ id:SERVER_ID, name:SERVER_NAME, description:DESCRIPTION||`NeoForge ${NEO} / MC ${MC_VER}`, icon:'', version:SERVER_VERSION,
        address:SERVER_ADDR, minecraftVersion:MC_VER, discord:{shortId:SERVER_NAME,largeImageText:SERVER_NAME,largeImageKey:SERVER_ID},
        mainServer:true, autoconnect:true, modules:[forgeHosted, ...modMods],
        // 遊ぶ人が自分で足した MOD の扱い。ランチャーが読む決まった名前なので、名前を変えない
        hachiUserMods:{ distributedModIds:[...distributedModIds].sort(), checked:CHECKED_USER_MODS, suspicious:SUSPICIOUS_USER_MODS, report:REPORT_SUSPICIOUS_MODS } }
    const i=dist.servers.findIndex(s=>s.id===SERVER_ID); if(i>=0) dist.servers[i]=entry; else dist.servers.unshift(entry)
    // 受付口のアドレス（hachiApi）は、にゃんクラ用の受付口があるとき（API_BASE が空でない）だけ書く。
    // 名簿の確かめ（hachiWhitelist）と怪しい MOD の知らせ（hachiUserMods.report）は、どちらもこのアドレスに送る。
    // PLAY の前に名簿を確かめる（hachiWhitelist）のは、WHITELIST が true で受付口があるときだけ。
    // どちらも書かなければ、ランチャーは名簿を確かめず・知らせも送らずに、今までどおり起動する
    const apiBase=String(API_BASE||'').trim()
    if(apiBase) entry.hachiApi=apiBase
    else delete entry.hachiApi
    if(WHITELIST && apiBase) entry.hachiWhitelist=true
    else delete entry.hachiWhitelist
    if(WHITELIST && !apiBase) console.log('注意: WHITELIST は true ですが API_BASE が空なので、名簿の確かめは書きませんでした。')
    if(REPORT_SUSPICIOUS_MODS && !apiBase) console.log('注意: REPORT_SUSPICIOUS_MODS は true ですが API_BASE が空なので、知らせは届きません。')
    fs.writeFileSync(distPath, JSON.stringify(dist,null,4))
    console.log(`\n✅ done. libs:${libMods.length} game:${gameMods.length} mods:${modMods.length}`)
}
main().catch(e=>{ console.error('FATAL',e); process.exit(1) })

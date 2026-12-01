// sync_mods.js — instance の mods/ フォルダに distribution.json の MOD を一致させて push
//
// 使い方:  node sync_mods.js
//   1. CurseForge のインスタンス（server.config.js の CURSEFORGE_INSTANCE）の mods フォルダで MOD を足す/消す/差し替える
//   2. このスクリプトを実行 → 差分を検出して distribution.json を更新し、git push
//   3. プレイヤーは NyankuraLauncher を再起動するだけで新しい構成に同期される
//
// 振り分け: CurseForge アプリ管理のMOD = 公式CDN(またはModrinth)参照 / 手動追加MOD = 自前ホスト(repo/mods/)
// NeoForge ローダ(ForgeHosted)や lib は触らない。MOD(Type.File)だけ同期する。
// 設定（名乗り・配る場所・Minecraft の版・サーバーの ID・インスタンスのフォルダ）は server.config.js から読む。
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process')
const CFG = require('./server.config.js')
const md5 = b => crypto.createHash('md5').update(b).digest('hex')
const UA = CFG.UA
const INST = CFG.CURSEFORGE_INSTANCE
const DISTRO = path.resolve(__dirname)
const REPO = path.join(DISTRO, 'repo')
const PAGES = CFG.PAGES
const MC = CFG.MC_VER
const SID = CFG.SERVER_ID

// まだ決まっていない値があるときは、ファイルを読む前に止まる
{
    const missing = [
        ['CURSEFORGE_INSTANCE', 'CurseForge のインスタンスのフォルダ（中に mods/ と minecraftinstance.json がある所）', "'C:/Users/（自分の名前）/curseforge/minecraft/Instances/にゃんクラ'"],
        ['MC_VER', 'Minecraft の版', "'1.21.1'"]
    ].filter(([key]) => !String(CFG[key] || '').trim())
    if (missing.length) {
        console.error('server.config.js に、まだ決まっていない値があります。次の項目を書いてから、もう一度実行してください。')
        for (const [key, what, example] of missing) console.error(`  - ${key}: ${what}。例 ${key}: ${example},`)
        console.error(`  書く場所: ${path.join(__dirname, 'server.config.js')}`)
        console.error('何も読んでいません・何も書いていません。')
        process.exit(1)
    }
}

const { uploadAsset } = require('./gh_assets')   // 手動MODは GitHub Release assets にホスト
const SLUG = { 'Entity Culling': 'entityculling', 'EntityCulling': 'entityculling' }  // CF再配布不可→Modrinth slug

async function dl(u){ const r = await fetch(u,{headers:{'User-Agent':UA}}); if(!r.ok) throw new Error('DL '+r.status+' '+u); return Buffer.from(await r.arrayBuffer()) }
async function getJson(u){ const r = await fetch(u,{headers:{'User-Agent':UA}}); if(!r.ok) throw new Error('JSON '+r.status); return r.json() }

// STORED+data-descriptor の jar(JDKのJarInputStreamが弾く)を正規化。問題なければ原本のまま返す。
function normalizeJar(buf){
    try {
        const out = cp.execSync('python normalize_jar.py', { cwd: DISTRO, input: buf, maxBuffer: 600*1024*1024 })
        return (out && out.length) ? out : buf
    } catch(e){ console.log('  (normalize skip:', String(e.message).slice(0,50), ')'); return buf }
}

async function main(){
    const modsDir = path.join(INST, 'mods')
    const jars = fs.readdirSync(modsDir).filter(x => x.toLowerCase().endsWith('.jar'))
    const inst = JSON.parse(fs.readFileSync(path.join(INST,'minecraftinstance.json'),'utf8'))
    const byFile = {}
    for(const a of (inst.installedAddons||[])){ const f=a.installedFile||{}; if(f.fileName) byFile[f.fileName]={url:f.downloadUrl, dist:a.allowModDistribution, name:a.name} }

    const distPath = path.join(DISTRO,'distribution.json')
    const dist = JSON.parse(fs.readFileSync(distPath,'utf8'))
    const srv = dist.servers.find(s=>s.id===SID)
    if(!srv){ console.error('server not found:', SID); process.exit(1) }
    const nonFile = srv.modules.filter(m=>m.type!=='File')         // ForgeHosted(loader)等は温存
    const allFile = srv.modules.filter(m=>m.type==='File')
    const isRP  = m => (m.artifact.path||'').startsWith('resourcepacks/')
    // 共有ファイルの名前 hachicrauncher-shared-options.txt と hachicrauncher-shared-config.zip は、ランチャーが探す決まった名前なので変えない
    const isOpt = m => (m.artifact.path||'') === 'hachicrauncher-shared-options.txt'
    const existing = {}; for(const m of allFile) if((m.artifact.path||'').startsWith('mods/')) existing[m.artifact.path.replace('mods/','')] = m

    // ---- MOD (内容ハッシュで差分検知: 同名のまま中身が変わった更新も拾う) ----
    const vname = (fn, h) => { const d = fn.lastIndexOf('.'); const base = d<0?fn:fn.slice(0,d), ext = d<0?'':fn.slice(d); return `${base}-${h.slice(0,8)}${ext}` }
    const fileMods = []; let added = 0, changed = 0
    for(const fn of jars){
        const localBuf = normalizeJar(fs.readFileSync(path.join(modsDir, fn)))
        const localHash = md5(localBuf)
        const cur = existing[fn]
        if(cur && cur.artifact.MD5 === localHash){ fileMods.push(cur); continue }   // 同一 → 据置
        const a = byFile[fn] || {}; let url = a.url, name = fn, buf = null
        if(a.dist===false){   // CF再配布不可 → Modrinth から取得
            try{
                const slug = SLUG[a.name] || fn.toLowerCase().replace(/-(neoforge|fabric|forge|mc).*/,'').replace(/[^a-z0-9]+/g,'-')
                const vs = await getJson(`https://api.modrinth.com/v2/project/${slug}/version?loaders=["neoforge"]&game_versions=["${MC}"]`)
                const v = vs.find(x=>x.version_type==='release')||vs[0]; const f = v.files.find(x=>x.primary)||v.files[0]
                url = f.url; name = url.split('/').pop()
            }catch(e){ console.log('SKIP(modrinth)', fn, e.message); continue }
        }
        if(url){
            buf = await dl(url)                                     // CF/Modrinth 参照
            if(md5(buf) !== localHash){                             // CDN内容がローカルと不一致 → ローカルを忠実配信
                buf = localBuf; url = await uploadAsset(vname(fn, localHash), localBuf); name = fn
            }
        } else {                                                   // 手動MOD → GitHub Release assets
            buf = localBuf; url = await uploadAsset(vname(fn, localHash), localBuf)
        }
        fileMods.push({ id:`mod:${fn.replace(/[^a-z0-9]/gi,'_')}`, name:a.name||name, type:'File', artifact:{ size:buf.length, MD5:md5(buf), path:`mods/${name}`, url } })
        console.log((cur?'~':'+') + ' ' + name); cur ? changed++ : added++
    }
    let removed = 0
    for(const k of Object.keys(existing)) if(!jars.includes(k)){ console.log('- ' + k); removed++ }

    // ---- リソースパック (resourcepacks/*.zip → Release asset, 内容ハッシュで差分検知) ----
    // リソパは同名のまま中身だけ更新されることが多いので、ファイル名でなく MD5 で比較する
    const rpDir = path.join(INST, 'resourcepacks')
    const rpFiles = fs.existsSync(rpDir) ? fs.readdirSync(rpDir).filter(x => x.toLowerCase().endsWith('.zip')) : []
    const existingRP = {}; for(const m of allFile) if(isRP(m)) existingRP[m.artifact.path.replace('resourcepacks/','')] = m
    const rpMods = []; let rpAdded = 0, rpChanged = 0, rpRemoved = 0
    for(const fn of rpFiles){
        const buf = fs.readFileSync(path.join(rpDir, fn))
        const hash = md5(buf)
        const cur = existingRP[fn]
        if(cur && cur.artifact.MD5 === hash){ rpMods.push(cur); continue }   // 同一 → そのまま
        const dot = fn.lastIndexOf('.'), base = dot < 0 ? fn : fn.slice(0, dot), ext = dot < 0 ? '' : fn.slice(dot)
        const url = await uploadAsset(`${base}-${hash.slice(0,8)}${ext}`, buf)   // 内容ハッシュ付き名でURLを更新
        rpMods.push({ id:`rp:${fn.replace(/[^a-z0-9]/gi,'_')}`, name:fn, type:'File', artifact:{ size:buf.length, MD5:hash, path:`resourcepacks/${fn}`, url } })
        if(cur){ console.log('~RP 更新 ' + fn); rpChanged++ } else { console.log('+RP ' + fn); rpAdded++ }
    }
    for(const k of Object.keys(existingRP)) if(!rpFiles.includes(k)){ console.log('-RP ' + k); rpRemoved++ }

    // ---- 共有 options (リソパ有効化行 + キーバインド) → Release asset ----
    let sharedModule = srv.modules.find(m => m.type==='File' && isOpt(m)) || null
    let optChanged = false
    const optTxt = path.join(INST, 'options.txt')
    if(fs.existsSync(optTxt)){
        const keep = fs.readFileSync(optTxt,'utf8').split(/\r?\n/).filter(l => /^(resourcePacks:|incompatibleResourcePacks:|key_)/.test(l))
        const buf = Buffer.from(keep.join('\n') + '\n', 'utf8')
        const hash = md5(buf)
        if(!sharedModule || sharedModule.artifact.MD5 !== hash){
            const url = await uploadAsset(`shared-options-${hash.slice(0,8)}.txt`, buf)   // 内容ハッシュ付き名でURLを更新
            sharedModule = { id:'shared-options', name:'Shared options (resourcepacks + keybinds)', type:'File', artifact:{ size:buf.length, MD5:hash, path:'hachicrauncher-shared-options.txt', url } }
            console.log(`~OPTIONS 更新 (${keep.length} 行: リソパ有効化 + キーバインド)`); optChanged = true
        }
    }

    // ---- 共有 config (config/ を決定的zipにバンドル, baseline適用・個人設定は除外) ----
    let configModule = srv.modules.find(m => m.type==='File' && (m.artifact.path||'')==='hachicrauncher-shared-config.zip') || null
    let cfgChanged = false
    const cfgDir = path.join(INST, 'config')
    if(fs.existsSync(cfgDir)){
        const bundle = cp.execSync(`python build_config_bundle.py "${cfgDir}"`, { cwd: DISTRO, maxBuffer: 128*1024*1024 })
        const hash = md5(bundle)
        if(!configModule || configModule.artifact.MD5 !== hash){
            const url = await uploadAsset(`shared-config-${hash.slice(0,8)}.zip`, bundle)
            configModule = { id:'shared-config', name:'Shared mod configs', type:'File', artifact:{ size:bundle.length, MD5:hash, path:'hachicrauncher-shared-config.zip', url } }
            console.log(`~CONFIG 更新 (${bundle.length} B)`); cfgChanged = true
        }
    }

    if(added+changed+removed+rpAdded+rpChanged+rpRemoved+(optChanged?1:0)+(cfgChanged?1:0) === 0){ console.log('変更なし。'); return }

    srv.modules = [...nonFile, ...fileMods, ...rpMods, ...(sharedModule ? [sharedModule] : []), ...(configModule ? [configModule] : [])]
    const p = (srv.version||'2.0.0').split('.'); p[2] = String(Number(p[2]||0)+1); srv.version = p.join('.')
    fs.writeFileSync(distPath, JSON.stringify(dist,null,4))
    console.log(`MOD ${fileMods.length}(+${added} ~${changed} -${removed}) | RP ${rpMods.length}(+${rpAdded} ~${rpChanged} -${rpRemoved}) | options ${optChanged?'更新':'据置'} | config ${cfgChanged?'更新':'据置'} | v${srv.version}`)

    cp.execSync('git add -A', { cwd: DISTRO })
    cp.execSync(`git commit -m "sync m+${added}/~${changed}/-${removed} rp+${rpAdded}/~${rpChanged}/-${rpRemoved} opt:${optChanged} cfg:${cfgChanged} v${srv.version}"`, { cwd: DISTRO, stdio: 'inherit' })
    cp.execSync('git push origin main', { cwd: DISTRO, stdio: 'inherit' })
    console.log('✅ pushed. プレイヤーは NyankuraLauncher 再起動で同期される。')
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })

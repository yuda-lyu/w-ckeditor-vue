//e2e 共用層: 專案組態與專案專屬原語, 共用實作一律經 e2eLib.mjs 引用 w-package-tools-e2e, 本檔與測試檔皆不得自行 chromium.launch
//- 頁面以 file:// 載入, 不起服務、不占埠; 一切 http(s) 請求中止並記錄(測試斷言為 0), 不連外網
//- 元件由現行 src 以 rollup 打包(與 toolg/gDistRollup.mjs 同設定)至 test/_tmp/<測試檔名>/, 不依賴 dist 已重建; 環境變數 E2E_DIST_DIR(現成夾, 含 w-ckeditor-vue.umd.js)有給時改用該檔而不打包, 供以修前版或變異版驗紅燈
//- CKEditor 為本套件所附之真建置 distCK/ckeditor.js, Vue 為 node_modules 之 2.7 開發版(處理函數、watch 內之錯誤會記於 console)
import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import { fileURLToPath, pathToFileURL } from 'url'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'
import { launchBrowser, openCasePage, waitUntilExist } from './e2eLib.mjs'


//projRoot, 本模組位於 test/tools/, 上兩層為專案根
export const projRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
let FN = 'w-ckeditor-vue.umd.js'

//BUILD_TIMEOUT, before 內打包之時限(單獨打包約 10 秒, 他套件同時測試時數倍)
export const BUILD_TIMEOUT = 600000


//useTmpDir, 各測試檔專用之暫存夾 test/_tmp/<name>/(已 gitignore), 由該檔 after 刪除
export function useTmpDir(name) {
    let root = path.join(projRoot, 'test', '_tmp')
    let dir = path.join(root, name)
    return {
        dir,
        clean: () => {
            fs.rmSync(dir, { recursive: true, force: true })
            //test/_tmp 已無其他測試檔之夾時一併移除; 並行之另一檔可能正要建立, 失敗即略過
            try {
                if (fs.readdirSync(root).length === 0) {
                    fs.rmdirSync(root)
                }
            }
            catch (err) {}
        },
    }
}


//buildSrcDist, 自 src 打包至 fdTar(打包前清空), 回傳 umd 檔之絕對路徑
export async function buildSrcDist(fdTar) {
    let fp = ''
    if (process.env.E2E_DIST_DIR) {
        fp = path.join(path.resolve(process.env.E2E_DIST_DIR), FN)
    }
    else {
        fs.mkdirSync(fdTar, { recursive: true })
        await rollupFiles({
            fns: ['WCkeditorVue.vue'],
            fdSrc: path.join(projRoot, 'src'),
            fdTar,
            nameDistType: 'kebabCase',
            globals: {
                'ClassicEditor': 'ClassicEditor',
            },
            external: [
                'ClassicEditor',
            ],
            bLog: false,
        })
        fp = path.join(fdTar, FN)
    }
    if (!fs.existsSync(fp)) {
        throw new Error(`找不到 ${fp}`)
    }
    return fp
}


//openHost, 每案一個新瀏覽器, 開宿主頁 test/pages/editor.html; host 為宿主之初始資料與掛載當下之動作(見宿主頁說明), 於頁面載入前注入
export async function openHost(fpDist, host = {}) {
    let browser = await launchBrowser()
    let ctx = {
        browser,
        page: null,
        logs: [],
        pageErrors: [],
        external: [],
        close: async () => {
            await browser.close()
        },
    }
    try {
        let page = await openCasePage(browser, { contextOptions: { viewport: { width: 1200, height: 800 } } })
        ctx.page = page
        //console 之內容以各引數之文字合併, 物件引數另取其序列化結果
        page.on('console', (m) => ctx.logs.push({ type: m.type(), text: m.text() }))
        //pageerror 含未捕捉之錯誤與未處理之拒絕
        page.on('pageerror', (e) => ctx.pageErrors.push(String(e)))
        await page.route(/^https?:\/\//, async (route) => {
            ctx.external.push(route.request().url())
            await route.abort()
        })
        await page.route(/^file:\/\/.*\/dist\/w-ckeditor-vue\.umd\.js$/, async (route) => {
            await route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(fpDist) })
        })
        await page.addInitScript((v) => {
            window.__host = v
        }, host)
        await page.goto(pathToFileURL(path.join(projRoot, 'test', 'pages', 'editor.html')).href)
        await waitUntilExist(page, '宿主頁掛載', () => Boolean(window.__vm), { timeout: 30000 })
    }
    catch (err) {
        await browser.close()
        throw err
    }
    return ctx
}


//waitCreated, 等第 n 個(自 1 起)編輯器建立完成(就緒或失敗), 回傳其狀態
export async function waitCreated(page, n = 1) {
    await waitUntilExist(page, `第 ${n} 個編輯器建立完成`, (k) => window.__eds.length >= k && window.__eds[k - 1].state !== 'creating', { arg: n, timeout: 30000 })
    //元件於 create 完成後之同一輪微工作內處理, 其後另等一輪畫面更新
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))))
}


//edStates, 各編輯器實例之狀態(CKEditor 之 state: ready、destroyed; 建立失敗為 failed)
export function edStates(page) {
    return page.evaluate(() => window.__eds.map((v) => (v.editor ? v.editor.state : v.state)))
}


//edText, 畫面上編輯器可編輯區之各段文字
export function edText(page, sel) {
    return page.locator(`${sel} .ck-content > *`).allInnerTexts().then((ss) => ss.map((s) => s.replace(/[\u00a0\n]/g, ' ').trim()))
}


//waitText, 等畫面上之文字達預期, 逾時以斷言呈現差異
export async function waitText(page, sel, expected) {
    await waitUntilExist(page, `${sel} 之文字`, ({ s, t }) => {
        let ss = Array.from(document.querySelectorAll(`${s} .ck-content > *`)).map((e) => e.innerText.replace(/[\u00a0\n]/g, ' ').trim())
        return JSON.stringify(ss) === JSON.stringify(t)
    }, { arg: { s: sel, t: expected }, timeout: 8000 }).catch(() => null)
    assert.deepEqual(await edText(page, sel), expected, '編輯器畫面之文字')
}


//hostContent, 宿主目前之 value
export function hostContent(page) {
    return page.evaluate(() => window.__vm.content)
}


//waitHost, 等宿主之 value 達預期, 逾時以斷言呈現差異
export async function waitHost(page, expected) {
    await waitUntilExist(page, '宿主之 value', (t) => window.__vm.content === t, { arg: expected, timeout: 8000 }).catch(() => null)
    assert.equal(await hostContent(page), expected, '宿主之 value')
}


//focusEnd, 真滑鼠點擊可編輯區後以真鍵盤移到文末
export async function focusEnd(page, sel) {
    await page.locator(`${sel} .ck-content`).click()
    await waitUntilExist(page, `${sel} 取得焦點`, (s) => document.activeElement === document.querySelector(`${s} .ck-content`), { arg: sel })
    await page.keyboard.press('Control+End')
}


//assertClean, 沒有未捕捉之錯誤、未處理之拒絕與對外請求; console 之 error 與 warning 恰為 expected(各則之文字)
export function assertClean(ctx, expected = []) {
    assert.deepEqual(ctx.pageErrors, [], '未捕捉之錯誤或未處理之拒絕')
    assert.deepEqual(ctx.logs.filter((v) => v.type === 'error' || v.type === 'warning').map((v) => v.text), expected, 'console 之 error 與 warning')
    assert.deepEqual(ctx.external, [], '對外請求')
}

//流程: 編輯器之建立、外部改值、唯讀切換與銷毀(規則帳本 R01～R06)
//層級: e2e(真瀏覽器、真 CKEditor、真 Vue 2.7; 元件自現行 src 打包, 不依賴 dist 已重建)
//使用者操作: 真滑鼠點擊宿主頁按鈕與可編輯區、真鍵盤輸入與 Esc; 掛載當下(編輯器尚未建立完成)之改值、唯讀切換與關閉為父層程式所為, 由宿主頁於 mounted 內執行
//每案: ①新瀏覽器開宿主頁(初始資料與掛載當下之動作於載入前給予) ②等編輯器建立完成 ③操作 ④驗畫面上編輯器之文字、宿主收到之 value 與事件、編輯器實例之狀態 ⑤驗沒有未捕捉之錯誤、未處理之拒絕與對外請求
//副作用: 無(頁面內之資料隨瀏覽器關閉消失; 打包之暫存夾於 after 刪除)
import assert from 'assert/strict'
import { useTmpDir, buildSrcDist, openHost, waitCreated, edStates, waitText, hostContent, waitHost, focusEnd, assertClean, BUILD_TIMEOUT } from './tools/e2e-setup.mjs'
import { waitUntilExist, LAUNCH_HOOK_TIMEOUT_MS } from './tools/e2eLib.mjs'

//固定詞彙(R04)
let TXT_CREATE = '[w-ckeditor-vue] can not create editor'
let TXT_DESTROY = '[w-ckeditor-vue] can not destroy editor'

let A = '#edA'
let B = '#edB'
let D = '#edD'

//evs, 宿主收到之事件與關閉之起訖
let evs = (page) => page.evaluate(() => window.__ev)

//waitEv, 等宿主之記錄出現某類
let waitEv = (page, name) => waitUntilExist(page, `宿主記錄 ${name}`, (s) => window.__ev.some((v) => v[0] === s), { arg: name })

//typeAbc, 於文末連續輸入 abc, 並清空操作當下之記錄
async function typeAbc(page, sel) {
    await focusEnd(page, sel)
    await page.evaluate(() => (window.__atAct.length = 0))
    await page.keyboard.type('abc')
}

//isUnsent, typeAbc 之後之操作當下, 宿主是否尚未收到最後之內容
let isUnsent = async (page, expected) => (await page.evaluate(() => window.__atAct)).some((v) => !v.includes(expected))

//drafts, 宿主之多筆資料
let drafts = (page) => page.evaluate(() => Object.assign({}, window.__vm.drafts))

//waitDebounce, 等超過 input 之延後時間(300 毫秒), 供「其後不再有」之否定斷言; 時間即規格
let waitDebounce = (page) => page.waitForTimeout(700)


describe('e2e-lifecycle:編輯器之建立、外部改值、唯讀切換與銷毀', function() {

    let tmp = useTmpDir('e2e-lifecycle')
    let fpDist = ''
    let ctx = null

    before(async function() {
        this.timeout(BUILD_TIMEOUT + LAUNCH_HOOK_TIMEOUT_MS)
        fpDist = await buildSrcDist(tmp.dir)
    })

    after(function() {
        tmp.clean()
    })

    afterEach(async function() {
        if (ctx) {
            await ctx.close()
        }
        ctx = null
    })

    //open, 開宿主頁
    let open = async (host) => {
        ctx = await openHost(fpDist, host)
        return ctx.page
    }

    it('EL1 掛載後顯示初值, 使用者輸入回傳至宿主, 不重設內容(插入點不跳)', async function() {
        let page = await open({ content: '<p>前後</p>' })
        await waitCreated(page)
        await waitText(page, A, ['前後'])
        //於文字中間輸入, 每字相隔大於 300 毫秒: 每次皆經宿主回填 value, 若重設內容則插入點會跳離中間
        await focusEnd(page, A)
        await page.keyboard.press('ArrowLeft')
        for (let s of ['1', '2', '3']) {
            await page.keyboard.type(s)
            await waitDebounce(page)
        }
        await waitHost(page, '<p>前123後</p>')
        await waitText(page, A, ['前123後'])
        assertClean(ctx)
    })

    //[代號, 說明, 初值, 掛載當下之改變, 就緒後畫面, 其後於文末輸入 x 時宿主之 value]
    let cases = [
        ['EL2', '改變一次', '<p>A</p>', [{ content: '<p>B</p>' }], ['B'], '<p>Bx</p>'],
        ['EL3', '連續改變', '<p>A</p>', [{ content: '<p>B</p>' }, { content: '' }, { content: '<p>C1</p><p>C2</p>' }], ['C1', 'C2'], '<p>C1</p><p>C2x</p>'],
        ['EL4', '改變後改回原值', '<p>A</p>', [{ content: '<p>B</p>' }, { content: '<p>A</p>' }], ['A'], '<p>Ax</p>'],
        ['EL5', '改為空字串', '<p>A</p>', [{ content: '' }], [''], '<p>x</p>'],
        ['EL6', '初值為空字串而後給值', '', [{ content: '<p>B</p>' }], ['B'], '<p>Bx</p>'],
        ['EL7', '改為 null, 視同空字串', '<p>A</p>', [{ content: null }], [''], '<p>x</p>'],
    ]
    for (let [id, title, v0, onMounted, screen, typed] of cases) {
        it(`${id} 建立中 value ${title}: 就緒時畫面為當時之現值, 使用者接著編輯不以舊內容蓋掉新值`, async function() {
            let page = await open({ content: v0, onMounted })
            await waitCreated(page)
            await waitText(page, A, screen)
            assert.deepEqual(await evs(page), [], '使用者未輸入, 不送出 input')
            await focusEnd(page, A)
            await page.keyboard.type('x')
            await waitHost(page, typed)
            await waitText(page, A, screen.map((s, i) => (i === screen.length - 1 ? `${s}x` : s)))
            assertClean(ctx)
        })
    }

    it('EL8 建立中改為不可編輯: 就緒時即唯讀, 鍵盤輸入無效; 其後切換可否編輯皆即時生效', async function() {
        let page = await open({ onMounted: [{ editable: false }] })
        await waitCreated(page)
        let ce = () => page.locator(`${A} .ck-content`).getAttribute('contenteditable')
        let waitCe = (v) => waitUntilExist(page, `contenteditable 為 ${v}`, ({ s, t }) => document.querySelector(`${s} .ck-content`).getAttribute('contenteditable') === t, { arg: { s: A, t: v } })
        assert.equal(await ce(), 'false')
        await page.locator(`${A} .ck-content`).click()
        await page.keyboard.type('x')
        await waitDebounce(page)
        await waitText(page, A, ['A'])
        assert.equal(await hostContent(page), '<p>A</p>')

        await page.locator('#btnEditable').click()
        await waitCe('true')
        await focusEnd(page, A)
        await page.keyboard.type('y')
        await waitHost(page, '<p>Ay</p>')

        await page.locator('#btnEditable').click()
        await waitCe('false')
        await page.locator(`${A} .ck-content`).click()
        await page.keyboard.type('z')
        await waitDebounce(page)
        assert.equal(await hostContent(page), '<p>Ay</p>')
        assertClean(ctx)
    })

    it('EL9 建立中關閉: 就緒後實例即銷毀, 頁面不留編輯器之元素, 宿主沒有收到事件; 重新開啟後可用', async function() {
        let page = await open({ onMounted: [{ content: '<p>B</p>', show: false }] })
        await waitCreated(page)
        await waitUntilExist(page, '實例已銷毀', () => window.__eds[0].editor.state === 'destroyed').catch(() => null)
        assert.deepEqual(await edStates(page), ['destroyed'])
        assert.equal(await page.locator('.ck').count(), 0, '頁面上編輯器之元素')
        assert.deepEqual(await evs(page), [])
        await page.locator('#btnShow').click()
        await waitCreated(page, 2)
        await waitText(page, A, ['B'])
        await focusEnd(page, A)
        await page.keyboard.type('x')
        await waitHost(page, '<p>Bx</p>')
        assert.deepEqual(await edStates(page), ['destroyed', 'ready'])
        assertClean(ctx)
    })

    it('EL10 輸入後 0.3 秒內按 Esc 關閉: 於宿主處理按鍵之前送出最後之內容, 其後不再送出, 沒有錯誤; 重新開啟後內容完整', async function() {
        let page = await open({})
        await waitCreated(page)
        //負載高時輸入與按鍵可能相隔逾 300 毫秒(已由計時器送出), 該次不構成受測情形(以 isUnsent 判定), 故重作至多 10 次, 每次皆驗內容不遺失; EL20～EL22 同
        let hit = false
        let expected = 'A'
        for (let i = 1; i <= 10 && !hit; i++) {
            await page.evaluate(() => (window.__ev.length = 0))
            await typeAbc(page, A)
            await page.keyboard.press('Escape')
            await waitEv(page, 'closed')
            expected += 'abc'
            assert.equal(await hostContent(page), `<p>${expected}</p>`, '關閉後宿主之 value')
            let kinds = (await evs(page)).map((v) => v[0])
            assert.deepEqual(kinds.slice(-3), ['input', 'closing', 'closed'])
            hit = await isUnsent(page, expected)
            await waitDebounce(page)
            assert.equal((await evs(page)).length, kinds.length, '關閉後不再送出')
            assert.deepEqual(await edStates(page), Array(i).fill('destroyed'))
            await page.locator('#btnShow').click()
            await waitCreated(page, i + 1)
            await waitText(page, A, [expected])
        }
        assert.ok(hit, '至少一次於 300 毫秒內關閉')
        assertClean(ctx)
    })

    for (let [id, title, act] of [
        ['EL20', '以滑鼠點擊存檔鈕', (page) => page.locator('#btnSave').click()],
        ['EL21', '按 Ctrl+S 存檔', (page) => page.keyboard.press('Control+s')],
    ]) {
        it(`${id} 連續輸入後 0.3 秒內${title}: 宿主於處理函數內讀到之 value 為最後之內容`, async function() {
            let page = await open({})
            await waitCreated(page)
            let hit = false
            let expected = 'A'
            for (let i = 1; i <= 10 && !hit; i++) {
                await typeAbc(page, A)
                await act(page)
                expected += 'abc'
                let saves = (await evs(page)).filter((v) => v[0] === 'save')
                assert.equal(saves.length, i)
                assert.equal(saves[i - 1][1], `<p>${expected}</p>`, '存檔之內容')
                hit = await isUnsent(page, expected)
                await waitDebounce(page)
                assert.equal(await hostContent(page), `<p>${expected}</p>`)
                await waitText(page, A, [expected])
            }
            assert.ok(hit, '至少一次於 300 毫秒內存檔')
            assertClean(ctx)
        })
    }

    for (let keep of [false, true]) {
        it(`EL22${keep ? 'k' : 'd'} ${keep ? 'keep-alive 內' : ''}以 :key 切換多筆資料, 連續輸入後 0.3 秒內點擊另一筆: 原筆為最後之內容, 不寫入另一筆; 切回後內容完整`, async function() {
            let page = await open({ drafts: { a: '<p>A</p>', b: '<p>B</p>' }, keep })
            await waitCreated(page)
            let hit = false
            let expected = 'A'
            let nEd = 1
            for (let i = 1; i <= 10 && !hit; i++) {
                await typeAbc(page, D)
                await page.locator('#btnB').click()
                expected += 'abc'
                hit = await isUnsent(page, expected)
                nEd += (keep && i > 1) ? 0 : 1
                await waitCreated(page, nEd)
                await waitText(page, D, ['B'])
                await waitDebounce(page)
                assert.deepEqual(await drafts(page), { a: `<p>${expected}</p>`, b: '<p>B</p>' })
                await page.locator('#btnA').click()
                nEd += keep ? 0 : 1
                await waitCreated(page, nEd)
                await waitText(page, D, [expected])
                await waitDebounce(page)
                assert.deepEqual(await drafts(page), { a: `<p>${expected}</p>`, b: '<p>B</p>' })
            }
            assert.ok(hit, '至少一次於 300 毫秒內切換')
            assertClean(ctx)
        })

        it(`EL23${keep ? 'k' : 'd'} ${keep ? 'keep-alive 內' : ''}以 :key 切換多筆資料, 有尚未送出之內容時由程式切換(無使用者操作): 不寫入另一筆${keep ? '; 切回時補送, 內容不遺失' : ''}`, async function() {
            let page = await open({ drafts: { a: '<p>A</p>', b: '<p>B</p>' }, keep })
            await waitCreated(page)
            await focusEnd(page, D)
            //同一刻輸入兩次並切換, 第二次之內容必為尚未送出
            await page.evaluate(() => {
                let { model } = window.__eds[0].editor
                for (let s of ['1', '2']) {
                    model.change((w) => w.insertText(s, model.document.selection.getFirstPosition()))
                }
                window.__vm.id = 'b'
            })
            await waitCreated(page, 2)
            await waitText(page, D, ['B'])
            await waitDebounce(page)
            assert.equal((await drafts(page)).b, '<p>B</p>')
            await focusEnd(page, D)
            await page.keyboard.type('x')
            await waitDebounce(page)
            assert.equal((await drafts(page)).b, '<p>Bx</p>')
            await page.locator('#btnA').click()
            await waitCreated(page, keep ? 2 : 3)
            await waitDebounce(page)
            let ds = await drafts(page)
            assert.equal(ds.b, '<p>Bx</p>')
            if (keep) {
                await waitText(page, D, ['A12'])
                assert.equal(ds.a, '<p>A12</p>')
            }
            else {
                await waitText(page, D, [ds.a.replace(/<[^>]+>/g, '')])
            }
            assertClean(ctx)
        })
    }

    //[代號, 說明, 依序改值, 最後畫面]
    let seqs = [
        ['EL11', '連續改變後改回前一次之值', ['<p>B</p>', '<p>C</p>', '<p>B</p>'], ['B']],
        ['EL12', '改變後改回原值', ['<p>B</p>', '<p>A</p>'], ['A']],
        ['EL13', '改為空字串、給值、再改為空字串', ['', '<p>B</p>', ''], ['']],
        ['EL14', '改為 null, 視同空字串', ['<p>B</p>', null], ['']],
    ]
    for (let [id, title, vs, screen] of seqs) {
        it(`${id} 就緒後外部於 0.3 秒內連續改變 value(${title}): 畫面為最後之值, 宿主之 value 不被先前之內容蓋掉`, async function() {
            let page = await open({ seq: vs.map((v) => ({ content: v })) })
            await waitCreated(page)
            await waitText(page, A, ['A'])
            await page.locator('#btnSeq').click()
            await waitText(page, A, screen)
            await waitDebounce(page)
            await waitText(page, A, screen)
            assert.equal((await hostContent(page)) || '', vs[vs.length - 1] || '')
            assertClean(ctx)
        })
    }

    it('EL15 建立失敗: console 只有固定文字(不含原始錯誤), 宿主收到 error 事件(錯誤物件); 其後改值、切換可否編輯、改高度與關閉皆沒有錯誤', async function() {
        let page = await open({ failCreate: true, seq: [{ content: '<p>B</p>' }] })
        await waitCreated(page)
        assert.deepEqual(await edStates(page), ['failed'])
        await page.locator('#btnSeq').click()
        await page.locator('#btnEditable').click()
        await page.locator('#btnHeight').click()
        await page.locator('#btnShow').click()
        await waitEv(page, 'closed')
        assert.deepEqual((await evs(page)).filter((v) => v[0] === 'error'), [['error', true, 'CANARY-CREATE']])
        assertClean(ctx, [TXT_CREATE])
    })

    it('EL16 實例之銷毀失敗: 接住並於 console 記固定文字, 沒有未處理之拒絕', async function() {
        let page = await open({ failDestroy: true })
        await waitCreated(page)
        await page.locator('#btnShow').click()
        await waitEv(page, 'closed')
        await waitUntilExist(page, '實例已銷毀', () => window.__eds[0].editor.state === 'destroyed')
        await waitDebounce(page)
        assertClean(ctx, [TXT_DESTROY])
    })

    it('EL17 高度: 建立中改變者於就緒時套用; 就緒後改變即套用; 改變後隨即關閉沒有錯誤', async function() {
        let page = await open({ height: 200, onMounted: [{ height: 260 }], seq: [{ height: 120, show: false }] })
        await waitCreated(page)
        let waitH = async (h) => {
            await waitUntilExist(page, `高度 ${h}`, ({ s, t }) => document.querySelector(`${s} .ck-content`).parentNode.getBoundingClientRect().height === t, { arg: { s: A, t: h } })
        }
        await waitH(260)
        await page.locator('#btnHeight').click()
        await waitH(150)
        await page.locator('#btnSeq').click()
        await waitUntilExist(page, '已關閉', () => !document.querySelector('#edA'))
        await waitDebounce(page)
        assert.deepEqual(await edStates(page), ['destroyed'])
        assertClean(ctx)
    })

    it('EL18 兩個編輯器綁定同一值: 於其一輸入, 另一個跟隨, 兩者與宿主最後一致', async function() {
        let page = await open({ second: true })
        await waitCreated(page, 2)
        await focusEnd(page, A)
        await page.keyboard.type('hello', { delay: 90 })
        await waitHost(page, '<p>Ahello</p>')
        await waitText(page, B, ['Ahello'])
        await focusEnd(page, B)
        await page.keyboard.type('!?', { delay: 90 })
        await waitHost(page, '<p>Ahello!?</p>')
        await waitText(page, A, ['Ahello!?'])
        await waitDebounce(page)
        assert.equal(await hostContent(page), '<p>Ahello!?</p>')
        assertClean(ctx)
    })

    it('EL19 只給必要之屬性(settings 未給): 屬性值為空物件, 工具列為內建設定', async function() {
        let page = await open({})
        await waitCreated(page)
        assert.equal(await page.evaluate(() => JSON.stringify(window.__vm.$children[0].settings)), '{}')
        assert.ok(await page.locator(`${A} .ck-toolbar button`).count() > 5)
        assertClean(ctx)
    })

})

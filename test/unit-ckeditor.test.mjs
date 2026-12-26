//src/ckeditor.mjs 對編輯器實例之操作(規則帳本 R01～R05)
//unit 層: 以真 Vue 2.7 於 node 掛載(沒有 DOM, 根實例之 props 可直接改, 等同父層改變給入值)與可控制就緒時點之假編輯器, 不起瀏覽器; 真 CKEditor 之行為由 e2e-lifecycle 驗
//計時(input 之 300 毫秒去抖動)以 node:test 之 mock.timers 推進, 不等真實時間
import assert from 'assert/strict'
import { mock } from 'node:test'
import Vue from 'vue'
import cmp from '../src/ckeditor.mjs'
import { genFakeEditor } from './tools/fakeEditor.mjs'


//固定詞彙(R04)
let TXT_CREATE = '[w-ckeditor-vue] can not create editor'
let TXT_DESTROY = '[w-ckeditor-vue] can not destroy editor'
let TXT_GET = '[w-ckeditor-vue] can not get editor data'

//rec, 本案期間之記錄: Vue 收到之錯誤與警告、console.error 之引數、未處理之拒絕
let rec = null
let errorRaw = console.error

//settle, 等 Vue 之更新與各 Promise 後續執行完; 未處理之拒絕於 setImmediate 前後回報, 故等兩輪
async function settle() {
    for (let i = 0; i < 2; i++) {
        await new Promise((resolve) => setImmediate(resolve))
    }
}

let onUnhandled = (err) => rec.unhandled.push(err)

//tst, 一案; 各案自行核對並清空預期之記錄, 結束時餘者皆為非預期(於案內核對, 不放 afterEach: 鉤子失敗會使其後各案不執行)
function tst(title, fn) {
    it(title, async function() {
        await fn()
        await settle()
        assert.deepEqual(rec, { vue: [], console: [], unhandled: [] }, '不應有未預期之錯誤')
    })
}

//mount, 掛載一個元件, 回傳實例、建立記錄與事件記錄 evs(每筆為 [事件名, ...引數])
function mount(propsData = {}, opt = {}) {
    let { FakeEditor, creates } = genFakeEditor(opt)
    let evs = []
    let Ctor = Vue.extend(cmp)
    let vm = new Ctor({ propsData: { editor: FakeEditor, ...propsData } })
    for (let name of ['ready', 'input', 'destroy', 'error', 'focus', 'blur']) {
        vm.$on(name, (...args) => {
            evs.push([name, ...args])
            if (opt.on && opt.on[name]) {
                opt.on[name](vm, ...args)
            }
        })
    }
    vm.$mount()
    return { vm, creates, evs, names: () => evs.map((v) => v[0]), inputs: () => evs.filter((v) => v[0] === 'input').map((v) => v[1]) }
}

//mountReady, 掛載並使編輯器就緒
async function mountReady(propsData, opt) {
    let m = mount(propsData, opt)
    let editor = m.creates[0].resolve()
    await settle()
    return { ...m, editor }
}


describe('unit-ckeditor:編輯器建立完成之前與銷毀之後', function() {

    beforeEach(function() {
        rec = { vue: [], console: [], unhandled: [] }
        Vue.config.errorHandler = (err) => rec.vue.push(String(err))
        Vue.config.warnHandler = (msg) => rec.vue.push(msg)
        console.error = (...args) => rec.console.push(args)
        process.on('unhandledRejection', onUnhandled)
        globalThis.window = new EventTarget() //元件於掛載時對 window 掛使用者操作之監聽; Vue 已於匯入時判定為無瀏覽器環境, 不受影響
        mock.timers.enable({ apis: ['setTimeout', 'Date'] })
    })

    afterEach(async function() {
        mock.timers.reset()
        await settle()
        console.error = errorRaw
        process.off('unhandledRejection', onUnhandled)
        delete globalThis.window
        Vue.config.errorHandler = undefined
        Vue.config.warnHandler = undefined
    })


    describe('建立中改變 value 與 disabled(R01)', function() {

        //[代號, 說明, 初值, 建立中依序改為(各隔一次更新), 就緒後之內容, setData 次數]
        let cases = [
            ['UC1', '改變一次', '<p>A</p>', ['<p>B</p>'], '<p>B</p>', 1],
            ['UC2', '連續改變, 取最後之值且只設一次', '<p>A</p>', ['<p>B</p>', '', '<p>C</p>'], '<p>C</p>', 1],
            ['UC3', '改變後改回原值, 不重設', '<p>A</p>', ['<p>B</p>', '<p>A</p>'], '<p>A</p>', 0],
            ['UC4', '改為空字串', '<p>A</p>', [''], '', 1],
            ['UC5', '初值為空字串而後給值', '', ['<p>B</p>'], '<p>B</p>', 1],
            ['UC6', '改為 null, 視同空字串', '<p>A</p>', [null], '', 1],
        ]
        for (let [id, title, v0, vs, expected, nSet] of cases) {
            tst(`${id} ${title}: 不拋錯, 就緒時內容為當時之現值, 不送出 input`, async function() {
                let m = mount({ value: v0 })
                for (let v of vs) {
                    m.vm.value = v
                    await settle()
                }
                let editor = m.creates[0].resolve()
                await settle()
                assert.equal(editor.content, expected)
                assert.equal(editor.setDatas.length, nSet)
                mock.timers.tick(1000)
                assert.deepEqual(m.names(), ['ready'])
                assert.equal(m.evs[0][1], editor, 'ready 之參數為實例')
            })
        }

        tst('UC7 就緒後使用者接著編輯: 送出之內容以建立中改變後之值為底', async function() {
            let m = mount({ value: '<p>A</p>' })
            m.vm.value = '<p>B</p>'
            await settle()
            let editor = m.creates[0].resolve()
            await settle()
            editor.type(editor.content.replace('</p>', 'x</p>'))
            assert.deepEqual(m.inputs(), ['<p>Bx</p>'])
        })

        for (let [id, title, seq, expected] of [
            ['UC8', '改為 true', [true], true],
            ['UC9', '改為 true 再改回 false', [true, false], false],
        ]) {
            tst(`${id} 建立中 disabled ${title}: 不拋錯, 就緒時以現值套用`, async function() {
                let m = mount({ value: '<p>A</p>', disabled: false })
                for (let v of seq) {
                    m.vm.disabled = v
                    await settle()
                }
                let editor = m.creates[0].resolve()
                await settle()
                assert.equal(editor.isReadOnly, expected)
            })
        }

        tst('UC10 就緒後 disabled 改變即套用', async function() {
            let m = await mountReady({ value: '<p>A</p>', disabled: true })
            assert.equal(m.editor.isReadOnly, true)
            m.vm.disabled = false
            await settle()
            assert.equal(m.editor.isReadOnly, false)
            m.vm.disabled = true
            await settle()
            assert.equal(m.editor.isReadOnly, true)
        })

    })


    describe('銷毀(R02)', function() {

        tst('UD1 建立中銷毀: 就緒後立即銷毀該實例, 不送出 ready 與 input; destroy 事件之參數為 null', async function() {
            let m = mount({ value: '<p>A</p>' })
            m.vm.value = '<p>B</p>'
            await settle()
            m.vm.$destroy()
            assert.deepEqual(m.evs, [['destroy', null]])
            let editor = m.creates[0].resolve()
            await settle()
            mock.timers.tick(1000)
            assert.equal(editor.state, 'destroyed')
            assert.equal(editor.nDestroy, 1)
            assert.deepEqual(editor.setDatas, [])
            assert.deepEqual(m.names(), ['destroy'])
        })

        tst('UD2 就緒後銷毀: destroy 事件之參數為尚未銷毀之實例, 其後銷毀一次', async function() {
            let state = null
            let m = await mountReady({ value: '<p>A</p>' }, { on: { destroy: (vm, editor) => (state = editor && editor.state) } })
            m.vm.$destroy()
            assert.deepEqual(m.names(), ['ready', 'destroy'])
            assert.equal(m.evs[1][1], m.editor)
            assert.equal(state, 'ready', '處理函數執行時實例仍可用')
            assert.equal(m.editor.state, 'destroyed')
            assert.equal(m.editor.nDestroy, 1)
        })

        tst('UD3 於 ready 之處理函數內銷毀元件: 實例銷毀一次, 其後不再送出', async function() {
            let m = await mountReady({ value: '<p>A</p>' }, { on: { ready: (vm) => vm.$destroy() } })
            mock.timers.tick(1000)
            assert.deepEqual(m.names(), ['ready', 'destroy'])
            assert.equal(m.editor.nDestroy, 1)
        })

        tst('UD4 於 input 之處理函數內銷毀元件: 實例銷毀一次, 其後不再送出, 不對已銷毀之實例取值', async function() {
            let m = await mountReady({ value: '<p>A</p>' }, { on: { input: (vm) => vm.$destroy() } })
            m.editor.type('<p>A1</p>')
            m.editor.fire('data')
            mock.timers.tick(1000)
            assert.deepEqual(m.names(), ['ready', 'input', 'destroy'])
            assert.equal(m.editor.nDestroy, 1)
        })

        tst('UD5 銷毀後編輯器再發出 change:data、focus、blur: 不送出, 不取值', async function() {
            let m = await mountReady({ value: '<p>A</p>' })
            m.editor.fire('focus')
            m.editor.fire('blur')
            assert.deepEqual(m.names(), ['ready', 'focus', 'blur'], '前提: 銷毀前會送出')
            for (let [k, name] of [[1, 'focus'], [2, 'blur']]) {
                assert.deepEqual(m.evs[k][1], { name }, '第一個引數為編輯器之事件物件')
                assert.equal(m.evs[k][2], m.editor)
            }
            //實例之監聽器於真編輯器銷毀時移除; 假編輯器不移除, 故可驗元件自身不再反應
            let evs2 = []
            m.vm.$destroy()
            m.vm.$on('input', () => evs2.push('input'))
            m.vm.$on('focus', () => evs2.push('focus'))
            m.vm.$on('blur', () => evs2.push('blur'))
            m.editor.fire('data')
            m.editor.fire('focus')
            m.editor.fire('blur')
            mock.timers.tick(1000)
            assert.deepEqual(evs2, [])
        })

    })


    describe('尚未送出之輸入(R03)', function() {

        //act, 使用者操作: 元件於 window 之捕獲階段接收
        let act = (type, o = {}) => window.dispatchEvent(Object.assign(new Event(type), o))

        //[代號, 說明, 事件, 屬性, 是否立即送出]
        let acts = [
            ['UF1a', '按下滑鼠或觸控', 'pointerdown', {}, true],
            ['UF1b', '點擊', 'click', {}, true],
            ['UF1c', 'Ctrl 組合鍵', 'keydown', { key: 's', ctrlKey: true }, true],
            ['UF1d', 'Alt 組合鍵', 'keydown', { key: 's', altKey: true }, true],
            ['UF1e', 'Meta 組合鍵', 'keydown', { key: 's', metaKey: true }, true],
            ['UF1f', 'Escape', 'keydown', { key: 'Escape' }, true],
            ['UF1g', 'Enter', 'keydown', { key: 'Enter' }, true],
            ['UF1h', 'Tab', 'keydown', { key: 'Tab' }, true],
            ['UF1i', '一般文字鍵', 'keydown', { key: 's' }, false],
            ['UF1j', 'Backspace', 'keydown', { key: 'Backspace' }, false],
        ]
        for (let [id, title, type, o, now] of acts) {
            tst(`${id} 有尚未送出之內容時${title}: ${now ? '立即送出最後內容, 計時器不再重複送出' : '不提前送出, 滿 300 毫秒時送出'}`, async function() {
                let m = await mountReady({ value: '<p>A</p>' })
                m.editor.type('<p>A1</p>')
                m.editor.type('<p>A12</p>')
                m.editor.type('<p>A123</p>')
                assert.deepEqual(m.inputs(), ['<p>A1</p>'], '前提: 首次立即送出, 其後待 300 毫秒')
                mock.timers.tick(200)
                act(type, o)
                assert.deepEqual(m.inputs(), now ? ['<p>A1</p>', '<p>A123</p>'] : ['<p>A1</p>'])
                mock.timers.tick(1000)
                assert.deepEqual(m.inputs(), ['<p>A1</p>', '<p>A123</p>'])
                assert.deepEqual(m.evs[2][2], { name: 'data' }, '第二個引數為編輯器之事件物件')
                assert.equal(m.evs[2][3], m.editor)
                assert.equal(m.editor.nGetData, 2, '取值次數')
            })
        }

        tst('UF2 沒有尚未送出之內容: 使用者操作不取值亦不送出; 建立中亦無錯誤', async function() {
            let m = mount({ value: '<p>A</p>' })
            act('click')
            let editor = m.creates[0].resolve()
            await settle()
            act('click')
            assert.equal(editor.nGetData, 0)
            editor.type('<p>A1</p>')
            act('click')
            act('keydown', { key: 'Escape' })
            assert.equal(editor.nGetData, 1)
            assert.deepEqual(m.inputs(), ['<p>A1</p>'])
        })

        tst('UF3 送出後接著輸入: 內容不遺失, 停止改變滿 300 毫秒時為最後內容', async function() {
            let m = await mountReady({ value: '<p>A</p>' })
            m.editor.type('<p>A1</p>')
            m.editor.type('<p>A12</p>')
            act('click')
            m.editor.type('<p>A123</p>')
            m.editor.type('<p>A1234</p>')
            mock.timers.tick(300)
            assert.equal(m.inputs().at(-1), '<p>A1234</p>')
        })

        tst('UF4 銷毀時有尚未送出之內容: 不送出(父層此時可能已綁定另一筆資料), 其後計時器不取值', async function() {
            let m = await mountReady({ value: '<p>A</p>' })
            m.editor.type('<p>A1</p>')
            m.editor.type('<p>A12</p>')
            let n = m.editor.nGetData
            m.vm.$destroy()
            assert.deepEqual(m.names(), ['ready', 'input', 'destroy'])
            mock.timers.tick(1000)
            act('click')
            assert.equal(m.editor.nGetData, n)
            assert.equal(m.evs.length, 3)
        })

        for (let [id, title, run] of [
            ['UF5', '計時器到期', () => mock.timers.tick(300)],
            ['UF6', '使用者操作', () => act('click')],
        ]) {
            tst(`${id} ${title}時取不到內容(getData 拋錯): console 只有固定文字, 不送出; 其後再輸入照常送出`, async function() {
                let m = await mountReady({ value: '<p>A</p>' })
                m.editor.type('<p>A1</p>')
                m.editor.type('<p>A12</p>')
                m.editor.getData = () => {
                    throw new Error('CANARY-取值')
                }
                run()
                mock.timers.tick(1000)
                assert.deepEqual(m.inputs(), ['<p>A1</p>'])
                assert.deepEqual(rec.console, [[TXT_GET]])
                rec.console = []
                delete m.editor.getData
                m.editor.type('<p>A123</p>')
                mock.timers.tick(1000)
                assert.equal(m.inputs().at(-1), '<p>A123</p>')
            })
        }

    })


    describe('失敗(R04)', function() {

        let err = new Error('CANARY-建立')

        tst('UE1 建立失敗: console 只有固定文字, 送出 error 事件(參數為錯誤物件); 其後改變 value、disabled 與銷毀皆不拋錯', async function() {
            let m = mount({ value: '<p>A</p>' })
            m.creates[0].reject(err)
            await settle()
            assert.deepEqual(m.evs, [['error', err]])
            assert.equal(m.evs[0][1], err)
            assert.deepEqual(rec.console, [[TXT_CREATE]])
            rec.console = []
            m.vm.value = '<p>B</p>'
            m.vm.disabled = true
            await settle()
            m.vm.$destroy()
            assert.deepEqual(m.evs[1], ['destroy', null])
        })

        tst('UE2 create 同步拋錯: 同上, 掛載不拋錯', async function() {
            let m = mount({ value: '<p>A</p>' }, { createThrows: err })
            await settle()
            assert.equal(m.evs.length, 1)
            assert.equal(m.evs[0][0], 'error')
            assert.equal(m.evs[0][1], err)
            assert.deepEqual(rec.console, [[TXT_CREATE]])
            rec.console = []
        })

        tst('UE3 銷毀後才得知建立失敗: console 只有固定文字, 不送出 error', async function() {
            let m = mount({ value: '<p>A</p>' })
            m.vm.$destroy()
            m.creates[0].reject(err)
            await settle()
            assert.deepEqual(m.names(), ['destroy'])
            assert.deepEqual(rec.console, [[TXT_CREATE]])
            rec.console = []
        })

        tst('UE7 就緒時套用現值拋錯: 同建立失敗之處置, 該實例隨即銷毀, 其後改變與銷毀元件皆無錯誤', async function() {
            let m = mount({ value: '<p>A</p>' }, { setDataThrows: err })
            m.vm.value = '<p>B</p>'
            await settle()
            let editor = m.creates[0].resolve()
            await settle()
            assert.equal(m.evs.length, 1)
            assert.equal(m.evs[0][0], 'error')
            assert.equal(m.evs[0][1], err)
            assert.deepEqual(rec.console, [[TXT_CREATE]])
            rec.console = []
            assert.equal(editor.nDestroy, 1, '內容不是現值之實例不留在畫面上')
            m.vm.value = '<p>C</p>'
            m.vm.disabled = true
            await settle()
            m.vm.$destroy()
            assert.equal(editor.nDestroy, 1)
            assert.deepEqual(m.evs[1], ['destroy', null])
        })

        tst('UE8 銷毀後另行監聽 error 而後才得知建立失敗: 不送出', async function() {
            let m = mount({ value: '<p>A</p>' })
            m.vm.$destroy()
            let evs2 = []
            m.vm.$on('error', (e) => evs2.push(e))
            m.creates[0].reject(err)
            await settle()
            assert.deepEqual(evs2, [])
            assert.deepEqual(rec.console, [[TXT_CREATE]])
            rec.console = []
        })

        for (let [id, title, destroyWith] of [
            ['UE4', 'destroy() 回傳之 Promise 拒絕', () => Promise.reject(err)],
            ['UE5', 'destroy() 同步拋錯', () => {
                throw err
            }],
        ]) {
            tst(`${id} ${title}: 接住並於 console 記固定文字, 元件照常銷毀`, async function() {
                let m = await mountReady({ value: '<p>A</p>' }, { destroyWith })
                m.vm.$destroy()
                await settle()
                assert.equal(m.vm._isDestroyed, true)
                assert.deepEqual(m.names(), ['ready', 'destroy'])
                assert.deepEqual(rec.console, [[TXT_DESTROY]])
                rec.console = []
            })
        }

        tst('UE6 建立中銷毀而就緒後之 destroy() 拒絕: 同上', async function() {
            let m = mount({ value: '<p>A</p>' }, { destroyWith: () => Promise.reject(err) })
            m.vm.$destroy()
            m.creates[0].resolve()
            await settle()
            assert.deepEqual(rec.console, [[TXT_DESTROY]])
            rec.console = []
        })

    })


    describe('就緒後外部改變 value(R05)', function() {

        //[代號, 說明, 依序改為(各隔一次更新與指定毫秒), 父層是否回填 input]
        let cases = [
            ['UV1', '改變一次', ['<p>B</p>'], 0],
            ['UV2', '改變後改回原值', ['<p>B</p>', '<p>A</p>'], 0],
            ['UV3', '連續改變三次', ['<p>B</p>', '<p>C</p>', '<p>D</p>'], 0],
            ['UV4', '300 毫秒內改回上一次送出之內容', ['<p>B</p>', '<p>C</p>', '<p>B</p>'], 0],
            ['UV5', '同上, 各隔 50 毫秒', ['<p>B</p>', '<p>C</p>', '<p>B</p>'], 50],
            ['UV6', '改為空字串', [''], 0],
            ['UV7', '改為空字串再給值再改為空字串', ['', '<p>B</p>', ''], 50],
            ['UV8', '改為 null, 視同空字串', [null], 0],
            ['UV9', '隔 400 毫秒改變', ['<p>B</p>', '<p>C</p>', '<p>B</p>'], 400],
        ]
        for (let echo of [true, false]) {
            for (let [id, title, vs, ms] of cases) {
                tst(`${id}${echo ? 'm' : 's'} ${title}(父層${echo ? '以 input 回填 value, 即 v-model' : '不回填'}): 編輯器內容為最後之 value`, async function() {
                    let m = await mountReady({ value: '<p>A</p>' }, { on: echo ? { input: (vm, v) => (vm.value = v) } : {} })
                    for (let v of vs) {
                        m.vm.value = v
                        await settle()
                        mock.timers.tick(ms)
                        await settle()
                    }
                    let expected = vs[vs.length - 1] || ''
                    assert.equal(m.editor.content, expected)
                    mock.timers.tick(1000)
                    await settle()
                    assert.equal(m.editor.content, expected, '計時器結束後')
                    assert.equal(m.vm.value || '', expected, '父層之值')
                })
            }
        }

        for (let [id, v0, v1] of [['UV13', null, ''], ['UV14', '', null]]) {
            tst(`${id} 有尚未送出之輸入時 value 由 ${JSON.stringify(v0)} 改為 ${JSON.stringify(v1)}(不算改變): 不重設內容, 輸入照常送出`, async function() {
                let m = await mountReady({ value: v0 })
                m.editor.type('<p>1</p>')
                m.editor.type('<p>12</p>')
                m.vm.value = v1
                await settle()
                assert.equal(m.editor.content, '<p>12</p>')
                mock.timers.tick(300)
                assert.deepEqual(m.inputs(), ['<p>1</p>', '<p>12</p>'])
            })
        }

        tst('UV10 使用者連續輸入(v-model): 不重設內容', async function() {
            let m = await mountReady({ value: '<p>A</p>' }, { on: { input: (vm, v) => (vm.value = v) } })
            for (let i = 1; i <= 12; i++) {
                m.editor.type(`<p>A${'x'.repeat(i)}</p>`)
                await settle()
                mock.timers.tick(i % 4 === 0 ? 350 : 60)
                await settle()
            }
            mock.timers.tick(1000)
            await settle()
            assert.deepEqual(m.editor.setDatas, [])
            assert.equal(m.vm.value, `<p>A${'x'.repeat(12)}</p>`)
        })

        tst('UV11 父層延後回填而使用者已接著輸入: 不重設內容, 不遺失輸入', async function() {
            let m = await mountReady({ value: '<p>A</p>' })
            m.editor.type('<p>A1</p>')
            m.editor.type('<p>A12</p>')
            m.vm.value = m.inputs()[0]
            await settle()
            assert.deepEqual(m.editor.setDatas, [])
            assert.equal(m.editor.content, '<p>A12</p>')
            mock.timers.tick(300)
            assert.deepEqual(m.inputs(), ['<p>A1</p>', '<p>A12</p>'])
        })

        tst('UV12 使用者輸入後外部改回原值: 內容為原值', async function() {
            let m = await mountReady({ value: '<p>A</p>' }, { on: { input: (vm, v) => (vm.value = v) } })
            m.editor.type('<p>A1</p>')
            await settle()
            m.vm.value = '<p>A</p>'
            await settle()
            assert.equal(m.editor.content, '<p>A</p>')
            m.editor.type('<p>A2</p>')
            m.vm.value = '<p>A1</p>'
            await settle()
            assert.equal(m.editor.content, '<p>A1</p>', '曾由使用者輸入送出之內容, 外部再給時亦須套用')
        })

    })

})

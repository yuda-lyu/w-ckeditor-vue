//可控制就緒時點之假編輯器, 供 unit-ckeditor 驗 src/ckeditor.mjs 對編輯器實例之操作
//只實作元件用到之介面: create、setData、getData、isReadOnly、destroy、model.document.on、editing.view.document.on
//與真編輯器不同之處: ①setData、getData 於銷毀後呼叫即拋錯(真編輯器未必拋錯), 使誤用現形 ②內容原樣存取, 不正規化為 HTML ③destroy 呼叫當下即為 destroyed(真編輯器為非同步); 三者之真實行為由 e2e-lifecycle 驗


//genFakeEditor, 產生一個假編輯器類別, create 之結果由測試以 creates[i].resolve() 或 reject(err) 決定時點
//- opt.createThrows、opt.setDataThrows: create、setData 同步拋出之錯誤
//- opt.destroyWith: destroy() 之回傳改由此函數決定(可拋錯或回傳拒絕之 Promise)
export function genFakeEditor(opt = {}) {

    let { createThrows = null, setDataThrows = null, destroyWith = null } = opt

    //creates, 各次 create 之記錄: { el, config, editor, resolve, reject }
    let creates = []

    class FakeEditor {
        constructor(config) {
            this.config = config
            this.content = config.initialData || ''
            this.state = 'initializing'
            this.setDatas = []
            this.nGetData = 0
            this.nDestroy = 0
            this.readOnly = null
            this.kp = { data: [], focus: [], blur: [] }
            let on = (ev, fn) => {
                this.kp[ev === 'change:data' ? 'data' : ev].push(fn)
            }
            this.model = { document: { on } }
            this.editing = { view: { document: { on } } }
        }

        static create(el, config) {
            if (createThrows) {
                throw createThrows
            }
            let c = { el, config }
            let pm = new Promise((resolve, reject) => {
                c.resolve = () => {
                    c.editor = new FakeEditor(config)
                    c.editor.state = 'ready'
                    resolve(c.editor)
                    return c.editor
                }
                c.reject = reject
            })
            creates.push(c)
            return pm
        }

        check(name) {
            if (this.state === 'destroyed') {
                throw new Error(`${name} on destroyed editor`)
            }
        }

        get isReadOnly() {
            return this.readOnly
        }

        set isReadOnly(v) {
            this.check('isReadOnly')
            this.readOnly = v
        }

        getData() {
            this.check('getData')
            this.nGetData++
            return this.content
        }

        setData(v) {
            this.check('setData')
            if (setDataThrows) {
                throw setDataThrows
            }
            if (typeof v !== 'string') {
                throw new TypeError('setData requires a string')
            }
            this.setDatas.push(v)
            this.content = v
            this.fire('data')
        }

        //type, 模擬使用者輸入: 改變內容並發出 change:data
        type(v) {
            this.content = v
            this.fire('data')
        }

        fire(ev) {
            for (let fn of this.kp[ev]) {
                fn({ name: ev })
            }
        }

        destroy() {
            this.check('destroy')
            this.nDestroy++
            this.state = 'destroyed'
            return destroyWith ? destroyWith() : Promise.resolve()
        }
    }

    return { FakeEditor, creates }
}

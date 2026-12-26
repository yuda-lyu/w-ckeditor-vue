//fork from: https://github.com/ckeditor/ckeditor5-vue2

import debounce from 'lodash-es/debounce.js'

const INPUT_EVENT_DEBOUNCE_WAIT = 300

//ACTION_EVENTS, 使用者可能據以存檔、送出、切換或關閉之操作; 於 window 之捕獲階段接收, 先於頁面各元素之處理函數
const ACTION_EVENTS = ['pointerdown', 'click', 'keydown']


//isActionKey, 是否為輸入文字以外之按鍵: 同時按住 Ctrl、Alt、Meta 者, 與 Escape、Enter、Tab
function isActionKey(evt) {
    return evt.ctrlKey || evt.altKey || evt.metaKey || ['Escape', 'Enter', 'Tab'].includes(evt.key)
}


//toData, 編輯器只收字串, null 等非字串視同空字串
function toData(value) {
    return typeof value === 'string' ? value : ''
}


//logFixed, 診斷輸出只用固定文字, 不含使用端之資料與原始錯誤; 建立失敗之錯誤物件另由 error 事件交給使用端
function logFixed(text) {
    console.error(`[w-ckeditor-vue] ${text}`)
}


//destroyEditor, 銷毀編輯器實例; 為非同步, 同步拋錯與拒絕皆於此接住
function destroyEditor(editor) {
    new Promise(resolve => resolve(editor.destroy()))
        .catch(() => {
            logFixed('can not destroy editor')
        })
}


export default {
    name: 'ckeditor',

    render(createElement) {
        return createElement(this.tagName)
    },

    props: {
        editor: {
            type: Function,
            default: null
        },
        value: {
            type: String,
            default: ''
        },
        config: {
            type: Object,
            default: () => ({})
        },
        tagName: {
            type: String,
            default: 'div'
        },
        disabled: {
            type: Boolean,
            default: false
        }
    },

    created() {
        // Kept out of data(): the editor instance must not be made reactive.

        // The editor instance. It is null until the editor is ready, when the creation failed, and after the component is destroyed.
        this.$_instance = null

        // The last data emitted by #input. It is null when no data was emitted since the last $_instance#setData().
        this.$_lastEditorData = null

        // The debounced function emitting #input. It is null until the events are bound.
        this.$_emitInput = null

        // The event of the last content change which is not emitted by #input yet. It is null when there is nothing to emit.
        this.$_unsentEvt = null

        // The listener of the user actions. It is null until the component is mounted.
        this.$_onAction = null

        // Whether the component is deactivated by <keep-alive>.
        this.$_inactive = false

        // Whether the component is destroyed. The creation of the editor may be still in progress.
        this.$_destroyed = false
    },

    mounted() {
        // The handlers of the parent (saving, switching to another record, closing) read #value, so emit the pending #input before they are called.
        this.$_onAction = evt => {
            if (evt.type !== 'keydown' || isActionKey(evt)) {
                this.$_flushInput()
            }
        }
        ACTION_EVENTS.forEach(name => window.addEventListener(name, this.$_onAction, true))

        // Clone the config first so it never gets mutated (across multiple editor instances).
        // https://github.com/ckeditor/ckeditor5-vue/issues/101
        const editorConfig = Object.assign({}, this.config)

        const initialData = toData(this.value)
        if (initialData) {
            editorConfig.initialData = initialData
        }

        // The creation is asynchronous. By the time it is done, #value and #disabled may have changed, and the component may have been destroyed.
        new Promise(resolve => resolve(this.editor.create(this.$el, editorConfig)))
            .then(editor => {
                if (this.$_destroyed) {
                    destroyEditor(editor)
                    return
                }

                try {
                    // Set the current disabled state.
                    editor.isReadOnly = this.disabled

                    // Set the current value. The events are not bound yet, so #input is not emitted, the same as for the initial data.
                    const data = toData(this.value)
                    if (data !== initialData) {
                        editor.setData(data)
                    }

                    this.$_setUpEditorEvents(editor)
                }
                catch (err) {
                    // The content is not #value. Do not leave an editor which looks usable.
                    destroyEditor(editor)
                    throw err
                }

                // Save the reference to the $_instance for further use.
                this.$_instance = editor

                // Let the world know the editor is ready. The parent may destroy the component in the handler, so do nothing after it.
                this.$emit('ready', editor)
            })
            .catch(error => {
                logFixed('can not create editor')
                if (!this.$_destroyed) {
                    this.$emit('error', error)
                }
            })
    },

    // <keep-alive>: #input of an inactive component would be received by the parent when another record is already shown. Keep it until the component is activated again.
    activated() {
        this.$_inactive = false
        this.$_flushInput()
    },

    deactivated() {
        this.$_inactive = true
        if (this.$_emitInput) {
            this.$_emitInput.cancel()
        }
    },

    beforeDestroy() {
        // The parent may destroy the component again in the handler called below.
        if (this.$_destroyed) {
            return
        }
        this.$_destroyed = true

        const editor = this.$_instance
        this.$_instance = null

        if (this.$_onAction) {
            ACTION_EVENTS.forEach(name => window.removeEventListener(name, this.$_onAction, true))
        }

        // Drop the pending #input. The parent has been updated already, e.g. v-model="drafts[id]" with a changed id,
        // so the content would be written to another record. It was emitted by the user action leading here, see ACTION_EVENTS.
        if (this.$_emitInput) {
            this.$_emitInput.cancel()
        }

        // Note: By the time the editor is destroyed (promise resolved, editor#destroy fired)
        // the Vue component will not be able to emit any longer. So emitting #destroy a bit earlier.
        this.$emit('destroy', editor)

        if (editor) {
            destroyEditor(editor)
        }
    },

    watch: {
        value(newValue, oldValue) {
            // Synchronize changes of #value. There are two sources of changes:
            //
            //                     External value change      ------\
            //                                                       -----> +-----------+
            //                                                              | Component |
            //                                                       -----> +-----------+
            //                     Internal data change       ------/
            //              (typing, commands, collaboration)
            //
            // Case 1: If the change was external (via props), the editor data must be synced with
            // the component using $_instance#setData() and it is OK to destroy the selection.
            //
            // Case 2: If the change is the result of internal data change, the #value is the same as
            // this.$_lastEditorData, which has been cached on #change:data. If we called
            // $_instance#setData() at this point, that would demolish the selection.
            //
            // The cache is cleared before each $_instance#setData(). Emitting #input is debounced, so until it is emitted again
            // the cache would hold the data before $_instance#setData(), and a value changed back to it would be ignored.
            //
            // See: https://github.com/ckeditor/ckeditor5-vue/issues/42.

            // Not ready yet (the current value is set when the editor is ready), or no editor.
            if (!this.$_instance) {
                return
            }

            // Changed between null and '', that is not a change of the content.
            const data = toData(newValue)
            if (data === toData(oldValue)) {
                return
            }

            if (data !== this.$_lastEditorData) {
                this.$_lastEditorData = null
                this.$_instance.setData(data)
            }
        },

        // Synchronize changes of #disabled. When the editor is not ready yet, the current state is set when it is ready.
        disabled(val) {
            if (this.$_instance) {
                this.$_instance.isReadOnly = val
            }
        }
    },

    methods: {
        // Emit the content which is not emitted yet, without waiting for the debounce.
        $_flushInput() {
            if (this.$_unsentEvt && this.$_emitInput && !this.$_inactive) {
                const evt = this.$_unsentEvt
                this.$_emitInput.cancel()
                this.$_emitInput(evt)
            }
        },

        $_setUpEditorEvents(editor) {
            // Use the leading edge so the first event in the series is emitted immediately.
            // Failing to do so leads to race conditions, for instance, when the component value
            // is set twice in a time span shorter than the debounce time.
            // See https://github.com/ckeditor/ckeditor5-vue/issues/149.
            this.$_emitInput = debounce(evt => {
                // Cache the last editor data. This kind of data is a result of typing,
                // editor command execution, collaborative changes to the document, etc.
                // This data is compared when the component value changes in a 2-way binding.
                this.$_unsentEvt = null
                let data = ''
                try {
                    data = editor.getData()
                }
                catch (err) {
                    // The content can not be read, e.g. the editor crashed.
                    logFixed('can not get editor data')
                    return
                }
                this.$_lastEditorData = data

                // The compatibility with the v-model and general Vue.js concept of input–like components.
                this.$emit('input', data, evt, editor)
            }, INPUT_EVENT_DEBOUNCE_WAIT, { leading: true })

            // Debounce emitting the #input event. When data is huge, $_instance#getData()
            // takes a lot of time to execute on every single key press and ruins the UX.
            //
            // See: https://github.com/ckeditor/ckeditor5-vue/issues/42
            editor.model.document.on('change:data', evt => {
                if (this.$_destroyed) {
                    return
                }
                this.$_unsentEvt = evt
                if (!this.$_inactive) {
                    this.$_emitInput(evt)
                }
            })

            editor.editing.view.document.on('focus', evt => {
                if (!this.$_destroyed) {
                    this.$emit('focus', evt, editor)
                }
            })

            editor.editing.view.document.on('blur', evt => {
                if (!this.$_destroyed) {
                    this.$emit('blur', evt, editor)
                }
            })
        }
    }
}

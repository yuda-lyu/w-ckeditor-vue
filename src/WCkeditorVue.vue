<template>
    <div style="display:inline-block;" :changeHeight="changeHeight">

        <ckcmp-editor
            ref="edr"
            :editor="ClassicEditor"
            :config="useSettings"
            :value="value"
            :disabled="!editable"
            @input="function(v){$emit('input',v)}"
            @ready="onReady"
            @error="function(err){$emit('error',err)}"
        ></ckcmp-editor>

    </div>
</template>

<script>
import get from 'lodash-es/get.js'
import cloneDeep from 'lodash-es/cloneDeep.js'
import isEmpty from 'lodash-es/isEmpty.js'
import '@ckeditor/ckeditor5-build-classic/build/translations/zh.js'
// import CKEditor from '@ckeditor/ckeditor5-vue'
import CKEditor from './ckeditor.mjs'
// console.log('CKEditor', CKEditor)


//ckeditor5不支援IE11, 若要得另外使用ckeditor4開發


//ckeditor5 需要用線上自選 plugins 打包: https://ckeditor.com/ckeditor-5/online-builder/
//手動選擇 plugins:
// Alignment
// Block quote
// Bold
// Font background color
// Font color
// Font size
// Heading
// Italic
// Link
// List
// List style
// Remove format
// Strikethrough
// Subscript
// Superscript
// Table
// Underline
// Table cell properties
// Table toolbar
// Table properties
//下載解壓縮後, 將 ckeditor.js 與 ckeditor.js.map 放置於 distCK 內, 打包時會再自動複製到 dist


let def_settings = {
    language: 'zh',
    toolbar: {
        items: [
            'heading',
            '|',
            'fontSize',
            'fontColor',
            'fontBackgroundColor',
            '|',
            'bold',
            'italic',
            'underline',
            'strikethrough',
            '|',
            'subscript',
            'superscript',
            '|',
            'alignment',
            'bulletedList',
            'numberedList',
            '|',
            'insertTable',
            'blockQuote',
            'link',
            '|',
            'redo',
            'undo',
            '|',
            'removeFormat'
        ]
    },
    table: {
        contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties']
    },
}


let ClassicEditor = null
if (window.ClassicEditor) {
    ClassicEditor = window.ClassicEditor
}
else {
    throw new Error(`invalid window.ClassicEditor`)
}


/**
 * @vue-prop {String} [value=''] 輸入富文本字串，預設為''；編輯器於掛載後非同步建立，建立完成之前改變者於就緒時以當時之值套用
 * @vue-prop {Object} [settings={}] 輸入ckeditor設定物件，預設值詳見原始碼
 * @vue-prop {Number} [height=250] 輸入高度數字，單位為px，預設為250
 * @vue-prop {Boolean} [editable=true] 輸入是否允許編輯，預設true
 * @vue-event {String} input 編輯器內容改變時發射，帶出當前之富文本字串，供v-model接收；連續改變(各次間隔未滿300毫秒)時首次立即發射，其後於停止改變滿300毫秒時發射最後之內容；使用者於頁面任何位置按下滑鼠、觸控、點擊，或按下Ctrl、Alt、Meta組合鍵、Esc、Enter、Tab時立即發射，先於頁面之處理函數
 * @vue-event {Error} error 編輯器建立失敗時發射，帶出錯誤物件，此時元件內沒有編輯器；console另有固定文字，不含錯誤內容
 */
export default {
    components: {
        'ckcmp-editor': CKEditor
    },
    props: {
        value: {
            type: String,
            default: '',
        },
        settings: {
            type: Object,
            default: () => ({}),
        },
        height: {
            type: Number,
            default: 250,
        },
        editable: {
            type: Boolean,
            default: true,
        },
    },
    data: function() {
        return {
            ClassicEditor,
            editor: null,
        }
    },
    computed: {

        useSettings: function() {
            //console.log('computed useSettings')

            let vo = this

            //s
            let s = cloneDeep(def_settings)
            if (!isEmpty(vo.settings)) {
                s = cloneDeep(vo.settings)
            }

            return s
        },

        changeHeight: function() {
            //console.log('computed changeHeight')

            let vo = this

            //height for trigger
            let height = vo.height
            vo.__heightTemp__ = height

            //updateHeight
            vo.updateHeight()

            return ''
        },

    },
    methods: {

        onReady: function(editor) {
            //console.log('methods onReady', editor)

            let vo = this

            //save editor
            vo.editor = editor

            //updateHeight
            vo.updateHeight()

        },

        updateHeight: function() {
            //console.log('methods updateHeight')

            let vo = this

            //check
            if (vo.editor === null) {
                return
            }

            vo.$nextTick(() => {

                //ele
                let eleContent = get(vo.editor, 'ui.view.editable.element') //可編輯區是element已通過v-deep設為100%
                let ele = get(eleContent, 'parentNode') //要把height設定至父層的高度才能響應調整

                //update height
                if (ele) {
                    ele.style.height = vo.height + 'px'
                }

            })

        },

    },
}
</script>

<style scoped>
::v-deep .ck-content {
    height:100%;
}
</style>

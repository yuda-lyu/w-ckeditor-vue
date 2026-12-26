# w-ckeditor-vue
A wrapper for @ckeditor/ckeditor5-vue.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-ckeditor-vue.svg?style=flat)](https://npmjs.org/package/w-ckeditor-vue) 
[![npm download](https://img.shields.io/npm/dt/w-ckeditor-vue.svg)](https://npmjs.org/package/w-ckeditor-vue) 
[![npm download](https://img.shields.io/npm/dm/w-ckeditor-vue.svg)](https://npmjs.org/package/w-ckeditor-vue) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-ckeditor-vue.svg)](https://www.jsdelivr.com/package/npm/w-ckeditor-vue)

## 定位

以Vue2封裝CKEditor 5經典版之富文本編輯器元件

## 何時用 / 不適用

- 適用:在 Vue2 表單以 `v-model` 雙向綁定 HTML 富文本內容
- 適用:需要 CKEditor 5 經典版工具列,介面預設為中文;給 `settings` 時整份取代內建設定(含工具列與語系),以 `editable` 切換唯讀
- 不適用:要用 Quill 者請用 w-quill-vue
- 不適用:Markdown 編輯請用 w-vditor-vue

## API 一覽

<!-- wpt:api:start files=WCkeditorVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WCkeditorVue | [value], [settings], [height], [editable] | 事件:input、error |

<!-- wpt:api:end -->

## Statement

This project is forked and adapted from the following open-source project:

- Forked from [ckeditor5-vue2](https://github.com/ckeditor/ckeditor5-vue2) by CKEditor team

The original project is licensed under the MIT License, and this project is also distributed under the MIT License.

Special thanks to the CKEditor team for their excellent work, which served as the foundation for this project. 🙏

## Example
To view some examples for more understanding, visit examples:
> **default:** [ex-default.html](https://yuda-lyu.github.io/w-ckeditor-vue/examples/ex-default.html) [[source code](https://github.com/yuda-lyu/w-ckeditor-vue/blob/master/docs/examples/ex-default.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-ckeditor-vue
```
By import:
```alias
<w-ckeditor-vue 
    v-model="..."
></w-ckeditor-vue>

import WCkeditorVue from 'w-ckeditor-vue'

Vue.component('w-ckeditor-vue', WCkeditorVue)
```

### In a browser(UMD module):

Add script for ckeditor.
```alias
<script src="https://cdn.jsdelivr.net/npm/@ckeditor/ckeditor5-build-classic@21.0.0/build/ckeditor.js"></script>
```

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-ckeditor-vue.
```alias
<script src="https://yuda-lyu.github.io/w-ckeditor-vue/dist/w-ckeditor-vue.umd.js"></script>
```

Directly use:
```alias
<w-ckeditor-vue 
    v-model="..."
></w-ckeditor-vue>

Vue.component('w-ckeditor-vue', window['w-ckeditor-vue'])

new Vue({
    el: '#app',
    data: {
        content: 'abc中文123'
    }
})
```

## 用法

以 `v-model` 綁定 HTML 字串(取自 `docs/examples/ex-default.html`)。前置條件:匯入本套件之前須已有全域 `window.ClassicEditor`(以 `<script>` 載入本套件之 `dist/ckeditor.js`),否則匯入時即拋錯。〈Installation〉所列 CDN 為標準 classic 建置,不含內建工具列之字型大小、顏色、底線等外掛:

```vue
<template>
    <w-ckeditor-vue v-model="content"></w-ckeditor-vue>
</template>

<script>
import WCkeditorVue from 'w-ckeditor-vue'

export default {
    components: { WCkeditorVue },
    data: function() {
        return {
            content: 'abc中文123',
        }
    },
}
</script>
```

編輯器於掛載後非同步建立。`value`、`height`、`editable` 於建立完成之前後皆可改變,就緒時以當時之值套用;`settings` 只於掛載時讀取。元件送出兩種事件:

| 事件 | 參數 | 說明 |
| --- | --- | --- |
| `input` | HTML 字串 | 內容改變時送出,供 `v-model` 接收;連續改變時首次立即送出,其後於停止改變滿 300 毫秒時送出最後之內容。使用者於頁面任何位置按下滑鼠、觸控、點擊,或按下 Ctrl、Alt、Meta 組合鍵、Esc、Enter、Tab 時立即送出,故存檔、切換、關閉之處理函數讀到之值為最後之內容 |
| `error` | 錯誤物件 | 編輯器建立失敗時送出,此時元件內沒有編輯器。本套件於 console 只記固定文字,需要錯誤內容者由本事件取得(CKEditor 自身另有之 console 輸出不在此限) |

```vue
<w-ckeditor-vue v-model="content" :editable="editable" @error="onError"></w-ckeditor-vue>
```

以 `:key` 於多筆資料間切換(如 `:key="id" v-model="drafts[id]"`)時,內容只寫入原本那一筆。由程式(計時器、推播等,沒有使用者操作)切換或關閉者,最後不足 300 毫秒之連續輸入可能尚未送出而遺失;置於 `<keep-alive>` 內者,於重新顯示時補送。

## Breaking changes

版本晚於 2.0.32:

- **使用者操作時立即送出最後之內容**:原本連續輸入中(各次間隔未滿 300 毫秒)即點擊存檔、切換或關閉時,父層讀到的是該次連續輸入中第一次改變之內容。現在使用者按下滑鼠、觸控、點擊,或按下 Ctrl、Alt、Meta 組合鍵、Esc、Enter、Tab 時,先以 `input` 送出最後之內容,才輪到頁面之處理函數。
- **`<keep-alive>` 停用期間不送出 `input`**:原本停用後 300 毫秒內仍會送出,`v-model="drafts[id]"` 者會寫入切換後之另一筆;現在於重新顯示時才送出。
- **建立失敗之錯誤改由 `error` 事件取得**:原本將錯誤物件印於 console,現在只印固定文字 `[w-ckeditor-vue] can not create editor`,錯誤物件由 `error` 事件帶出。
- **外部改變 `value` 後,編輯器內容恆為最後之 `value`**:原本於 300 毫秒內改回前一次之值(含 `''`)時,畫面停在中間之值。`null` 等非字串視同 `''`,原本不生效;`null` 與 `''` 互換不算改變。
- **就緒時套用 `value` 失敗者,編輯器隨即銷毀**:畫面不留內容不符之編輯器,並送出 `error`。
- **編輯器建立完成之前改變 `value`、`editable` 或銷毀元件**:原本改變時拋錯且不生效、銷毀後編輯器實例仍留存;現在就緒時以當時之值套用,已銷毀者立即銷毀其實例且不送出事件。
- **`settings` 未給時之屬性值為 `{}`**:原為 `undefined`;採用內建設定之行為不變。

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-ckeditor-vue/module-WCkeditorVue.html).
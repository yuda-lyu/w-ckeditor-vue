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
| WCkeditorVue | [value], [settings], [height], [editable] |  |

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

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-ckeditor-vue/module-WCkeditorVue.html).
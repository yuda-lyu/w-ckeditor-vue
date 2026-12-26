# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 1. 結構

| 檔 | 職責 |
|---|---|
| `src/ckeditor.mjs` | 編輯器實例之唯一擁有者:建立、值與唯讀之同步、事件、銷毀.複製自 ckeditor5-vue2 後改寫,不再與原專案同步 |
| `src/WCkeditorVue.vue` | 對外元件:內建設定、高度、轉送 `input` 與 `error`.編輯器實例由 `ready` 事件取得,只供設定高度 |

- 編輯器建立為非同步(`editor.create()` 回傳 Promise),故元件有三種狀態:建立中、就緒、已銷毀;每一處取用實例都須在三種狀態下成立.
- `src/ckeditor.mjs` 只依賴 `lodash-es`(debounce),不依賴 wsemi:診斷輸出只用固定文字(R04).

## 2. 規則

### R01 編輯器建立完成之前

- `value`、`disabled`(對外為 `editable`)、`height` 於建立中改變者不得拋錯,就緒時以**當時之現值**套用;`value` 與建立時所給之初值相同者不重設.
- 套用現值先於綁定事件,故不送出 `input`;`ready` 於全部套用後才送出,送出後不再動作(處理函數內可能已銷毀元件).
- 判準:取用 `$_instance` 之 watch 皆先判是否為 `null`;`create()` 完成後之第一件事為判斷元件是否已銷毀(R02).
- 盤點:`git grep -n "_instance" -- src`,逐處核對三種狀態.
- 測試:UC1～UC10、EL2～EL8、EL17(高度).

### R02 銷毀

- 建立中銷毀者:就緒後立即銷毀該實例,不送出 `ready`、`input`.
- 就緒後銷毀者依序為:標記已銷毀 → 移除使用者操作之監聽、取消尚未送出之 `input`(R03)→ 送出 `destroy`(參數為尚未銷毀之實例;尚未就緒或建立失敗者為 `null`)→ 銷毀實例.
- 一個實例只銷毀一次:處理函數內再次銷毀元件(`ready`、`input`、`destroy` 之處理函數皆可能)不重複執行.
- 銷毀後編輯器再發出之 `change:data`、`focus`、`blur` 不反應、不取值.
- 測試:UD1～UD5、EL9.

### R03 `input` 之時機

- 去抖動 300 毫秒並取前緣:第一次改變立即送出,其後於停止改變滿 300 毫秒時送出最後內容(大量內容時 `getData()` 耗時,不逐鍵執行).
- 尚未送出之內容於使用者操作時立即送出:`window` 捕獲階段之 `pointerdown`、`click`,與輸入文字以外之 `keydown`(同時按住 Ctrl、Alt、Meta 者,與 Escape、Enter、Tab).父層之存檔、切換、關閉皆由這些操作引起,於其處理函數之前送出,讀到之 `value` 即為最後之內容.監聽於 `mounted` 掛上(早於父層於自己之 `mounted` 所掛者),銷毀時移除.
  - `click` 不可省:輸入法選字中點擊他處者,文字於 `pointerdown` 之後才確定;輔助科技觸發之點擊沒有 `pointerdown`.
  - 不以編輯區之 `blur` 代替:元素自頁面移除時瀏覽器可能發出 `blur`,此時父層已切換至另一筆.
- **銷毀時不得送出**,一律取消:以 `:key` 切換而 `v-model` 綁 `drafts[id]` 者,銷毀當下 `id` 已是另一筆,送出即把內容寫入另一筆.遺失不足 0.3 秒之輸入,輕於蓋掉另一筆之全部內容.
- keep-alive:停用期間不送出(理由同上),只記下有尚未送出者,重新顯示時送出.
- 測試:UF1～UF6、EL10、EL20～EL23.

### R04 失敗之處置與診斷輸出

- 建立失敗(`create()` 拋錯或拒絕、就緒時套用現值拋錯):console 記固定文字 `[w-ckeditor-vue] can not create editor`,並送出 `error` 事件,參數為原錯誤物件;元件已銷毀者不送出.其後改變 `value`、`disabled` 與銷毀元件皆不得拋錯.
- 銷毀失敗(`destroy()` 拋錯或拒絕):接住,記 `[w-ckeditor-vue] can not destroy editor`,不成為未處理之拒絕;元件照常銷毀.
- 就緒時套用現值拋錯者,該實例隨即銷毀且不保留:其內容不是現值,留在畫面上會被誤用.
- 取不到內容(`getData()` 拋錯):接住,記 `[w-ckeditor-vue] can not get editor data`,該次不送出;其後再改變時照常送出.
- 固定文字不含使用端資料、原始訊息與堆疊;診斷輸出只經 `logFixed`.
- 盤點:`git grep -n "console\.\(log\|warn\|error\)" -- src`,未註解者只有 `logFixed` 內一處.
- 測試:UE1～UE8、UF5、UF6、EL15、EL16.

### R05 外部改變 `value`

- 編輯器內容恆等於最後之 `value`,含連續改變、改回前一次之值、改為 `''`;`null` 等非字串視同 `''`;改前改後視同者(`null` 與 `''` 互換)不算改變,不重設內容.
- 使用者輸入所造成之 `value` 變動(`v-model` 回填)不得重設內容:`value` 等於最後一次送出之內容(`$_lastEditorData`)者略過,否則插入點會跳走並遺失輸入.
- 外部改值時先清除 `$_lastEditorData` 再 `setData()`:下一次 `input` 送出前,該變數仍為改值前之內容,不清除則改回該值時會被當成使用者輸入而略過.
- 測試:UV1～UV14(UV1～UV9 各分父層回填與不回填)、EL1、EL11～EL14、EL18.

### R06 對外元件

- 對外事件只有 `input` 與 `error`;`ready`、`destroy`、`focus`、`blur` 為內層元件之事件,不轉送.新增對外事件前先確認需求.
- `settings` 未給時為 `{}`,採內建設定;給時整份取代(不合併).只於掛載時讀取.
- `updateHeight` 於 `$nextTick` 內取用實例之畫面元素,元素不存在(建立中、建立失敗、已銷毀)即略過.
- 測試:EL15(轉送 `error`)、EL17(高度)、EL19(`settings`).

## 3. 測試

| 檔 | 層級 | 內容 |
|---|---|---|
| `test/unit-ckeditor.test.mjs` | unit | 真 Vue 2.7 加可控制就緒時點之假編輯器(`test/tools/fakeEditor.mjs`),於 node 掛載 `src/ckeditor.mjs`;計時以 `mock.timers` 推進 |
| `test/e2e-lifecycle.test.mjs` | e2e | 真瀏覽器、真 CKEditor(`distCK/ckeditor.js`)、宿主頁 `test/pages/editor.html`;元件自現行 `src` 打包至 `test/_tmp/e2e-lifecycle/`,不依賴 `dist` 已重建 |

- 全套:`npm test`;單檔:`npx mocha test/e2e-lifecycle.test.mjs --timeout 180000`,單案加 `--grep "EL10 "`.
- 以修前版或變異版驗紅燈:環境變數 `E2E_DIST_DIR` 指向含 `w-ckeditor-vue.umd.js` 之夾,e2e 改測該檔而不打包.
- 改動 `src/ckeditor.mjs` 或 `src/WCkeditorVue.vue` 後兩檔皆須重跑.

### 3.1 e2e 映射

| 契約 | 本套件之落地 |
|---|---|
| 啟動瀏覽器 | `test/tools/e2eLib.mjs` 匯出 `w-package-tools-e2e` 之 `launchBrowser`(無頭) |
| 服務與埠 | 不適用:頁面以 `file://` 載入,沒有服務、不占埠 |
| 對外連線 | 一切 http(s) 請求中止並記錄,各案斷言為 0 |
| 隔離 | 每案一個新瀏覽器;沒有資料庫 |
| 等待 | `waitUntilExist`;固定等待只用於「超過 300 毫秒後不再有」之否定斷言 |
| 輸入 | 真鍵盤 `keyboard.type`;可編輯區先以真滑鼠點擊並確認取得焦點 |
| 標準圖 | 偏離:不設.外觀由 CKEditor 提供而本套件未改,規則皆為內容、事件與實例狀態,以語意斷言驗 |
| 掛載當下之改值、唯讀切換、關閉 | 偏離:由宿主頁之 `mounted` 執行.此時編輯器尚未建立完成(數十毫秒),使用者來不及操作,實務上即由父層程式造成 |

## 4. 已知限制

| # | 限制 | 處置 |
|---|---|---|
| 1 | 沒有使用者操作而由程式切換或關閉者,最後不足 0.3 秒之連續輸入(各次間隔未滿 0.3 秒者為整段)尚未送出而遺失 | 銷毀時送出會寫入另一筆,見 R03;載於 README |
| 2 | 父層延後回填較早一次之 `input`,而其間已送出更新之內容者,視為外部改值而重設內容 | 既有行為;父層應同步回填 |
| 3 | 外部改值後仍送出一次 `input`,內容為 CKEditor 正規化後之 HTML(如 `abc` 成為 `<p>abc</p>`) | 既有行為,為 CKEditor 模型之結果 |
| 4 | `settings.initialData` 有給而 `value` 為 `''` 時,編輯器顯示前者 | 既有行為;內容一律以 `value` 給 |
| 5 | 唯讀以 `isReadOnly` 設定,CKEditor 34 起改為方法而拋錯 | 使用端自備之 CKEditor 須為 33(含)以前;升級時改寫 |
| 6 | 對外元件把編輯器實例存於 `data`,Vue 2 會逐層觀察整個實例 | 既有行為,只影響建立時之耗時 |

## 5. 破壞性變更

| 版本 | 內容 |
|---|---|
| 晚於 2.0.32 | ①使用者操作時立即送出最後之內容;keep-alive 停用期間不送出 ②建立失敗之錯誤改由 `error` 事件取得,console 只有固定文字 ③外部改值後內容恆為最後之 `value`,非字串視同 `''` ④建立完成前之改變於就緒時套用、已銷毀者銷毀其實例 ⑤`settings` 未給時為 `{}`.使用端說明見 README〈Breaking changes〉 |

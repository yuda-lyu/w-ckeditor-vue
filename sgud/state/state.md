# 狀態

本檔記載當前已開發功能之最新狀態(現況,不寫過程;過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.過長時依功能類型拆為`state_<類型>.md`,本檔只留索引.

## 版本與最近一次驗證

- `package.json` 版本 2.0.33.
- CKEditor 33.0.0;Vue 2.7.
- 2026-12-26:全套 87 passing、0 failing、0 pending(unit-ckeditor 61、e2e-lifecycle 25、佔位 1).另以隨機操作程式驗多筆資料之切換(含 keep-alive)3,800 組,沒有寫入另一筆或遺失者.

## 功能現況

| 功能 | 狀態 | 規則 | 測試 |
|---|---|---|---|
| 編輯器建立完成前改變 `value`、`editable`、`height`,就緒時以現值套用 | 完成 | R01 | UC1～UC10、EL2～EL8、EL17 |
| 建立中與就緒後之銷毀,實例銷毀恰一次 | 完成 | R02 | UD1～UD5、EL9 |
| `input` 去抖動,使用者操作時立即送出最後之內容;切換多筆資料時不寫入另一筆 | 完成 | R03 | UF1～UF6、EL10、EL20～EL23 |
| 建立失敗送出 `error` 事件;建立與銷毀失敗之 console 只有固定文字 | 完成 | R04 | UE1～UE8、UF5、UF6、EL15、EL16 |
| 外部改值後內容恆為最後之 `value`;使用者輸入不重設內容 | 完成 | R05 | UV1～UV14、EL1、EL11～EL14、EL18 |
| 對外事件 `input`、`error`;`settings` 未給時為 `{}` | 完成 | R06 | EL15、EL19 |
| 內建工具列、語系、高度 | 完成(外觀未改) | R06 | EL17、EL19 |

已知限制見規則帳本第 4 節(6 項,皆不修).待辦:無.

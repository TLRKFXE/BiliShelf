## 改动说明 / Summary

<!-- 请简述本次 PR 解决的问题、实现方式及取舍 -->

- 关联 Issue：`Fixes #` / `Closes #` / `Related to #`（如无请删除）

## 影响范围 / Scope

- [ ] Extension background / storage / sync
- [ ] Content script / Popup UI
- [ ] Manager frontend UI
- [ ] Build / CI / Release tooling

## 三端与测试检查 / Verification

- [ ] `node --test extension/tests/*.test.mjs`
- [ ] `node --test frontend/tests/*.test.mjs`
- [ ] `pnpm --dir extension exec tsc --noEmit`
- [ ] `pnpm --dir frontend exec vue-tsc --noEmit`
- [ ] `pnpm run ext:build:all`（Chrome MV3 / Edge MV3 / Firefox MV2）
- [ ] 未破坏 B 站页面原有 DOM 结构（特别是视频页 Vue SSR 水合区域）

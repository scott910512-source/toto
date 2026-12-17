/* desktop-store 서버 코드를 홈어시스턴트 애드온 폴더로 복사한다.
   애드온은 자기 폴더만 보고 빌드되므로 복사본이 필요하다.
   desktop-store/ha-addon.test.mjs 가 둘이 같은지 확인한다. */
import fs from "node:fs";
const FILES = ["server.mjs", "backup.mjs"];
for (const f of FILES) {
  fs.copyFileSync(`desktop-store/${f}`, `desktop-store/ha-addon/${f}`);
  console.log(`✅ desktop-store/${f} → desktop-store/ha-addon/${f}`);
}

import { test, expect } from "@playwright/test";
import { serveVendorLocally } from "./fixtures/offline";
import { stubScript } from "./fixtures/stub";

test("부모 홈에서 사진을 찍고 위치 없는 사진으로 저장한다", async ({ page }, info) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", r => r.fulfill({contentType:"application/javascript", body:stubScript({role:"admin", birthDate:"2026-01-01"})}));
  await page.goto("/app.html");
  const camera = page.getByRole("button", {name:"📷 사진 찍기"});
  await expect(camera).toBeVisible();
  if (info.project.name === "ipad-landscape") {
    expect(await page.locator(".tablet-home").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(2);
  }
  const picker = page.waitForEvent("filechooser");
  await camera.click();
  await (await picker).setFiles("icon-192.png");
  const dialog = page.getByRole("dialog", {name:"📷 사진 업로드"});
  await expect(dialog.getByAltText("선택한 사진 1")).toBeVisible();
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await dialog.getByRole("button",{name:"업로드", exact:true}).click();
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => (window as any).__E2E.calls.some((c:any) => c.op === "upload" && c.path.endsWith("_o.jpg")))).toBeTruthy();
});

test("관람 계정은 빈 가족 앨범에서 올바른 안내를 본다", async ({page}) => {
  await serveVendorLocally(page);
  await page.route("**/supabase-config.js", r => r.fulfill({contentType:"application/javascript", body:stubScript({role:"gallery_only",photos:0,privatePhotos:0})}));
  await page.goto("/app.html");
  await expect(page.getByText("가족이 올린 사진이 여기에 보여요.", {exact:false})).toBeVisible();
  await expect(page.getByRole("button",{name:"사진 업로드"})).toHaveCount(0);
});

test("두 번째 사진이 실패하면 남은 사진만 다시 올린다", async ({page}) => {
  await serveVendorLocally(page);
  let stub = stubScript({role:"admin",birthDate:"2026-01-01"});
  const hook = "upload: function (p, f) {";
  expect(stub).toContain(hook);
  stub = stub.replace(hook, hook + ' if (/_o[.]/.test(p) && (window.__attempt = (window.__attempt || 0) + 1) === 2) return Promise.resolve({error:{message:"연결 끊김"}}); ');
  await page.route("**/supabase-config.js", r => r.fulfill({contentType:"application/javascript",body:stub}));
  await page.goto("/app.html#/gallery");
  await page.getByRole("button",{name:"사진 업로드"}).click();
  const dlg = page.getByRole("dialog");
  await dlg.locator("input[multiple]").setInputFiles(["icon-192.png", "icon-512.png"]);
  await dlg.getByRole("button",{name:"업로드",exact:true}).click();
  await dlg.getByRole("button",{name:"남은 사진 다시 올리기 (1장)"}).click();
  await expect(dlg).not.toBeVisible();
  expect(await page.evaluate(() => (window as any).__E2E.calls.filter((c:any) => c.op==="insert" && c.t==="media").length)).toBe(2);
});

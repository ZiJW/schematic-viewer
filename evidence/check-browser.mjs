import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const browser = await chromium.launch({
	executablePath: process.env.CHROME_PATH ??
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	headless: true,
	args: [
		"--disable-background-networking",
		"--disable-sync",
		"--no-first-run",
		"--disable-component-update",
	],
});
const results = {};
try {
	console.log("Local Chrome", browser.version());
	for (const [mode, viewport] of [
		["desktop", { width: 1160, height: 750 }],
		["mobile", { width: 390, height: 800 }],
	]) {
		for (const repo of ["baseline", "schematic-viewer"]) {
			const page = await browser.newPage({
				viewport,
				hasTouch: mode === "mobile",
				isMobile: mode === "mobile",
			});
			page.setDefaultTimeout(7000);
			const errors = [];
			page.on("pageerror", (error) => {
				console.error(error);
				errors.push(error.message);
			});
			await page.route("**/*", async (route) => {
				if (route.request().url() === "http://local.test/")
					return route.fulfill({
						status: 200,
						contentType: "text/html",
						body: '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script src="/fixture.js"></script></body></html>',
					});
				if (route.request().url() === "http://local.test/fixture.js")
					return route.fulfill({
						status: 200,
						contentType: "application/javascript",
						body: readFileSync(resolve("evidence", repo + "-render.js")),
					});
				return route.abort();
			});
			await page.goto("http://local.test/");
			await page
				.locator("[data-schematic-net-label-id]")
				.first()
				.waitFor({ state: "attached" });
			const trigger = page.getByRole("button", { name: "Search schematic" });
			if (mode === "mobile") await trigger.tap();
			else await trigger.click();
			const input = page.getByLabel("Search components and nets");
			const rows = page.locator("[data-search-result-id]");
			const screens = [];
			for (const [term, id, expected] of [
				["AC_N", 0, ["J1.pin2", "J2.pin2", "PS1.pin1"]],
				["AC_L_SWITCHED", 3, ["K1.pin7", "K1.pin8", "J2.pin1"]],
			]) {
				await input.fill(term);
				await page
					.locator('[data-search-result-id="schematic_net_label_' + id + '"]')
					.waitFor();
				await page.evaluate(() => document.fonts.ready);
				const labels = await rows.evaluateAll((els) =>
					els.map((el) => ({
						id: el.dataset.searchResultId,
						text: el.innerText.replaceAll("\n", " "),
						clipped: [...el.querySelectorAll("span")].filter(
							(s) =>
								s.childElementCount === 0 &&
								s.offsetWidth > 0 &&
								s.scrollWidth > s.clientWidth + 1,
						).length,
					})),
				);
				console.log(repo, mode, term, labels);
				assert.equal(labels.length, 3);
				assert.deepEqual(
					labels.map((e) => e.id),
					[0, 1, 2].map((i) => "schematic_net_label_" + (i + id)),
				);
				assert.ok(labels.every((e) => !e.clipped));
				if (repo === "baseline")
					assert.ok(labels.every((e) => !e.text.includes("Connected to")));
				else
					assert.deepEqual(
						labels.map((e) => e.text),
						expected.map((pin) => term + " Connected to " + pin),
					);
				const reference = resolve(
					"evidence",
					repo + "-" + mode + "-" + term + ".png",
				);
				const png = await page.screenshot({ animations: "disabled" });
				const matches = png.equals(readFileSync(reference));
				console.log("Matches PNG snapshot:", matches, repo, mode, term);
				if (process.env.PIXEL_CHECK !== "0") assert.ok(matches, reference);
				screens.push({ term, labels });
			}
			const selected = [];
			for (let i = 0; i < 3; i++) {
				const row = rows.nth(i);
				if (mode === "mobile") await row.tap();
				else await row.click();
				const destination = "schematic_net_label_" + (i + 3);
				await page
					.locator(
						'.schematic-search-match[data-schematic-net-label-id="' +
							destination +
							'"]',
					)
					.first()
					.waitFor({ state: "attached" });
				await page.waitForTimeout(650);
				const aim = await page.evaluate((destination) => {
					const selected = document.querySelector(
						'.schematic-search-match[data-schematic-net-label-id="' +
							destination +
							'"]',
					);
					const svg = selected?.closest("svg");
					return {
						viewport: [innerWidth, innerHeight],
						transform: getComputedStyle(svg.parentElement).transform,
						svg: svg.getBoundingClientRect().toJSON(),
					};
				}, destination);
				console.log("target geometry", aim);
				const box = await page
					.locator(
						'.schematic-search-match[data-schematic-net-label-id="' +
							destination +
							'"]',
					)
					.first()
					.boundingBox();
				console.log(destination, box);
				assert.ok(box);
				const centered =
					Math.abs(box.x + box.width / 2 - viewport.width / 2) < 4 &&
					Math.abs(box.y + box.height / 2 - viewport.height / 2) < 4;
				if (!centered) assert.equal(mode, "mobile");
				if (mode === "desktop") assert.ok(centered);
				selected.push({ destination, box, centered, aim });
			}
			assert.deepEqual(errors, []);
			results[repo + "-" + mode] = { screens, selected };
			await page.close();
		}
	}
	for (const mode of ["desktop", "mobile"]) {
		const before = results["baseline-" + mode].selected;
		const after = results["schematic-viewer-" + mode].selected;
		for (let i = 0; i < before.length; i++) {
			assert.equal(before[i].destination, after[i].destination);
			assert.equal(before[i].centered, after[i].centered);
			for (const k of ["x", "y", "width", "height"])
				assert.ok(Math.abs(before[i].box[k] - after[i].box[k]) < 1);
		}
	}
	writeFileSync(
		"evidence/browser-confirmed.json",
		JSON.stringify(results, null, 2),
	);
} finally {
	await browser.close();
}

#!/usr/bin/env python3
"""Exercise chart picking, gestures and the weekly dashboard in Chromium."""

import base64
import json
import os
from playwright.sync_api import sync_playwright, expect
from shots import serve, WWW, ROOT

OFF_PRODUCT = {
    "status": 1,
    "code": "7038010002151",
    "product": {
        "code": "7038010002151",
        "product_name": "Skummet melk",
        "product_name_no": "Fettfri Skummet Melk",
        "brands": "Tine sa",
        "quantity": "1000 ml",
        "nutriments": {
            "energy-kcal_100g": 34,
            "proteins_100g": 3.6,
            "fat_100g": 0.1,
            "carbohydrates_100g": 4.7,
            "sugars_100g": 4.7,
            "saturated-fat_100g": 0.1,
            "sodium_100g": 0.039,
            "calcium_100g": 0.12,
            "vitamin-b12_100g": 4.4e-07,
        },
    },
}
NOT_FOUND = {"status": 0, "status_verbose": "no code or invalid code"}

# A 1x1 PNG, so the page really decodes a photo before the mocked AI answers.
PNG_1x1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")

AI_LABEL = {"choices": [{"message": {"content": json.dumps({
    "product_name": "Skummet melk", "basis": "per_100g", "serving_grams": None,
    "kcal": 34, "protein_g": 3.6, "fat_g": 0.1, "carbs_g": 4.7, "fiber_g": None,
    "sugars_g": 4.7, "sat_fat_g": 0.1, "sodium_mg": 39, "calcium_mg": 120,
    "vitamin_b12_mcg": 0.44, "potassium_mg": None, "iron_mg": None,
    "magnesium_mg": None, "zinc_mg": None, "vitamin_a_mcg": None,
    "vitamin_c_mg": None, "vitamin_d_mcg": None, "vitamin_e_mg": None,
    "vitamin_k_mcg": None, "folate_mcg": None, "omega3_g": None,
    "cholesterol_mg": None})}}]}
AI_FOOD = {"choices": [{"message": {"content": json.dumps({"scale_grams": None, "items": [
    {"name": "Toast", "grams": 60, "kcal_per_100g": 250, "protein_per_100g": 8,
     "fat_per_100g": 3, "carbs_per_100g": 48, "fiber_per_100g": 3,
     "confidence": "medium", "note": ""}]})}}]}
# The same food on a kitchen scale: the model still guesses 60 g, but the
# display reads 250 g and the reading wins.
AI_FOOD_SCALE = {"choices": [{"message": {"content": json.dumps({"scale_grams": 250, "items": [
    {"name": "Toast", "grams": 60, "kcal_per_100g": 250, "protein_per_100g": 8,
     "fat_per_100g": 3, "carbs_per_100g": 48, "fiber_per_100g": 3,
     "confidence": "high", "note": "weight read from the scale"}]})}}]}
# Two foods on one scale: the parts are made to add up to the reading.
AI_FOOD_SCALE_TWO = {"choices": [{"message": {"content": json.dumps({"scale_grams": 300, "items": [
    {"name": "Toast", "grams": 60, "kcal_per_100g": 250, "protein_per_100g": 8,
     "fat_per_100g": 3, "carbs_per_100g": 48, "fiber_per_100g": 3,
     "confidence": "high", "note": ""},
    {"name": "Butter", "grams": 20, "kcal_per_100g": 740, "protein_per_100g": 1,
     "fat_per_100g": 82, "carbs_per_100g": 1, "fiber_per_100g": 0,
     "confidence": "high", "note": ""}]})}}]}


def point(page, selector, fraction=0.5):
    return page.locator(selector).evaluate("""(path, fraction) => {
        const p = path.getPointAtLength(path.getTotalLength() * fraction);
        const screen = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM());
        return {x: screen.x, y: screen.y};
    }""", fraction)


def tap_line(page, selector, fraction=0.5):
    p = point(page, selector, fraction)
    page.touchscreen.tap(p["x"], p["y"])


def main():
    os.makedirs(os.path.join(ROOT, "preview/shots"), exist_ok=True)
    server = serve(WWW, 0)
    errors = []
    try:
        with sync_playwright() as p:
            exe = os.path.expanduser("~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome")
            browser = p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
            page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
            page.on("pageerror", lambda error: errors.append(str(error)))
            off_requests = []
            ai_requests = []
            # meal photos are answered in turn: an estimate, then one food on a
            # scale, then two foods on a scale
            meal_replies = [AI_FOOD, AI_FOOD_SCALE, AI_FOOD_SCALE_TWO]

            def handle_off(route):
                off_requests.append(route.request.url)
                if "7038010002151" in route.request.url:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(OFF_PRODUCT))
                else:
                    # the real service answers 404 for an unknown barcode
                    route.fulfill(status=404, content_type="application/json", body=json.dumps(NOT_FOUND))

            def handle_ai(route):
                body = json.loads(route.request.post_data or "{}")
                system = (body.get("messages") or [{}])[0].get("content", "")
                ai_requests.append(system)
                if "nutrition label" in system:
                    payload = AI_LABEL
                else:
                    payload = meal_replies.pop(0) if meal_replies else AI_FOOD
                route.fulfill(status=200, content_type="application/json",
                              body=json.dumps(payload))

            page.route("https://world.openfoodfacts.org/api/v2/product/**", handle_off)
            page.route("https://openrouter.ai/api/v1/chat/completions", handle_ai)
            # stand in for the Android bridge and the live camera stream
            page.add_init_script("""
                window.__nativeBarcode = "";
                window.__frameBarcode = "";
                window.__frameCalls = 0;
                window.__badFrame = false;
                window.__mediaFail = "";
                window.__scanCalls = 0;
                window.AndroidApp = window.AndroidApp || {};
                window.AndroidApp.decodeBarcode = function () { return window.__nativeBarcode || ""; };
                window.AndroidApp.decodeImageBase64 = function (data) {
                    window.__frameCalls++;
                    if (String(data).indexOf("data:image/jpeg") !== 0) {
                        window.__badFrame = true;
                        return "";
                    }
                    return window.__frameBarcode || "";
                };
                window.AndroidApp.startScan = function () {
                    window.__scanCalls++;
                    return "ok";
                };
                window.__streams = [];
                var keepFake = [];
                if (navigator.mediaDevices) {
                    navigator.mediaDevices.getUserMedia = function () {
                        if (window.__mediaFail) return Promise.reject({ name: window.__mediaFail });
                        var c = document.createElement("canvas");
                        c.width = 320; c.height = 240;
                        var x = c.getContext("2d");
                        x.fillStyle = "#fff"; x.fillRect(0, 0, 320, 240);
                        x.fillStyle = "#000"; x.fillRect(90, 50, 140, 140);
                        keepFake.push(c);
                        var s = c.captureStream(5);
                        window.__streams.push(s);
                        return Promise.resolve(s);
                    };
                }
            """)
            page.goto("http://127.0.0.1:%s" % server.server_address[1], wait_until="networkidle")
            page.wait_for_function("Store.get().trend.length > 0")

            # QR payloads in several encodings resolve to the same GTIN; plain
            # links and bad check digits are ignored, and GTIN forms cross-match.
            extracted = page.evaluate("""() => [
                "7038010002151",
                "07038010002151",
                "0107038010002151",
                "010703801000215110BATCH123",
                "]Q30107038010002151",
                "(01) 07038010002151",
                "https://id.gs1.no/01/07038010002151/10/LOT7",
                "https://id.gs1.no/01/07038010002151",
                "https://www.example.no/product/7038010002151?utm_source=qr",
                "https://world.openfoodfacts.org/product/7038010002151",
                "GTIN: 7038010002151",
                "https://www.tine.no/produkter/skummet-melk",
                "7038010002152",
                "",
            ].map(v => Barcode.extractCode(v))""")
            assert extracted[:11] == ["7038010002151", "07038010002151",
                                      "07038010002151", "07038010002151",
                                      "07038010002151", "07038010002151",
                                      "07038010002151", "07038010002151",
                                      "7038010002151", "7038010002151",
                                      "7038010002151"], extracted
            assert extracted[11:] == ["", "", ""], extracted
            candidates = page.evaluate("""() => ({
                upc: Barcode.candidateCodes("036000291452"),
                gtin14: Barcode.candidateCodes("07038010002151"),
                ean8: Barcode.candidateCodes("96385074"),
            })""")
            assert candidates["upc"] == ["036000291452", "0036000291452"], candidates
            assert candidates["gtin14"] == ["07038010002151", "7038010002151"], candidates
            assert candidates["ean8"] == ["96385074", "0000096385074"], candidates
            page.evaluate("""() => {
                const s = Store.get();
                s.trend = Array.from({length: 60}, (_, i) => ({date: UI.addDays('2026-10-01', i), kg: 65}));
                s.weighIns = s.trend.filter((_, i) => i % 2 === 0).map(p => ({date: p.date, kg: 75}));
                App.selectTab('weight');
            }""")
            assert page.get_by_text("Open full screen", exact=True).count() == 0
            tap_line(page, "#panel-weight .trendline")
            expect(page.locator(".chart-selection .value")).to_have_text("65.0 kg")
            expect(page.locator(".chart-selection .detail")).to_contain_text("Trend")
            assert page.get_by_role("button", name="1 month", exact=True).count() == 0
            assert page.locator(".fullscreen").evaluate("e => e.scrollHeight <= e.clientHeight + 1")
            assert page.locator(".fullscreen .chartbox").bounding_box()["height"] > 400
            page.wait_for_function("document.querySelector('.fullscreen svg').viewBox.baseVal.height !== 780")
            tap_line(page, ".fullscreen .rawline")
            expect(page.locator(".chart-selection .value")).to_have_text("75.0 kg")
            expect(page.locator(".chart-selection .detail")).to_contain_text("Scale reading")
            expect(page.locator(".dot-scale-sel")).to_have_count(1)
            tap_line(page, ".fullscreen .trendline")
            expect(page.locator(".chart-selection .value")).to_have_text("65.0 kg")
            expect(page.locator(".dot-trend-sel")).to_have_count(1)

            # Keyboard users can reach the same samples and switch between lines.
            page.locator(".fullscreen .chartbox").focus()
            page.keyboard.press("ArrowDown")
            expect(page.locator(".chart-selection .value")).to_have_text("75.0 kg")
            before = page.locator(".chart-selection").inner_text()
            page.keyboard.press("ArrowLeft")
            assert before != page.locator(".chart-selection").inner_text()

            # Range changes and zoom still map taps to the correct rendered line.
            page.locator(".fullscreen input[type=range]").evaluate("""el => {
                el.value = 100;
                el.dispatchEvent(new Event('input', {bubbles: true}));
            }""")
            expect(page.locator(".chart-selection .value")).to_have_text("65.0 kg")
            page.get_by_role("button", name="zoom in", exact=True).click()
            tap_line(page, ".fullscreen .rawline", 0.3)
            expect(page.locator(".chart-selection .value")).to_have_text("75.0 kg")

            # A drag ending over another sample must not become a tap.
            before = page.locator(".chart-selection").inner_text()
            start = point(page, ".fullscreen .trendline", 0.4)
            page.mouse.move(start["x"], start["y"])
            page.mouse.down()
            page.mouse.move(start["x"] + 70, start["y"], steps=12)
            page.mouse.up()
            assert before == page.locator(".chart-selection").inner_text()
            touch = page.context.new_cdp_session(page)
            touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [start]})
            touch.send("Input.dispatchTouchEvent", {"type": "touchCancel", "touchPoints": []})
            assert before == page.locator(".chart-selection").inner_text()
            page.keyboard.press("Escape")
            expect(page.locator(".fullscreen")).to_have_count(0)
            expect(page.locator("#panel-weight .chartbox")).to_be_focused()
            page.keyboard.press("Enter")
            expect(page.locator(".fullscreen")).to_have_count(1)
            page.get_by_role("button", name="Close", exact=True).click()

            # Empty and single-point histories remain operable.
            for count in (0, 1):
                page.evaluate("""count => {
                    Store.get().trend = count ? [{date: '2026-10-01', kg: 65}] : [];
                    Store.get().weighIns = [];
                    App.selectTab('weight');
                }""", count)
                page.locator("#panel-weight .chartbox").press("Enter")
                page.get_by_role("button", name="zoom in", exact=True).click()
                page.get_by_role("button", name="zoom out", exact=True).click()
                if count:
                    page.locator(".fullscreen .chartbox").press("Enter")
                    expect(page.locator(".chart-selection .value")).to_have_text("65.0 kg")
                else:
                    expect(page.locator("#fs-readout")).to_have_text("No weight data in this window.")
                page.get_by_role("button", name="Close", exact=True).click()

            # Missing and explicitly untracked days never dilute averages.
            page.evaluate("""() => {
                const start = UI.weekStart(UI.todayISO());
                for (let i = 0; i < 7; i++) Store.get().days[UI.addDays(start, i)] = {items: []};
                Store.addItem(start, {name: 'Test meal', kcal: 2800, protein: 100, fat: 60, carbs: 300});
                const excluded = UI.addDays(start, 1);
                Store.addItem(excluded, {name: 'Excluded meal', kcal: 900, protein: 20, fat: 10, carbs: 90});
                Store.setDayFields(excluded, {untracked: true});
                App.selectTab('today');
            }""")
            # Missing and explicitly untracked days never dilute the averages.
            # A whole week is seeded empty, one day gets a meal and one day is
            # marked not tracked; the card averages the one completed day only.
            page.evaluate("""() => {
                const start = UI.addDays(UI.weekStart(UI.todayISO()), -7);
                for (let i = 0; i < 7; i++) Store.get().days[UI.addDays(start, i)] = {items: []};
                Store.addItem(start, {name: 'Test meal', kcal: 2800, protein: 100, fat: 60, carbs: 300});
                const excluded = UI.addDays(start, 1);
                Store.addItem(excluded, {name: 'Excluded meal', kcal: 900, protein: 20, fat: 10, carbs: 90});
                Store.setDayFields(excluded, {untracked: true});
                App.view.date = UI.addDays(start, 3);
                App.selectTab('today');
            }""")
            trends = page.locator(".trends")
            # the target comes from whatever program row is live that day, so
            # read it rather than hardcoding one
            protein_target = page.evaluate("Math.round(Store.targetsFor(App.view.date).protein)")
            expect(trends.locator(".trend-tracked")).to_contain_text("1 of 7 days tracked")
            expect(trends.locator(".trend-protein .reading")).to_have_text("100 of %d g" % protein_target)
            expect(trends.locator(".trend-protein .counts")).to_contain_text("1 below")
            # the untracked run is drawn as dashes, never as a zero
            expect(trends.locator(".trend-missing")).to_have_count(1)
            expect(trends.locator(".trend-range")).to_contain_text("dashes are not tracked")
            assert trends.locator(".trend-key").inner_text().strip() == ""
            # the month view smooths the same days into one EMA line per macro
            trends.locator("select").select_option("month")
            expect(trends.locator("h2")).to_have_text("Monthly averages")
            expect(trends.locator(".trend-key")).to_contain_text("0.30 EMA")
            expect(trends.locator(".trend-range")).to_contain_text("December")
            expect(trends.locator(".trend-protein .reading")).to_contain_text("of %d g" % protein_target)
            trends.locator("select").select_option("week")
            expect(trends.locator("h2")).to_have_text("Weekly averages")
            page.evaluate("App.view.date = UI.todayISO(); App.selectTab('today')")

            # The page's own live preview: frames decode by themselves and open
            # the found product without a shutter press or file chooser. The
            # shell's own camera screen is stood down for this part.
            page.evaluate("delete window.AndroidApp.startScan")
            page.evaluate("window.__frameBarcode = '7038010002151'")
            page.get_by_role("button", name="Scan barcode", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            assert page.evaluate("window.__frameCalls") > 0
            assert page.evaluate("window.__badFrame") is False
            # the live preview is released as soon as a product is recognized
            assert page.evaluate("window.__streams.length > 0 && "
                "window.__streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))")
            expect(page.get_by_label("product name")).to_have_value("Tine sa Fettfri Skummet Melk")
            expect(page.locator(".sheetwrap")).to_contain_text("Open Food Facts")
            expect(page.locator(".sheetwrap a")).to_have_attribute(
                "href", "https://world.openfoodfacts.org/product/7038010002151")
            # One dimming layer per overlay, and none left behind: a stray one
            # would sit over the whole app and swallow every tap.
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 1
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 1
            # The sheet takes focus itself, so a screen reader reads the title and
            # the table before the buttons; the page and tab bar behind it are
            # hidden and inert while it is open.
            active = page.evaluate("""() => { const a = document.activeElement;
                return a.tagName + '.' + (a.className || '') + ' [' +
                    (a.getAttribute('aria-label') || (a.textContent || '').trim().slice(0, 24)) + ']'; }""")
            assert page.evaluate("document.activeElement.classList.contains('sheetwrap')"), active
            expect(page.locator(".tabbar")).to_have_attribute("aria-hidden", "true")
            expect(page.locator(".tabbar")).to_have_attribute("inert", "")
            expect(page.locator("#app")).to_have_attribute("aria-hidden", "true")
            page.get_by_role("button", name="Save and log", exact=True).click()
            expect(page.locator("#numpad-title")).to_have_text("Tine sa Fettfri Skummet Melk")
            # A scanned product starts at 100 g and can be changed freely.
            expect(page.locator("#numpad-value")).to_have_text("100")
            # The keypad reads its value out in words, not "grams in grams".
            expect(page.locator("#numpad-value")).to_have_attribute(
                "aria-label", "amount in grams")
            assert page.evaluate("document.activeElement.classList.contains('sheet')")
            # The product sheet stayed open under the pad, so its numbers can
            # still be read: one dimming layer, the table, and the pad over it.
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            expect(page.locator(".sheetwrap table")).to_contain_text("Energy (kcal)")
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 1
            expect(page.locator(".numpad-preview")).to_contain_text("34 kcal")
            # Scrolling the food folds the keys away to a footer with the grams
            # and Log; the grams there open the keys again.
            page.locator(".sheetwrap").evaluate(
                "el => { el.scrollTop = 40; el.dispatchEvent(new Event('scroll')); }")
            expect(page.locator(".numpad-min")).to_be_visible()
            expect(page.locator(".numpad-min .min-open")).to_contain_text("100 g")
            expect(page.locator(".numpad")).to_be_hidden()
            assert page.evaluate("document.activeElement.classList.contains('min-open')")
            expect(page.locator(".sheetwrap table")).to_be_visible()
            page.get_by_role("button", name="change the grams, opens the number pad",
                             exact=True).click()
            expect(page.locator(".numpad-min")).to_be_hidden()
            expect(page.locator(".numpad")).to_be_visible()
            page.get_by_role("button", name="add 50 grams", exact=True).click()
            expect(page.locator("#numpad-value")).to_have_text("150")
            saved = page.evaluate(
                "Store.get().foods.filter(f => f.barcode === '7038010002151')[0]")
            assert saved["name"] == "Tine sa Fettfri Skummet Melk", saved
            assert saved["source"] == "openfoodfacts", saved
            assert saved["per100"]["kcal"] == 34 and saved["per100"]["protein"] == 3.6, saved
            assert saved["per100"]["sodium"] == 39 and saved["per100"]["calcium"] == 120, saved
            assert saved["per100"]["b12"] == 0.44, saved
            assert len(off_requests) == 1, off_requests
            page.get_by_role("button", name="cancel and go back", exact=True).click()
            # The sheet is still open, so the page behind it stays hidden; only
            # when the last overlay goes does everything come back.
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            assert page.evaluate("document.getElementById('app').hasAttribute('aria-hidden')")
            page.get_by_role("button", name="Cancel", exact=True).last.click()
            assert page.evaluate("!document.getElementById('app').hasAttribute('aria-hidden')")
            assert page.evaluate("!document.querySelector('.tabbar').hasAttribute('inert')")
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 0

            # A live QR code carrying a GS1 element string resolves to the cached
            # product and shows it with its numbers, then the keypad opens at
            # 100 g; typing replaces that with the weighed grams.
            page.evaluate("window.__frameBarcode = '0107038010002151'")
            page.get_by_role("button", name="Scan barcode", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            expect(page.locator(".sheetwrap")).to_contain_text("From your saved foods")
            expect(page.locator(".sheetwrap table")).to_contain_text("Energy (kcal)")
            page.get_by_role("button", name="Log it", exact=True).click()
            expect(page.locator("#numpad-title")).to_have_text("Tine sa Fettfri Skummet Melk")
            expect(page.locator("#numpad-value")).to_have_text("100")
            assert len(off_requests) == 1, "a cached barcode should not hit the network"
            for digit in ("2", "5", "0"):
                page.locator('.numpad .key:text-is("%s")' % digit).click()
            expect(page.locator("#numpad-value")).to_have_text("250")
            expect(page.locator(".numpad-preview")).to_contain_text("85 kcal")
            page.get_by_role("button", name="save and close number pad", exact=True).click()
            # logging closes the product sheet with the pad
            expect(page.locator(".sheetwrap")).to_have_count(0)
            logged = page.evaluate(
                "Store.dayItems(UI.todayISO()).filter(i => i.foodName === 'Tine sa Fettfri Skummet Melk')[0]")
            assert logged["grams"] == 250 and abs(logged["kcal"] - 85) < 0.01, logged

            # A QR code that is only a marketing link is explained while the
            # scanner stays open; typing an unknown number keeps it in the field.
            page.evaluate("window.__frameBarcode = 'https://www.tine.no/produkter/skummet-melk'")
            page.click("#tab-foods")
            page.get_by_role("button", name="Scan a barcode", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("Scan barcode")
            expect(page.locator(".scanner-video")).to_be_visible()
            expect(page.locator(".scanner-status")).to_contain_text("web link or has no product number")
            page.get_by_role("button", name="Type the number", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("Scan barcode")
            assert page.evaluate("window.__streams.length >= 3 && "
                "window.__streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))")
            page.get_by_label("barcode number").fill("123")
            page.get_by_role("button", name="Look up number", exact=True).click()
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text("8 to 14 digits")
            page.get_by_label("barcode number").fill("0000000000000")
            page.get_by_role("button", name="Look up number", exact=True).click()
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "No product with barcode 0000000000000")
            expect(page.get_by_label("barcode number")).to_have_value("0000000000000")
            page.get_by_role("button", name="Close", exact=True).last.click()
            page.click("#tab-today")

            # If live camera permission is refused, the sheet says so and keeps
            # the photo and typing fallbacks. The photo path still decodes.
            page.evaluate("window.__mediaFail = 'NotAllowedError'")
            page.get_by_role("button", name="Scan barcode", exact=True).click()
            expect(page.locator(".scanner-status")).to_contain_text("Camera access was declined")
            expect(page.get_by_role("button", name="Take a photo instead", exact=True)).to_be_visible()
            expect(page.get_by_role("button", name="Type the number", exact=True)).to_be_visible()
            page.evaluate("window.__mediaFail = ''")
            page.get_by_role("button", name="Cancel", exact=True).click()

            page.evaluate("window.__nativeBarcode = 'https://www.tine.no/produkter/skummet-melk'")
            page.get_by_role("button", name="Scan barcode", exact=True).click()
            with page.expect_file_chooser() as fc_info:
                page.get_by_role("button", name="Take a photo instead", exact=True).click()
            fc_info.value.set_files({"name": "barcode.png", "mimeType": "image/png",
                                     "buffer": b"qr-photo"})
            expect(page.locator(".sheetwrap h2")).to_have_text("Scan barcode")
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "web link or text")
            page.get_by_role("button", name="Close", exact=True).last.click()

            # The shell's camera screen is preferred when it is there: pressing
            # Scan opens it straight away and the page waits for its payload.
            page.evaluate("""() => { window.__scanCalls = 0;
                window.AndroidApp.startScan = function () {
                    window.__scanCalls++;
                    return "ok";
                }; }""")
            off_before = len(off_requests)
            page.get_by_role("button", name="Scan barcode", exact=True).click()
            assert page.evaluate("window.__scanCalls") == 1
            expect(page.locator(".sheetwrap")).to_have_count(0)
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 0

            # The payload that comes back resolves the cached product, shows it
            # with its numbers and only then opens the keypad at 100 g. No
            # network is touched for a known barcode.
            page.evaluate("App.onScanResult('0107038010002151', false, false)")
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            expect(page.locator(".sheetwrap table")).to_contain_text("Protein (g)")
            page.get_by_role("button", name="Log it", exact=True).click()
            expect(page.locator("#numpad-title")).to_have_text("Tine sa Fettfri Skummet Melk")
            expect(page.locator("#numpad-value")).to_have_text("100")
            assert len(off_requests) == off_before, off_requests
            for digit in ("1", "2", "0"):
                page.locator('.numpad .key:text-is("%s")' % digit).click()
            expect(page.locator("#numpad-value")).to_have_text("120")
            page.get_by_role("button", name="cancel and go back", exact=True).click()
            # cancelling the pad leaves the product sheet open; close it
            expect(page.locator(".sheetwrap h2")).to_have_text("Product found")
            page.get_by_role("button", name="Cancel", exact=True).last.click()

            # A QR that is only a link, a refused camera, a cancelled scan and a
            # screen that would not open all end in the number sheet with their
            # own explanation.
            page.click("#tab-foods")
            page.get_by_role("button", name="Scan a barcode", exact=True).click()
            assert page.evaluate("window.__scanCalls") == 2
            page.evaluate("App.onScanResult('https://www.tine.no/produkter/skummet-melk', false, false)")
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "web link or text")
            page.get_by_role("button", name="Scan with camera", exact=True).click()
            page.evaluate("App.onScanResult('', true, false)")
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "Camera access was refused")
            page.get_by_role("button", name="Scan with camera", exact=True).click()
            page.evaluate("App.onScanResult('', false, false)")
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "No barcode or product QR code was read")
            # A camera screen that never opened falls back to the page's own
            # preview, which is still standing (no shell stream here, but the
            # browser detector path is the one under test).
            page.get_by_role("button", name="Scan with camera", exact=True).click()
            page.evaluate("App.onScanResult('', false, true)")
            expect(page.locator(".sheetwrap h2")).to_have_text("Scan barcode")
            expect(page.get_by_role("button", name="Take a photo instead", exact=True)).to_be_visible()
            page.get_by_role("button", name="Cancel", exact=True).click()
            page.click("#tab-today")

            # ---- AI photo. One pill on Today covers a meal and a label; the
            # sheet asks which one, then the model reads the photo.
            page.evaluate("""() => {
                const s = Store.get();
                s.settings.ai.enabled = true;
                s.settings.ai.apiKey = 'test-key';
                Store.save();
                App.selectTab('today');
            }""")
            expect(page.get_by_role("button",
                name="AI photo of a meal or a nutrition label", exact=True)).to_be_visible()
            page.get_by_role("button",
                name="AI photo of a meal or a nutrition label", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("AI photo")
            with page.expect_file_chooser() as fc_info:
                page.get_by_role("button", name="photo of a nutrition label", exact=True).click()
            fc_info.value.set_files({"name": "label.png", "mimeType": "image/png",
                                     "buffer": PNG_1x1})
            expect(page.locator(".sheetwrap h2")).to_have_text("Label read")
            expect(page.get_by_label("product name")).to_have_value("Skummet melk")
            expect(page.locator(".sheetwrap table")).to_contain_text("Energy (kcal)")
            expect(page.locator(".sheetwrap table")).to_contain_text("120")
            assert len(ai_requests) == 1 and "nutrition label" in ai_requests[0], ai_requests
            page.get_by_role("button", name="Save and log", exact=True).click()
            expect(page.locator("#numpad-title")).to_have_text("Skummet melk")
            expect(page.locator("#numpad-value")).to_have_text("0")
            page.get_by_role("button", name="cancel and go back", exact=True).click()
            page.get_by_role("button", name="Cancel", exact=True).last.click()

            # The same pill, a meal this time: the items come back with grams and
            # land in the day when added.
            page.get_by_role("button",
                name="AI photo of a meal or a nutrition label", exact=True).click()
            with page.expect_file_chooser() as fc_info:
                page.get_by_role("button", name="photo of a meal", exact=True).click()
            fc_info.value.set_files({"name": "meal.png", "mimeType": "image/png",
                                     "buffer": PNG_1x1})
            expect(page.locator(".sheetwrap h2")).to_have_text("Found in the photo")
            expect(page.locator(".sheetwrap")).to_contain_text("Toast")
            expect(page.locator(".sheetwrap")).to_contain_text("60 g")
            assert len(ai_requests) == 2 and "meal" in ai_requests[1], ai_requests
            # The keypad opens over the sheet here: two overlays, two layers,
            # and the sheet must still be usable once the keypad closes.
            page.get_by_role("button", name="change grams for Toast", exact=True).click()
            expect(page.locator("#numpad-title")).to_contain_text("Toast")
            # a pad over a sheet adds no dimming of its own: the sheet's stands
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 1
            page.get_by_role("button", name="cancel and go back", exact=True).click()
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 1
            expect(page.locator(".sheetwrap h2")).to_have_text("Found in the photo")
            expect(page.get_by_role("button", name="Add all", exact=True)).to_be_enabled()
            page.get_by_role("button", name="Add all", exact=True).click()
            assert page.evaluate("document.querySelectorAll('.scrim').length") == 0
            toast = page.evaluate(
                "Store.dayItems(UI.todayISO()).filter(i => i.foodName === 'Toast')[0]")
            assert toast["grams"] == 60 and abs(toast["kcal"] - 150) < 0.01, toast

            # The same food photographed on a kitchen scale: the display is read
            # and its number is used, not the model's guess, and the sheet says
            # where the weight came from.
            page.get_by_role("button",
                name="AI photo of a meal or a nutrition label", exact=True).click()
            with page.expect_file_chooser() as fc_info:
                page.get_by_role("button", name="photo of a meal", exact=True).click()
            fc_info.value.set_files({"name": "meal.png", "mimeType": "image/png",
                                     "buffer": PNG_1x1})
            expect(page.locator(".sheetwrap h2")).to_have_text("Found in the photo")
            expect(page.locator(".sheetwrap [role=status]").first).to_contain_text(
                "came from the scale in the photo")
            expect(page.locator(".sheetwrap")).to_contain_text("250 g from the scale")
            page.get_by_role("button", name="Add all", exact=True).click()
            weighed = page.evaluate(
                "Store.dayItems(UI.todayISO()).slice(-1)[0]")
            assert weighed["grams"] == 250 and abs(weighed["kcal"] - 625) < 0.01, weighed

            # Two foods on one scale: the parts are made to add up to the reading
            # in the proportions the model proposed.
            page.get_by_role("button",
                name="AI photo of a meal or a nutrition label", exact=True).click()
            with page.expect_file_chooser() as fc_info:
                page.get_by_role("button", name="photo of a meal", exact=True).click()
            fc_info.value.set_files({"name": "meal.png", "mimeType": "image/png",
                                     "buffer": PNG_1x1})
            expect(page.locator(".sheetwrap h2")).to_have_text("Found in the photo")
            expect(page.locator(".sheetwrap")).to_contain_text("225 g from the scale")
            expect(page.locator(".sheetwrap")).to_contain_text("75 g from the scale")
            # Typing a weight by hand takes that line off the scale.
            page.get_by_role("button", name="change grams for Toast", exact=True).click()
            for digit in ("1", "2", "0"):
                page.locator('.numpad .key:text-is("%s")' % digit).click()
            page.get_by_role("button", name="save and close number pad", exact=True).click()
            row = page.locator(".sheetwrap .rows li").first.inner_text()
            assert "120 g" in row and "from the scale" not in row, row
            page.get_by_role("button", name="Add all", exact=True).click()
            last_two = page.evaluate(
                "Store.dayItems(UI.todayISO()).slice(-2).map(i => [i.foodName, i.grams])")
            assert last_two == [["Toast", 120], ["Butter", 75]], last_two

            # The Foods tab offers the same pill, pinned in the dock; it opens
            # the same sheet.
            page.click("#tab-foods")
            page.get_by_role("button",
                name="New food from a photo, a meal or a nutrition label", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("AI photo")
            page.get_by_role("button", name="Cancel", exact=True).click()
            page.click("#tab-today")

            # ---- the three views of the library, and favourites holding both a
            # recipe and a food. The heart is in the box beside Log on a row, and
            # on the number pad for whatever is being weighed.
            page.click("#tab-foods")
            page.evaluate("""() => {
                Store.addRecipe({name: 'Test stew', servings: 4, parts: [
                    {name: 'Beef', grams: 400, kcal: 800, protein: 80, fat: 40, carbs: 0,
                     per100: {kcal: 200, protein: 20, fat: 10, carbs: 0}}]});
                App.selectTab('foods');
            }""")
            panel = page.locator("#panel-foods")
            favs_view = panel.get_by_role("button", name="Favourites", exact=True)
            recipes_view = panel.get_by_role("button", name="Recipes", exact=True)
            foods_view = panel.get_by_role("button", name="Foods", exact=True)
            # Favourites is the one that opens first. The count is read rather
            # than assumed: an export can arrive with favourites already marked.
            expect(favs_view).to_have_attribute("aria-pressed", "true")
            expect(recipes_view).to_have_attribute("aria-pressed", "false")
            expect(foods_view).to_have_attribute("aria-pressed", "false")
            base_favs = page.evaluate("Store.get().foods.filter(f => f.favourite).length")
            expect(panel).to_contain_text("%d saved · recipes and foods" % base_favs)
            if not base_favs:
                expect(panel).to_contain_text("Nothing saved yet")
            # the Recipes view lists the whole library
            recipes_view.click()
            expect(recipes_view).to_have_attribute("aria-pressed", "true")
            expect(panel).to_contain_text("Test stew")
            # the view counts the ones built here plus the ones imported from an
            # export, so read the total rather than assuming one
            imported = page.evaluate("Store.get().foods.filter(f => f.source === 'recipe').length")
            expect(panel).to_contain_text("%d recipes" % (imported + 1))
            # the kind word leads every row, so a mixed list says which is which
            expect(panel).to_contain_text("recipe · 1 of 4 portions")
            # mark the recipe from its row
            page.get_by_role("button", name="make Test stew a favourite", exact=True).click()
            # the Food library view searches foods, and its rows are labelled too
            foods_view.click()
            expect(foods_view).to_have_attribute("aria-pressed", "true")
            search = page.get_by_label("search foods and recipes")
            search.fill("skummet")
            expect(panel).to_contain_text("food · 34 kcal")
            panel.get_by_role("button",
                name="make Tine sa Fettfri Skummet Melk a favourite", exact=True).click()
            # the search box filters whichever view is showing, so clear it
            search.fill("")
            # both kinds now sit in the Favourites view, one list
            favs_view.click()
            expect(panel).to_contain_text("Test stew")
            expect(panel).to_contain_text("Tine sa Fettfri Skummet Melk")
            expect(panel).to_contain_text("%d saved · recipes and foods" % (base_favs + 2))
            # the heart on the number pad marks whatever is being weighed
            panel.get_by_role("button",
                name="log Tine sa Fettfri Skummet Melk", exact=True).click()
            expect(page.locator("#numpad-title")).to_have_text("Tine sa Fettfri Skummet Melk")
            heart = page.locator(".numpad-head .fav")
            expect(heart).to_have_attribute("aria-pressed", "true")
            heart.click()
            expect(heart).to_have_attribute("aria-pressed", "false")
            heart.click()
            expect(heart).to_have_attribute("aria-pressed", "true")
            page.get_by_role("button", name="cancel and go back", exact=True).click()
            # taking a mark off, from the Favourites list itself
            page.get_by_role("button", name="remove Test stew from favourites", exact=True).click()
            expect(panel).not_to_contain_text("Test stew")
            expect(panel).to_contain_text("%d saved · recipes and foods" % (base_favs + 1))
            assert page.evaluate("Store.get().foods.filter(f => f.favourite).length") == base_favs + 1
            assert page.evaluate("Store.get().recipes.filter(r => r.favourite).length") == 0

            # ---- the pinned dock. The ways to add are in the tab bar, not at the
            # end of the list, and the page clears one measured height.
            page.evaluate("App.selectTab('foods')")
            dock = page.locator("#dock")
            expect(dock).to_be_visible()
            expect(dock.get_by_role("button", name="Scan a barcode", exact=True)).to_be_visible()
            expect(dock.get_by_role("button", name="New recipe", exact=True)).to_be_visible()
            expect(dock.get_by_role("button", name="More ways to add", exact=True)).to_be_visible()
            foot_foods = page.evaluate(
                "parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--foot'))")
            dock.get_by_role("button", name="More ways to add", exact=True).click()
            expect(page.locator(".sheetwrap h2")).to_have_text("More ways to add")
            expect(page.get_by_role("button", name="Look up a food by name", exact=True)).to_be_visible()
            expect(page.get_by_role("button", name="New food per 100 g", exact=True)).to_be_visible()
            page.get_by_role("button", name="Close", exact=True).click()
            # Weight carries Log weight in the same bar, so it never scrolls away
            page.evaluate("App.selectTab('weight')")
            expect(dock.get_by_role("button", name="Log weight", exact=True)).to_be_visible()
            foot_weight = page.evaluate(
                "parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--foot'))")
            assert foot_foods > foot_weight > 0, (foot_foods, foot_weight)
            # and no other tab keeps a dock
            page.evaluate("App.selectTab('today')")
            expect(dock).to_be_hidden()
            search = page.get_by_label("search foods and recipes")
            page.click("#tab-foods")
            search.fill("")
            page.click("#tab-today")

            for width in (320, 390, 412):
                for scale in (1, 1.3):
                    page.set_viewport_size({"width": width, "height": 844})
                    page.evaluate("App.selectTab('settings')")
                    page.get_by_role("button", name="Normal" if scale == 1 else "Largest", exact=True).click()
                    page.click("#tab-today")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, scale)
                    assert page.locator(".trends").evaluate("e => e.scrollWidth <= e.clientWidth + 1"), (width, scale)
                    gap = page.evaluate("""() => {
                        const group = document.querySelector('.food-actions .three').getBoundingClientRect();
                        const quick = document.querySelector('.food-actions > button').getBoundingClientRect();
                        return quick.top - group.bottom;
                    }""")
                    assert gap >= 10, gap
                    # Log food takes the whole first row, Scan barcode and AI
                    # share the row under it, Quick kcal comes last
                    tops = page.evaluate("""() => Array.from(
                        document.querySelectorAll('.food-actions .three .btn'))
                        .map(b => Math.round(b.getBoundingClientRect().top))""")
                    assert len(tops) == 3 and tops[0] < tops[1] == tops[2], tops
                    quick = page.evaluate("""() => Math.round(
                        document.querySelector('.food-actions > .btn').getBoundingClientRect().top)""")
                    assert quick > tops[1], (quick, tops)
                    # the date row keeps both arrows on the day's own line,
                    # however long the day name is
                    centres = page.evaluate("""() => Array.from(
                        document.querySelectorAll('#panel-today .date-row > *'))
                        .map(b => { const r = b.getBoundingClientRect();
                            return Math.round(r.top + r.height / 2); })""")
                    assert len(centres) >= 3, centres
                    assert max(centres) - min(centres) <= 3, centres
            page.locator(".trends").scroll_into_view_if_needed()
            page.screenshot(path=os.path.join(ROOT, "preview/shots/mobile-week-large.png"))
            page.evaluate("App.selectTab('weight')")
            page.locator("#panel-weight .chartbox").click()
            assert page.locator(".fullscreen").evaluate("e => e.scrollHeight <= e.clientHeight + 1")
            assert page.locator(".fullscreen .chartbox").bounding_box()["height"] > 300
            page.get_by_role("button", name="Close", exact=True).click()
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print("Passed: line picking, keyboard access, zoom, drag, empty histories, week and month trends, barcode scanning, AI photos, favourites and large-text layouts.")


if __name__ == "__main__":
    main()

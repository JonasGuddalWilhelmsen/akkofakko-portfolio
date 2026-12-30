/* Barcode decoding and product lookup.

   Decoding happens in the Android shell (ZXing on the captured photo) with the
   browser's BarcodeDetector as a fallback. Linear product barcodes, QR codes
   and Data Matrix labels are all read; the payload can be plain digits, a GS1
   element string or a GS1 Digital Link URL, and is reduced to a GTIN here. The
   number is then looked up in Open Food Facts, an open database of Norwegian
   and international packaged foods, and everything is converted to per 100 g
   so the app can keep logging in grams. Looked-up foods are saved in the local
   foods list, barcode and all, so scanning the same package again works
   offline. */
"use strict";

var Barcode = (function () {
  var API = "https://world.openfoodfacts.org/api/v2/product/";
  var FIELDS = [
    "code", "product_name", "product_name_no", "product_name_en", "generic_name",
    "abbreviated_product_name", "brands", "quantity", "serving_size",
    "nutriments"
  ].join(",");

  function normalize(raw) {
    return String(raw === null || raw === undefined ? "" : raw).replace(/\D/g, "");
  }

  function valid(raw) {
    var code = normalize(raw);
    return code.length >= 8 && code.length <= 14;
  }

  /* GS1 check digit: the last digit proves the run is a real GTIN and not a
     price, a year or an order number picked up from a QR web link. */
  function gs1Valid(digits) {
    if (!/^\d+$/.test(digits)) return false;
    if ([8, 12, 13, 14].indexOf(digits.length) === -1) return false;
    if (/^0+$/.test(digits)) return false;
    var sum = 0, weight = 3;
    for (var i = digits.length - 2; i >= 0; i--) {
      sum += Number(digits.charAt(i)) * weight;
      weight = weight === 3 ? 1 : 3;
    }
    return (10 - (sum % 10)) % 10 === Number(digits.charAt(digits.length - 1));
  }

  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  /* Pull a product number out of whatever the code carried:
       - plain EAN/UPC digits
       - a GS1 element string: 01 + GTIN-14, (01)GTIN, optional ]Q3/]d2 prefix
       - a GS1 Digital Link: https://id.gs1.no/01/GTIN...
       - a URL with ?gtin= / ?ean= / ?barcode= or /product/GTIN
       - free text that contains a valid GTIN
     A plain web link with no GTIN returns "". */
  function extractCode(raw) {
    var text = String(raw === null || raw === undefined ? "" : raw).trim();
    if (!text) return "";
    var body = text.replace(/^\][A-Za-z]\d/, "").replace(/^[\u001d\s]+/, "");
    if (/^\d{8,14}$/.test(body) && gs1Valid(body)) return body;

    var ai = body.match(/^01(\d{14})/) ||
      body.match(/^\(01\)\s*(\d{14})/) ||
      body.match(/(?:^|\u001d)01(\d{14})/);
    if (ai && gs1Valid(ai[1])) return ai[1];
    var paren = text.match(/\(01\)\s*(\d{8,14})/);
    if (paren && gs1Valid(paren[1])) return paren[1];

    var urlText = safeDecode(text);
    var patterns = [
      /\/01\/(\d{8,14})(?=[\/?#&]|$)/i,
      /[?&](?:01|gtin|ean|ean13|upc|barcode)=(\d{8,14})(?=&|#|$)/i,
      /\/product\/(\d{8,14})(?=[\/?#]|$)/i
    ];
    for (var i = 0; i < patterns.length; i++) {
      var hit = urlText.match(patterns[i]);
      if (hit && gs1Valid(hit[1])) return hit[1];
    }

    var runs = urlText.match(/\d+/g) || [];
    var preferred = null, wide = null;
    for (var j = 0; j < runs.length; j++) {
      var token = runs[j];
      if (token.length < 8 || token.length > 14 || !gs1Valid(token)) continue;
      if (token.length === 14) { if (!wide) wide = token; }
      else if (!preferred) preferred = token;
    }
    return preferred || wide || "";
  }

  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "string") v = v.replace(",", ".");
    var n = Number(v);
    return isNaN(n) || !isFinite(n) ? null : n;
  }

  function pick(nutr, names) {
    for (var i = 0; i < names.length; i++) {
      var v = num(nutr[names[i]]);
      if (v !== null) return v;
    }
    return null;
  }

  function scaled(nutr, names, factor) {
    var v = pick(nutr, names);
    return v === null ? null : UI.round(v * factor, 3);
  }

  /* Open Food Facts stores every nutriment in grams per 100 g. The app keeps
     sodium and the minerals in mg, vitamins in mcg, and macros in grams. */
  function buildPer100(nutr) {
    var kcal = pick(nutr, ["energy-kcal_100g"]);
    if (kcal === null) {
      var kj = pick(nutr, ["energy-kj_100g", "energy_100g"]);
      if (kj !== null) kcal = kj / 4.184;
    }
    var per100 = {
      kcal: kcal === null ? null : UI.round(kcal, 1),
      protein: scaled(nutr, ["proteins_100g"], 1),
      fat: scaled(nutr, ["fat_100g"], 1),
      carbs: scaled(nutr, ["carbohydrates_100g"], 1),
      fiber: scaled(nutr, ["fiber_100g"], 1),
      sugars: scaled(nutr, ["sugars_100g"], 1),
      satFat: scaled(nutr, ["saturated-fat_100g"], 1),
      sodium: scaled(nutr, ["sodium_100g"], 1000),
      potassium: scaled(nutr, ["potassium_100g"], 1000),
      calcium: scaled(nutr, ["calcium_100g"], 1000),
      iron: scaled(nutr, ["iron_100g"], 1000),
      magnesium: scaled(nutr, ["magnesium_100g"], 1000),
      zinc: scaled(nutr, ["zinc_100g"], 1000),
      vitA: scaled(nutr, ["vitamin-a_100g"], 1000000),
      vitC: scaled(nutr, ["vitamin-c_100g"], 1000),
      vitD: scaled(nutr, ["vitamin-d_100g"], 1000000),
      vitE: scaled(nutr, ["vitamin-e_100g"], 1000),
      vitK: scaled(nutr, ["vitamin-k_100g"], 1000000),
      b12: scaled(nutr, ["vitamin-b12_100g"], 1000000),
      folate: scaled(nutr, ["folate_100g"], 1000000),
      omega3: scaled(nutr, ["omega-3-fat_100g"], 1),
      cholesterol: scaled(nutr, ["cholesterol_100g"], 1000)
    };
    if (per100.sodium === null) {
      var salt = pick(nutr, ["salt_100g"]);
      if (salt !== null) per100.sodium = UI.round(salt / 2.5 * 1000, 3);
    }
    return per100;
  }

  function firstText() {
    for (var i = 0; i < arguments.length; i++) {
      var v = String(arguments[i] || "").replace(/\s+/g, " ").trim();
      if (v) return v;
    }
    return "";
  }

  function parseProduct(p) {
    var code = normalize(p.code || "");
    var nutr = p.nutriments || {};
    var per100 = buildPer100(nutr);
    var brandList = String(p.brands || "").split(",").map(function (b) { return b.trim(); }).filter(Boolean);
    var brand = brandList.length ? brandList[0] : "";
    var name = firstText(p.product_name_no, p.product_name, p.product_name_en,
      p.generic_name, p.abbreviated_product_name);
    if (!name) name = "Product " + code;
    if (brand && name.toLowerCase().indexOf(brand.toLowerCase()) === -1) {
      name = brand + " " + name;
    }
    name = name.slice(0, 140);
    var missing = [];
    ["kcal", "protein", "fat", "carbs"].forEach(function (k) {
      if (per100[k] === null) missing.push(k === "kcal" ? "energy" : k);
    });
    if (per100.kcal === null) {
      var err = new Error("Open Food Facts has this product (\"" + name +
        "\") but no calorie figure yet.");
      err.code = "incomplete";
      err.name = name;
      throw err;
    }
    return {
      code: code,
      name: name,
      brand: brand,
      quantity: firstText(p.quantity),
      serving: firstText(p.serving_size),
      per100: per100,
      hasMicros: Store.MICRO_KEYS.some(function (k) {
        return per100[k] !== null && per100[k] !== undefined;
      }),
      missing: missing,
      url: "https://world.openfoodfacts.org/product/" + encodeURIComponent(code)
    };
  }

  function delay(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function fetchJSON(url, attempt) {
    var controller = typeof window.AbortController === "function" ? new window.AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, 12000) : null;
    var opts = { headers: { "Accept": "application/json" } };
    if (controller) opts.signal = controller.signal;
    return fetch(url, opts).then(function (res) {
      if (timer) window.clearTimeout(timer);
      /* Open Food Facts answers 404 for an unknown barcode, with the same
         JSON body it uses when it answers 200 for a malformed one. */
      if (res.status === 404) return { status: 0 };
      if (!res.ok) {
        if (res.status >= 500 && attempt === 0) {
          return delay(700).then(function () { return fetchJSON(url, 1); });
        }
        var httpErr = new Error(res.status === 429 ?
          "Open Food Facts is busy right now. Wait a moment and try again." :
          "Open Food Facts replied with an error (" + res.status + ").");
        httpErr.code = "network";
        throw httpErr;
      }
      return res.json();
    }).catch(function (err) {
      if (timer) window.clearTimeout(timer);
      if (err && err.code === "network") throw err;
      if (err && err.name === "AbortError") {
        var timeErr = new Error("Open Food Facts took too long to answer. Check the connection and try again.");
        timeErr.code = "network";
        throw timeErr;
      }
      if (attempt === 0) {
        return delay(700).then(function () { return fetchJSON(url, 1); });
      }
      var netErr = new Error("Could not reach Open Food Facts. Check the connection and try again.");
      netErr.code = "network";
      throw netErr;
    });
  }

  function candidateCodes(code) {
    var list = [code];
    function add(c) {
      if (c && [8, 12, 13, 14].indexOf(c.length) !== -1 && list.indexOf(c) === -1) list.push(c);
    }
    /* GTIN-8/12/13/14 are the same product with leading zeros added or removed,
       and some records are filed under only one form. */
    var trimmed = code.replace(/^0+/, "");
    if (trimmed !== code && trimmed.length >= 8) add(trimmed);
    if (code.length === 8) add("00000" + code);
    else if (code.length === 12) add("0" + code);
    else if (code.length === 13 && code.charAt(0) === "0") add(code.slice(1));
    else if (code.length === 14 && code.charAt(0) === "0") add(code.slice(1));
    return list;
  }

  function lookupOne(code) {
    var url = API + encodeURIComponent(code) + ".json?fields=" + encodeURIComponent(FIELDS);
    return fetchJSON(url, 0).then(function (data) {
      if (!data || Number(data.status) !== 1 || !data.product) {
        var err = new Error("That barcode is not in Open Food Facts yet.");
        err.code = "not_found";
        throw err;
      }
      var product = parseProduct(data.product);
      if (!product.code) product.code = code;
      return product;
    });
  }

  function lookup(rawCode) {
    var code = normalize(rawCode);
    if (!valid(code)) {
      var err = new Error("Barcode numbers are 8 to 14 digits.");
      err.code = "invalid";
      return Promise.reject(err);
    }
    var list = candidateCodes(code);
    function tryAt(i) {
      return lookupOne(list[i]).catch(function (e) {
        if (e && e.code === "not_found" && i + 1 < list.length) return tryAt(i + 1);
        if (e && e.code === "not_found") {
          var nf = new Error("No product with barcode " + code + " is in Open Food Facts yet.");
          nf.code = "not_found";
          throw nf;
        }
        throw e;
      });
    }
    return tryAt(0);
  }

  /* Browser fallback: the Shape Detection API, where the WebView provides it. */
  function makeDetector() {
    if (typeof window.BarcodeDetector !== "function") return Promise.resolve(null);
    var wanted = ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code", "data_matrix", "aztec"];
    if (typeof window.BarcodeDetector.getSupportedFormats === "function") {
      return window.BarcodeDetector.getSupportedFormats().then(function (supported) {
        var use = wanted.filter(function (f) { return supported.indexOf(f) !== -1; });
        return use.length ? new window.BarcodeDetector({ formats: use }) : null;
      }).catch(function () {
        try { return new window.BarcodeDetector(); } catch (e) { return null; }
      });
    }
    try { return Promise.resolve(new window.BarcodeDetector()); } catch (e) { return Promise.resolve(null); }
  }

  function readFound(found) {
    var first = "";
    for (var i = 0; i < (found || []).length; i++) {
      var raw = String(found[i].rawValue || "").trim();
      if (!first) first = raw;
      var parsed = extractCode(raw);
      if (parsed) return { code: parsed, text: raw };
    }
    return { code: "", text: first };
  }

  function detectSource(source) {
    return makeDetector().then(function (detector) {
      if (!detector) return { code: "", text: "" };
      return detector.detect(source).then(readFound, function () {
        return { code: "", text: "" };
      });
    }).catch(function () { return { code: "", text: "" }; });
  }

  function detectInImage(file) {
    if (!file || typeof window.createImageBitmap !== "function") {
      return Promise.resolve({ code: "", text: "" });
    }
    return window.createImageBitmap(file).then(function (bitmap) {
      return detectSource(bitmap).then(function (res) {
        if (bitmap && typeof bitmap.close === "function") bitmap.close();
        return res;
      });
    }).catch(function () { return { code: "", text: "" }; });
  }

  /* The shell decodes the camera photo it just captured; the browser tries its
     own detector if the shell has nothing to offer. Returns {code, text}: code
     is the product number (or "") and text is whatever raw payload was read,
     so the page can tell an unreadable photo from a QR web link. */
  function decodeFile(file) {
    return new Promise(function (resolve) {
      var nativeText = "";
      if (window.AndroidApp && typeof window.AndroidApp.decodeBarcode === "function") {
        try { nativeText = String(window.AndroidApp.decodeBarcode() || "").trim(); } catch (e) { nativeText = ""; }
      }
      var nativeCode = extractCode(nativeText);
      if (nativeCode) { resolve({ code: nativeCode, text: nativeText }); return; }
      detectInImage(file).then(function (res) {
        if (res && res.code) resolve(res);
        else resolve({ code: "", text: nativeText || (res && res.text) || "" });
      });
    });
  }

  return {
    normalize: normalize,
    valid: valid,
    gs1Valid: gs1Valid,
    extractCode: extractCode,
    canDetect: function () { return typeof window.BarcodeDetector === "function"; },
    detectSource: detectSource,
    lookup: lookup,
    decodeFile: decodeFile,
    parseProduct: parseProduct,
    buildPer100: buildPer100,
    candidateCodes: candidateCodes
  };
})();

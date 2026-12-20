// Liquid Glass · bilalgursen/liquid-glass · MIT · licencia en vidrio-select-LICENSE.txt
"use client";
(() => {
  // ../vendor/select-original/dom-snapshot.ts
  var CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"];
  function radiusOf(style, w, h) {
    const all = style.borderRadius;
    if (all && !all.includes("%") && !all.includes(" ") && !all.includes("/")) return Math.min(parseFloat(all) || 0, w / 2, h / 2);
    const first = style.borderTopLeftRadius;
    if (!first.includes("%") && !first.includes(" ") && first === style.borderTopRightRadius && first === style.borderBottomRightRadius && first === style.borderBottomLeftRadius)
      return Math.min(parseFloat(first) || 0, w / 2, h / 2);
    return CORNERS.map((corner) => {
      const [rx = "0", ry = rx] = style[`border${corner}Radius`].split(" ");
      return { x: Math.max(0, lengthOf(rx, w)), y: Math.max(0, lengthOf(ry, h)) };
    });
  }
  var isRounded = (radius) => typeof radius === "number" ? radius > 0 : radius.some((corner) => corner.x > 0 && corner.y > 0);
  var insetRadius = (radius, by) => typeof radius === "number" ? Math.max(0, radius - by) : radius.map((corner) => ({ x: Math.max(0, corner.x - by), y: Math.max(0, corner.y - by) }));
  var isVisibleColor = (color) => !!color && color !== "transparent" && !/rgba\(.*,\s*0\)$/.test(color) && !/\/\s*0\)$/.test(color);
  function splitTop(text, separator) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === separator && depth === 0) {
        parts.push(text.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(text.slice(start));
    return parts.map((part) => part.trim()).filter(Boolean);
  }
  var lengthOf = (token, span) => token.endsWith("%") ? span * parseFloat(token) / 100 : parseFloat(token) || 0;
  function along(token, free) {
    if (!token) return free / 2;
    const calc = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(token);
    if (calc) return free * Number(calc[1]) / 100 + (calc[2] === "-" ? -1 : 1) * Number(calc[3]);
    if (/^-?[\d.]/.test(token)) return lengthOf(token, free);
    return token === "left" || token === "top" ? 0 : token === "right" || token === "bottom" ? free : free / 2;
  }
  function placeOf(position, freeX, freeY) {
    let [a, b, c, d] = splitTop(position, " ");
    if (d) return [a === "right" ? freeX - along(b, freeX) : along(b, freeX), c === "bottom" ? freeY - along(d, freeY) : along(d, freeY)];
    if (a === "top" || a === "bottom" || b === "left" || b === "right") [a, b] = [b, a];
    return [along(a, freeX), along(b, freeY)];
  }
  var verdicts = /* @__PURE__ */ new WeakMap();
  function isClean(source, key = "") {
    const known = verdicts.get(source);
    if (known && known.key === key) return known.ok;
    let ok = false;
    try {
      const probe = document.createElement("canvas");
      probe.width = probe.height = 1;
      const ctx = probe.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(source, 0, 0, 1, 1);
        ctx.getImageData(0, 0, 1, 1);
        ok = true;
      }
    } catch {
    }
    verdicts.set(source, { key, ok });
    return ok;
  }
  var waiting = /* @__PURE__ */ new WeakMap();
  function isLoaded(image, onStale) {
    if (image.complete) return image.naturalWidth > 0;
    if (!onStale) return false;
    let callbacks = waiting.get(image);
    if (!callbacks) {
      const pending = callbacks = /* @__PURE__ */ new Set();
      waiting.set(image, pending);
      image.addEventListener(
        "load",
        () => {
          waiting.delete(image);
          pending.forEach((notify) => notify());
        },
        { once: true }
      );
    }
    callbacks.add(onStale);
    return false;
  }
  var isSameOrigin = (src) => {
    try {
      const url = new URL(src, location.href);
      return url.protocol === "data:" || url.protocol === "blob:" || url.origin === location.origin;
    } catch {
      return false;
    }
  };
  var copies = /* @__PURE__ */ new Map();
  function imageCopy(src) {
    let image = copies.get(src);
    if (!image) {
      if (copies.size > 200) copies.clear();
      image = new Image();
      if (!isSameOrigin(src)) image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.src = src;
      copies.set(src, image);
    }
    return image;
  }
  function drawFitted(ctx, source, sw, sh, box, radius, style) {
    const fit = style.objectFit;
    let w = box.w;
    let h = box.h;
    if (fit !== "fill") {
      const contain = Math.min(box.w / sw, box.h / sh);
      const k = fit === "cover" ? Math.max(box.w / sw, box.h / sh) : fit === "none" ? 1 : fit === "scale-down" ? Math.min(1, contain) : contain;
      w = sw * k;
      h = sh * k;
    }
    const [ox, oy] = placeOf(style.objectPosition, box.w - w, box.h - h);
    const clips = isRounded(radius) || w > box.w + 0.5 || h > box.h + 0.5;
    if (clips) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, radius);
      ctx.clip();
    }
    ctx.drawImage(source, box.x + ox, box.y + oy, w, h);
    if (clips) ctx.restore();
  }
  var svgCache = /* @__PURE__ */ new WeakMap();
  var svgTaints = false;
  function drawSvg(ctx, svg, color, box, onStale, cacheKey) {
    if (svgTaints) return;
    const key = `${color}|${cacheKey}|${Math.round(box.w)}x${Math.round(box.h)}`;
    let entry = svgCache.get(svg);
    if (!entry || entry.key !== key) {
      const clone = svg.cloneNode(true);
      const originals = [svg, ...svg.querySelectorAll("*")];
      const clones = [clone, ...clone.querySelectorAll("*")];
      originals.forEach((original, i) => {
        const style = getComputedStyle(original);
        const target = clones[i];
        target.removeAttribute("class");
        target.style.fill = style.fill;
        target.style.stroke = style.stroke;
        target.style.animation = "none";
      });
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", String(box.w));
      clone.setAttribute("height", String(box.h));
      clone.style.color = color;
      const image = new Image();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
      entry = { key, image };
      svgCache.set(svg, entry);
    }
    if (!isLoaded(entry.image, onStale)) return;
    if (isClean(entry.image)) ctx.drawImage(entry.image, box.x, box.y, box.w, box.h);
    else svgTaints = true;
  }
  function parseStops(args, currentColor) {
    const stops = [];
    for (const arg of args) {
      const tokens = splitTop(arg, " ");
      const positions = [];
      while (tokens.length && /^-?[\d.]+(%|px)$/.test(tokens[tokens.length - 1])) positions.unshift(tokens.pop());
      if (!tokens.length) continue;
      const color = tokens.join(" ").replace(/currentcolor/gi, currentColor);
      if (!positions.length) stops.push({ color, at: null, px: false });
      for (const position of positions) stops.push({ color, at: parseFloat(position), px: position.endsWith("px") });
    }
    return stops.length > 1 ? stops : null;
  }
  function parseImage(text, currentColor) {
    const url = /^url\((['"]?)(.*)\1\)$/.exec(text);
    if (url) return { kind: "url", src: url[2] };
    const gradient = /^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)$/.exec(text);
    if (!gradient) return null;
    const repeating = !!gradient[1];
    const args = splitTop(gradient[3], ",");
    const first = args[0] ?? "";
    const head = first.replace(/\bin\s+[\w-]+(\s+\w+\s+hue)?/i, "").trim();
    const spaceOnly = head === "" && first !== "";
    if (gradient[2] === "linear") {
      let angle = Math.PI;
      let corner = "";
      let isDirection = spaceOnly;
      if (/^to\s/.test(head)) {
        const v = /top/.test(head) ? "t" : /bottom/.test(head) ? "b" : "";
        const hz = /left/.test(head) ? "l" : /right/.test(head) ? "r" : "";
        if (v && hz) corner = v + hz;
        else angle = { t: 0, r: Math.PI / 2, b: Math.PI, l: Math.PI * 1.5 }[v || hz] ?? Math.PI;
        isDirection = true;
      } else if (/^-?[\d.]+(deg|grad|rad|turn)$/.test(head)) {
        const n = parseFloat(head);
        angle = head.endsWith("turn") ? n * Math.PI * 2 : head.endsWith("grad") ? n * Math.PI / 200 : head.endsWith("rad") ? n : n * Math.PI / 180;
        isDirection = true;
      }
      const stops2 = parseStops(isDirection ? args.slice(1) : args, currentColor);
      return stops2 && { kind: "linear", repeating, stops: stops2, angle, corner };
    }
    const isShape = spaceOnly || /^(circle|ellipse|closest-|farthest-|at\s|-?[\d.]+(px|%))/.test(head);
    const [shape = "", at = "center"] = isShape ? head.split(/\s*\bat\s+/) : [];
    const size = shape.match(/-?[\d.]+(px|%)/g) ?? [];
    const stops = parseStops(isShape ? args.slice(1) : args, currentColor);
    return stops && {
      kind: "radial",
      repeating,
      stops,
      circle: /circle/.test(shape) || size.length === 1,
      extent: /(closest|farthest)-(side|corner)/.exec(shape)?.[0] ?? "farthest-corner",
      size,
      at
    };
  }
  var parsed = /* @__PURE__ */ new Map();
  function imagesOf(style) {
    const value = style.backgroundImage;
    const key = /currentcolor/i.test(value) ? `${value}|${style.color}` : value;
    let images = parsed.get(key);
    if (!images) {
      if (parsed.size > 300) parsed.clear();
      images = splitTop(value, ",").map((image) => parseImage(image, style.color));
      parsed.set(key, images);
    }
    return images;
  }
  function clearOf(color) {
    const legacy = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(color);
    if (legacy) return `rgba(${legacy[1]}, ${legacy[2]}, ${legacy[3]}, 0)`;
    const modern = /^([a-z-]+\([^/)]+?)\s*(\/[^)]*)?\)$/.exec(color);
    return modern ? `${modern[1]} / 0)` : color;
  }
  function rampOf(stops, length, repeating, reach = 1) {
    const at = stops.map((stop) => stop.at === null ? null : stop.px ? stop.at / Math.max(length, 1e-6) : stop.at / 100);
    if (at[0] === null) at[0] = 0;
    if (at[at.length - 1] === null) at[at.length - 1] = 1;
    for (let i = 1; i < at.length; i++) {
      if (at[i] === null) {
        let j = i;
        while (at[j] === null) j++;
        const a = at[i - 1];
        const b = Math.max(at[j], a);
        for (let k = i; k < j; k++) at[k] = a + (b - a) * (k - i + 1) / (j - i + 1);
      }
      at[i] = Math.max(at[i], at[i - 1]);
    }
    let list = [];
    stops.forEach((stop, i) => {
      const p = at[i];
      const before = stops[i - 1];
      const after = stops[i + 1];
      const fades = !isVisibleColor(stop.color);
      const fromBefore = fades && !!before && isVisibleColor(before.color);
      const toAfter = fades && !!after && isVisibleColor(after.color);
      if (fromBefore) list.push([p, clearOf(before.color)]);
      if (toAfter) list.push([p, clearOf(after.color)]);
      if (!fromBefore && !toAfter) list.push([p, stop.color]);
    });
    let from = list[0][0];
    let to = list[list.length - 1][0];
    const period = to - from;
    if (repeating && period > 1e-4) {
      const first = Math.floor(-from / period);
      const count = Math.ceil((reach - from) / period) - first;
      if (count > 200) return null;
      const one = list;
      list = [];
      for (let k = first; k < first + count; k++) for (const [p, color] of one) list.push([p + k * period, color]);
      from += first * period;
      to = from + count * period;
    }
    const span = Math.max(to - from, 0.02 / Math.max(length, 1e-6));
    return { from, to: from + span, stops: list.map(([p, color]) => [Math.min(1, Math.max(0, (p - from) / span)), color]) };
  }
  function fillGradient(ctx, gradient, w, h) {
    if (gradient.kind === "linear") {
      let angle = gradient.angle;
      if (gradient.corner) {
        const base = Math.atan2(h, w);
        angle = { tr: base, br: Math.PI - base, bl: Math.PI + base, tl: -base }[gradient.corner] ?? base;
      }
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const length = Math.abs(w * sin) + Math.abs(h * cos);
      const ramp2 = rampOf(gradient.stops, length, gradient.repeating);
      if (!ramp2) return;
      const x = (t) => w / 2 + sin * length * (t - 0.5);
      const y = (t) => h / 2 - cos * length * (t - 0.5);
      const fill2 = ctx.createLinearGradient(x(ramp2.from), y(ramp2.from), x(ramp2.to), y(ramp2.to));
      for (const [p, color] of ramp2.stops) fill2.addColorStop(p, color);
      ctx.fillStyle = fill2;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    const [cx, cy] = placeOf(gradient.at, w, h);
    const dx = [Math.abs(cx), Math.abs(w - cx)];
    const dy = [Math.abs(cy), Math.abs(h - cy)];
    const pick = gradient.extent.startsWith("closest") ? Math.min : Math.max;
    let rx = pick(...dx);
    let ry = pick(...dy);
    if (gradient.size.length) {
      rx = lengthOf(gradient.size[0], w);
      ry = gradient.size[1] ? lengthOf(gradient.size[1], h) : rx;
    } else if (gradient.circle) rx = ry = gradient.extent.endsWith("corner") ? Math.hypot(rx, ry) : pick(rx, ry);
    else if (gradient.extent.endsWith("corner")) {
      rx *= Math.SQRT2;
      ry *= Math.SQRT2;
    }
    if (rx < 0.01 || ry < 0.01) return;
    const ramp = rampOf(gradient.stops, rx, gradient.repeating, Math.hypot(Math.max(...dx) / rx, Math.max(...dy) / ry));
    if (!ramp) return;
    const inner = Math.max(0, rx * ramp.from);
    const fill = ctx.createRadialGradient(0, 0, inner, 0, 0, Math.max(rx * ramp.to, inner + 1e-3));
    for (const [p, color] of ramp.stops) fill.addColorStop(p, color);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = fill;
    ctx.fillRect(-cx, -cy * rx / ry, w, h * rx / ry);
    ctx.restore();
  }
  function paintBackgrounds(ctx, style, area, bounds, onStale) {
    const images = imagesOf(style);
    const sizes = splitTop(style.backgroundSize, ",");
    const positions = splitTop(style.backgroundPosition, ",");
    const repeats = splitTop(style.backgroundRepeat, ",");
    for (let n = images.length - 1; n >= 0; n--) {
      const image = images[n];
      if (!image) continue;
      let source = null;
      let tw = area.w;
      let th = area.h;
      if (image.kind === "url") {
        source = imageCopy(image.src);
        if (!isLoaded(source, onStale) || !isClean(source)) continue;
        tw = source.naturalWidth;
        th = source.naturalHeight;
      }
      const size = sizes[n % sizes.length] ?? "auto";
      if (size === "cover" || size === "contain") {
        const k = (size === "cover" ? Math.max : Math.min)(area.w / tw, area.h / th);
        tw *= k;
        th *= k;
      } else {
        const [sw = "auto", sh = "auto"] = splitTop(size, " ");
        const ratio = tw / th;
        if (sw !== "auto") tw = lengthOf(sw, area.w);
        if (sh !== "auto") th = lengthOf(sh, area.h);
        if (source && sw !== "auto" && sh === "auto") th = tw / ratio;
        if (source && sw === "auto" && sh !== "auto") tw = th * ratio;
      }
      if (!(tw >= 0.5 && th >= 0.5)) continue;
      const [ox, oy] = placeOf(positions[n % positions.length] ?? "0% 0%", area.w - tw, area.h - th);
      const repeat = repeats[n % repeats.length] ?? "repeat";
      const [repeatX, repeatY = repeatX] = repeat.split(" ");
      const tilesX = repeat !== "repeat-y" && repeatX !== "no-repeat";
      const tilesY = repeat !== "repeat-x" && repeatY !== "no-repeat";
      const x0 = area.x + ox;
      const y0 = area.y + oy;
      const i0 = tilesX ? Math.floor((bounds.x - x0) / tw) : 0;
      const i1 = tilesX ? Math.floor((bounds.x + bounds.w - x0 - 0.01) / tw) : 0;
      const j0 = tilesY ? Math.floor((bounds.y - y0) / th) : 0;
      const j1 = tilesY ? Math.floor((bounds.y + bounds.h - y0 - 0.01) / th) : 0;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
      try {
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            ctx.save();
            ctx.translate(x0 + i * tw, y0 + j * th);
            if (source) ctx.drawImage(source, 0, 0, tw, th);
            else fillGradient(ctx, image, tw, th);
            ctx.restore();
          }
        }
      } catch {
        ctx.restore();
      }
    }
  }
  function drawText(ctx, node, style, originX, originY, lang, isVisible, range) {
    const raw = node.textContent ?? "";
    let text = raw.replace(/\s+/g, " ").trim();
    if (!text) return;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((rect) => rect.width > 0.5);
    if (!lines.some(isVisible)) return;
    const transform = style.textTransform;
    if (transform === "uppercase") text = text.toLocaleUpperCase(lang);
    else if (transform === "lowercase") text = text.toLocaleLowerCase(lang);
    else if (transform === "capitalize") text = text.replace(/(^|\s)(\S)/g, (_, gap, letter) => gap + letter.toUpperCase());
    const rtl = style.direction === "rtl";
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    const metrics = ctx.measureText("Hg\u0130\u015F");
    const ascent = metrics.fontBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent;
    const space = ctx.measureText(" ").width;
    const words = text.split(" ");
    let next = 0;
    lines.forEach((rect, i) => {
      let line = "";
      if (i === lines.length - 1) line = words.slice(next).join(" ");
      else {
        while (next < words.length) {
          const candidate = line ? `${line} ${words[next]}` : words[next];
          if (line && ctx.measureText(candidate).width > rect.width + 1) break;
          line = candidate;
          next++;
        }
      }
      if (!line || !isVisible(rect)) return;
      const lead = i === 0 && !rtl && /^\s/.test(raw) && rect.width - ctx.measureText(line).width > space * 0.5 ? space : 0;
      const baseline = rect.top - originY + (rect.height - (ascent + descent)) / 2 + ascent;
      ctx.fillText(line, rect.left - originX + lead, baseline);
    });
  }
  var scratch;
  function blurBackdrop(ctx, box, radius, blurPx) {
    const matrix = ctx.getTransform();
    const scale = matrix.a;
    const scaleY = matrix.d;
    const left = Math.max(0, Math.floor(box.x * scale + matrix.e));
    const top = Math.max(0, Math.floor(box.y * scaleY + matrix.f));
    const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * scale + matrix.e)) - left;
    const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * scaleY + matrix.f)) - top;
    if (w < 1 || h < 1) return;
    const pad = Math.ceil(blurPx * scale * 3);
    scratch ??= document.createElement("canvas");
    scratch.width = w + 2 * pad;
    scratch.height = h + 2 * pad;
    const copy = scratch.getContext("2d");
    if (!copy) return;
    copy.imageSmoothingEnabled = false;
    copy.drawImage(ctx.canvas, left, top, w, h, pad, pad, w, h);
    copy.drawImage(scratch, pad, pad, 1, h, 0, pad, pad, h);
    copy.drawImage(scratch, pad + w - 1, pad, 1, h, pad + w, pad, pad, h);
    copy.drawImage(scratch, 0, pad, w + 2 * pad, 1, 0, 0, w + 2 * pad, pad);
    copy.drawImage(scratch, 0, pad + h - 1, w + 2 * pad, 1, 0, pad + h, w + 2 * pad, pad);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, radius);
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(left, top, w, h);
    ctx.filter = `blur(${blurPx * scale}px)`;
    ctx.drawImage(scratch, left - pad, top - pad);
    ctx.restore();
  }
  function maskOf(style, box) {
    const value = style.maskImage || style.webkitMaskImage;
    if (!value || value === "none" || !value.includes("gradient(")) return null;
    if (splitTop(value, ",").length !== 1) return null;
    const size = style.maskSize || "auto";
    const place = style.maskPosition || "0% 0%";
    if (size !== "auto" && size !== "auto auto" || !/^(0%|0px) (0%|0px)$/.test(place)) return null;
    const sideways = /gradient\(\s*(to\s+(left|right)\s*,|(90|270|-90)deg)/.test(value);
    const span = sideways ? box.w : box.h;
    const text = value.replace(/calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)/g, (_, share, sign, px) => `${span * Number(share) / 100 + (sign === "-" ? -1 : 1) * Number(px)}px`);
    if (text.includes("calc(")) return null;
    const image = parseImage(text, style.color);
    return image && image.kind !== "url" ? image : null;
  }
  var maskScratch = [];
  var maskDepth = 0;
  function paintMasked(ctx, box, mask, paint) {
    const matrix = ctx.getTransform();
    const left = Math.max(0, Math.floor(box.x * matrix.a + matrix.e));
    const top = Math.max(0, Math.floor(box.y * matrix.d + matrix.f));
    const w = Math.min(ctx.canvas.width, Math.ceil((box.x + box.w) * matrix.a + matrix.e)) - left;
    const h = Math.min(ctx.canvas.height, Math.ceil((box.y + box.h) * matrix.d + matrix.f)) - top;
    if (w < 1 || h < 1) return;
    const pair = maskScratch[maskDepth] ??= [document.createElement("canvas"), document.createElement("canvas")];
    const contexts = pair.map((canvas) => {
      canvas.width = w;
      canvas.height = h;
      return canvas.getContext("2d");
    });
    const [before, after] = contexts;
    if (!before || !after) return void paint();
    before.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    maskDepth++;
    try {
      paint();
    } finally {
      maskDepth--;
      ctx.restore();
    }
    after.drawImage(ctx.canvas, left, top, w, h, 0, 0, w, h);
    try {
      for (const [side, mode] of [
        [before, "destination-out"],
        [after, "destination-in"]
      ]) {
        side.globalCompositeOperation = mode;
        side.setTransform(matrix.a, 0, 0, matrix.d, matrix.e - left + box.x * matrix.a, matrix.f - top + box.y * matrix.d);
        fillGradient(side, mask, box.w, box.h);
        side.setTransform(1, 0, 0, 1, 0, 0);
        side.globalCompositeOperation = "source-over";
      }
    } catch {
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.clearRect(left, top, w, h);
    ctx.drawImage(pair[0], left, top);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(pair[1], left, top);
    ctx.restore();
  }
  function layerOf(style, inFlexOrGrid) {
    const positioned = style.position !== "static";
    const z = (positioned || inFlexOrGrid) && style.zIndex !== "auto" ? parseInt(style.zIndex, 10) || 0 : 0;
    if (z) return [z < 0 ? 0 : 3, z];
    const stacks = positioned || style.opacity !== "1" || style.transform !== "none" || style.filter !== "none" || style.isolation === "isolate" || (style.backdropFilter || "none") !== "none";
    return [stacks ? 2 : 1, 0];
  }
  function clipShape(value, box) {
    if (!value || value === "none") return null;
    const path = /^path\((?:[a-z-]+\s*,\s*)?["'](.*)["']\)$/s.exec(value);
    if (path) {
      const shape2 = new Path2D();
      shape2.addPath(new Path2D(path[1]), new DOMMatrix().translate(box.x, box.y));
      return shape2;
    }
    const inset = /^inset\((.*)\)$/s.exec(value);
    if (!inset) return null;
    const [sides, round = ""] = inset[1].split(/\s+round\s+/);
    const length = (token, of) => token.endsWith("%") ? parseFloat(token) / 100 * of : parseFloat(token) || 0;
    const t = sides.trim().split(/\s+/);
    const top = length(t[0], box.h);
    const right = length(t[1] ?? t[0], box.w);
    const bottom = length(t[2] ?? t[0], box.h);
    const left = length(t[3] ?? t[1] ?? t[0], box.w);
    const w = Math.max(0, box.w - left - right);
    const h = Math.max(0, box.h - top - bottom);
    const shape = new Path2D();
    shape.roundRect(box.x + left, box.y + top, w, h, Math.min(round ? length(round.trim().split(/\s+/)[0], Math.min(w, h)) : 0, w / 2, h / 2));
    return shape;
  }
  var SIDES = ["Top", "Right", "Bottom", "Left"];
  var past = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];
  var isEmpty = (rect) => rect.width <= 0 || rect.height <= 0 || rect.width <= 1 && rect.height <= 1;
  var locale;
  function localeOf(lang) {
    if (locale?.of === lang) return locale.is;
    let is;
    try {
      is = Intl.getCanonicalLocales(lang)[0];
    } catch {
    }
    locale = { of: lang, is };
    return is;
  }
  function drawDom(ctx, root, options) {
    const { origin, region, pinnedIn, skip, onStale, cacheKey = document.documentElement.className, found } = options;
    const originX = origin.left;
    const originY = origin.top;
    const deferred = [];
    const intersects = (rect) => !region || rect.right > region.left && rect.left < region.right && rect.bottom > region.top && rect.top < region.bottom;
    const lang = localeOf(document.documentElement.lang);
    const range = document.createRange();
    const walk = (element, parentOpacity, isDeferred = false, style = getComputedStyle(element), measured) => {
      if (skip?.(element)) return;
      const display = style.display;
      if (display === "none" || style.visibility === "hidden") return;
      const opacity = parentOpacity * Number(style.opacity);
      if (opacity < 0.01) return;
      const position = isDeferred || element === root ? "" : style.position;
      if (position === "fixed" || position === "sticky") {
        deferred.push({ element, opacity: parentOpacity });
        found?.pinned.push(element);
        return;
      }
      const drawChildren = () => {
        const inFlexOrGrid = /flex|grid/.test(display);
        const children = [];
        if (style.contentVisibility === "hidden") return;
        const summary = element instanceof HTMLDetailsElement && !element.open ? element.querySelector(":scope > summary") : void 0;
        for (const node of element.childNodes) {
          if (summary !== void 0 && node !== summary) continue;
          if (!(node instanceof Element)) {
            children.push({ node, childStyle: null, layer: 1, z: 0 });
            continue;
          }
          const childStyle = getComputedStyle(node);
          let rect2;
          const position2 = childStyle.position;
          if (position2 !== "fixed" && position2 !== "sticky" && childStyle.display !== "contents") {
            rect2 = node.getBoundingClientRect();
            if (isEmpty(rect2) || !intersects(rect2)) continue;
          }
          const [layer, z] = layerOf(childStyle, inFlexOrGrid);
          children.push({ node, childStyle, layer, z, rect: rect2 });
        }
        children.sort((a, b) => a.layer - b.layer || a.z - b.z);
        for (const { node, childStyle, rect: rect2 } of children) {
          if (childStyle) walk(node, opacity, false, childStyle, rect2);
          else if (node.nodeType === Node.TEXT_NODE) {
            ctx.globalAlpha = opacity;
            drawText(ctx, node, style, originX, originY, lang, intersects, range);
          }
        }
      };
      if (display === "contents") {
        drawChildren();
        return;
      }
      const rect = measured ?? element.getBoundingClientRect();
      if (isEmpty(rect) || !intersects(rect)) return;
      if (found) {
        if (isDeferred) found.touched = true;
        else if (!found.loose) {
          const inline = element.style;
          found.loose = style.animationName !== "none" || style.backgroundImage !== "none" && style.backgroundAttachment.includes("fixed") || !!inline && !!(inline.transform || inline.translate || inline.rotate || inline.scale);
        }
      }
      const box = { x: rect.left - originX, y: rect.top - originY, w: rect.width, h: rect.height };
      const shape = clipShape(style.clipPath, box);
      if (shape) {
        ctx.save();
        ctx.clip(shape);
      }
      try {
        const mask = maskOf(style, box);
        if (mask) paintMasked(ctx, box, mask, () => paintBox(element, style, rect, box, opacity, drawChildren, display === "inline"));
        else paintBox(element, style, rect, box, opacity, drawChildren, display === "inline");
      } finally {
        if (shape) ctx.restore();
      }
    };
    const paintFrame = (style, box, rounded) => {
      const hasBox = style.backgroundClip !== "text";
      const fill = hasBox ? style.backgroundColor : "";
      if (hasBox && isVisibleColor(fill)) {
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (hasBox && style.backgroundImage !== "none") {
        const bounds = { ...box };
        if (region) {
          bounds.x = Math.max(box.x, region.left - originX);
          bounds.y = Math.max(box.y, region.top - originY);
          bounds.w = Math.min(box.x + box.w, region.right - originX) - bounds.x;
          bounds.h = Math.min(box.y + box.h, region.bottom - originY) - bounds.y;
        }
        const area = style.backgroundAttachment.includes("fixed") ? { x: -originX, y: -originY, w: innerWidth, h: innerHeight } : box;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.clip();
        paintBackgrounds(ctx, style, area, bounds, onStale);
        ctx.restore();
      }
      if (style.borderWidth !== "0px") {
        const sides = SIDES.map((side) => ({ width: parseFloat(style[`border${side}Width`]) || 0, line: style[`border${side}Style`], color: style[`border${side}Color`] }));
        const [top, right, bottom, left] = sides.map((side) => side.width);
        const even = sides.every((side) => side.width === top && side.line === sides[0].line && side.color === sides[0].color);
        const outer = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]];
        const inner = [[box.x + left, box.y + top], [box.x + box.w - right, box.y + top], [box.x + box.w - right, box.y + box.h - bottom], [box.x + left, box.y + box.h - bottom]];
        sides.forEach(({ width, line, color }, i) => {
          if (!(width > 0) || line === "none" || !isVisibleColor(color) || even && i > 0) return;
          ctx.save();
          ctx.beginPath();
          if (even) ctx.roundRect(box.x + width / 2, box.y + width / 2, box.w - width, box.h - width, insetRadius(rounded(), width / 2));
          else {
            const [a, b, c, d] = [outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]];
            if (isRounded(rounded())) {
              ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
              ctx.clip();
              ctx.beginPath();
            }
            for (const [x, y] of [past(a, d), past(b, c), past(c, b), past(d, a)]) ctx.lineTo(x, y);
            ctx.clip();
            ctx.beginPath();
            const from = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
            const to = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
            ctx.moveTo(...past(from, to));
            ctx.lineTo(...past(to, from));
          }
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.setLineDash(line === "dashed" ? [4, 3] : []);
          ctx.stroke();
          ctx.restore();
        });
      }
    };
    const paintBox = (element, style, rect, box, opacity, drawChildren, inline) => {
      let corners;
      const rounded = () => corners ??= radiusOf(style, rect.width, rect.height);
      const backdropBlur = /blur\(([\d.]+)px\)/.exec(style.backdropFilter);
      if (backdropBlur) blurBackdrop(ctx, box, rounded(), Number(backdropBlur[1]));
      ctx.globalAlpha = opacity;
      const lines = inline ? element.getClientRects() : void 0;
      if (lines && lines.length > 1) {
        const whole = (style.boxDecorationBreak || style.getPropertyValue("-webkit-box-decoration-break")) === "clone";
        const rtl = style.direction === "rtl";
        let length = 0;
        for (const line of lines) length += line.width;
        let done = 0;
        for (const line of lines) {
          const part = { x: line.left - originX, y: line.top - originY, w: line.width, h: line.height };
          ctx.save();
          ctx.beginPath();
          ctx.rect(part.x, part.y, part.w, part.h);
          ctx.clip();
          if (!whole) {
            part.x -= rtl ? length - done - line.width : done;
            part.w = length;
          }
          done += line.width;
          let own;
          paintFrame(style, part, () => own ??= radiusOf(style, part.w, part.h));
          ctx.restore();
        }
      } else paintFrame(style, box, rounded);
      if (element instanceof SVGSVGElement) {
        drawSvg(ctx, element, style.color, box, onStale, cacheKey);
        return;
      }
      if (element instanceof HTMLCanvasElement) {
        if (element.width && element.height && isClean(element)) ctx.drawImage(element, box.x, box.y, box.w, box.h);
        return;
      }
      if (element instanceof HTMLImageElement) {
        const src = element.currentSrc || element.src;
        if (!src) return;
        const image = element.complete && element.naturalWidth && isClean(element, src) ? element : imageCopy(src);
        if (isLoaded(image, onStale) && isClean(image, src)) drawFitted(ctx, image, image.naturalWidth, image.naturalHeight, box, rounded(), style);
        return;
      }
      if (element instanceof HTMLVideoElement) {
        if (element.readyState >= 2 && element.videoWidth && isClean(element, element.currentSrc)) drawFitted(ctx, element, element.videoWidth, element.videoHeight, box, rounded(), style);
        return;
      }
      const clips = element !== root && style.overflow !== "visible" && element !== document.body && element !== document.documentElement;
      if (clips) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, rounded());
        ctx.clip();
      }
      drawChildren();
      if (clips) ctx.restore();
    };
    walk(root, 1);
    for (let i = 0; i < deferred.length; i++) {
      if (pinnedIn) {
        const rect = deferred[i].element.getBoundingClientRect();
        if (!(rect.right > pinnedIn.left && rect.left < pinnedIn.right && rect.bottom > pinnedIn.top && rect.top < pinnedIn.bottom)) continue;
      }
      walk(deferred[i].element, deferred[i].opacity, true);
    }
    ctx.globalAlpha = 1;
  }
  function drawAround(ctx, root, box, reach, options) {
    drawDom(ctx, root, {
      ...options,
      origin: box,
      region: { left: box.left - reach, top: box.top - reach, right: box.left + box.width + reach, bottom: box.top + box.height + reach }
    });
  }

  // ../vendor/select-original/engine.ts
  function stepSpring(s, target, { omega, zeta }, dt) {
    const d = s.x - target;
    if (zeta > 0.9995) {
      const b = s.v + omega * d;
      const e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      const b = (s.v + zeta * omega * d) / wd;
      const e = Math.exp(-zeta * omega * dt);
      const cos = Math.cos(wd * dt);
      const sin = Math.sin(wd * dt);
      const x = (d * cos + b * sin) * e;
      s.x = target + x;
      s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
    }
    const scale = Math.max(1, Math.abs(target));
    const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 5e-3 * scale;
    if (settled) {
      s.x = target;
      s.v = 0;
    }
    return !settled;
  }
  var GLOW = {
    /** One press, at the centre of the light. Presses that land before the last has faded add up, to `stack` presses at most. */
    amount: 3.55,
    stack: 3,
    /**
     * A choice made inside an open surface: this much of a press, and a light of its own size. It
     * is a wide, soft light around the choice (`selectReach` at first, `selectSpread` more as it
     * fades, both × the control's height) and it leaves as the surface starts back in.
     */
    select: 0.45,
    selectReach: 1.6,
    selectSpread: 1.2,
    /** A choice's light is gone once the surface is this far back in (0–1 of the way open; higher = it leaves sooner). */
    selectLeave: 0.5,
    /** The light's reach at first, and how much further it spreads as it fades (both × the control's height). */
    reach: 1.65,
    spread: 3,
    /** It stays for at least this long (seconds), comes up at `riseSpeed`, fades at `fadeSpeed` and spreads at `spreadSpeed` (springs: higher = faster). */
    hold: 0.2,
    riseSpeed: 60,
    fadeSpeed: 5.5,
    spreadSpeed: 5,
    /**
     * The press that opens a surface: its light grows with the surface until it covers it whole
     * (its reach ends at `cover` × the surface's diagonal). It lets go once the surface is this
     * far open (0–1) and fades at `coverFadeSpeed`: a flash, not a wash.
     */
    cover: 0.9,
    coverUntil: 0.1,
    coverFadeSpeed: 10,
    /** How much of the light spills past an open surface's edge (0 = none). */
    halo: 0.35
  };
  var MIRROR = {
    /**
     * How much of a neighbour shows on the rim's line (1 at most: the line is the rim light's own,
     * as thin as the one that leans towards the cursor), and in the band that begins inside it.
     */
    line: 1,
    band: 0.7,
    /**
     * How deep that band goes: this × the glass's shorter half (or its reach, on taller glass).
     * The rim's edge looks `reach` far; the look shortens with depth and ends here, so a
     * neighbour's picture fills the band where it is near and thins out where the rim turns
     * away from it: a crescent on a round glass.
     */
    depth: 0.58,
    /** How fast the picture fades from the rim inwards, an exponent (1 = evenly, higher = it keeps closer to the rim). */
    fall: 1,
    /** How soft the picture is: the patch each point gathers, × the reach (0 = a sharp mirror). */
    soft: 1,
    /** How much more than its plain difference from the surface a neighbour counts. */
    gain: 1.8,
    /** How much a darker neighbour dims the rim (× the above; 0 = not at all). */
    dim: 0.65,
    /**
     * Glass that lies on a picture (a photo, a coloured block) mirrors what differs from that
     * picture, not from the page: what is under it shows through and is no neighbour, so the tint
     * covers the glass to its edge. The picture counts from this much difference from the page's
     * surface (0–1; below it, it is a neighbour's colour reaching in), and in full from `underFull`.
     */
    under: 0.08,
    underFull: 0.24,
    /** How far the rim's edge looks: this × the glass's height, between `reachMin` and `reachMax` px. */
    reach: 0.55,
    reachMin: 24,
    reachMax: 96,
    /** What a point gathers along its look: shares from its near part, from further out and from its far end. */
    near: 0.25,
    mid: 0.35,
    far: 0.4,
    /** The rim light's far side: its brightness (× the lit side's), and how much of the surroundings' colour it takes (0 = always white). */
    bounce: 0.6,
    tint: 1,
    /**
     * A new picture of the surroundings does not take the old one's place at once: the rim goes
     * over to it in this long (ms), slowly out of the old colours and slowly into the new ones, as
     * a breath (0 = at once). The two pictures are mixed into the one the glass reads, a few
     * thousand texels: the glass itself reads no more than before. A picture that shows what the
     * last one showed starts nothing.
     */
    fade: 600
  };
  var GLOW_SMALL = { ...GLOW, reach: 0.7, spread: 0.7, riseSpeed: 24, coverUntil: 0.5 };
  var GLOW_BRIEF = { hold: 0.05, riseSpeed: 90, fadeSpeed: 11, spreadSpeed: 10 };
  var MORPH_GLOW = { ...GLOW, stack: 3.5, hold: 0.5 };
  var MORPH_GLOW_SMALL = { ...GLOW_SMALL, stack: MORPH_GLOW.stack, hold: MORPH_GLOW.hold };
  var LIGHT = {
    on: true,
    /** How white the glass is under the pointer at full light (0–1): on a light page, and on a dark one. */
    strength: 0.3,
    strengthDark: 0.16,
    /** How much of the full light a press brings. */
    press: 1,
    /** The light's radius: `size ×` the glass's longer side, between `sizeMin` and `sizeMax` px. */
    size: 0.9,
    sizeMin: 36,
    sizeMax: 180,
    /** A press comes up in about `rise` seconds, overshooting a little (`riseBounce`: 0 = none), and sinks back in `fade` seconds, without bounce. */
    rise: 0.24,
    riseBounce: 0.2,
    fade: 0.42
  };
  var SPRINGS = {
    press: { omega: 16, zeta: 0.6 },
    hoverX: { omega: 17, zeta: 0.42 },
    hoverY: { omega: 12, zeta: 0.34 },
    /** A droplet separating from the body: slow, one small overshoot. */
    dropletOut: { omega: 5, zeta: 0.72 },
    /** The droplet melting back in (pointer leaves or presses). */
    dropletIn: { omega: 13, zeta: 0.7 },
    /** A row of droplets budding off (BUD): the body pulling back, a droplet on its way out, and all of it going back in. */
    budBody: { omega: 9, zeta: 0.6 },
    budOut: { omega: 10.8, zeta: 0.75 },
    budIn: { omega: 31.46, zeta: 1 },
    /** A lens sliding to the newly selected option. */
    slide: { omega: 14, zeta: 0.75 },
    /** A dragged lens following the finger. */
    drag: { omega: 40, zeta: 0.999 }
  };
  var PULL = {
    on: true,
    /**
     * Glass whose longer side is at most this (px) is small: it follows the pointer from the point
     * it was pressed at. Larger glass moves only once the pointer is past its edge, by how far past.
     */
    smallUntil: 72,
    /** The furthest the pull moves small glass, px: `smallReach + smallReachPerPx × its longer side`. */
    smallReach: 4,
    smallReachPerPx: 0.15,
    /** The same for larger glass, `reachMax` at most. */
    reach: 3,
    reachPerPx: 0.04,
    reachMax: 10,
    /** How fast the band stiffens: 0.55 is a scroll view's. */
    resistance: 0.55,
    /** Following the pointer takes `follow + followPerPx × the longer side` seconds, without bounce (larger glass is heavier). */
    follow: 0.18,
    followPerPx: 5e-4,
    /** Let go: back to rest in about `release` seconds, overshooting like gel (`releaseBounce`: 0 = none, towards 1 = more). */
    release: 0.5,
    releaseBounce: 0.42,
    /**
     * The stretch along one axis: `stretch × the pull ÷ the glass's size that way`, plus
     * `stretchPerSpeed ×` the pull's own speed and `stretchPerDrift ×` the speed the glass's place
     * on the page moves at (px/s). Small glass stretches by `smallStretchMax` at most, larger by
     * `stretchMax`. Across, the glass thins by the square root of the stretch.
     */
    stretch: 0.5,
    stretchPerSpeed: 7e-5,
    stretchPerDrift: 5e-5,
    smallStretchMax: 0.2,
    stretchMax: 0.12,
    /** The drift speed is smoothed in at this rate while held, and dies out at `driftOut` (per second). */
    driftIn: 12,
    driftOut: 10
  };
  var COHESION = {
    on: true,
    /**
     * How soft the bridge is: `reach ×` the shorter glass's height, between `reachMin` and
     * `reachMax` px. Two glasses begin to melt once the gap between them is under this (it eases in
     * until the gap is half of it), and join into one once the gap is under half of it.
     */
    reach: 1.2,
    reachMin: 2,
    reachMax: 6,
    /**
     * How much of the light of a press on one glass runs on into a glass it has melted into, once
     * the bridge between them has some body (0 = none: each keeps its own light; 1 = all of it, as
     * one body). Short of that, the light crosses only where the two meet.
     */
    light: 0.07,
    /** That light fades as it goes into the other glass, as a reflection would: it is down to a third this far from where the two meet (× that glass's half height). */
    lightFade: 1
  };
  function cohesionSoftness(height) {
    if (!COHESION.on) return 0;
    return Math.min(Math.max(COHESION.reach * height, COHESION.reachMin), Math.max(COHESION.reachMin, COHESION.reachMax));
  }
  var HANDED_ON = /* @__PURE__ */ new WeakSet();
  function rubberBand(offset, limit, resistance = 0.55) {
    if (!(limit > 0)) return 0;
    return Math.sign(offset) * limit * (1 - 1 / (Math.abs(offset) * resistance / limit + 1));
  }
  var lerp = (a, b, t) => a + (b - a) * t;
  var clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  var smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  var isVisibleColor2 = (c) => !!c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c);
  function surfaceColorOf(el) {
    for (let a = el; a; a = a.parentElement) {
      const c = getComputedStyle(a).backgroundColor;
      if (isVisibleColor2(c)) return c;
    }
    return getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "black" : "white";
  }
  var DESIGN_HEIGHT = 120;
  var DROP_NAMES = ["uDrops[0]", "uDrops[1]", "uDrops[2]", "uDrops[3]"];
  var VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;
  var MIX = `#version 300 es
precision highp float;
uniform sampler2D uWas, uNext;
uniform vec4 uMix;
out vec4 o;
void main() {
  vec2 st = gl_FragCoord.xy / vec2(textureSize(uNext, 0)) + uMix.xy;
  o = mix(textureLod(uWas, st, 0.0), texelFetch(uNext, ivec2(gl_FragCoord.xy), 0), uMix.z);
}
`;
  var FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize, uCenter, uHalf, uLightDir, uRoom;
uniform float uUnit, uDevicePx, uRadius, uBevel, uBodyX, uBand, uFieldRadius;
// The body's four corners, where they differ (GlassLens.corners): top left, top right, bottom
// right, bottom left. uCorners is their radius, uFieldCorners the radius the bend follows at each
// (as uRadius and uFieldRadius, which all four equal on every other glass).
uniform vec4 uCorners, uFieldCorners;
uniform vec3 uDrop;
// More droplets (GlassLens.droplets), four at most: centre, radius, bridge softness.
uniform vec4 uDrops[4];
uniform float uDropCount;
uniform vec4 uBlob;
uniform vec2 uBlobShape, uBlobNeck, uBlobFade;
uniform float uRim, uCaustic, uInner, uTopRefl, uTopBase, uRimWidth, uFresnel;
uniform float uShadow, uShadowSoft, uShadowOffset, uShadowFlush;
uniform float uLightMix, uEdgeClear;
uniform vec3 uSurface, uColor, uBorder;
uniform float uBorderWidth, uBorderAlpha;
// An outline (GlassLens.outline): its colour and opacity, and its width.
uniform vec4 uOutline;
uniform float uOutlineWidth;
uniform sampler2D uBack, uFront;
uniform float uTextured, uRefract, uMag, uDisp, uBlurCenter, uBlurEdge, uBlurShift, uFrost, uFrostBlur, uFrostMix;
uniform float uFrostEdge, uSaturation, uBendCurve, uEdgeBand;
uniform vec2 uRadial;
uniform vec4 uBezel;
uniform float uBezelShine;
uniform vec4 uGlow;
uniform vec2 uGlowHalo;
uniform float uGlowBlob;
uniform vec4 uLight;
uniform vec4 uBlobMat;
uniform vec4 uBlobLine;
uniform vec4 uBlobLook;
// The frost of large glass, worked out beforehand at a fraction of the size (FROST_PASS in the
// engine). uFrostPass.x: 0 = no such picture, the frost is worked out here as ever; 1 = this draw
// is that picture; 2 = this draw reads it. Then how many pixels one of its texels covers each
// way, and 1 / (that x the picture's size), to find a pixel in it.
uniform sampler2D uFrostPic;
uniform vec4 uFrostPass;
// How many halvings smaller the picture of the page was painted (BACK_SKIP in the engine): its
// mip levels are read that many lower.
uniform float uBackSkip;
uniform float uCssPx;
uniform sampler2D uAround;
uniform vec4 uAroundBox;
uniform float uAroundScale, uReach;
uniform vec4 uMirror, uSeen;
uniform vec2 uBounce;
uniform float uFall, uSoft;
uniform vec2 uUnder;
// The glass this one melts into (COHESION), up to four, in this glass's design units. uNear: centre
// (from the lens centre) and half size. uNearShape: corner radius, the radius its bend follows (as
// uFieldRadius), the bridge's softness, bevel. What the two share across the bridge: uNearTint
// (tint colour and how much of it covers clear glass, or the colour of tinted glass), uNearLine
// (rim line colour and opacity), uNearLook (bend, 1 = clear, rim line width, cursor light angle),
// uNearShade (shadow, its softness and offset, its design unit in this glass's), uNearMirror (as
// uMirror.z, uReach and uSoft, and how much it mirrors, \xD7 this glass's) and the light of a press,
// uNearGlow and uNearLight (as uGlow and uLight).
// uNearPair: 1 = that glass's canvas lies over this one's; how joined the two are (0 = apart, 1 =
// the bridge between them has some body: the light of a press on either fills both).
uniform float uNearCount;
uniform vec4 uNear[4], uNearShape[4], uNearTint[4], uNearLine[4], uNearLook[4], uNearShade[4], uNearMirror[4], uNearGlow[4], uNearLight[4];
uniform vec2 uNearPair[4];
// How far the light of a press runs into the glass it reaches before it has faded (\xD7 its half height).
uniform float uNearFade;
out vec4 outColor;

// design units -> texture uv (textures are uploaded flipped: top row at v = 1)
vec2 toUv(vec2 d) {
  vec2 q = d * uUnit;
  return clamp(vec2(q.x / uSize.x, 1.0 - q.y / uSize.y), vec2(0.0005), vec2(0.9995));
}
vec3 backdrop(vec2 st, float lod) {
  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// What surrounds the glass (GlassLens.reflection), at a point of the canvas in design units and
// blurred over spread. Where the picture is empty, or there is none, it is the surface colour.
vec3 around(vec2 d, float spread) {
  vec2 st = clamp((d - uAroundBox.xy) / uAroundBox.zw, vec2(0.002), vec2(0.998));
  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));
  return c.rgb + (1.0 - c.a) * uSurface;
}
// Frosted glass: the backdrop under a gaussian blur of deviation sigma (design units),
// gathered from 32 taps on a golden-angle spiral out to 2.5 deviations. Each tap reads a
// mip about as wide as the gap between taps, so the frost stays smooth while the backdrop moves.
vec3 frosted(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod) * w;
    total += w;
  }
  return sum / total;
}
// The sharp bend: the backdrop at p pushed by bend, its colours split slightly.
vec3 bent(vec2 p, vec2 bend, float split, float lod) {
  return vec3(
    backdrop(toUv(p + bend * (1.0 + split)), lod).r,
    backdrop(toUv(p + bend), lod).g,
    backdrop(toUv(p + bend * (1.0 - split)), lod).b);
}
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// The body: a rounded box with a radius of its own in each corner. (The four distances agree
// where the quadrants meet: away from a corner, a rounded box does not depend on its radius.)
float bodyRect(vec2 p, vec4 r) {
  return roundRect(p, uHalf, p.x < 0.0 ? (p.y < 0.0 ? r.x : r.w) : (p.y < 0.0 ? r.y : r.z));
}
float melt(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(a, b, h) - k * h * (1.0 - h);
}
// The glass shape: a pill body, smoothly unioned with a separating droplet.
float bodyShape(vec2 p) {
  float body = bodyRect(p - vec2(uBodyX, 0.0), uCorners);
  if (uDrop.y > 0.0) {
    float d = length(p - vec2(uDrop.x, 0.0)) - uDrop.y;
    float k = max(uDrop.z, 1e-3);
    float h = clamp(0.5 + 0.5 * (d - body) / k, 0.0, 1.0);
    body = mix(d, body, h) - k * h * (1.0 - h);
  }
  // A row of droplets: each melts into the body and the droplets before it, so they leave as a chain.
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uDropCount) break;
    body = melt(length(p - uDrops[i].xy) - uDrops[i].z, body, max(uDrops[i].w, 1e-3));
  }
  return body;
}
// ...and with the optional second box (uBlobShape.y = its bridge softness, 0 = none).
float blobSoft(vec2 p) {
  float k = uBlobShape.y;
  if (uBlobNeck.y > 0.0) {
    float n = (p.x - uBlobNeck.x) / uBlobNeck.y;
    // A peaked falloff: as the softness drops, the bridge thins into a thread before it breaks.
    k *= exp(0.2 - sqrt(n * n + 0.04));
  }
  // On a small body the bridge belongs to the side that faces the second box: towards the far
  // edge the softness fades out (uBlobFade: how much, and how far in), or it raises a ridge there.
  if (uBlobFade.x > 0.0) {
    float back = smoothstep(-uHalf.y, -uHalf.y + 2.0 * uHalf.y * max(uBlobFade.y, 0.01), p.y * sign(uBlob.y));
    k *= mix(1.0, back, uBlobFade.x);
  }
  return max(k, 1e-3);
}
// The glass's own shape: the body, its droplet and its blob.
float selfShape(vec2 p) {
  float s = bodyShape(p);
  if (uBlobShape.y <= 0.0) return s;
  return melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), s, blobSoft(p));
}
// A glass this one melts into (COHESION): a rounded box.
float nearBox(int i, vec2 p) {
  return roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].x);
}
// The shape: its own, melted into every glass within reach.
float shape(vec2 p) {
  float s = selfShape(p);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    s = melt(nearBox(i, p), s, max(uNearShape[i].z, 1e-3));
  }
  return s;
}
// What casts the drop shadow: the body alone once a blob has a glass of its own.
float caster(vec2 p) {
  return uBlobShape.y > 0.0 && uBlobLine.z > 0.5 ? bodyShape(p) : shape(p);
}
// The body with corners at least as round as the bend is deep (see uBand in main).
float field(vec2 p) {
  float f = bodyRect(p - vec2(uBodyX, 0.0), uFieldCorners);
  if (uBlobShape.y > 0.0) f = melt(roundRect(p - uBlob.xy, uBlob.zw, uBlobShape.x), f, blobSoft(p));
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uNearCount) break;
    f = melt(roundRect(p - uNear[i].xy, uNear[i].zw, uNearShape[i].y), f, max(uNearShape[i].z, 1e-3));
  }
  return f;
}
// The reference darkens linear colour; on sRGB values the same factor is k^(1/2.2).
float dim(float k) { return pow(clamp(k, 0.0, 1.0), 1.0 / 2.2); }
vec3 dim(vec3 k) { return pow(clamp(k, 0.0, 1.0), vec3(1.0 / 2.2)); }
float height(vec2 p, float bevel) {
  float t = pow(clamp(-shape(p) / bevel, 0.0, 1.0), 1.0 / 1.4);
  return sqrt(1.0 - (1.0 - t) * (1.0 - t));
}
// Radial bend (the SVG card's): towards the centre, strongest at the rim, fading over the
// half size. uRadial is the full bend per axis (design units); uEdgeBand / 0.35 = bendDepth.
float radialRatio(float d) {
  return clamp(1.0 - abs(d) / (min(uHalf.x, uHalf.y) * uEdgeBand / 0.35), 0.0, 1.0);
}
// d = shape(q): the caller has it already.
vec2 radialBend(vec2 q, float d) {
  vec2 c = q - vec2(uBodyX, 0.0);
  float k = pow(radialRatio(d), uBendCurve) * smoothstep(1.5 * uCssPx, -0.5 * uCssPx, d);
  return -c / max(length(c), 1e-4) * k * uRadial;
}
// Frost after the bend: every tap is bent on its own, and taps outside the glass are left
// out (the SVG filter saw nothing beyond the card), so the rim keeps its colour.
vec3 frostedRadial(vec2 q, float dq, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    vec2 t = q + r * vec2(cos(a), sin(a));
    // One shape per tap: it masks the tap and bends it.
    float dt = shape(t);
    float w = exp(-0.5 * r * r / (sigma * sigma)) * step(dt, 0.0);
    sum += backdrop(toUv(uCenter + t + radialBend(t, dt)), lod) * w;
    total += w;
  }
  return total > 1e-4 ? sum / total : backdrop(toUv(uCenter + q + radialBend(q, dq)), lod);
}
// How much of the frost this deep in the glass is read from the picture (0 = worked out here).
// Within four of the picture's texels of the rim it is worked out in full: it changes too fast
// there for a smaller picture. The picture fades in over the inner half of that band.
float frostDeep(float d) {
  if (uFrostPass.x < 1.5) return 0.0;
  float band = 4.0 * uFrostPass.y * uDevicePx;
  return 1.0 - smoothstep(-band, -0.5 * band, d);
}
vec3 frostPicture() {
  return texture(uFrostPic, gl_FragCoord.xy * uFrostPass.zw).rgb;
}

void main() {
  // The frost's own pass draws one texel for every uFrostPass.y pixels each way, and a little
  // past the rim, so that a pixel on the rim finds its neighbours in the picture.
  bool pre = uFrostPass.x > 0.5 && uFrostPass.x < 1.5;
  vec2 fc = pre ? gl_FragCoord.xy * uFrostPass.y : gl_FragCoord.xy;
  float frostReach = pre ? 1.0 + 2.0 * uFrostPass.y * uDevicePx : 1.0;
  vec2 px = vec2(fc.x, uSize.y - fc.y);
  vec2 local = px / uUnit - uCenter;
  float dist = shape(local);

  // Melted into other glass (COHESION), both canvases draw one body: each its own side of the line
  // where the two glasses are as near (side: how much nearer the nearest neighbour is here). What
  // the look depends on is shared across the bridge: a neighbour takes r / (1 + \u03A3 r) of it, none
  // deep in this glass, half on that line, all of it deep in its own glass. Both canvases work out
  // the same values on the line, so it does not show. Without neighbours, each is this glass's own.
  float side = -1.0;
  float share = 1.0;
  float mine = dist;
  float nearTotal = 1.0;
  float nearT[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float nearD[4] = float[4](0.0, 0.0, 0.0, 0.0);
  float scale = 1.0;
  float bevel = uBevel;
  float refract = uRefract;
  float blurShift = uBlurShift;
  float shadowAmount = uShadow;
  float shadowSoft = uShadowSoft;
  float shadowOffset = uShadowOffset;
  float ny = local.y / uHalf.y;
  float nx = (local.x - uBodyX) / uHalf.x;
  float ly = local.y;
  vec2 lightDir = uLightDir;
  vec3 lineColor = uBorder;
  float lineAlpha = step(1e-4, uBorderWidth) * uBorderAlpha;
  float lineWidth = uBorderWidth;
  vec3 mirrorShape = vec3(uMirror.z, uReach, uSoft);
  float glowNear = 0.0;
  float lightNear = 0.0;
  float ownLight = 1.0;
  if (uNearCount > 0.0) {
    mine = selfShape(local);
    float nearest = 1e9;
    float sumScale = 1.0;
    float sumBevel = uBevel;
    float sumRefract = uRefract;
    vec3 sumShadow = vec3(uShadow, uShadowSoft, uShadowOffset);
    vec3 sumPlace = vec3(ny, nx, ly);
    vec2 sumDir = uLightDir;
    vec3 sumLine = uBorder * lineAlpha;
    float sumAlpha = lineAlpha;
    float sumWidth = uBorderWidth * lineAlpha;
    vec3 sumMirror = mirrorShape;
    float apartAll = 0.0;
    float glowJoined = 0.0;
    float lightJoined = 0.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float d = nearBox(i, local);
      nearD[i] = d;
      nearest = min(nearest, d);
      // How far this point has gone over to the neighbour: 0 to 1 across the bridge's softness.
      float t = clamp(0.5 + (mine - d) / max(uNearShape[i].z, 1e-3), 0.0, 1.0);
      nearT[i] = t;
      float r = t / max(1.0 - t, 1e-4);
      nearTotal += r;
      vec4 n = uNear[i];
      sumScale += r * uNearShade[i].w;
      sumBevel += r * uNearShape[i].w;
      sumRefract += r * uNearLook[i].x;
      sumShadow += r * uNearShade[i].xyz;
      sumPlace += r * vec3((local.y - n.y) / n.w, (local.x - n.x) / n.z, local.y - n.y);
      sumDir += r * vec2(cos(uNearLook[i].w), sin(uNearLook[i].w));
      float a = uNearLine[i].w;
      sumLine += r * a * uNearLine[i].rgb;
      sumAlpha += r * a;
      sumWidth += r * a * uNearLook[i].z;
      sumMirror += r * uNearMirror[i].xyz;
      // The light of a press on either glass: shared like the rest while they are apart, and all of
      // it everywhere once they are joined, so it runs on through the whole body.
      // ...fading as it goes deeper into this glass from the line between them, as a reflection would.
      float join = uNearPair[i].y * exp(-max(d - mine, 0.0) / max(uHalf.y * uNearFade, 0.5));
      float apart = r * (1.0 - join);
      apartAll += apart;
      vec2 gd = (local - uNearGlow[i].xy) / max(uNearGlow[i].z, 1.0);
      float glow = uNearGlow[i].w * exp(-dot(gd, gd));
      float light = uNearLight[i].w * max(1.0 - length(local - uNearLight[i].xy) / max(uNearLight[i].z, 1e-3), 0.0);
      glowNear += apart * glow;
      lightNear += apart * light;
      glowJoined += join * glow;
      lightJoined += join * light;
    }
    side = mine - nearest;
    share = clamp(0.5 - side / (4.0 * uDevicePx), 0.0, 1.0);
    // Lengths built into the look (in design units) follow the shared design unit.
    scale = sumScale / nearTotal;
    bevel = sumBevel / nearTotal;
    refract = sumRefract / nearTotal;
    blurShift = uBlurShift + log2(max(scale, 1e-3));
    shadowAmount = sumShadow.x / nearTotal;
    shadowSoft = sumShadow.y / nearTotal;
    shadowOffset = sumShadow.z / nearTotal;
    ny = sumPlace.x / nearTotal;
    nx = sumPlace.y / nearTotal;
    ly = sumPlace.z / nearTotal;
    if (dot(sumDir, sumDir) > 1e-6) lightDir = normalize(sumDir);
    lineAlpha = sumAlpha / nearTotal;
    if (sumAlpha > 1e-4) {
      lineColor = sumLine / sumAlpha;
      lineWidth = sumWidth / sumAlpha;
    }
    mirrorShape = sumMirror / nearTotal;
    glowNear = glowNear / nearTotal + glowJoined;
    lightNear = lightNear / nearTotal + lightJoined;
    ownLight = 1.0 - apartAll / nearTotal;
  }

  // Drop shadow: tight + ambient, kept near the glass, faded before the canvas edge.
  float vFade = smoothstep(-0.1, 0.9, ny) * 0.92 + 0.08;
  // (uShadowFlush: the shadow is whole from the edge on, with no lighter band between it and the glass.)
  float outside = mix(smoothstep(-4.0 * scale, 14.0 * scale, dist), 1.0, uShadowFlush);
  float near = 1.0 - smoothstep(-6.0 * scale, shadowSoft, caster(local - vec2(0.0, shadowOffset)));
  float far = 1.0 - smoothstep(-10.0 * scale, shadowSoft * 1.5, caster(local - vec2(0.0, shadowOffset * 1.6)));
  // (uRoom: what the canvas keeps at its sides and top for the glass alone. The shadow ends before it.)
  float border = min(min(px.x - uRoom.x, px.y - uRoom.y), min(uSize.x - px.x - uRoom.x, uSize.y - px.y));
  float sh = clamp((near + far) * shadowAmount * vFade * outside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
  // One glass over the other, the upper one's shadow falls across the line between the two, onto
  // the lower one's side, and the shared place (ny) there says "above my middle: no shadow": the
  // shadow would stop at the line. So stacked glasses each cast their own shadow whole, on both
  // sides of the line, as two that have not melted do (see share below). stacked: 0 for glasses
  // side by side, where nothing of this is done, to 1 for one right over the other.
  float stacked = 0.0;
  if (uNearCount > 0.0) {
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      vec4 n = uNear[i];
      float gapX = abs(n.x - uBodyX) - uHalf.x - n.z;
      float gapY = abs(n.y) - uHalf.y - n.w;
      stacked = max(stacked, smoothstep(0.0, 1.0, (gapY - gapX) / max(min(uHalf.y, n.w), 1e-3)));
    }
    if (stacked > 0.0) {
      bool alone = uBlobShape.y > 0.0 && uBlobLine.z > 0.5;
      vec2 nearAt = local - vec2(0.0, uShadowOffset);
      vec2 farAt = local - vec2(0.0, uShadowOffset * 1.6);
      float ownNear = 1.0 - smoothstep(-6.0, uShadowSoft, alone ? bodyShape(nearAt) : selfShape(nearAt));
      float ownFar = 1.0 - smoothstep(-10.0, uShadowSoft * 1.5, alone ? bodyShape(farAt) : selfShape(farAt));
      float ownFade = smoothstep(-0.1, 0.9, local.y / uHalf.y) * 0.92 + 0.08;
      float ownOutside = mix(smoothstep(-4.0, 14.0, mine), 1.0, uShadowFlush);
      float own = clamp((ownNear + ownFar) * uShadow * ownFade * ownOutside, 0.0, 0.85) * smoothstep(0.0, 14.0, border);
      sh = mix(sh, own, stacked);
    }
  }
  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));

  // Glow (see below): its strength here. It stays inside the glass unless a halo is asked for
  // (uGlowHalo: 1 = around the body, 2 = around the blob; and how much).
  float glowAt = 0.0;
  if (uGlow.w > 0.0) {
    vec2 gd = (local - uGlow.xy) / max(uGlow.z, 1.0);
    glowAt = uGlow.w * exp(-dot(gd, gd));
    if (uGlowHalo.x > 0.5) {
      // Past that edge it brightens the page the same way: the page's own colour at its
      // brightest, laid over just thick enough to lift the surface colour to L^(1 / (1 + halo)).
      float edgeDist = uGlowHalo.x > 1.5 ? roundRect(local - uBlob.xy, uBlob.zw, uBlobShape.x) : bodyRect(local - vec2(uBodyX, 0.0), uCorners);
      float halo = glowAt * uGlowHalo.y * exp(-max(edgeDist, 0.0) / 28.0) * smoothstep(0.0, 14.0, border);
      float pageL = max(dot(uSurface, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
      float pageMax = max(max(uSurface.r, uSurface.g), uSurface.b);
      float cover = clamp((pow(pageL, 1.0 / (1.0 + halo)) / pageL - 1.0) * pageMax / max(1.0 - pageMax, 1e-3), 0.0, 1.0);
      outsideCol = vec4(uSurface / max(pageMax, 1e-3) * cover, cover + outsideCol.a * (1.0 - cover));
    }
  }

  // Outside the glass the shadow (and the halo) is the whole pixel: about half of every canvas
  // stops here, before the bevel, the bend and the light are worked out.
  float aa = max(fwidth(dist), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa, dist);
  // Past the line, the neighbour's own canvas draws the body: here only this glass's share of the
  // shadow the two cast together. Along the line the two canvases cross-fade over a few px: the
  // one beneath draws its glass a little past the line, and the one above fades in over it, so
  // what little the two pictures differ by (each blurs its own picture of the page) does not show
  // as a line. cover: how much of the glass this canvas draws here.
  float cover = 1.0;
  if (uNearCount > 0.0) {
    // (Stacked, each casts its own shadow on both sides: see stacked above.)
    outsideCol *= stacked > 0.0 ? mix(share, 1.0, stacked) : share;
    float fade = 4.0 * uCssPx;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      float s = mine - nearD[i];
      if (uNearPair[i].x > 0.5) cover *= step(s, fade + 2.0 * uDevicePx);
      else cover *= smoothstep(fade, -fade, s);
    }
    if (cover <= 0.0 && !pre) {
      outColor = outsideCol * (1.0 - mask);
      return;
    }
  }
  if (mask <= 0.0 && !pre) {
    outColor = outsideCol;
    return;
  }

  // The lighting belongs to the body. A melted blob takes none of it (no reflection, inner
  // shading, rim light or caustic): its face stays flat, and the light fades out where it begins.
  float lit = 1.0;
  if (uBlobShape.y > 0.0) lit = 1.0 - smoothstep(-2.0, 8.0, bodyRect(local - vec2(uBodyX, 0.0), uCorners));
  // A blob with a glass of its own: its tint, frost and bend take over where the light leaves.
  float own = (1.0 - lit) * uBlobLine.z;
  float frostCover = mix(uFrost, uBlobMat.x, own);
  float frostBlur = mix(uFrostBlur, uBlobMat.y, own);
  float bendCurve = mix(uBendCurve, uBlobMat.z, own);
  float edgeBand = mix(uEdgeBand, uBlobMat.w, own);

  // Surface normal from the bevel height field.
  float e = 1.25 * scale;
  float h = height(local, bevel);
  vec2 grad = vec2(height(local + vec2(e, 0.0), bevel) - h, height(local + vec2(0.0, e), bevel) - h) / e;
  vec3 normal = normalize(vec3(-grad * 42.0 * scale, 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.0, bevel * edgeBand, -dist);
  vec2 dir = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);

  vec3 glass;
  if (uTextured > 0.5 && uBezel.x > 0.0) {
    // Bezel bend (Glisse's optics, MIT). uBezel: the bevel's width, the pull at the very edge
    // (design units), the zoom, and how far apart the colours are read along the pull.
    // The way in from the rim turns smoothly round each corner: that of a shape whose corners
    // are at least as round as the bevel is wide (the field; see uFieldRadius).
    float fd = field(local);
    vec2 way = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
    float x = clamp(-dist / uBezel.x, 0.0, 1.0);
    float pull = uBezel.y * (1.0 - sqrt((2.0 - x) * x));
    vec2 middle = uCenter + vec2(uBodyX, 0.0);
    vec2 base = middle + (local - vec2(uBodyX, 0.0)) / uBezel.z - way * pull;
    vec2 spread = way * pull * uBezel.w;
    // (Read apart by under a fifth of a device px, the colours are one reading.)
    bool split = dot(spread, spread) * uUnit * uUnit >= 0.04;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted: each colour gathers its own patch, where the weight of its readings lies.
      // (Deep in large glass it is read from the frost's own picture, as on every other bend.)
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) {
        vec3 here = split
          ? vec3(frosted(base + spread * 0.7778, frostBlur).r, frosted(base, frostBlur).g, frosted(base - spread * 0.7778, frostBlur).b)
          : frosted(base, frostBlur);
        frost = mix(here, frost, deep);
      }
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = frost;
    } else if (split) {
      // Seven readings along the bend: red weighted to the far end, blue to the near, green
      // between, each as soft as the readings are apart, so the colours run into each other.
      float wide = max(log2(max(length(spread) * uUnit / 3.0, 1.0)), 0.0);
      vec3 a = backdrop(toUv(base + spread), wide);
      vec3 b = backdrop(toUv(base + spread * 0.6667), wide);
      vec3 c = backdrop(toUv(base + spread * 0.3333), wide);
      vec3 d = backdrop(toUv(base), wide);
      vec3 f = backdrop(toUv(base - spread * 0.3333), wide);
      vec3 g = backdrop(toUv(base - spread * 0.6667), wide);
      vec3 k = backdrop(toUv(base - spread), wide);
      glass = vec3(
        (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
        (b.g * 0.3333 + c.g * 0.6667 + d.g + f.g * 0.6667 + g.g * 0.3333) / 3.0,
        (f.b * 0.3333 + g.b * 0.6667 + k.b) * 0.5);
    } else {
      glass = backdrop(toUv(base), 0.0);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5 && (uRadial.x > 0.0 || uRadial.y > 0.0)) {
    // Radial bend, then frost: the old SVG card's rim.
    float ratio = radialRatio(dist);
    float sharpLod = max(uBlurShift, 0.0);
    if (uFrostBlur > 0.0 && dist < frostReach) {
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frostedRadial(local, dist, uFrostBlur * mix(1.0, uFrostEdge, pow(ratio, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod), frost, uFrostMix) : frost;
    } else {
      glass = bent(uCenter + local, radialBend(local, dist), uDisp * 0.35, sharpLod);
    }
    if (uSaturation != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, uSaturation), 0.0);
  } else if (uTextured > 0.5) {
    // Refraction: magnify the middle, bend inwards at the rim, split colours slightly.
    // A lens with square corners (uBand > 0) bends deeper than its corner radius. The
    // bend then follows a shape whose corners are at least that round: on the real
    // shape its direction would break along the diagonals. Mask and light keep the real shape.
    float bendEdge = edge;
    vec2 bendDir = dir;
    if (uBand > 0.0) {
      float fd = field(local);
      bendDir = normalize(vec2(field(local + vec2(e, 0.0)) - fd, field(local + vec2(0.0, e)) - fd) + 1e-6);
      bendEdge = 1.0 - smoothstep(0.0, uBand, -fd);
    }
    vec2 magnified = local / (uMag * h + 1.0);
    vec2 bend = -bendDir * refract * pow(bendEdge, bendCurve);
    float split = uDisp * 0.35 * (1.0 - own);
    float lod = max(mix(uBlurCenter, uBlurEdge, pow(bendEdge, 1.3)) + blurShift, 0.0);
    vec2 at = uCenter + magnified;
    if (frostBlur > 0.0 && dist < frostReach) {
      // Frosted (inside the glass only: outside, nothing of it shows). The frost hides the
      // colour split, so one bent point is enough; uFrostMix lets the sharp bend show through.
      float deep = frostDeep(dist);
      vec3 frost = deep > 0.0 ? frostPicture() : vec3(0.0);
      if (deep < 1.0) frost = mix(frosted(at + bend, frostBlur * mix(1.0, uFrostEdge, pow(bendEdge, 1.3))), frost, deep);
      if (pre) {
        outColor = vec4(frost, 1.0);
        return;
      }
      glass = uFrostMix < 1.0 ? mix(bent(at, bend, split, lod), frost, uFrostMix) : frost;
    } else {
      glass = bent(at, bend, split, lod);
    }
    // Vibrancy: what shows through, more (or less) saturated; a blob's own glass has its own.
    float vivid = mix(uSaturation, uBlobLook.w, own);
    if (vivid != 1.0) glass = max(mix(vec3(dot(glass, vec3(0.2126, 0.7152, 0.0722))), glass, vivid), 0.0);
  } else {
    // Tinted glass: its own colour in the middle, thinning towards the rim.
    glass = mix(uSurface, uColor, 1.0 - edge * uEdgeClear);
  }

  // (The frost's own pass ends here: where there is no frost, its picture is empty.)
  if (pre) {
    outColor = vec4(0.0);
    return;
  }

  // Top reflection.
  float top = ((1.0 - smoothstep(-0.05, 0.75, ny)) * (1.0 - nx * 0.12) * uTopRefl * 0.6 + uTopBase) * lit;
  vec3 topDim = dim(1.0 - vec3(1.0, 1.0, 0.72) * top);
  glass *= topDim;
  vec3 seenThrough = glass;

  // Frosted resting state: a still lens is the flat highlight colour.
  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));
  // Melted into a neighbour (COHESION), the glass turns into that one's tint or colour across the
  // bridge. Clear glass beside tinted turns all the way by the line, for the tinted side cannot
  // draw what lies behind: that one keeps its own look, and the clear side meets it there.
  float mirrorShare = 1.0;
  if (uNearCount > 0.0) {
    vec3 sumLook = glass;
    float sumW = 1.0;
    float sumMirrors = 1.0;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      bool clearNear = uNearLook[i].y > 0.5;
      float t = clearNear == (uTextured > 0.5) ? nearT[i] : (clearNear ? 0.0 : min(1.0, 2.0 * nearT[i]));
      float w = t / max(1.0 - t, 1e-4);
      vec3 look = clearNear ? mix(seenThrough, uNearTint[i].rgb, uNearTint[i].a) : mix(uSurface, uNearTint[i].rgb, 1.0 - edge * uEdgeClear) * topDim;
      sumLook += w * look;
      sumW += w;
      sumMirrors += w * uNearMirror[i].w;
    }
    glass = sumLook / sumW;
    // What it mirrors is shared the same way: towards tinted glass, which mirrors nothing, it fades
    // out. Each canvas mirrors its own picture of the surroundings, so the mirror fades out across
    // the bridge too, to nothing on the line: the middle of one body mirrors nothing anyway.
    mirrorShare = sumMirrors / sumW;
    for (int i = 0; i < 4; i++) {
      if (float(i) >= uNearCount) break;
      mirrorShare *= 1.0 - 4.0 * nearT[i] * (1.0 - nearT[i]);
    }
  }

  // Inner shading: just inside the rim, a wide band on the left, a deep ring.
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float inner = uInner * lit;
  float innerBand = smoothstep(bevel * -0.19, bevel * -0.024, dist);
  glass *= dim(1.0 - innerBand * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2);
  float deepBand = smoothstep(bevel * -0.73, bevel * -0.13, dist);
  glass *= dim(1.0 - deepBand * left * inner * 2.0);
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  glass *= dim(1.0 - ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5);

  // Rim light + fresnel; leans a little towards the cursor when there is one.
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 6.0);
  float rimW = max(uDevicePx * 1.1, scale) * uRimWidth;
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float fall = exp(-(ly / (30.0 * scale)) * (ly / (30.0 * scale)));
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float lean = uLightMix * 0.4;
  float rimDir = mix(studio, aimed, lean);
  float front = mix(right, facing, lean);
  float back = mix(left, away, lean);
  // What this point of the glass mirrors. The bevel is a curved mirror: its very edge looks far
  // out, the way the rim faces there, and the look shortens with depth, down to nothing at the
  // band's inner end (uMirror.z). So a neighbour's picture is squeezed into the rim, deepest
  // where it is nearest and thinner as the rim turns away from it: a crescent on a round glass,
  // on a pill a band that tapers round the ends. Each point gathers a soft patch of the
  // surroundings (uSoft wide) at three places along its look, so the picture has no hard edge.
  // What the glass lies on is gathered the same way on the rim's inner side, as far in as the
  // look goes out (no further than the glass's shorter half): the mirror shows what differs from
  // that, so a picture the glass lies on is not taken for a neighbour. It counts once it differs
  // from the page's surface by more than a neighbour's colour can reach in through those soft
  // patches (uUnder: from where, and where in full): on a plain page it is the surface itself.
  float into = clamp(-dist / mirrorShape.x, 0.0, 1.0);
  float look = mirrorShape.y * (1.0 - into);
  vec2 rimAt = uCenter + local - dir * dist;
  vec2 across = vec2(-dir.y, dir.x) * mirrorShape.z * 0.7;
  bool mirrors = uMirror.x + uMirror.y > 0.0 && into < 1.0;
  float inside = min(uHalf.x, uHalf.y);
  vec3 seen = vec3(0.0);
  vec3 under = mirrors ? vec3(0.0) : uSurface;
  for (int i = 0; i < 3; i++) {
    float ahead = look * (0.4 + 0.3 * float(i));
    vec2 at = rimAt + dir * ahead;
    seen += (around(at, mirrorShape.z) * 0.4 + around(at + across, mirrorShape.z) * 0.3 + around(at - across, mirrorShape.z) * 0.3) * uSeen[i];
    if (mirrors) {
      vec2 below = rimAt - dir * min(ahead, inside);
      under += (around(below, mirrorShape.z) * 0.4 + around(below + across, mirrorShape.z) * 0.3 + around(below - across, mirrorShape.z) * 0.3) * uSeen[i];
    }
  }
  vec3 lies = abs(under - uSurface);
  under = mix(uSurface, under, smoothstep(uUnder.x, uUnder.y, max(max(lies.r, lies.g), lies.b)));
  // The light is white where it lands; the far side and the bottom are lit by what bounces back
  // from the surroundings, and take their colour (white from anything dark or grey).
  float seenMax = max(max(seen.r, seen.g), seen.b);
  vec3 bounce = mix(vec3(1.0), seen / max(seenMax, 1e-3), smoothstep(0.08, 0.5, seenMax) * uBounce.y);
  vec3 rimCol = mix(vec3(1.0), bounce, down * 0.6);
  rimCol = mix(rimCol, bounce * uBounce.x, back * 0.85);
  glass += rimCol * (rimLine * rimDir * uRim + fresnel * front * uFresnel * step(0.001, uRim)) * lit;

  // Reflection: the rim mirrors what differs from what the glass lies on (the page's surface, or
  // the picture under it). A neighbour of another colour shows on the rim that faces it; a darker
  // one dims it a little. What lies under the glass itself shows through it and is mirrored
  // nowhere: the tint covers the glass to its edge.
  // (uMirror: on the line, in the band inside it, that band's depth, the dimming. uSeen.w: the gain.)
  // much: how far what is seen differs from what is under; hue: that difference at full strength.
  vec3 differs = (seen - under) * uSeen.w;
  float much = max(max(abs(differs.r), abs(differs.g)), abs(differs.b));
  vec3 hue = differs / max(much, 1e-4);
  much = min(much, 1.0);
  // On the rim it is the rim light's own line, no thicker; the band begins inside that line.
  float band = pow(1.0 - into, uFall) * uMirror.y * smoothstep(0.0, rimW * 1.8, -dist);
  float mirror = min(lit * max(rimLine * uMirror.x, band), 1.0) * much * mirrorShare;
  // What it lacks of the colour under the glass is taken out of the glass; then the glass is
  // lifted towards the neighbour's colour: dark glass mirrors it on any page.
  glass *= 1.0 - max(-hue, 0.0) * mirror * uMirror.w;
  glass += max(clamp(under + hue, 0.0, 1.0) - glass, 0.0) * mirror;

  // Glow: light let in at one point, fading smoothly with distance. It brightens whatever glass
  // is near, evenly from the middle to the rim, a melted blob included (the halo is above),
  // unless the light is kept to the body (uGlowBlob: how much of it the blob takes).
  // Melted, the light of a press on a neighbour runs on into this side of the bridge.
  float glassL = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float glowHere = glowAt * mix(uGlowBlob, 1.0, lit);
  if (uNearCount > 0.0) glowHere = glowHere * ownLight + glowNear;
  glass *= pow(glassL, 1.0 / (1.0 + glowHere)) / glassL;

  // Pointer light (LIGHT): white laid over the glass, strongest where the press landed and falling
  // off evenly to nothing at its radius. (uLight: its centre, its radius, how white.)
  float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
  if (uNearCount > 0.0) white = white * ownLight + lightNear;
  if (white > 0.0) glass = mix(glass, vec3(1.0), min(white, 1.0));

  // Caustic: warm light gathering inside the bottom edge.
  glass += vec3(1.0, 0.92, 0.86) * smoothstep(0.72, 0.98, depth) * down * uCaustic * lit;

  // Bordered body (outline buttons): a flat line just inside the edge.
  glass = mix(glass, lineColor, smoothstep(-lineWidth - aa, -lineWidth + aa, dist) * lineAlpha);
  // An outline on the very edge, over that line: what is left of the line shows just inside it.
  if (uOutlineWidth > 0.0) glass = mix(glass, uOutline.rgb, smoothstep(-uOutlineWidth - aa, -uOutlineWidth + aa, dist) * uOutline.a);
  // The light on a bezel's rim (Glisse's, as iOS draws it): a line brightest at the very edge
  // and gone 1.22px in, slightly bowed. A light from the upper left lights the left side and the
  // top, its echo the right side and the bottom; it fades out over the corners between and is a
  // little wider on the two it faces.
  if (uBezelShine > 0.0) {
    float toLight = abs(dir.x + dir.y);
    float along = max(-dist, 0.0) / (1.22 * uCssPx * sqrt(max(1.0, toLight)));
    if (along < 1.0) glass = mix(glass, vec3(1.0), uBezelShine * pow(min(1.0, toLight), 1.5) * (1.0 - pow(along, 1.5)));
  }
  // ...and the line of a blob with its own glass, in its own shade.
  glass = mix(glass, vec3(uBlobLine.w), smoothstep(-uBlobLine.x - aa, -uBlobLine.x + aa, dist) * uBlobLine.y * own);
  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);
  // Front layer (selected labels) sits on the frosted pill and fades as the lens clears.
  vec4 fg = texture(uFront, gl_FragCoord.xy / uSize) * mask * cover * uFrost * step(0.5, uTextured);
  outColor = fg + col * (1.0 - fg.a);
}
`;
  function createEngine() {
    const glCanvas = document.createElement("canvas");
    const gl = glCanvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      for (const s of [vs, fs]) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("[liquid-glass] shader failed to compile", gl.getShaderInfoLog(s));
      return null;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const layer = () => {
      const canvas = document.createElement("canvas");
      return { canvas, ctx: canvas.getContext("2d") };
    };
    const filters = (mipmapped) => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    };
    const texture = (mipmapped) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      filters(mipmapped);
      if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    };
    const strip = layer();
    const room = (to, w, h, mipmapped) => {
      if (to.tex && to.w === w && to.h === h) {
        gl.bindTexture(gl.TEXTURE_2D, to.tex);
        return false;
      }
      if (to.tex) gl.deleteTexture(to.tex);
      to.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, to.tex);
      filters(mipmapped);
      gl.texStorage2D(gl.TEXTURE_2D, mipmapped ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
      to.w = w;
      to.h = h;
      return true;
    };
    const upload = (to, from, mipmapped, part) => {
      const w = from.width;
      const h = from.height;
      if (room(to, w, h, mipmapped)) part = null;
      if (part && strip.ctx) {
        const sw = Math.min(w, Math.max(strip.canvas.width, part.w));
        const sh = Math.min(h, Math.max(strip.canvas.height, part.h));
        if (strip.canvas.width !== sw || strip.canvas.height !== sh) {
          strip.canvas.width = sw;
          strip.canvas.height = sh;
        }
        part = { x: Math.min(part.x, w - sw), y: Math.min(part.y, h - sh), w: sw, h: sh };
        const c = strip.ctx;
        c.globalCompositeOperation = "copy";
        c.imageSmoothingEnabled = false;
        c.drawImage(from, part.x, part.y, part.w, part.h, 0, 0, part.w, part.h);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, h - part.y - part.h, gl.RGBA, gl.UNSIGNED_BYTE, strip.canvas);
      } else {
        part = null;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from);
      }
      if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
      return part ?? null;
    };
    const back = layer();
    const front = layer();
    if (!back.ctx || !front.ctx) return null;
    const LAYER_SIZES = 12;
    const layersOf = /* @__PURE__ */ new Map();
    let layerUse = 0;
    const sized = (w, h) => {
      const l = layer();
      l.canvas.width = w;
      l.canvas.height = h;
      return l;
    };
    const layersFor = (w, h, fw, fh) => {
      const key2 = `${w}x${h}|${fw}x${fh}`;
      let l = layersOf.get(key2);
      if (!l) {
        if (layersOf.size >= LAYER_SIZES) {
          let oldest = "";
          let least = Infinity;
          for (const [k, o] of layersOf) if (o.used < least) [oldest, least] = [k, o.used];
          const gone = layersOf.get(oldest);
          for (const o of gone ? [gone.back, gone.front] : []) if (o) o.canvas.width = o.canvas.height = 0;
          layersOf.delete(oldest);
        }
        layersOf.set(key2, l = { back: sized(w, h), front: null, used: 0 });
      }
      if (fw && !l.front) l.front = sized(fw, fh);
      l.used = ++layerUse;
      return l;
    };
    const BACK_SKIP = { most: 2 };
    const backSkipOf = (m, dpr) => {
      const r = m.refraction;
      if (!r || m.blob?.material || clamp(r.blurMix ?? 1) < 1) return 0;
      const soft = Math.max(0, r.blur ?? 0) * Math.min(1, Math.max(0.05, m.tune?.frostEdge ?? 1)) * dpr;
      return soft > 0 ? clamp(Math.floor(Math.log2(soft * 0.8) - 0.5), 0, BACK_SKIP.most) : 0;
    };
    const painted = /* @__PURE__ */ new Map();
    const around = layer();
    if (!around.ctx) return null;
    const pictured = [];
    const mirrored = /* @__PURE__ */ new Map();
    const AROUND_SCALE = 0.5;
    const turning = /* @__PURE__ */ new Set();
    const GLANCE = 0.25;
    const GLANCE_APART = 2;
    const glance = document.createElement("canvas");
    const glanceCtx = glance.getContext("2d", { willReadFrequently: true });
    const glanceOf = (from) => {
      if (!glanceCtx) return null;
      const w = Math.max(1, Math.round(from.width * GLANCE));
      const h = Math.max(1, Math.round(from.height * GLANCE));
      if (glance.width < w || glance.height < h) {
        glance.width = Math.max(glance.width, w);
        glance.height = Math.max(glance.height, h);
      }
      glanceCtx.globalCompositeOperation = "copy";
      glanceCtx.imageSmoothingQuality = "high";
      glanceCtx.drawImage(from, 0, 0, from.width, from.height, 0, 0, w, h);
      return glanceCtx.getImageData(0, 0, w, h).data;
    };
    const unlike = (a, b) => {
      if (a.length !== b.length) return true;
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > GLANCE_APART) return true;
      return false;
    };
    let mixer;
    const mixerOf = () => {
      if (mixer !== void 0) return mixer;
      mixer = null;
      const shader = compile(gl.FRAGMENT_SHADER, MIX);
      const mixing = gl.createProgram();
      const fbo = gl.createFramebuffer();
      if (!shader || !mixing || !fbo) return null;
      gl.attachShader(mixing, vs);
      gl.attachShader(mixing, shader);
      gl.bindAttribLocation(mixing, attr, "a");
      gl.linkProgram(mixing);
      if (!gl.getProgramParameter(mixing, gl.LINK_STATUS)) return null;
      gl.useProgram(mixing);
      gl.uniform1i(gl.getUniformLocation(mixing, "uWas"), 4);
      gl.uniform1i(gl.getUniformLocation(mixing, "uNext"), 5);
      gl.useProgram(program);
      return mixer = { program: mixing, at: gl.getUniformLocation(mixing, "uMix"), fbo, sure: false };
    };
    const settle = (a) => {
      ;
      [a.pic, a.next] = [a.next, a.pic];
      a.since = 0;
    };
    const mix = (a, share, devW, devH) => {
      const m = mixerOf();
      if (!m) return settle(a);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, a.was.tex);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, a.next.tex);
      gl.activeTexture(gl.TEXTURE2);
      room(a.pic, a.w, a.h, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.pic.tex, 0);
      if (!m.sure) {
        m.sure = true;
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          mixer = null;
          return settle(a);
        }
      }
      gl.viewport(0, 0, a.w, a.h);
      gl.useProgram(m.program);
      gl.uniform4f(m.at, a.dx, a.dy, share, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(program);
      gl.viewport(0, 0, devW, devH);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    const AROUND_EVERY = 400;
    const AROUND_WAIT = 2e3;
    let busy = false;
    let ranLast = false;
    const blank = { back: texture(true), front: texture(false) };
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, blank.front);
    gl.activeTexture(gl.TEXTURE0);
    const REPAINT_EVERY = 120;
    const POINTER_NEAR = { reach: 48, after: 600 };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.uniform1i(gl.getUniformLocation(program, "uBack"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "uFront"), 1);
    gl.uniform1i(gl.getUniformLocation(program, "uAround"), 2);
    const FROST_PASS = { area: 15e4, sigma: 5, texel: 2.5, most: 3 };
    gl.uniform1i(gl.getUniformLocation(program, "uFrostPic"), 3);
    const frostPassAt = gl.getUniformLocation(program, "uFrostPass");
    let frostPassHeld = 0;
    const frostPic = { tex: null, fbo: null, w: 0, h: 0, broken: false };
    const frostRoom = (w, h) => {
      if (frostPic.broken) return false;
      if (frostPic.tex && frostPic.w >= w && frostPic.h >= h) return true;
      const tw = Math.max(frostPic.w, w);
      const th = Math.max(frostPic.h, h);
      if (frostPic.tex) gl.deleteTexture(frostPic.tex);
      frostPic.tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, frostPic.tex);
      filters(false);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      frostPic.fbo ??= gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frostPic.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, frostPic.tex, 0);
      frostPic.broken = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      frostPic.w = tw;
      frostPic.h = th;
      return !frostPic.broken;
    };
    const locations = /* @__PURE__ */ new Map();
    const u = (name) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name) ?? null;
    };
    const sent = [];
    const names = [];
    const sizes = [];
    const set = (name, a, b, c, d) => {
      names.push(name);
      sizes.push(b === void 0 ? 1 : c === void 0 ? 2 : d === void 0 ? 3 : 4);
      sent.push(a, b ?? 0, c ?? 0, d ?? 0);
    };
    const held = /* @__PURE__ */ new Map();
    const send = () => {
      for (let i = 0; i < names.length; i++) {
        const at = i * 4;
        const a = sent[at];
        const b = sent[at + 1];
        const c = sent[at + 2];
        const d = sent[at + 3];
        let h = held.get(names[i]);
        if (h && h[0] === a && h[1] === b && h[2] === c && h[3] === d) continue;
        if (!h) held.set(names[i], h = [a, b, c, d]);
        else [h[0], h[1], h[2], h[3]] = [a, b, c, d];
        const to = u(names[i]);
        if (sizes[i] === 1) gl.uniform1f(to, a);
        else if (sizes[i] === 2) gl.uniform2f(to, a, b);
        else if (sizes[i] === 3) gl.uniform3f(to, a, b, c);
        else gl.uniform4f(to, a, b, c, d);
      }
    };
    const shown = /* @__PURE__ */ new WeakMap();
    const views = /* @__PURE__ */ new Set();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dead = false;
    const probeCanvas = document.createElement("canvas");
    probeCanvas.width = probeCanvas.height = 1;
    const probe = probeCanvas.getContext("2d", { willReadFrequently: true });
    const ABSOLUTE = /^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|black|white|transparent)$/i;
    const resolved = /* @__PURE__ */ new Map();
    const resolveColor = (css) => {
      if (!probe) return [1, 1, 1, 1];
      const fixed = ABSOLUTE.test(css) && !/currentcolor/i.test(css);
      const known = fixed ? resolved.get(css) : void 0;
      if (known) return [known[0], known[1], known[2], known[3]];
      const span = document.createElement("span");
      span.style.color = css;
      document.body.appendChild(span);
      const computed = getComputedStyle(span).color;
      span.remove();
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = computed;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
      if (fixed) {
        if (resolved.size > 400) resolved.clear();
        resolved.set(css, [r / 255, g / 255, b / 255, a / 255]);
      }
      return [r / 255, g / 255, b / 255, a / 255];
    };
    const pointer = { x: 0, y: 0, active: false, moved: false, mix: 0 };
    const beam = { x: 0, y: 0, over: null, id: -1 };
    const lights = /* @__PURE__ */ new Map();
    let relit = false;
    const hostOf = (v) => v.canvas.parentElement;
    const onBlob = (s) => !!s.blob && Math.abs(beam.x - (s.sx - s.bodyX + s.blob.x)) <= s.blob.hx && Math.abs(beam.y - (s.sy + s.blob.y)) <= s.blob.hy;
    const under = (v, s) => {
      if ((Math.abs(beam.x - s.sx) > s.hx || Math.abs(beam.y - s.sy) > s.hy) && !onBlob(s)) return false;
      if (s.free) return true;
      const host = hostOf(v);
      return !!host && beam.over instanceof Node && host.contains(beam.over) && !host.matches(':disabled, [data-disabled], [aria-disabled="true"]');
    };
    const innermost = (v) => {
      const host = hostOf(v);
      for (const [other, s] of lights) {
        const inner = hostOf(other);
        if (other !== v && !s.free && other.visible && host && inner && inner !== host && host.contains(inner) && under(other, s)) return false;
      }
      return true;
    };
    const stepLight = (v, dt, still) => {
      const s = lights.get(v);
      if (!s) return false;
      const held2 = s.press || s.key;
      const target = LIGHT.on && held2 ? LIGHT.press : 0;
      if (still) {
        const changed = s.glow.x !== target;
        s.glow.x = target;
        s.glow.v = 0;
        return changed;
      }
      return stepSpring(s.glow, target, held2 ? { omega: 2 * Math.PI / Math.max(LIGHT.rise, 0.01), zeta: clamp(1 - LIGHT.riseBounce, 0.05, 1) } : { omega: 2 * Math.PI / Math.max(LIGHT.fade, 0.01), zeta: 1 }, dt);
    };
    const CHOICES = ":is([role=option],[role=menuitem],[data-glass-item],[data-glass-pick])";
    const flashes = /* @__PURE__ */ new Map();
    const flashTune = (small, brief = false) => {
      if (brief) return { ...flashTune(small), ...GLOW_BRIEF };
      if (small <= 0) return GLOW;
      if (small >= 1) return GLOW_SMALL;
      const mixed = { ...GLOW };
      for (const name of Object.keys(mixed)) mixed[name] = lerp(GLOW[name], GLOW_SMALL[name], small);
      return mixed;
    };
    const flash = (v, x, y, choice, on, halo = false, brief = false) => {
      const host = hostOf(v);
      if (!host) return null;
      let f = flashes.get(v);
      if (!f) flashes.set(v, f = { glow: { x: 0, v: 0 }, spread: { x: 0, v: 0 }, x: 0, y: 0, hold: 0, level: 0, small: 0, height: 0, by: -1, key: false, choice: false, halo: false, brief: false });
      const r = host.getBoundingClientRect();
      if (f.glow.x < 0.08) f.spread.x = f.spread.v = 0;
      f.x = x === void 0 ? 0 : clamp(x - (r.left + r.width / 2), -r.width / 2, r.width / 2);
      f.y = y === void 0 ? 0 : clamp(y - (r.top + r.height / 2), -r.height / 2, r.height / 2);
      f.choice = !!choice;
      f.halo = halo;
      f.brief = brief;
      f.height = (choice ?? on ?? host).offsetHeight;
      f.small = choice ? 0 : 1 - smooth(2, 2.4, (on ?? host).offsetWidth / Math.max(f.height, 1));
      const tune = flashTune(f.small, f.brief);
      f.level = Math.min(Math.max(f.glow.x, 0) + (choice ? tune.select : 1), tune.stack);
      f.hold = tune.hold;
      wake();
      return f;
    };
    const stepFlash = (v, dt, still) => {
      const f = flashes.get(v);
      if (!f) return false;
      if (still) {
        const changed = f.glow.x !== 0;
        f.glow.x = f.glow.v = f.spread.x = f.spread.v = f.hold = 0;
        return changed;
      }
      const lit = f.by !== -1 || f.key || f.hold > 0;
      const holding = f.hold > 0;
      f.hold = Math.max(0, f.hold - dt);
      const tune = flashTune(f.small, f.brief);
      const a = stepSpring(f.glow, lit ? f.level : 0, { omega: lit ? tune.riseSpeed : tune.fadeSpeed, zeta: 1 }, dt);
      const b = stepSpring(f.spread, lit || f.glow.x > 4e-3 ? 1 : 0, { omega: tune.spreadSpeed, zeta: 1 }, dt);
      return holding || a || b && f.glow.x > 4e-3;
    };
    const flashOf = (v) => {
      const f = flashes.get(v);
      if (!f || f.glow.x <= 4e-3) return void 0;
      const tune = flashTune(f.small, f.brief);
      const k = Math.max(0.5, v.grow ?? 1);
      const far = clamp(f.spread.x);
      const reach = f.choice ? tune.selectReach + tune.selectSpread * far : tune.reach + tune.spread * far;
      return { x: f.x / k, y: f.y / k, r: f.height * reach, amount: Math.max(0, f.glow.x) * tune.amount, blob: 1, halo: f.halo ? { around: "body", amount: tune.halo } : void 0 };
    };
    const pulls = /* @__PURE__ */ new Map();
    const pulledOf = (v) => {
      let p = pulls.get(v);
      if (!p) pulls.set(v, p = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, by: null, driftX: 0, driftY: 0, own: null, moved: "", scaled: "" });
      return p;
    };
    const restOf = (host, p) => {
      const r = host.getBoundingClientRect();
      return { x: r.left + r.width / 2 - p.x.x, y: r.top + r.height / 2 - p.y.x };
    };
    const letGo = (v, p) => {
      p.by = null;
      v.held = false;
    };
    const stepPull = (v, dt, still) => {
      const p = pulls.get(v);
      if (!p && v.grow === void 0) return false;
      const host = hostOf(v);
      if (!host) return false;
      const s = p ?? pulledOf(v);
      if (s.by && (v.pull !== true || !PULL.on)) letGo(v, s);
      let sx = 1;
      let sy = 1;
      let moving = false;
      if (still) {
        s.x.x = s.x.v = s.y.x = s.y.v = s.driftX = s.driftY = 0;
      } else if (s.by || s.x.x !== 0 || s.y.x !== 0 || s.x.v !== 0 || s.y.v !== 0 || s.driftX !== 0 || s.driftY !== 0) {
        const w = Math.max(host.offsetWidth, 1);
        const h = Math.max(host.offsetHeight, 1);
        const size = Math.max(w, h);
        const small = size <= PULL.smallUntil;
        let tx = 0;
        let ty = 0;
        const by = s.by;
        if (by) {
          const at2 = restOf(host, s);
          const dx = small ? by.nowX - by.x - (at2.x - by.cx) : by.nowX - clamp(by.nowX, at2.x - w / 2, at2.x + w / 2);
          const dy = small ? by.nowY - by.y - (at2.y - by.cy) : by.nowY - clamp(by.nowY, at2.y - h / 2, at2.y + h / 2);
          const limit = small ? PULL.smallReach + PULL.smallReachPerPx * size : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * size);
          tx = rubberBand(dx, limit, PULL.resistance);
          ty = rubberBand(dy, limit, PULL.resistance);
          if (dt > 0) {
            s.driftX += ((at2.x - by.lastX) / dt - s.driftX) * Math.min(1, dt * PULL.driftIn);
            s.driftY += ((at2.y - by.lastY) / dt - s.driftY) * Math.min(1, dt * PULL.driftIn);
          }
          by.lastX = at2.x;
          by.lastY = at2.y;
        } else {
          s.driftX = Math.abs(s.driftX) < 1 ? 0 : s.driftX * Math.exp(-dt * PULL.driftOut);
          s.driftY = Math.abs(s.driftY) < 1 ? 0 : s.driftY * Math.exp(-dt * PULL.driftOut);
        }
        const spring = by ? { omega: 2 * Math.PI / (PULL.follow + PULL.followPerPx * by.size), zeta: 1 } : { omega: 2 * Math.PI / PULL.release, zeta: 1 - PULL.releaseBounce };
        const mx = stepSpring(s.x, tx, spring, dt);
        const my = stepSpring(s.y, ty, spring, dt);
        const most = small ? PULL.smallStretchMax : PULL.stretchMax;
        const along2 = (pull, length, drift) => Math.min(most, PULL.stretch * Math.abs(pull.x) / length + PULL.stretchPerSpeed * Math.abs(pull.v) + PULL.stretchPerDrift * Math.abs(drift));
        const kx = along2(s.x, w, s.driftX);
        const ky = along2(s.y, h, s.driftY);
        sx = (1 + kx) / Math.sqrt(1 + ky);
        sy = (1 + ky) / Math.sqrt(1 + kx);
        moving = !!by || mx || my || s.driftX !== 0 || s.driftY !== 0;
      }
      const on = Math.abs(s.x.x) > 0.01 || Math.abs(s.y.x) > 0.01;
      const px = `${s.x.x.toFixed(3)}px`;
      const py = `${s.y.x.toFixed(3)}px`;
      const moved = !on ? "" : s.own ? `calc(${s.own[0]} + ${px}) calc(${s.own[1] ?? "0px"} + ${py})` : `${px} ${py}`;
      const grow = v.grow ?? 1;
      const even = Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4;
      const scaled = even ? grow === 1 ? "" : grow.toFixed(4) : `${(grow * sx).toFixed(5)} ${(grow * sy).toFixed(5)}`;
      if (moved !== s.moved || scaled !== s.scaled) moving = true;
      if (moved !== s.moved) host.style.translate = s.moved = moved;
      if (scaled !== s.scaled) host.style.scale = s.scaled = scaled;
      const at = v.pulled ?? (v.pulled = { x: 0, y: 0, sx: 1, sy: 1 });
      at.x = on ? s.x.x : 0;
      at.y = on ? s.y.x : 0;
      at.sx = even ? 1 : sx;
      at.sy = even ? 1 : sy;
      return moving;
    };
    const aimOf = (m) => {
      const dx = pointer.x - m.screenX;
      const dy = pointer.y - m.screenY;
      const d = Math.hypot(dx, dy);
      const mix2 = m.cursorLight ? pointer.mix : 0;
      const aim = mix2 > 0 && d > 0.5 ? Math.round(Math.atan2(dy, dx) * (360 / Math.PI)) * Math.PI / 360 : -Math.PI / 2;
      return { aim, mix: mix2 };
    };
    const shineOf = (lit, m) => {
      const shine = LIGHT.on && m.pointerLight !== false ? clamp(lit.glow.x) : 0;
      if (shine <= 0) return null;
      const pageL = 0.2126 * m.surface[0] + 0.7152 * m.surface[1] + 0.0722 * m.surface[2];
      const side = lit.onBlob && lit.blob ? Math.max(lit.blob.hx, lit.blob.hy) : Math.max(m.hx, m.hy);
      const span = clamp(LIGHT.size * 2 * side, LIGHT.sizeMin, Math.max(LIGHT.sizeMin, LIGHT.sizeMax));
      return [lit.x, lit.y, span, shine * clamp(lerp(LIGHT.strengthDark, LIGHT.strength, smooth(0.25, 0.6, pageL)))];
    };
    const NEAR = 4;
    const NEAR_NAMES = Array.from(
      { length: NEAR },
      (_, i) => ["uNear", "uNearShape", "uNearTint", "uNearLine", "uNearLook", "uNearShade", "uNearMirror", "uNearGlow", "uNearLight"].map((name) => `${name}[${i}]`)
    );
    const NEAR_PAIR = Array.from({ length: NEAR }, (_, i) => `uNearPair[${i}]`);
    const NEAR_VALUES = NEAR_NAMES[0].length * 4 + 2;
    const mirrorOf = (m) => m.refraction ? m.strength * Math.max(0, m.tune?.mirror ?? 1) * clamp((1 - m.refraction.frost) / 0.4) : 0;
    const mirrorShapeOf = (m) => {
      const reached = m.reflection ? clamp(m.reflection.height * MIRROR.reach, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax)) : 0;
      const deep = Math.max(0.01, MIRROR.depth) * Math.max(1, Math.min(m.hx, m.hy, reached || Infinity));
      return { deep, reach: mirrorOf(m) > 0 && m.reflection ? reached : 0, soft: Math.max(0, MIRROR.soft) * reached };
    };
    const nears = /* @__PURE__ */ new Map();
    let shownButtons = /* @__PURE__ */ new Set();
    let meltsChanged = false;
    const measure = (v, m) => {
      const host = hostOf(v);
      if (!host || !m || m.width < 2 || m.height < 2) return null;
      const g = m.scale && m.scale > 0 ? m.scale : 1;
      const radius = Math.max(0, Math.min(m.radius, m.hx - 0.5, m.hy - 0.5));
      const band = m.refraction ? (m.band ?? 0) * m.unit : 0;
      return {
        v,
        m,
        host,
        g,
        sx: m.screenX,
        sy: m.screenY,
        x: m.screenX + m.bodyX * g,
        y: m.screenY,
        hx: Math.max(m.hx, 0.5 * m.unit) * g,
        hy: Math.max(m.hy, 0.5 * m.unit) * g,
        r: radius * g,
        fr: Math.min(Math.max(radius, band), Math.max(0, Math.min(m.hx, m.hy) - 0.5)) * g,
        rest: DESIGN_HEIGHT * m.unit * g,
        du: m.unit * g
      };
    };
    const stackOf = (host) => Number.parseInt(getComputedStyle(host).zIndex) || 0;
    const nearValues = (a, b, k, join, out) => {
      const to = 1 / a.du;
      const m = b.m;
      const r = m.refraction;
      const width = m.border ? Math.max(0, m.borderWidth ?? 1) : 0;
      const line = m.border ?? m.color;
      out.push((b.x - a.sx) * to, (b.y - a.sy) * to, b.hx * to, b.hy * to);
      out.push(b.r * to, b.fr * to, Math.max(k * to, 1e-3), Math.max(m.bevel, 2) * b.du * to);
      out.push(m.color[0], m.color[1], m.color[2], r ? clamp(r.frost) : 0);
      out.push(line[0], line[1], line[2], width > 0 ? clamp(m.borderAlpha ?? 1) : 0);
      out.push((r?.refract ?? 0) * b.du * to, r ? 1 : 0, width * b.g * to, aimOf(m).aim);
      out.push(m.shadow * m.strength, m.shadowSoftness * b.du * to, m.shadowOffset * b.du * to, b.du * to);
      const shapeB = mirrorShapeOf(m);
      const mine = mirrorOf(a.m);
      out.push(shapeB.deep * b.g * to, shapeB.reach * b.g * to, shapeB.soft * b.g * to, mine > 0 ? mirrorOf(m) / mine : 0);
      const glow = m.glow ?? flashOf(b.v);
      if (glow) out.push((b.sx + glow.x * b.g - a.sx) * to, (b.sy + glow.y * b.g - a.sy) * to, glow.r * b.g * to, Math.max(0, glow.amount));
      else out.push(0, 0, 1, 0);
      const lit = lights.get(b.v);
      const light = lit ? shineOf(lit, m) : null;
      if (light) out.push((b.sx + light[0] * b.g - a.sx) * to, (b.sy + light[1] * b.g - a.sy) * to, light[2] * b.g * to, light[3]);
      else out.push(0, 0, 1, 0);
      const [under2, over] = [stackOf(a.host), stackOf(b.host)];
      out.push((under2 !== over ? over > under2 : a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING) ? 1 : 0, join);
    };
    const cohere = (lensOf) => {
      const pool = [];
      const showing = /* @__PURE__ */ new Set();
      for (const v of views) {
        if (v.button !== true || !v.visible) continue;
        showing.add(v);
        let m = lensOf.get(v);
        if (m === void 0) lensOf.set(v, m = v.lens(false));
        const at = measure(v, m);
        if (at) pool.push(at);
      }
      shownButtons = showing;
      const changed = /* @__PURE__ */ new Set();
      const regrouped = /* @__PURE__ */ new Set();
      const melted = /* @__PURE__ */ new Set();
      for (const a of pool) {
        const found = [];
        for (const b of pool) {
          if (b === a || a.host.contains(b.host) || b.host.contains(a.host)) continue;
          const soft = cohesionSoftness(Math.min(a.rest, b.rest));
          if (soft <= 0) continue;
          const gap = Math.max(Math.abs(b.x - a.x) - a.hx - b.hx, Math.abs(b.y - a.y) - a.hy - b.hy);
          const k = soft * (1 - smooth(0.5, 1, gap / soft));
          if (k > 0.05) found.push({ b, gap, k, join: (1 - smooth(soft / 4, soft / 2, gap)) * clamp(COHESION.light) });
        }
        found.sort((p, q) => p.gap - q.gap);
        const values = [];
        const hosts = [];
        for (const { b, k, join } of found.slice(0, NEAR)) {
          nearValues(a, b, k, join, values);
          hosts.push(b.host);
        }
        const was = nears.get(a.v);
        if ((was?.length ?? 0) !== values.length || values.some((x, i) => x !== was[i])) changed.add(a.v);
        if (values.length) {
          nears.set(a.v, values);
          melted.add(a.v);
        } else nears.delete(a.v);
        const before = a.v.near ?? [];
        if (before.length !== hosts.length || hosts.some((h) => !before.includes(h))) {
          a.v.near = hosts.length ? hosts : void 0;
          regrouped.add(a.v);
        }
      }
      for (const v of [...nears.keys()]) {
        if (melted.has(v)) continue;
        nears.delete(v);
        changed.add(v);
      }
      return { changed, regrouped };
    };
    const PART = { grain: 32, most: 0.85 };
    const partOf = (v, m, dpr, devW, devH, skip) => {
      const r = m.refraction;
      if (!r?.part || skip || (r.blur ?? 0) > 0 || (r.radial ?? 0) > 0 || r.bezel && r.bezel.depth > 0 || r.magnify <= -1) return null;
      if (m.blob || m.droplet && m.droplet.r > 0 || m.droplets?.length) return null;
      if (v.button === true && COHESION.on && nears.get(v)?.length) return null;
      const unit = m.unit;
      const s = r.magnify >= 0 ? 1 : 1 / (1 + r.magnify);
      const hx = Math.max(m.hx, unit / 2) + 2;
      const hy = Math.max(m.hy, unit / 2) + 2;
      const push = Math.abs(r.refract) * (1 + 0.35 * Math.abs(r.dispersion)) * unit;
      const lod = Math.max(r.blurCenter, r.blurEdge) + Math.log2(Math.max(unit * dpr / 2.27, 1e-3));
      const reach = 2 ** (Math.ceil(Math.max(lod, 0)) + 2) + 4;
      const span = (lo, hi, size) => {
        const from = Math.max(0, Math.floor(clamp(lo * dpr, 0, size) - reach));
        const to = Math.min(size, Math.ceil(clamp(hi * dpr, 0, size) + reach));
        const length = Math.min(size, Math.ceil((to - from) / PART.grain) * PART.grain);
        return [Math.max(0, Math.min(from, size - length)), length];
      };
      const [x, w] = span(m.cx + Math.min(0, s * (m.bodyX - hx)) - push, m.cx + Math.max(0, s * (m.bodyX + hx)) + push, devW);
      const [y, h] = span(m.cy - s * hy - push, m.cy + s * hy + push, devH);
      return w * h < PART.most * devW * devH ? { x, y, w, h } : null;
    };
    const holds = (held2, part) => !held2 || !!part && held2.x <= part.x && held2.y <= part.y && held2.x + held2.w >= part.x + part.w && held2.y + held2.h >= part.y + part.h;
    const SHOWN = { pad: 3, most: 0.85 };
    const shownOf = (m, dpr, devW, devH, melted, halo) => {
      if (melted || halo || m.blob || m.droplet && m.droplet.r > 0 || m.droplets?.length) return null;
      const unit = m.unit;
      const hx = Math.max(m.hx / unit, 0.5);
      const hy = Math.max(m.hy / unit, 0.5);
      let side = hx;
      let up = hy;
      let down = hy;
      if (m.shadow * m.strength > 0) {
        const soft = m.shadowSoftness;
        const off = m.shadowOffset;
        if (!(soft > 0) || !Number.isFinite(off)) return null;
        side = hx + 1.5 * soft;
        up = hy + Math.max(0, soft - off, 1.5 * soft - 1.6 * off);
        down = hy + Math.max(0, soft + off, 1.5 * soft + 1.6 * off);
      }
      const k = unit * dpr;
      const cx = (m.cx + m.bodyX) / unit;
      const cy = m.cy / unit;
      const x0 = Math.max(0, Math.floor((cx - side) * k) - SHOWN.pad);
      const x1 = Math.min(devW, Math.ceil((cx + side) * k) + SHOWN.pad);
      const y0 = Math.max(0, Math.floor((cy - up) * k) - SHOWN.pad);
      const y1 = Math.min(devH, Math.ceil((cy + down) * k) + SHOWN.pad);
      if (!(x1 > x0 && y1 > y0)) return null;
      return (x1 - x0) * (y1 - y0) < SHOWN.most * devW * devH ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    };
    const draw = (v, refresh, repaint, read, kept = false, lightOnly = false) => {
      const m = read !== void 0 ? read : v.lens(refresh);
      let on = shown.get(v);
      if (!on) shown.set(v, on = { sent: [], box: "" });
      if (!m || m.width < 2 || m.height < 2) {
        v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
        on.sent.length = 0;
        return;
      }
      const box = `${m.left}|${m.top}|${m.width}|${m.height}`;
      if (box !== on.box) {
        on.box = box;
        const st = v.canvas.style;
        st.left = `${m.left}px`;
        st.top = `${m.top}px`;
        st.width = `${m.width}px`;
        st.height = `${m.height}px`;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const devW = Math.max(2, Math.round(m.width * dpr));
      const devH = Math.max(2, Math.round(m.height * dpr));
      if (v.canvas.width !== devW || v.canvas.height !== devH) {
        v.canvas.width = devW;
        v.canvas.height = devH;
        on.sent.length = 0;
      }
      const unit = m.unit;
      const r = m.refraction;
      let fresh = true;
      let p;
      let layers;
      const fronted = !!r && r.paint.length > 1;
      const skip = backSkipOf(m, dpr);
      const part = r?.part ? partOf(v, m, dpr, devW, devH, skip) : null;
      if (r) {
        p = painted.get(v);
        if (!p) painted.set(v, p = { back: { tex: null, w: 0, h: 0 }, front: { tex: null, w: 0, h: 0 }, w: 0, h: 0, skip: 0, at: 0, held: null, near: -Infinity });
        const now = performance.now();
        const sized2 = p.w === devW && p.h === devH && p.skip === skip;
        const held2 = holds(p.held, part);
        if (pointer.active && Math.abs(pointer.x - m.screenX) <= m.width / 2 + POINTER_NEAR.reach && Math.abs(pointer.y - m.screenY) <= m.height / 2 + POINTER_NEAR.reach) p.near = now;
        const away = lightOnly && now - p.near > POINTER_NEAR.after;
        fresh = !repaint && sized2 && held2 && (kept || away || now - p.at < REPAINT_EVERY);
        if (!fresh) {
          const bw = skip ? Math.max(2, Math.ceil(devW / 2 ** skip)) : devW;
          const bh = skip ? Math.max(2, Math.ceil(devH / 2 ** skip)) : devH;
          const l = layersFor(bw, bh, fronted ? devW : 0, fronted ? devH : 0);
          l.back.ctx.setTransform(1, 0, 0, 1, 0, 0);
          l.back.ctx.clearRect(0, 0, bw, bh);
          if (skip) l.back.ctx.setTransform(bw / m.width, 0, 0, bh / m.height, 0, 0);
          else l.back.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (fronted && l.front) {
            l.front.ctx.setTransform(1, 0, 0, 1, 0, 0);
            l.front.ctx.clearRect(0, 0, devW, devH);
            l.front.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
          fresh = r.paint(l.back.ctx, (l.front ?? front).ctx) === false && sized2 && held2;
          if (!fresh) {
            layers = l;
            p.w = devW;
            p.h = devH;
            p.skip = skip;
            p.at = now;
          }
        }
      }
      sent.length = names.length = sizes.length = 0;
      const clear = r ? clamp((1 - r.frost) / 0.4) : 0;
      const mirror = m.strength * Math.max(0, m.tune?.mirror ?? 1) * clear;
      const f = mirror > 1e-3 ? m.reflection : void 0;
      if (refresh && m.reflection && !f) {
        const idle = mirrored.get(v);
        if (idle) idle.due = true;
      }
      let picture;
      let begun = false;
      let seen;
      let share = -1;
      if (f) {
        let a = mirrored.get(v);
        if (!a) {
          if (MIRROR.fade > 0) mixerOf();
          mirrored.set(
            v,
            a = {
              pic: { tex: null, w: 0, h: 0 },
              was: { tex: null, w: 0, h: 0 },
              next: { tex: null, w: 0, h: 0 },
              since: 0,
              over: 0,
              even: false,
              dx: 0,
              dy: 0,
              glance: null,
              w: 0,
              h: 0,
              at: 0,
              left: 0,
              top: 0,
              reach: 0,
              due: true,
              timer: 0,
              busy: false
            }
          );
        }
        seen = a;
        const taken = a;
        const reach = clamp(f.height * MIRROR.reach, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax));
        const aw = Math.max(2, Math.ceil((m.width + 2 * reach) * AROUND_SCALE));
        const ah = Math.max(2, Math.ceil((m.height + 2 * reach) * AROUND_SCALE));
        const now = performance.now();
        if (refresh || f.live && repaint || a.w !== aw || a.h !== ah || a.reach !== reach) a.due = true;
        if (a.due && a.w && v.around === "moving" && !f.live) {
        } else if (a.due && a.w && busy && !f.live && now - a.at < AROUND_WAIT) {
          a.busy = true;
        } else if (a.due && a.w && now - a.at < AROUND_EVERY) {
          if (!a.timer)
            a.timer = window.setTimeout(
              () => {
                taken.timer = 0;
                if (mirrored.get(v) !== taken) return;
                v.repaint = true;
                wake();
              },
              AROUND_EVERY - (now - a.at)
            );
        } else if (a.due) {
          a.due = false;
          if (around.canvas.width !== aw || around.canvas.height !== ah) {
            around.canvas.width = aw;
            around.canvas.height = ah;
          }
          const c = around.ctx;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.clearRect(0, 0, aw, ah);
          c.setTransform(AROUND_SCALE, 0, 0, AROUND_SCALE, reach * AROUND_SCALE, reach * AROUND_SCALE);
          f.paint(c, reach);
          picture = a;
          if (a.since && now - a.since >= a.over) settle(a);
          const over = Math.max(0, f.live ? Math.min(MIRROR.fade, AROUND_EVERY) : MIRROR.fade);
          const same = a.pic.tex !== null && a.w === aw && a.h === ah && a.reach === reach;
          const glanced = over > 0 ? glanceOf(around.canvas) : null;
          if (same && glanced && a.glance && unlike(glanced, a.glance) && mixerOf()) {
            begun = true;
            a.since = now;
            a.over = over;
            a.even = !!f.live;
            a.dx = (m.left - a.left) * AROUND_SCALE / aw;
            a.dy = -(m.top - a.top) * AROUND_SCALE / ah;
          } else if (!same) a.since = 0;
          a.glance = glanced;
          a.w = aw;
          a.h = ah;
          a.at = now;
          a.left = m.left;
          a.top = m.top;
          a.reach = reach;
          pictured.push(a);
          fresh = false;
        }
        if (a.since) {
          fresh = false;
          const t = (now - a.since) / a.over;
          share = t >= 1 ? 1 : a.even ? t : 0.5 - 0.5 * Math.cos(Math.PI * t);
          if (t < 1) turning.add(v);
        }
        set("uAroundBox", (a.left - m.left - a.reach) / unit, (a.top - m.top - a.reach) / unit, a.w / AROUND_SCALE / unit, a.h / AROUND_SCALE / unit);
        set("uAroundScale", AROUND_SCALE * unit);
        set("uReach", reach / unit);
      } else {
        set("uAroundBox", 0, 0, 1, 1);
        set("uAroundScale", 1);
        set("uReach", 0);
      }
      set("uTextured", r ? 1 : 0);
      set("uRefract", r?.refract ?? 0);
      set("uMag", r?.magnify ?? 0);
      set("uDisp", r?.dispersion ?? 0);
      set("uBlurCenter", r?.blurCenter ?? 0);
      set("uBlurEdge", r?.blurEdge ?? 0);
      set("uBlurShift", Math.log2(Math.max(unit * dpr / 2.27, 1e-3)));
      set("uFrost", r?.frost ?? 0);
      set("uBackSkip", skip);
      set("uFrostBlur", Math.max(0, r?.blur ?? 0) / unit);
      set("uFrostMix", clamp(r?.blurMix ?? 1));
      const radial = Math.max(0, r?.radial ?? 0);
      set("uRadial", radial * window.innerWidth / unit, radial * window.innerHeight / unit);
      const bezel = r?.bezel && r.bezel.depth > 0 ? r.bezel : void 0;
      set("uBezel", bezel ? bezel.depth / unit : 0, bezel ? bezel.bend / unit : 0, bezel ? clamp(bezel.zoom ?? 1, 0.25, 8) : 1, bezel ? Math.max(0, bezel.split ?? 0) : 0);
      set("uBezelShine", bezel ? clamp(bezel.shine ?? 0) : 0);
      set("uCssPx", 1 / unit);
      set("uSize", devW, devH);
      set("uRoom", Math.max(0, m.room?.x ?? 0) * dpr, Math.max(0, m.room?.top ?? 0) * dpr);
      set("uUnit", unit * dpr);
      set("uDevicePx", 1 / (unit * dpr));
      set("uCenter", m.cx / unit, m.cy / unit);
      set("uHalf", Math.max(m.hx / unit, 0.5), Math.max(m.hy / unit, 0.5));
      const radius = Math.max(0, Math.min(m.radius, m.hx - 0.5, m.hy - 0.5) / unit);
      set("uRadius", radius);
      const band = r ? bezel ? bezel.depth / unit : m.band ?? 0 : 0;
      set("uBand", band);
      const field = (corner) => Math.min(Math.max(corner, band), Math.max(0, (Math.min(m.hx, m.hy) - 0.5) / unit));
      set("uFieldRadius", field(radius));
      const [tl, tr, br, bl] = m.corners ? m.corners.map((corner) => Math.max(0, Math.min(corner, m.hx - 0.5, m.hy - 0.5) / unit)) : [radius, radius, radius, radius];
      set("uCorners", tl, tr, br, bl);
      set("uFieldCorners", field(tl), field(tr), field(br), field(bl));
      set("uBodyX", m.bodyX / unit);
      set("uDrop", (m.droplet?.x ?? 0) / unit, (m.droplet?.r ?? 0) / unit, (m.droplet?.k ?? 0) / unit);
      const drops = m.droplets;
      const dropCount = drops ? Math.min(DROP_NAMES.length, drops.length) : 0;
      set("uDropCount", dropCount);
      for (let i = 0; i < dropCount; i++) set(DROP_NAMES[i], drops[i].x / unit, drops[i].y / unit, drops[i].r / unit, drops[i].k / unit);
      const blob = m.blob;
      set("uBlob", (blob?.x ?? 0) / unit, (blob?.y ?? 0) / unit, (blob?.hx ?? 0) / unit, (blob?.hy ?? 0) / unit);
      set("uBlobShape", (blob?.r ?? 0) / unit, (blob?.k ?? 0) / unit);
      set("uBlobNeck", (blob?.neck?.x ?? 0) / unit, (blob?.neck?.w ?? 0) / unit);
      set("uBlobFade", blob?.fade?.amount ?? 0, blob?.fade?.reach ?? 0.5);
      const mat = blob?.material;
      set("uBlobMat", clamp(mat?.frost ?? 0), Math.max(0, mat?.blur ?? 0) / unit, Math.max(0.05, mat?.bendCurve ?? 1.6), 0.35 * Math.max(0.05, mat?.bendDepth ?? 1));
      set("uBlobLine", Math.max(0, mat?.borderWidth ?? 0) / unit, clamp(mat?.borderAlpha ?? 0), mat ? 1 : 0, clamp(mat?.borderShade ?? 1));
      const look = mat?.color ?? m.color;
      set("uBlobLook", look[0], look[1], look[2], Math.max(0, mat?.saturation ?? m.tune?.saturation ?? 1));
      set("uBevel", Math.max(m.bevel, 2));
      const k = m.tune ?? {};
      set("uRim", 0.55 * m.strength * (k.rim ?? 1));
      set("uCaustic", 0.08 * m.strength * (k.caustic ?? 1));
      set("uInner", 0.1 * m.strength * (k.inner ?? 1));
      set("uTopRefl", 0.3 * m.strength * (k.reflection ?? 1));
      set("uTopBase", 0.02 * m.strength * (k.reflection ?? 1));
      set("uRimWidth", Math.max(0.05, k.rimWidth ?? 1));
      set("uFresnel", 0.02 * (k.fresnel ?? 1));
      const reached = m.reflection ? clamp(m.reflection.height * MIRROR.reach, MIRROR.reachMin, Math.max(MIRROR.reachMin, MIRROR.reachMax)) : 0;
      const deep = Math.max(0.01, MIRROR.depth) * Math.max(1, Math.min(m.hx, m.hy, reached || Infinity)) / unit;
      set("uMirror", clamp(MIRROR.line) * mirror, MIRROR.band * mirror, deep, clamp(MIRROR.dim));
      set("uSoft", Math.max(0, MIRROR.soft) * reached / unit);
      const shares = Math.max(MIRROR.near + MIRROR.mid + MIRROR.far, 1e-3);
      set("uSeen", MIRROR.near / shares, MIRROR.mid / shares, MIRROR.far / shares, Math.max(0, MIRROR.gain));
      set("uBounce", Math.max(0, MIRROR.bounce), clamp(MIRROR.tint) * clear);
      set("uFall", Math.max(0.05, MIRROR.fall));
      set("uUnder", Math.max(0, MIRROR.under), Math.max(MIRROR.under + 1e-3, MIRROR.underFull));
      set("uBendCurve", Math.max(0.05, k.bendCurve ?? 1.6));
      set("uEdgeBand", 0.35 * Math.max(0.05, k.bendDepth ?? 1));
      set("uSaturation", Math.max(0, k.saturation ?? 1));
      set("uFrostEdge", Math.max(0.05, k.frostEdge ?? 1));
      set("uShadow", m.shadow * m.strength);
      set("uShadowSoft", m.shadowSoftness);
      set("uShadowOffset", m.shadowOffset);
      set("uShadowFlush", m.shadowFlush ? 1 : 0);
      set("uSurface", ...m.surface);
      set("uColor", ...m.color);
      set("uEdgeClear", m.edgeClear);
      set("uBorder", ...m.border ?? m.color);
      const outlined = m.outline && m.outline.alpha > 0 ? Math.max(0, m.outline.width) : 0;
      set("uBorderWidth", m.border ? (Math.max(0, m.borderWidth ?? 1) + outlined) / unit : 0);
      set("uOutline", ...m.outline?.color ?? m.color, outlined ? clamp(m.outline.alpha) : 0);
      set("uOutlineWidth", outlined / unit);
      set("uBorderAlpha", clamp(m.borderAlpha ?? 1));
      const { aim, mix: lightMix } = aimOf(m);
      set("uLightDir", Math.cos(aim), Math.sin(aim));
      set("uLightMix", lightMix);
      const glow = m.glow ?? flashOf(v);
      set("uGlow", (glow?.x ?? 0) / unit, (glow?.y ?? 0) / unit, (glow?.r ?? 0) / unit, Math.max(0, glow?.amount ?? 0));
      set("uGlowHalo", glow?.halo ? glow.halo.around === "blob" && blob ? 2 : 1 : 0, clamp(glow?.halo?.amount ?? 0));
      set("uGlowBlob", clamp(glow?.blob ?? 1));
      let lit = lights.get(v);
      const shared = m.lightOf && m.lightOf !== v ? lights.get(m.lightOf) : void 0;
      if (shared) {
        lit = { ...shared, x: shared.x + shared.sx - shared.bodyX - m.screenX, y: shared.y + shared.sy - m.screenY };
      } else if (LIGHT.on && m.pointerLight !== false) {
        if (!lit) {
          const host = hostOf(v);
          lit = { glow: { x: 0, v: 0 }, x: 0, y: 0, press: false, key: false, free: !!host && getComputedStyle(host).pointerEvents === "none", sx: 0, sy: 0, hx: 0, hy: 0, bodyX: 0, blob: null, onBlob: false };
          lights.set(v, lit);
        }
        lit.sx = m.screenX + m.bodyX;
        lit.sy = m.screenY;
        lit.hx = m.hx;
        lit.hy = m.hy;
        lit.bodyX = m.bodyX;
        lit.blob = blob ? { x: blob.x, y: blob.y, hx: blob.hx, hy: blob.hy } : null;
        const press = lit.press || beam.id !== -1 && under(v, lit) && innermost(v);
        if (press !== lit.press) {
          relit = true;
          if (press) {
            lit.x = beam.x - m.screenX;
            lit.y = beam.y - m.screenY;
            lit.onBlob = onBlob(lit) && (Math.abs(beam.x - lit.sx) > lit.hx || Math.abs(beam.y - lit.sy) > lit.hy);
          }
        }
        lit.press = press;
      }
      const light = lit ? shineOf(lit, m) : null;
      if (light) set("uLight", light[0] / unit, light[1] / unit, light[2] / unit, light[3]);
      else set("uLight", 0, 0, 1, 0);
      const near = v.button === true && COHESION.on ? nears.get(v) : void 0;
      const count = near ? Math.min(NEAR, near.length / NEAR_VALUES) : 0;
      set("uNearCount", count);
      if (count) set("uNearFade", Math.max(0.01, COHESION.lightFade));
      for (let i = 0; i < count; i++) {
        const names2 = NEAR_NAMES[i];
        for (let j = 0; j < names2.length; j++) {
          const at = i * NEAR_VALUES + j * 4;
          set(names2[j], near[at], near[at + 1], near[at + 2], near[at + 3]);
        }
        set(NEAR_PAIR[i], near[i * NEAR_VALUES + NEAR_VALUES - 2], near[i * NEAR_VALUES + NEAR_VALUES - 1]);
      }
      if (fresh && on.sent.length === sent.length && sent.every((value, i) => value === on.sent[i])) return;
      on.sent = sent.slice();
      if (glCanvas.width < devW || glCanvas.height < devH) {
        glCanvas.width = Math.max(glCanvas.width, devW);
        glCanvas.height = Math.max(glCanvas.height, devH);
      }
      gl.viewport(0, 0, devW, devH);
      gl.activeTexture(gl.TEXTURE0);
      if (p && layers) p.held = upload(p.back, layers.back.canvas, true, part);
      else gl.bindTexture(gl.TEXTURE_2D, p?.back.tex ?? blank.back);
      gl.activeTexture(gl.TEXTURE1);
      if (p && layers?.front && fronted) upload(p.front, layers.front.canvas, false);
      else gl.bindTexture(gl.TEXTURE_2D, fronted && p?.front.tex || blank.front);
      if (picture && begun) {
        ;
        [picture.pic, picture.was] = [picture.was, picture.pic];
        gl.activeTexture(gl.TEXTURE5);
        upload(picture.next, around.canvas, true);
      } else if (picture) {
        gl.activeTexture(picture.since ? gl.TEXTURE5 : gl.TEXTURE2);
        upload(picture.since ? picture.next : picture.pic, around.canvas, true);
      }
      if (seen?.since) {
        if (share >= 1) settle(seen);
        else mix(seen, share, devW, devH);
      }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, seen?.pic.tex || blank.back);
      send();
      const sigma = r && !blob?.material ? Math.max(0, r.blur ?? 0) * Math.min(1, Math.max(0.05, k.frostEdge ?? 1)) * dpr : 0;
      const texel = sigma >= FROST_PASS.sigma && 4 * m.hx * m.hy * dpr * dpr >= FROST_PASS.area ? Math.min(FROST_PASS.most, Math.floor(sigma / FROST_PASS.texel)) : 0;
      const fw = texel >= 2 ? Math.ceil(devW / texel) + 1 : 0;
      const fh = texel >= 2 ? Math.ceil(devH / texel) + 1 : 0;
      if (texel >= 2 && frostRoom(fw, fh)) {
        const sx = 1 / (texel * frostPic.w);
        const sy = 1 / (texel * frostPic.h);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, blank.front);
        gl.bindFramebuffer(gl.FRAMEBUFFER, frostPic.fbo);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
        gl.viewport(0, 0, fw, fh);
        gl.uniform4f(frostPassAt, 1, texel, sx, sy);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, devW, devH);
        gl.bindTexture(gl.TEXTURE_2D, frostPic.tex);
        gl.uniform4f(frostPassAt, 2, texel, sx, sy);
        frostPassHeld = 2;
      } else if (frostPassHeld) {
        gl.uniform4f(frostPassAt, 0, 1, 0, 0);
        frostPassHeld = 0;
      }
      const only = shownOf(m, dpr, devW, devH, count, !!glow?.halo);
      if (only) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(only.x, devH - only.y - only.h, only.w, only.h);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      v.ctx.clearRect(0, 0, devW, devH);
      if (only) {
        gl.disable(gl.SCISSOR_TEST);
        v.ctx.drawImage(glCanvas, only.x, glCanvas.height - devH + only.y, only.w, only.h, only.x, only.y, only.w, only.h);
      } else v.ctx.drawImage(glCanvas, 0, glCanvas.height - devH, devW, devH, 0, 0, devW, devH);
      v.drawn?.();
    };
    const drivers = /* @__PURE__ */ new Set();
    const stepDrivers = (dt) => {
      let moving = false;
      for (const step of [...drivers]) {
        if (step(dt)) moving = true;
        else drivers.delete(step);
      }
      return moving;
    };
    let coasting = false;
    let coastedAt = 0;
    const coast = (now) => {
      const dt = coastedAt ? Math.min((now - coastedAt) / 1e3, 1 / 30) : 1 / 60;
      coastedAt = now;
      coasting = stepDrivers(dt);
      if (coasting) requestAnimationFrame(coast);
      else coastedAt = 0;
    };
    const startCoast = () => {
      if (coasting || !drivers.size) return;
      coasting = true;
      requestAnimationFrame(coast);
    };
    let raf = 0;
    let last = 0;
    const frame = (now) => {
      raf = 0;
      if (dead) return;
      const dt = last ? Math.min((now - last) / 1e3, 1 / 30) : 1 / 60;
      last = now;
      const still = reduced.matches;
      const target = pointer.active && !still ? 1 : 0;
      const before = pointer.mix;
      pointer.mix += (target - pointer.mix) * Math.min(1, dt * 6);
      if (Math.abs(pointer.mix - target) < 2e-3) pointer.mix = target;
      const relight = pointer.moved || pointer.mix !== before;
      pointer.moved = false;
      let running = pointer.mix !== target;
      busy = ranLast || running;
      if (stepDrivers(dt)) running = busy = true;
      const melting = COHESION.on;
      if (!melting && nears.size) {
        for (const v of nears.keys()) {
          v.near = void 0;
          v.dirty = true;
        }
        nears.clear();
      }
      const due = [];
      let walked = false;
      let waiting2 = false;
      let regroup = meltsChanged;
      meltsChanged = false;
      for (const v of views) {
        const stepped = v.step(dt, still);
        const pulled = stepPull(v, dt, still);
        const moving = stepped || pulled;
        const lit = stepLight(v, dt, still);
        const flashing = stepFlash(v, dt, still);
        const glowing = lit || flashing;
        if (moving || glowing) running = busy = true;
        const melts = melting && v.button === true;
        if (melts && v.visible !== shownButtons.has(v)) regroup = true;
        let fading = turning.delete(v);
        if (!v.visible) continue;
        const again = v.repaint === true;
        if (v.around === "changed") {
          const a = mirrored.get(v);
          if (a && walked) waiting2 = true;
          else {
            v.around = void 0;
            if (a) walked = fading = a.due = true;
          }
        }
        if (moving || glowing || v.dirty || again || relight || fading) {
          const kept = !(moving || glowing || v.dirty || again || relight);
          const refresh = v.dirty;
          v.dirty = false;
          v.repaint = false;
          const lightOnly = !(moving || glowing || refresh || again);
          if (melts) due.push({ v, refresh, repaint: moving || refresh || again, kept, lightOnly });
          else draw(v, refresh, moving || refresh || again, void 0, kept, lightOnly);
        }
      }
      if (melting && (due.length || regroup)) {
        const lensOf = /* @__PURE__ */ new Map();
        for (const d of due) lensOf.set(d.v, d.v.lens(d.refresh));
        const { changed, regrouped } = cohere(lensOf);
        for (const d of due) draw(d.v, d.refresh, d.repaint || regrouped.has(d.v), lensOf.get(d.v), d.kept, d.lightOnly && !changed.has(d.v) && !regrouped.has(d.v));
        for (const v of changed) if (v.visible && !due.some((d) => d.v === v)) draw(v, false, regrouped.has(v), lensOf.get(v));
      }
      if (relit) running = true;
      relit = false;
      if (running) for (const a of pictured) a.busy = true;
      pictured.length = 0;
      ranLast = running;
      if (running) wake();
      else {
        if (!raf) last = 0;
        let again = false;
        for (const [v, a] of mirrored) {
          if (!a.busy) continue;
          a.busy = false;
          a.due = true;
          a.at = 0;
          v.repaint = true;
          again = true;
        }
        if (again) wake();
      }
      if (turning.size || waiting2) wake();
    };
    const wake = () => {
      if (!raf && !dead) raf = requestAnimationFrame(frame);
    };
    const invalidateAll = () => {
      for (const v of views) v.dirty = true;
      wake();
    };
    const AROUND_REST = 120;
    const scrolling = { at: 0, timer: 0, boxes: /* @__PURE__ */ new Set(), beside: /* @__PURE__ */ new Set() };
    const rested = () => {
      const left = AROUND_REST - (performance.now() - scrolling.at);
      if (left > 1) {
        scrolling.timer = window.setTimeout(rested, left);
        return;
      }
      scrolling.timer = 0;
      scrolling.boxes.clear();
      let any = false;
      for (const v of scrolling.beside) {
        if (!views.has(v)) continue;
        v.around = "changed";
        any = true;
      }
      scrolling.beside.clear();
      if (any) wake();
    };
    window.addEventListener(
      "scroll",
      (e) => {
        const box = e.target instanceof Element ? e.target : null;
        if (!box || !mirrored.size) return;
        if (!scrolling.boxes.has(box)) {
          scrolling.boxes.add(box);
          let b;
          for (const [v, a] of mirrored) {
            if (!v.visible || !a.w || scrolling.beside.has(v) || box.contains(v.canvas)) continue;
            b ??= box.getBoundingClientRect();
            const c = v.canvas.getBoundingClientRect();
            if (!(b.right > c.left - a.reach && b.left < c.right + a.reach && b.bottom > c.top - a.reach && b.top < c.bottom + a.reach)) continue;
            scrolling.beside.add(v);
            v.around = "moving";
          }
        }
        scrolling.at = e.timeStamp;
        if (!scrolling.timer) scrolling.timer = window.setTimeout(rested, AROUND_REST);
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
        pointer.moved = true;
        wake();
      },
      { passive: true }
    );
    document.documentElement.addEventListener("pointerleave", () => {
      pointer.active = false;
      pointer.moved = true;
      wake();
    });
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!PULL.on || e.button !== 0 || reduced.matches || !(e.target instanceof Node) || HANDED_ON.has(e)) return;
        let held2 = null;
        let heldHost = null;
        for (const v of views) {
          const host = hostOf(v);
          if (v.pull !== true || !host || !host.contains(e.target) || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
          if (pulls.get(v)?.by) return;
          if (!heldHost || heldHost.contains(host)) {
            held2 = v;
            heldHost = host;
          }
        }
        if (!held2 || !heldHost) return;
        const p = pulledOf(held2);
        if (!p.moved) {
          const own = getComputedStyle(heldHost).translate;
          p.own = !own || own === "none" ? null : own.split(" ");
        }
        const at = restOf(heldHost, p);
        p.by = { id: e.pointerId, x: e.clientX, y: e.clientY, nowX: e.clientX, nowY: e.clientY, cx: at.x, cy: at.y, lastX: at.x, lastY: at.y, size: Math.max(heldHost.offsetWidth, heldHost.offsetHeight) };
        p.driftX = p.driftY = 0;
        held2.held = true;
        wake();
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        for (const p of pulls.values()) {
          if (p.by?.id !== e.pointerId) continue;
          p.by.nowX = e.clientX;
          p.by.nowY = e.clientY;
          wake();
        }
      },
      { passive: true, capture: true }
    );
    const unhold = (e) => {
      for (const [v, p] of pulls) {
        if (p.by?.id !== e.pointerId) continue;
        letGo(v, p);
        wake();
      }
    };
    window.addEventListener("pointerup", unhold, { passive: true, capture: true });
    window.addEventListener("pointercancel", unhold, { passive: true, capture: true });
    const lightMoved = () => {
      pointer.moved = true;
      wake();
    };
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!LIGHT.on || e.pointerId !== beam.id) return;
        beam.x = e.clientX;
        beam.y = e.clientY;
        beam.over = e.target;
        lightMoved();
      },
      { passive: true, capture: true }
    );
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!LIGHT.on || e.button !== 0 || HANDED_ON.has(e)) return;
        beam.x = e.clientX;
        beam.y = e.clientY;
        beam.over = e.target;
        beam.id = e.pointerId;
        lightMoved();
      },
      { passive: true, capture: true }
    );
    const lift = (e) => {
      if (e.pointerId !== beam.id) return;
      beam.id = -1;
      for (const s of lights.values()) s.press = false;
      lightMoved();
    };
    window.addEventListener("pointerup", lift, { passive: true, capture: true });
    window.addEventListener("pointercancel", lift, { passive: true, capture: true });
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || HANDED_ON.has(e) || !(e.target instanceof Node)) return;
        const choice = e.target instanceof Element ? e.target.closest(CHOICES) : null;
        const chosen = choice && !choice.matches('[data-disabled], [aria-disabled="true"]') ? choice : null;
        let hit = null;
        let hitHost = null;
        for (const v of views) {
          const host = hostOf(v);
          if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
          if (v.button === true ? !(v.pressArea ?? host).contains(e.target) : !chosen || v.choices === false || !v.visible || !host.contains(chosen)) continue;
          if (!hitHost || hitHost.contains(host)) {
            hit = v;
            hitHost = host;
          }
        }
        const f = hit && flash(hit, e.clientX, e.clientY, hit.button === true ? void 0 : chosen ?? void 0);
        if (f) f.by = e.pointerId;
      },
      { passive: true, capture: true }
    );
    const unflash = (e) => {
      for (const f of flashes.values()) {
        if (f.by !== e.pointerId) continue;
        f.by = -1;
        wake();
      }
    };
    window.addEventListener("pointerup", unflash, { passive: true, capture: true });
    window.addEventListener("pointercancel", unflash, { passive: true, capture: true });
    const flashKey = (e) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const down = e.type === "keydown";
      if (down && e.repeat) return;
      if (!down) {
        for (const f of flashes.values()) f.key = false;
        return wake();
      }
      const focused = document.activeElement;
      if (!focused) return;
      const choice = focused.closest(CHOICES);
      const chosen = choice && !choice.matches('[data-disabled], [aria-disabled="true"]') ? choice : null;
      let surface = null;
      let surfaceHost = null;
      for (const v of views) {
        const host = hostOf(v);
        if (!host || host.matches(':disabled, [data-disabled], [aria-disabled="true"]')) continue;
        if (v.button === true) {
          if (!focused.contains(v.canvas)) continue;
          const f = flash(v);
          if (f) f.key = true;
        } else if (chosen && v.choices !== false && v.visible && host.contains(chosen) && (!surfaceHost || surfaceHost.contains(host))) {
          surface = v;
          surfaceHost = host;
        }
      }
      if (surface && chosen) {
        const r = chosen.getBoundingClientRect();
        const f = flash(surface, r.left + r.width / 2, r.top + r.height / 2, chosen);
        if (f) f.key = true;
      }
      wake();
    };
    window.addEventListener("keydown", flashKey, true);
    window.addEventListener("keyup", flashKey, true);
    window.addEventListener(
      "focusout",
      () => {
        for (const f of flashes.values()) f.key = false;
        wake();
      },
      true
    );
    const key = (e) => {
      if (e.key !== " " && e.key !== "Enter") return;
      const down = e.type === "keydown";
      if (down && (!LIGHT.on || e.repeat)) return;
      const focused = document.activeElement;
      for (const [v, s] of lights) {
        const held2 = down && !s.free && !!focused && focused.contains(v.canvas);
        if (held2 && !s.key && !s.press) {
          s.x = s.bodyX;
          s.y = 0;
        }
        s.key = held2;
      }
      wake();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener(
      "focusout",
      () => {
        for (const s of lights.values()) s.key = false;
        wake();
      },
      true
    );
    new MutationObserver(invalidateAll).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"]
    });
    new MutationObserver(invalidateAll).observe(document.body, { attributes: true, attributeFilter: ["data-theme"], subtree: true });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", invalidateAll);
    window.addEventListener("resize", invalidateAll, { passive: true });
    glCanvas.addEventListener("webglcontextlost", () => {
      dead = true;
      for (const v of views) {
        v.lost();
        v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
      }
      for (const [v, p] of pulls) {
        const host = hostOf(v);
        v.held = false;
        if (host && p.moved) host.style.translate = "";
        if (host && p.scaled) host.style.scale = "";
      }
      pulls.clear();
      startCoast();
      engine = void 0;
    });
    return {
      add: (v) => {
        views.add(v);
        meltsChanged = true;
        wake();
      },
      remove: (v) => {
        views.delete(v);
        lights.delete(v);
        flashes.delete(v);
        if (v.button === true) {
          meltsChanged = true;
          wake();
        }
        nears.delete(v);
        shownButtons.delete(v);
        v.near = void 0;
        const pulled = pulls.get(v);
        if (pulled) {
          pulls.delete(v);
          v.held = false;
          const host = hostOf(v);
          if (host && pulled.moved) host.style.translate = "";
          if (host && pulled.scaled) host.style.scale = "";
        }
        const a = mirrored.get(v);
        if (a) {
          mirrored.delete(v);
          turning.delete(v);
          clearTimeout(a.timer);
          gl.deleteTexture(a.pic.tex);
          gl.deleteTexture(a.was.tex);
          gl.deleteTexture(a.next.tex);
        }
        const p = painted.get(v);
        if (!p) return;
        painted.delete(v);
        gl.deleteTexture(p.back.tex);
        gl.deleteTexture(p.front.tex);
      },
      wake,
      light: (v, how) => {
        if (v.button === true || how?.press) flash(v, void 0, void 0, void 0, how?.on, how?.press === true && v.button !== true, how?.brief);
        else flash(v, void 0, void 0, how?.on ?? hostOf(v) ?? void 0, void 0, false, how?.brief);
      },
      lit: (v) => (flashes.get(v)?.glow.x ?? 0) > 4e-3 || (lights.get(v)?.glow.x ?? 0) > 4e-3,
      drive: (step) => {
        drivers.add(step);
        if (dead) startCoast();
        else wake();
        return () => void drivers.delete(step);
      },
      resolveColor
    };
  }
  var engine;
  function getGlassEngine() {
    if (typeof window === "undefined") return null;
    if (engine === void 0) engine = createEngine();
    return engine;
  }

  // <stdin>
  var OPTION_UNITS = 80;
  var OPTICS = OPTION_UNITS * 1.35 / 120;
  var TRAVEL_W = 0.12;
  var TRAVEL_H = 0.35;
  var HOLD = 100;
  var GRACE = 80;
  function cornerOf(el, w, h) {
    const v = getComputedStyle(el).borderTopLeftRadius;
    return v.endsWith("%") ? Math.min(w, h) * parseFloat(v) / 100 : parseFloat(v) || 0;
  }
  var svgCache2 = /* @__PURE__ */ new WeakMap();
  function drawSvg2(ctx, el, color, x, y, w, h, redraw) {
    let byColor = svgCache2.get(el);
    if (!byColor) svgCache2.set(el, byColor = /* @__PURE__ */ new Map());
    let img = byColor.get(color);
    if (!img) {
      const clone = el.cloneNode(true);
      clone.removeAttribute("class");
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", String(w));
      clone.setAttribute("height", String(h));
      clone.style.color = color;
      img = new Image();
      img.onload = redraw;
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
      byColor.set(color, img);
    }
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h);
  }
  var visible = (c) => !!c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c);
  function paintOptions(back, front, root, selectedColor, through, redraw) {
    const o = root.getBoundingClientRect();
    let lang;
    try {
      lang = Intl.getCanonicalLocales(document.documentElement.lang)[0];
    } catch {
    }
    const walk = (el) => {
      if (el instanceof HTMLCanvasElement || el.hasAttribute("data-glass-highlight")) return;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden") return;
      const r = el.getBoundingClientRect();
      const x = r.left - o.left;
      const y = r.top - o.top;
      if (el instanceof SVGSVGElement) {
        if (r.width < 1 || r.height < 1) return;
        drawSvg2(back, el, through(st.color), x, y, r.width, r.height, redraw);
        drawSvg2(front, el, selectedColor, x, y, r.width, r.height, redraw);
        return;
      }
      if (st.display !== "contents" && r.width > 1 && r.height > 1) {
        const radius = Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        if (visible(st.backgroundColor)) {
          back.beginPath();
          back.roundRect(x, y, r.width, r.height, radius);
          back.fillStyle = st.backgroundColor;
          back.fill();
        }
        const bw = parseFloat(st.borderTopWidth) || 0;
        if (bw > 0 && st.borderTopStyle !== "none" && visible(st.borderTopColor)) {
          back.beginPath();
          back.roundRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw, Math.max(0, radius - bw / 2));
          back.lineWidth = bw;
          back.strokeStyle = st.borderTopColor;
          back.stroke();
        }
      }
      for (const n of el.childNodes) {
        if (n instanceof Element) walk(n);
        else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
          const range = document.createRange();
          range.selectNodeContents(n);
          const m = range.getBoundingClientRect();
          if (m.width < 1) continue;
          const raw = n.textContent.trim();
          const text = st.textTransform === "uppercase" ? raw.toLocaleUpperCase(lang) : st.textTransform === "lowercase" ? raw.toLocaleLowerCase(lang) : raw;
          for (const [ctx, color] of [
            [back, through(st.color)],
            [front, selectedColor]
          ]) {
            ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
            ctx.letterSpacing = st.letterSpacing === "normal" ? "0px" : st.letterSpacing;
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
            const mt = ctx.measureText(text);
            ctx.fillStyle = color;
            ctx.fillText(text, m.left - o.left, m.top - o.top + (m.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent);
          }
        }
      }
    };
    walk(root);
  }
  function montar(canvas, root, orientation) {
    const syncRef = { current: null };
    const disabled = false;
    const ctx = canvas?.getContext("2d");
    const engine2 = disabled ? null : getGlassEngine();
    if (!canvas || !root || !ctx || !engine2) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let target = null;
    let active = false;
    let vertical = false;
    let pressed = false;
    let finger = -1;
    let byKey = false;
    let dragX = null;
    let dragY = null;
    let apart = false;
    let leaving = false;
    let holdTimer = 0;
    let graceTimer = 0;
    let fade = null;
    let color = [0, 0, 0];
    let surface = [1, 1, 1];
    let selectedColor = "white";
    let track = [1, 1, 1];
    const luminance = (c) => {
      const [r, g, b] = c.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const reads = (css) => {
      const c = engine2.resolveColor(css);
      const a = luminance([0, 1, 2].map((i) => lerp(track[i], c[i], c[3])));
      const b = luminance(track);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const through = (own) => reads(selectedColor) >= reads(own) ? selectedColor : own;
    const mx = { x: 0, v: 0 };
    const my = { x: 0, v: 0 };
    const mw = { x: 0, v: 0 };
    const mh = { x: 0, v: 0 };
    const mr = { x: 0, v: 0 };
    const press = { x: 0, v: 0 };
    const bud = { x: 1, v: 0 };
    const place = (b) => {
      mx.x = b.x;
      my.x = b.y;
      mw.x = b.w;
      mh.x = b.h;
      mr.x = b.r ?? Math.min(b.w, b.h) / 2;
      mx.v = my.v = mw.v = mh.v = mr.v = 0;
    };
    const options = () => [...root.querySelectorAll("[data-destino], [data-panel-barra], [data-modo-ide], .ide-pestana")].map((el) => {
      const a = root.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return { el, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height };
    });
    const isColumn = (list) => list.length >= 2 && Math.min(...list.map((o) => o.x + o.w / 2)) > Math.max(...list.map((o) => o.x - o.w / 2)) && Math.max(...list.map((o) => o.y)) - Math.min(...list.map((o) => o.y)) > 0.5;
    const syncOrientation = () => {
      if (orientation === "vertical" || orientation === "horizontal") vertical = orientation === "vertical";
      else {
        const attr = root.getAttribute("aria-orientation") ?? root.getAttribute("data-orientation");
        vertical = attr === "vertical" || attr === "horizontal" ? attr === "vertical" : isColumn(options());
      }
      if (root.classList.contains("ide-modos")) root.style.touchAction = "pan-y";
    };
    const clampGoal = (x, y, all, near, r) => {
      if (vertical) {
        const ys = all.map((o) => o.y);
        return { x: near.x, y: clamp(y, Math.min(...ys), Math.max(...ys)), w: near.w, h: near.h, r };
      }
      const xs = all.map((o) => o.x);
      return { x: clamp(x, Math.min(...xs), Math.max(...xs)), y: near.y, w: near.w, h: near.h, r };
    };
    const nearest = (x, y, list = options()) => {
      const col = vertical && isColumn(list);
      let best = null;
      let d = Infinity;
      for (const o of list) {
        const dd = vertical ? Math.abs(o.y - y) + (col ? 0 : Math.max(0, Math.abs(o.x - x) - o.w / 2) * 4) : Math.abs(o.x - x) + Math.abs(o.y - y) * 4;
        if (dd < d) {
          d = dd;
          best = o;
        }
      }
      return best;
    };
    const stop = () => {
      active = false;
      press.x = press.v = 0;
      apart = leaving = false;
      bud.x = 1;
      bud.v = 0;
      fade?.cancel();
      fade = null;
      if (target) place(target);
      delete root.dataset.glassMoving;
      delete root.dataset.glassTraveling;
      view.dirty = true;
      setTimeout(() => {
        const el = root.querySelector("[data-glass-highlight]")?.parentElement;
        if (!active && el) selectedColor = getComputedStyle(el).color;
      }, 400);
    };
    let wasTraveling = false;
    const start = () => {
      if (active || !target) return;
      place(target);
      active = true;
    };
    const view = {
      canvas,
      ctx,
      dirty: false,
      visible: false,
      step: (dt, still) => {
        if (!active || !target) return false;
        if (still) {
          stop();
          return false;
        }
        let goal = target;
        const dragging = dragX !== null || dragY !== null;
        if (dragging) {
          const all = options();
          const px = dragX ?? mx.x;
          const py = dragY ?? my.x;
          const near = nearest(px, py, all);
          if (near && all.length) goal = clampGoal(px, py, all, near, target.r);
        } else if (apart) goal = { x: mx.x, y: my.x, w: mw.x, h: mh.x, r: target.r };
        const spring = dragging ? SPRINGS.drag : SPRINGS.slide;
        const a = stepSpring(mx, goal.x, spring, dt);
        const b = stepSpring(my, goal.y, spring, dt);
        const c = stepSpring(mw, goal.w, spring, dt);
        const d = stepSpring(mh, goal.h, spring, dt);
        const f = goal.r !== null && stepSpring(mr, goal.r, spring, dt);
        const traveling = !dragging && Math.hypot(mx.x - goal.x, my.x - goal.y) > (vertical ? target.h : target.w) * 0.06;
        if (wasTraveling && !traveling && !pressed && !apart && !leaving) engine2.light(view, { brief: true });
        wasTraveling = traveling;
        const open = pressed || traveling || apart;
        if (!open || leaving) delete root.dataset.glassTraveling;
        else if ("glassMoving" in root.dataset) root.dataset.glassTraveling = "";
        const e = stepSpring(press, open ? 1 : 0, SPRINGS.press, dt);
        const g = stepSpring(bud, leaving ? 0 : 1, SPRINGS.press, dt);
        if (leaving && bud.x < 0.02) {
          stop();
          return false;
        }
        const moving = a || b || c || d || e || f || g;
        if (!moving && !pressed && !apart && !engine2.lit(view)) stop();
        return moving;
      },
      lens: () => {
        if (!active || !target) return null;
        const s = clamp(bud.x, 0, 1.15);
        if (s < 0.02) return null;
        const p = clamp(press.x, -0.12, 1.15);
        const pc = clamp(press.x);
        const frost = 1 - pc;
        const padX = 16;
        const tall = Math.max(target.h, mh.x);
        const padTop = Math.round(tall * 0.3 + 6);
        const padBottom = Math.round(tall * 1.1 + 8);
        const box = root.getBoundingClientRect();
        const unit = mh.x / OPTION_UNITS * s;
        const swell = 1 + TRAVEL_H * p;
        const hx = mw.x / 2 * (1 + TRAVEL_W * p) * s;
        const hy = mh.x / 2 * swell * s;
        const bevel = lerp(OPTION_UNITS * 0.42, 62 * OPTICS, pc);
        const pill = target.r === null;
        const radius = pill ? 999 : Math.min(mr.x * swell * s, hx, hy);
        return {
          left: -padX,
          top: -padTop,
          width: root.offsetWidth + 2 * padX,
          height: root.offsetHeight + padTop + padBottom,
          unit,
          cx: padX + mx.x,
          cy: padTop + my.x,
          hx,
          hy,
          radius,
          bodyX: 0,
          // Shading deeper than a square corner would meet in diagonal seams: the bevel stays
          // within the corner, and the bend keeps the depth it has on a pill.
          bevel: pill ? bevel : Math.min(bevel, radius / unit * 1.2),
          band: pill ? void 0 : bevel * 0.35,
          shadow: 0.12 * lerp(0.55, 1, pc),
          shadowSoftness: 34 * OPTICS * lerp(0.6, 1, pc),
          shadowOffset: 22 * OPTICS * lerp(0.5, 1, pc),
          strength: pc,
          color,
          surface,
          edgeClear: 0,
          refraction: {
            paint: (back, front) => {
              back.translate(padX, padTop);
              front.translate(padX, padTop);
              paintOptions(back, front, root, selectedColor, through, () => {
                view.dirty = true;
                engine2.wake();
              });
            },
            refract: lerp(6, 37, pc) * OPTICS * lerp(0.06, 1, pc),
            magnify: 0.12 * pc,
            dispersion: 0.12 * pc,
            blurCenter: lerp(0.35, 4, frost),
            blurEdge: lerp(2.2, 4, frost),
            frost
          },
          cursorLight: true,
          pointerLight: true,
          // What the lens's rim mirrors while it travels (clear): the page around the options.
          reflection: {
            height: tall,
            paint: (around, reach) => {
              drawAround(around, root, { left: box.left - padX, top: box.top - padTop, width: root.offsetWidth + 2 * padX, height: root.offsetHeight + padTop + padBottom }, reach, {
                skip: (el) => el === canvas || el.hasAttribute("data-glass-skip"),
                onStale: () => {
                  view.dirty = true;
                  engine2.wake();
                }
              });
            }
          },
          screenX: box.left + mx.x,
          screenY: box.top + my.x
        };
      },
      // The flat highlight hides only once the lens has drawn its first frame.
      drawn: () => {
        if (!active || "glassMoving" in root.dataset) return;
        root.dataset.glassMoving = "";
        root.dataset.glassTraveling = "";
      },
      lost: () => {
        clearTimeout(holdTimer);
        clearTimeout(graceTimer);
        pressed = false;
        finger = -1;
        dragX = dragY = null;
        stop();
      }
    };
    const measure = () => {
      const hl = root.querySelector("[data-glass-highlight]");
      const el = hl?.parentElement;
      if (!hl || !el) return null;
      const a = root.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return null;
      const c = engine2.resolveColor(getComputedStyle(hl).backgroundColor);
      color = [c[0], c[1], c[2]];
      const s = engine2.resolveColor(surfaceColorOf(root.parentElement));
      surface = [s[0], s[1], s[2]];
      const t = engine2.resolveColor(getComputedStyle(root).backgroundColor);
      track = [lerp(s[0], t[0], t[3]), lerp(s[1], t[1], t[3]), lerp(s[2], t[2], t[3])];
      const st = getComputedStyle(el);
      if (!active) selectedColor = st.color;
      let r = cornerOf(hl, b.width, b.height);
      if (st.overflowX !== "visible" || st.overflowY !== "visible") r = Math.max(r, cornerOf(el, b.width, b.height));
      const w = b.width;
      const h = b.height;
      return { x: b.left - a.left + w / 2, y: b.top - a.top + h / 2, w, h, r: r >= Math.min(w, h) / 2 - 0.5 ? null : r };
    };
    const sync = (slide) => {
      const keepColor = selectedColor;
      const old = target;
      const next = measure();
      const same = !!next && !!old && Math.abs(next.x - old.x) < 0.5 && Math.abs(next.y - old.y) < 0.5 && Math.abs(next.w - old.w) < 0.5 && Math.abs(next.h - old.h) < 0.5 && next.r === old.r;
      if (same) return;
      if (apart) {
        apart = leaving = false;
        clearTimeout(graceTimer);
        fade?.cancel();
        fade = null;
      }
      if (!slide || byKey || !next || !old || !view.visible || reduced.matches) {
        target = next;
        if (active && !pressed) stop();
        return;
      }
      selectedColor = keepColor;
      start();
      target = next;
      engine2.wake();
    };
    syncRef.current = sync;
    sync(false);
    let downX = 0;
    let downY = 0;
    let moved = false;
    const localX = (e) => e.clientX - root.getBoundingClientRect().left;
    const localY = (e) => e.clientY - root.getBoundingClientRect().top;
    const appear = () => {
      holdTimer = 0;
      if (!pressed || active || !target || !view.visible) return;
      const all = options();
      if (!all.length) return;
      const x = dragX ?? downX;
      const y = dragY ?? downY;
      const near = nearest(x, y, all);
      if (!near) return;
      place(clampGoal(x, y, all, near, target.r));
      bud.x = bud.v = 0;
      press.x = 1;
      press.v = 0;
      apart = active = true;
      dragX = x;
      dragY = y;
      const hl = root.querySelector("[data-glass-highlight]");
      fade = hl?.animate([{ opacity: getComputedStyle(hl).opacity }, { opacity: 0 }], { duration: 140, easing: "ease-out", fill: "both" }) ?? null;
      engine2.wake();
    };
    const leave = () => {
      graceTimer = 0;
      if (!apart || pressed) return;
      leaving = true;
      fade?.reverse();
      engine2.wake();
    };
    const onMove = (e) => {
      if (e.pointerId !== finger) return;
      const x = localX(e);
      const y = localY(e);
      if (!moved && Math.abs(vertical ? y - downY : x - downX) < 4) return;
      moved = true;
      if (vertical) dragY = y;
      else dragX = x;
      if (holdTimer) {
        clearTimeout(holdTimer);
        appear();
      }
      engine2.wake();
    };
    const onUp = (e) => {
      if (e.pointerId !== finger) return;
      finger = -1;
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      clearTimeout(holdTimer);
      holdTimer = 0;
      pressed = false;
      if (moved && (dragX !== null || dragY !== null) && e.type === "pointerup") {
        const near = nearest(dragX ?? mx.x, dragY ?? my.x);
        if (near && !near.el.querySelector("[data-glass-highlight]")) {
          near.el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
          near.el.click();
        } else apart = false;
      }
      if (apart) {
        if (e.type === "pointercancel") leave();
        else graceTimer = window.setTimeout(leave, GRACE);
      }
      dragX = dragY = null;
      engine2.wake();
    };
    const onDown = (e) => {
      byKey = false;
      if (e.button !== 0 || finger !== -1 || reduced.matches || !target || !view.visible) return;
      const option = e.target instanceof Element ? e.target.closest("[data-destino], [data-panel-barra], [data-modo-ide], .ide-pestana") : null;
      if (!option) return;
      clearTimeout(holdTimer);
      clearTimeout(graceTimer);
      if (leaving) stop();
      syncOrientation();
      pressed = true;
      finger = e.pointerId;
      moved = false;
      downX = localX(e);
      downY = localY(e);
      const other = !active && !option.querySelector("[data-glass-highlight]") && !option.matches(':disabled, [aria-disabled="true"], [data-disabled]');
      if (other) holdTimer = window.setTimeout(appear, HOLD);
      else start();
      addEventListener("pointermove", onMove);
      addEventListener("pointerup", onUp);
      addEventListener("pointercancel", onUp);
      engine2.wake();
    };
    const onKey = () => {
      byKey = true;
    };
    const onDragStart = (e) => {
      if (finger !== -1) e.preventDefault();
    };
    if (root.classList.contains("ide-modos")) root.addEventListener("pointerdown", onDown);
    root.addEventListener("keydown", onKey, { capture: true });
    root.addEventListener("dragstart", onDragStart);
    const touchAction = root.style.touchAction;
    syncOrientation();
    const mo = new MutationObserver(() => syncOrientation());
    mo.observe(root, { attributes: true, attributeFilter: ["aria-orientation", "data-orientation"] });
    const io = new IntersectionObserver(([entry]) => {
      view.visible = entry.isIntersecting;
    });
    io.observe(root);
    const ro = new ResizeObserver(() => {
      syncOrientation();
      if (!active) sync(false);
    });
    ro.observe(root);
    engine2.add(view);
    return {
      sync,
      cerrar: () => {
        engine2.remove(view);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        io.disconnect();
        ro.disconnect();
        mo.disconnect();
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("keydown", onKey, { capture: true });
        root.removeEventListener("dragstart", onDragStart);
        removeEventListener("pointermove", onMove);
        removeEventListener("pointerup", onUp);
        removeEventListener("pointercancel", onUp);
        clearTimeout(holdTimer);
        clearTimeout(graceTimer);
        fade?.cancel();
        root.style.touchAction = touchAction;
        syncRef.current = null;
        delete root.dataset.glassMoving;
        delete root.dataset.glassTraveling;
      }
    };
  }
  if (window.codestudioNativo) {
    let conectar = function(raiz, tipo) {
      const capa = document.createElement("span");
      capa.className = "capa-lente";
      capa.setAttribute("aria-hidden", "true");
      const lienzo = document.createElement("canvas");
      capa.append(lienzo);
      const marca = document.createElement("span");
      marca.setAttribute("data-glass-highlight", "");
      marca.setAttribute("aria-hidden", "true");
      raiz.dataset.navegacion = tipo;
      let lente, anterior, ultimo, previo;
      function actualizar() {
        const actual = tipo === "lateral" ? raiz.querySelector('[data-destino][aria-current="page"]') : tipo === "archivos" ? raiz.querySelector(".navweb-pestana.active") || raiz.querySelector(".ide-pestana.active") : raiz.querySelector('[data-panel-barra][aria-pressed="true"]') || raiz.querySelector('[data-modo-ide][aria-pressed="true"]');
        if (actual === anterior && (!actual || marca.parentNode === actual && capa.parentNode === raiz)) return;
        anterior = actual;
        if (!actual) {
          marca.remove();
          capa.remove();
          lente?.sync(false);
          previo = null;
          return;
        }
        if (capa.parentNode !== raiz) raiz.append(capa);
        actual.append(marca);
        if (lente === void 0) lente = montar(lienzo, raiz, tipo === "lateral" ? "vertical" : "horizontal") || null;
        if (lente) lente.sync(true);
        else {
          const r = actual.getBoundingClientRect();
          if (previo && !reducido.matches && r.width && previo.width) {
            ultimo?.cancel();
            ultimo = marca.animate([{ transform: "translate(" + (previo.x - r.x + (previo.width - r.width) / 2) + "px," + (previo.y - r.y) + "px) scaleX(" + previo.width / r.width + ")" }, { transform: "scale(1.055,1.08)", offset: 0.75 }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.7,.25,1)" });
          }
          previo = r;
        }
      }
      function desplazar() {
        capa.style.transform = "translate(" + raiz.scrollLeft + "px," + raiz.scrollTop + "px)";
        lente?.sync(false);
      }
      const observador = new MutationObserver(actualizar);
      observador.observe(raiz, { attributes: true, attributeFilter: [tipo === "lateral" ? "aria-current" : tipo === "archivos" ? "class" : "aria-pressed"], childList: true, subtree: true });
      raiz.addEventListener("scroll", desplazar, { passive: true });
      actualizar();
      return () => {
        observador.disconnect();
        raiz.removeEventListener("scroll", desplazar);
        lente?.cerrar();
        capa.remove();
        marca.remove();
        delete raiz.dataset.navegacion;
      };
    };
    const grupos = /* @__PURE__ */ new Map();
    const reducido = matchMedia("(prefers-reduced-motion: reduce)");
    window.conectarNavegacionVidrio = () => {
      for (const [raiz, cerrar] of grupos) if (!raiz.isConnected) {
        cerrar();
        grupos.delete(raiz);
      }
      for (const [selector, tipo] of [["#barraActividad", "lateral"], ["#editor .ide-modos", "modos"], ["#editor #idePestanas", "archivos"]]) {
        const raiz = document.querySelector(selector);
        if (raiz && !grupos.has(raiz)) grupos.set(raiz, conectar(raiz, tipo));
      }
    };
    window.conectarNavegacionVidrio();
  }
})();

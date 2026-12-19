// 「画像で保存」：表示中のタブの入力条件と結果を読み取り、1枚のPNGに描く。
// 画面の幅に関係なく同じ配置になるよう、画面の写しではなくCanvasに描き直す。
(function () {
    "use strict";

    const WIDTH = 1400;
    const MAX_HEIGHT = 4000;
    const SCALE = 1.5;
    const PAD = 32;   // 画像の外側の余白
    const GAP = 16;   // 囲みどうしの間
    const INNER = 20; // 囲みの内側の余白
    const ROW = 30;
    const BODY_FONT = '"Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", sans-serif';
    const TITLE_FONT = '"Kaisei Tokumin", "Yu Mincho", "Hiragino Mincho ProN", serif';

    const text = (node) => (node ? node.textContent.trim() : "");

    // ---- 画面から読み取る ----
    function readCell(cell) {
        const select = cell.querySelector("select");
        if (select) {
            const value = select.disabled ? "—" : select.selectedOptions[0].textContent;
            const name = cell.querySelector(".column-name");
            const label = name && name.value.trim() ? `${name.value.trim()}（${value}）` : value;
            return text(cell.querySelector(".mark")) + (cell.querySelector(".mark") ? " " : "") + label;
        }
        const columnLabel = cell.querySelector(".column-label");
        if (columnLabel) {
            const name = cell.querySelector(".column-name").value.trim();
            return name ? `${text(columnLabel)}（${name}）` : text(columnLabel);
        }
        const level = cell.querySelector(".level-value");
        if (level) return text(level);
        const input = cell.querySelector("input");
        if (!input) return text(cell);
        if (input.type === "checkbox") return input.checked ? "ON" : "OFF";
        return input.disabled ? "—" : input.value + text(cell.querySelector(".unit"));
    }

    function readInputs(section) {
        const table = section.querySelector("table");
        if (!table) {
            // プリセット比較：選んだプリセットの名前と、使う防御側を文で書く
            const picks = section.querySelector(".pick-list");
            const sort = section.querySelector(".sort-now");
            const lines = picks
                ? [[...picks.querySelectorAll("input:checked")].map((box) => text(box.closest("label"))).join("、") || "なし",
                    ...(sort ? [text(sort)] : [])]
                : [...section.querySelectorAll("p")].map(text);
            return { title: text(section.querySelector("h2")), blocks: lines.map((line) => ({ type: "text", text: line })) };
        }
        const rows =[...table.querySelectorAll("tbody tr:not(.presets)")].map((tr) => [
            { text: text(tr.cells[0].querySelector(".hint") || tr.cells[0]) },
            ...[...tr.cells].slice(1).map((cell) => {
                const value = readCell(cell);
                return { text: value, muted: value === "OFF" || value === "—" };
            }),
        ]);
        const head = table.tHead ? [...table.tHead.rows[0].cells].map((c) => ({ text: readCell(c) })) : null;
        return { title: text(section.querySelector("h2")), blocks: [{ type: "table", head, rows }] };
    }

    function readOutput(section) {
        const blocks = [];
        const bars = section.querySelector(".bars");
        if (bars) {
            blocks.push({
                type: "bars",
                items: [...bars.children].map((li) => ({
                    label: li.querySelector(".bar-name").firstChild.textContent,
                    tags: [...li.querySelectorAll("em")].map(text),
                    segments: [...li.querySelectorAll(".bar i")].map((i) => ({
                        low: i.classList.contains("low"), rate: parseFloat(i.style.width) / 100,
                    })),
                    value: li.querySelector(".bar-values.split")
                        ? [...li.querySelector(".bar-values").children].map(text).join(" / ")
                        : text(li.querySelector(".bar-values")),
                })),
            });
        }
        // 畳んである表は画像に入れない
        const table = [...section.querySelectorAll("table.results")].find((t) => !t.closest("details:not([open])"));
        if (table) {
            const read = (cell) => {
                const luck = cell.querySelector(".luck");
                return {
                    // 画像では「ダブクリ（運勝ち）」を「ダブクリ」に縮め、表の文字を大きく保つ
                    text: luck ? `${cell.firstChild.textContent} ${text(luck).replace(/（[^）]*）/, "")}` : text(cell).replace(/[▲▼]/g, "").trim(),
                    best: cell.classList.contains("best"),
                    chosen: cell.classList.contains("chosen"),
                };
            };
            blocks.push({
                type: "table",
                head: [...table.tHead.rows[0].cells].map(read),
                rows: [...table.tBodies[0].rows].map((tr) => [...tr.cells].map(read)),
            });
        }
        const factors = section.querySelector(".factors");
        if (factors) {
            const items = [...factors.children].map((div) => `${text(div.children[0])} ${text(div.children[1])}`);
            blocks.push({ type: "text", text: items.join("　") });
        }
        const note = text(section.querySelector(".note"));
        if (note) blocks.unshift({ type: "text", text: note, muted: true });
        const legend = section.querySelector(".legend");
        return {
            title: text(section.querySelector("h2")),
            sub: text(section.querySelector(".defense")),
            legend: legend ? [...legend.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).filter(Boolean) : null,
            blocks,
        };
    }

    // ---- 描く ----
    function createPainter(ctx, color) {
        function put(value, x, y, { size = 15, weight = 400, fill = color.text, align = "left", font = BODY_FONT } = {}) {
            ctx.font = `${weight} ${size}px ${font}`;
            ctx.fillStyle = fill;
            ctx.textAlign = align;
            ctx.textBaseline = "middle";
            ctx.fillText(value, x, y);
            return ctx.measureText(value).width;
        }
        function measure(value, size, weight = 400) {
            ctx.font = `${weight} ${size}px ${BODY_FONT}`;
            return ctx.measureText(value).width;
        }

        function drawText(block, x, y, width) {
            // 日本語なので1文字ずつ足して折り返す
            const size = 14;
            let line = "";
            const flush = () => { put(line, x, y + 11, { size, fill: block.muted ? color.muted : color.text }); y += 22; line = ""; };
            for (const ch of block.text) {
                if (line && measure(line + ch, size) > width) flush();
                line += ch;
            }
            if (line) flush();
            return y + 4;
        }

        function drawTable({ head, rows }, x, y, width) {
            const all = head ? [head, ...rows] : rows;
            const space = 14;
            // 列の自然な幅を測り、収まらなければ文字を縮め、余れば均等に広げる
            const natural = all[0].map((_, c) => Math.max(...all.map((r) => measure(r[c].text, 15, 600))) + space);
            const total = natural.reduce((a, b) => a + b, 0);
            const ratio = Math.min(1, width / total);
            const size = 15 * ratio;
            const extra = Math.max(0, width - total) / (natural.length - 1);
            const widths = natural.map((w, c) => w * ratio + (c > 0 ? extra : 0));
            all.forEach((cells, r) => {
                const isHead = head && r === 0;
                let left = x;
                cells.forEach((cell, c) => {
                    if (cell.chosen) {
                        ctx.fillStyle = color.chosen;
                        ctx.fillRect(left, y, widths[c], ROW);
                    }
                    const fill = cell.best || (isHead && cell.chosen) ? color.gold
                        : isHead || cell.muted ? color.muted : color.text;
                    const weight = cell.best || cell.chosen ? 700 : c === 0 ? 600 : 400;
                    if (c === 0) put(cell.text, left, y + ROW / 2, { size, weight, fill });
                    else put(cell.text, left + widths[c] - 6, y + ROW / 2, { size, weight, fill, align: "right" });
                    left += widths[c];
                });
                y += ROW;
                if (r < all.length - 1) {
                    ctx.fillStyle = color.line;
                    ctx.fillRect(x, y - 0.5, width, 1);
                }
            });
            return y + 6;
        }

        function drawBars({ items }, x, y, width) {
            const nameWidth = Math.max(...items.map((i) => measure(i.label, 15)
                + i.tags.reduce((sum, t) => sum + measure(t, 12) + 20, 0))) + 16;
            const valueWidth = Math.max(...items.map((i) => measure(i.value, 17, 700))) + 14;
            const barWidth = width - nameWidth - valueWidth;
            for (const item of items) {
                const mid = y + 17;
                let left = x + put(item.label, x, mid) + 8;
                for (const tag of item.tags) {
                    const w = measure(tag, 12) + 12;
                    ctx.strokeStyle = color.gold;
                    ctx.lineWidth = 1;
                    ctx.strokeRect(left, mid - 10, w, 20);
                    put(tag, left + 6, mid, { size: 12, fill: color.gold });
                    left += w + 8;
                }
                let start = x + nameWidth;
                for (const segment of item.segments) {
                    const w = segment.rate * barWidth;
                    ctx.fillStyle = segment.low ? color.low : color.high;
                    ctx.fillRect(start, mid - 9, Math.max(1, w - 2), 18);
                    start += w;
                }
                put(item.value, x + width, mid, { size: 17, weight: 700, align: "right" });
                y += 34;
            }
            return y + 8;
        }

        const DRAW = { text: drawText, table: drawTable, bars: drawBars };

        function drawSection(section, x, y, width) {
            const left = x + INNER;
            const inner = width - INNER * 2;
            const edge = x + width - INNER;
            let cursor = y + 34;
            let headEnd = left + put(section.title, left, cursor, { size: 19, weight: 700, font: TITLE_FONT });
            // 見出しの横に入らなければ、次の行に回す
            if (section.sub) {
                const w = measure(section.sub, 15, 600);
                if (headEnd + 14 + w > edge) {
                    cursor += 26;
                    headEnd = left;
                } else headEnd += 14;
                put(section.sub, headEnd, cursor, { weight: 600, fill: color.gold });
                headEnd += w;
            }
            if (section.legend) {
                const legendWidth = section.legend.reduce((sum, label) => sum + measure(label, 13) + 32, 0);
                if (headEnd + 16 + legendWidth > edge) cursor += 24;
                let right = edge;
                [...section.legend].reverse().forEach((label, i) => {
                    right -= put(label, right, cursor, { size: 13, fill: color.muted, align: "right" }) + 18;
                    ctx.fillStyle = i === 0 ? color.high : color.low;
                    ctx.fillRect(right, cursor - 6, 12, 12);
                    right -= 14;
                });
            }
            cursor += 22;
            for (const block of section.blocks) cursor = DRAW[block.type](block, left, cursor, inner);
            return cursor + 8;
        }

        // 横に並べる囲み。高さは一番高いものにそろえる
        function drawRow(sections, weights, y) {
            const total = weights.reduce((a, b) => a + b, 0);
            const usable = WIDTH - PAD * 2 - GAP * (sections.length - 1);
            let x = PAD;
            const boxes = sections.map((section, i) => {
                const width = usable * weights[i] / total;
                const box = { section, x, width };
                x += width + GAP;
                return box;
            });
            // 1回目で高さを測り、囲みを塗ってから描き直す
            const bottom = Math.max(...boxes.map((b) => drawSection(b.section, b.x, y, b.width)));
            for (const b of boxes) {
                ctx.fillStyle = color.panel;
                ctx.fillRect(b.x, y, b.width, bottom - y);
                ctx.strokeStyle = color.edge;
                ctx.lineWidth = 1;
                ctx.strokeRect(b.x, y, b.width, bottom - y);
                drawSection(b.section, b.x, y, b.width);
            }
            return bottom + GAP;
        }

        // 結果の囲みを2つずつ（防御側A｜B）並べる
        function drawPairs(sections, y) {
            for (let i = 0; i < sections.length; i += 2) {
                const pair = sections.slice(i, i + 2);
                y = drawRow(pair, pair.map(() => 1), y);
            }
            return y;
        }

        return { put, drawRow, drawPairs };
    }

    async function createImage() {
        const style = getComputedStyle(document.documentElement);
        const get = (name) => style.getPropertyValue(name).trim();
        const color = {
            bg: get("--bg"), panel: get("--panel-solid"), text: get("--text"), muted: get("--muted"),
            line: get("--line"), edge: get("--edge"), gold: get("--gold"), chosen: get("--chosen"),
            low: get("--bar-low"), high: get("--red"),
        };
        const panel = document.querySelector(".panel:not([hidden])");
        const tabName = text(document.querySelector('.toolbar [aria-pressed="true"]'));
        const title = text(document.querySelector("h1"));
        const inputs = [...panel.querySelectorAll(".side > section")].map(readInputs);
        const outputs = [...panel.querySelectorAll(".output > section")].map(readOutput);

        // 見出しの書体。読み込めなければ標準の明朝体で描く
        try {
            const all = title + [...inputs, ...outputs].map((s) => s.title).join("");
            await Promise.race([
                document.fonts.load(`700 19px ${TITLE_FONT}`, all).then(() => document.fonts.load(`800 34px ${TITLE_FONT}`, title)),
                new Promise((resolve) => setTimeout(resolve, 1500)),
            ]);
        } catch (e) { /* 標準の書体で続ける */ }

        const canvas = document.createElement("canvas");
        canvas.width = WIDTH * SCALE;
        canvas.height = MAX_HEIGHT * SCALE;
        const ctx = canvas.getContext("2d");
        ctx.scale(SCALE, SCALE);
        ctx.fillStyle = color.bg;
        ctx.fillRect(0, 0, WIDTH, MAX_HEIGHT);

        const painter = createPainter(ctx, color);
        painter.put(title, PAD, 50, { size: 34, weight: 800, font: TITLE_FONT });
        painter.put(tabName, WIDTH - PAD, 52, { size: 20, weight: 600, fill: color.gold, align: "right" });
        let y = 88;
        const compare = panel.classList.contains("stacked");
        y = painter.drawRow(inputs, compare ? [3, 2] : [1, 1], y);
        if (compare) y = painter.drawPairs(outputs, y);
        else for (const output of outputs) y = painter.drawRow([output], [1], y);
        for (const line of document.querySelectorAll("footer p")) {
            painter.put(text(line), WIDTH / 2, y + 8, { size: 13, fill: color.muted, align: "center" });
            y += 22;
        }

        const result = document.createElement("canvas");
        result.width = canvas.width;
        result.height = Math.ceil((y + 10) * SCALE);
        result.getContext("2d").drawImage(canvas, 0, 0);
        return new Promise((resolve, reject) => {
            result.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("画像を作れませんでした"))), "image/png");
        });
    }

    function download(file) {
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    async function saveImage() {
        const now = new Date();
        const two = (n) => String(n).padStart(2, "0");
        const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
        const file = new File([await createImage()], `pvp-damage-${stamp}.png`, { type: "image/png" });

        // スマホでは共有画面（写真に保存・SNSなど）、それ以外はダウンロード
        const touch = matchMedia("(pointer: coarse)").matches;
        if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
                return;
            } catch (e) {
                if (e.name === "AbortError") return; // 利用者が閉じた
            }
        }
        download(file);
    }

    const button = document.getElementById("save-image");
    const label = button.textContent;
    button.addEventListener("click", async () => {
        button.disabled = true;
        button.textContent = "作成中…";
        let message = label;
        try {
            await saveImage();
        } catch (e) {
            console.error(e);
            message = "保存できませんでした";
        }
        button.disabled = false;
        button.textContent = message;
        if (message !== label) setTimeout(() => { button.textContent = label; }, 3000);
    });
})();

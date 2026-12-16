(function () {
    "use strict";

    const STORAGE_KEY = "pvpDamageCalc.v1";
    const TABS = ["detail", "compare", "magic"];
    const DEFENSE_STEPS = Array.from({ length: 10 }, (_, i) => (i + 1) * 500000);

    // type: number = そのままの数値 / percent = %で入力し小数で保持 / check = チェックボックス
    const ATTACK_FIELDS = [
        { key: "maxDamage", label: "最大表記ダメージ", type: "number" },
        { key: "pvpAttack", label: "PVP攻撃力", type: "percent" },
        { key: "humanDamage", label: "人間型ダメージ", type: "percent" },
        { key: "defenseDown", label: "最終防御低下", type: "percent", max: 100 },
        { key: "gloryFinal", label: "神の栄誉最終", type: "percent" },
        { key: "flexFinal", label: "剛柔 or 柔能", type: "percent" },
        { key: "rampage", label: "魔力の暴走", type: "check" },
        { key: "bloodthirst", label: "血の渇き", type: "check" },
        { key: "cruel", label: "クルーエル", type: "check" },
        { key: "critSkill", label: "クリダメスキル", type: "percent" },
    ];
    const DEFENSE_FIELDS = [
        { key: "defense", label: "防御力", type: "number" },
        { key: "pvpDefense", label: "PVP防御力", type: "percent" },
        { key: "humanResist", label: "人間型ダメージ抵抗", type: "percent" },
        { key: "yangDefense", label: "陽ペット対人間型防御", type: "percent" },
        { key: "damageReduction", label: "被ダメージ減少", type: "percent", max: 100 },
        { key: "turningPoint", label: "転換点", type: "check" },
        { key: "shieldRing", label: "シールド指", type: "check" },
        { key: "battleWeight", label: "戦場の重さ", type: "check" },
    ];

    const MAGIC_ATTACK_FIELDS = [
        { key: "skillMin1", label: "表記 最小（属性1）", type: "number" },
        { key: "skillMax1", label: "表記 最大（属性1）", type: "number" },
        { key: "skillMin2", label: "表記 最小（属性2）", type: "number" },
        { key: "skillMax2", label: "表記 最大（属性2）", type: "number" },
        { key: "elementWeak", label: "属性弱化", type: "percent" },
        { key: "humanMagic", label: "人間型魔法ダメージ", type: "percent" },
        { key: "pvpAttack", label: "PVP攻撃力", type: "percent" },
        { key: "finalMagic", label: "最終魔法ダメージ", type: "percent" },
        { key: "valor", label: "勇猛", type: "check" },
        { key: "rampage", label: "魔力の暴走 Lv6", type: "check" },
    ];
    const MAGIC_DEFENSE_FIELDS = [
        { key: "elementFloor", label: "属性補正を30%に固定", type: "check" },
        { key: "elementResist", label: "属性抵抗", type: "percent" },
        { key: "raceResist", label: "種族抵抗", type: "percent" },
        { key: "pvpDefense", label: "PVP防御力", type: "percent" },
        { key: "damageReduction", label: "被ダメージ減少", type: "percent", max: 100 },
        { key: "turningPoint", label: "転換点", type: "check" },
        { key: "shieldRing", label: "シールド指 Lv30", type: "check" },
    ];
    const MAGIC_ROWS = [["normal", "通常"], ["crit", "魔法致命打"], ["smash", "魔法強打"]];
    const MAGIC_FACTORS = [
        ["element", "属性補正"], ["race", "種族補正"], ["pvp", "PVP攻防補正"], ["reduction", "被ダメージ減少"],
        ["turningPoint", "転換点"], ["final", "最終魔法ダメージ"], ["valor", "勇猛"],
    ];

    // 比較タブの4つの型。unused は計算に影響しない入力欄。
    const BUILDS = [
        { id: "other", label: "致命減その他", result: "other", unused: ["bloodthirst"] },
        { id: "pure5", label: "致命減純粋5段", result: "pure5", unused: ["bloodthirst"] },
        { id: "smash", label: "致命減物理強打", result: "smash", unused: ["cruel", "critSkill"] },
        { id: "ogre", label: "オーガ", result: "ogre", unused: ["bloodthirst"] },
    ];

    const ACTUAL_ROWS = [
        ["white", "白ダメージ"], ["crit", "クリティカル"], ["pureCrit", "純粋クリ"],
        ["doubleCrit", "ダブクリ"], ["pureDoubleCrit", "純粋ダブクリ"], ["smash", "物理強打"],
    ];
    const EXPECTED_ROWS = [
        ["other", "致命減その他"], ["pure5", "致命減純粋5段"], ["pure1", "致命減純粋1段"],
        ["smash", "物理強打"], ["ogre", "オーガ"],
    ];

    function attacker(values) {
        return Object.assign({
            maxDamage: 400000, pvpAttack: 2.93, humanDamage: 3, defenseDown: 0.25,
            gloryFinal: 0, flexFinal: 0, rampage: false, bloodthirst: false, cruel: false, critSkill: 0,
        }, values);
    }
    function defender(values) {
        return Object.assign({
            defense: 1000000, pvpDefense: 2.93, humanResist: 1.2, yangDefense: 0.8,
            damageReduction: 0, turningPoint: true, shieldRing: true, battleWeight: true,
        }, values);
    }
    function defaults() {
        return {
            tab: "detail",
            detailAtt: attacker({ defenseDown: 0.05, flexFinal: 0.5, bloodthirst: true }),
            detailDef: defender(),
            other: attacker(),
            pure5: attacker({ maxDamage: 250000 }),
            smash: attacker({ defenseDown: 0.05, bloodthirst: true }),
            ogre: attacker({ pvpAttack: 3.39, defenseDown: 0.3 }),
            defA: defender({ pvpDefense: 2, yangDefense: 0, battleWeight: false }),
            defB: defender(),
            // 出典記事の計算例（クレセント）と同じ値
            magicAtt: {
                skillMin1: 3562992, skillMax1: 5859726, skillMin2: 0, skillMax2: 0,
                elementWeak: 0, humanMagic: 3, pvpAttack: 3.26, finalMagic: 0.34, valor: true, rampage: true,
            },
            magicDef: {
                elementFloor: true, elementResist: 0, raceResist: 0, pvpDefense: 1.8,
                damageReduction: 0, turningPoint: true, shieldRing: true,
            },
        };
    }

    // 保存値のうち、型が正しいものだけを初期値に上書きする
    function load() {
        const base = defaults();
        let saved;
        try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (e) { return base; }
        if (!saved || typeof saved !== "object") return base;
        if (TABS.includes(saved.tab)) base.tab = saved.tab;
        for (const group of Object.keys(base)) {
            if (group === "tab" || !saved[group]) continue;
            for (const key of Object.keys(base[group])) {
                const v = saved[group][key];
                if (typeof v === typeof base[group][key] && (typeof v !== "number" || Number.isFinite(v))) {
                    base[group][key] = v;
                }
            }
        }
        return base;
    }
    function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても計算は続ける */ }
    }

    let state = load();

    function el(tag, props, children) {
        const node = Object.assign(document.createElement(tag), props || {});
        for (const child of children || []) node.append(child);
        return node;
    }

    // 入力表：行 = 項目、列 = キャラ（型）
    function renderInputs(container, fields, columns) {
        const table = el("table", { className: "inputs" });
        if (columns.length > 1) {
            table.append(el("thead", {}, [el("tr", {}, [
                el("th", { scope: "col", textContent: "項目" }),
                ...columns.map((c) => el("th", { scope: "col", textContent: c.label })),
            ])]));
        }
        const body = el("tbody");
        for (const field of fields) {
            const row = el("tr", {}, [el("th", { scope: "row", textContent: field.label })]);
            for (const column of columns) row.append(el("td", {}, [createInput(field, column)]));
            body.append(row);
        }
        table.append(body);
        container.replaceChildren(table);
    }

    function createInput(field, column) {
        if ((column.unused || []).includes(field.key)) {
            return el("span", { className: "unused", textContent: "—", title: "この型の計算には影響しません" });
        }
        const values = state[column.group];
        const input = el("input", { id: `${column.group}-${field.key}` });
        input.setAttribute("aria-label", `${column.label} ${field.label}`);

        if (field.type === "check") {
            input.type = "checkbox";
            input.checked = values[field.key];
            input.addEventListener("change", () => { values[field.key] = input.checked; update(); });
            return input;
        }

        // 桁区切りを表示するため type=number ではなくテキスト入力にする
        const scale = field.type === "percent" ? 100 : 1;
        input.type = "text";
        input.inputMode = "decimal";
        input.autocomplete = "off";
        // 2.93 * 100 の浮動小数の端数を表示しない
        const show = () => {
            input.value = (values[field.key] * scale).toLocaleString("ja-JP", { maximumFractionDigits: 6 });
        };
        show();
        input.addEventListener("focus", () => input.select());
        input.addEventListener("input", () => {
            // 全角数字とカンマも受け付ける
            let v = Number(input.value.normalize("NFKC").replace(/[,\s]/g, ""));
            if (!Number.isFinite(v) || v < 0) v = 0;
            if (field.max) v = Math.min(v, field.max);
            values[field.key] = v / scale;
            update();
        });
        input.addEventListener("change", show);
        return el("span", { className: "number" }, [input, el("span", { className: "unit", textContent: field.type === "percent" ? "%" : "" })]);
    }

    function formatMan(n) {
        return `${(n / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}万`;
    }
    function formatDamage(n) {
        return Number.isFinite(n) ? Math.round(n).toLocaleString("ja-JP") : "—";
    }

    // 指定した防御力での値を並べる棒グラフ。
    // rows: { label, high, low? }。low があれば low〜high を1本に重ねて示す。
    function renderBars(id, rows, markBest = true) {
        const max = Math.max(0, ...rows.map((r) => r.high).filter(Number.isFinite));
        const width = (n) => (max > 0 && n > 0 ? `${n / max * 100}%` : "0");
        document.getElementById(id).replaceChildren(...rows.map((row) => {
            const best = markBest && row.high > 0 && row.high === max;
            const bar = el("div", { className: "bar" });
            bar.setAttribute("aria-hidden", "true");
            if (row.low !== undefined) {
                const low = el("i", { className: "low" });
                low.style.width = width(row.low);
                bar.append(low);
            }
            if (row.low === undefined || row.high - row.low > 1e-6) {
                const high = el("i", { className: "high" });
                high.style.width = width(row.high - (row.low || 0));
                bar.append(high);
            }
            const values = el("span", { className: "bar-values" });
            if (row.low !== undefined && formatDamage(row.low) !== formatDamage(row.high)) {
                values.append(el("span", { className: "bar-low", textContent: formatDamage(row.low) }), " 〜 ");
            }
            values.append(el("strong", { textContent: formatDamage(row.high) }));
            return el("li", { className: best ? "top" : "" }, [
                el("span", { className: "bar-name" }, [row.label, ...(best ? [el("em", { textContent: "最大" })] : [])]),
                bar, values,
            ]);
        }));
    }

    function setDefenseLabel(id, defense) {
        document.getElementById(id).textContent = `防御力 ${formatMan(defense)}`;
    }

    // 結果表：先頭列は入力した防御力、以降は50万刻み（同じ値の列は省く）
    function renderResults(id, defense, rows, highlightBest) {
        const columns = [defense, ...DEFENSE_STEPS.filter((d) => d !== defense)];
        const results = rows.map((row) => columns.map(row.calc));
        const table = el("table", { className: "results" }, [
            el("thead", {}, [el("tr", {}, [
                el("th", { scope: "col", textContent: "防御力" }),
                ...columns.map((d, i) => el("th", { scope: "col", className: i === 0 ? "chosen" : "", textContent: (i === 0 ? "指定 " : "") + formatMan(d) })),
            ])]),
            el("tbody", {}, rows.map((row, r) => el("tr", {}, [
                el("th", { scope: "row", textContent: row.label }),
                ...results[r].map((value, c) => {
                    const best = highlightBest && value > 0
                        && value === Math.max(...results.map((line) => line[c]).filter(Number.isFinite));
                    return el("td", {
                        className: [c === 0 ? "chosen" : "", best ? "best" : ""].join(" ").trim(),
                        textContent: formatDamage(value),
                    });
                }),
            ]))),
        ]);
        document.getElementById(id).replaceChildren(table);
        return results.some((line) => line.some((v) => !Number.isFinite(v)));
    }

    function updateDetail() {
        const att = state.detailAtt;
        const def = state.detailDef;
        const high = DamageCalc.expectedDamage(att, def, def.defense, true);
        const low = DamageCalc.expectedDamage(att, def, def.defense, false);
        setDefenseLabel("detail-defense", def.defense);
        renderBars("detail-bars", EXPECTED_ROWS.map(([key, label]) => ({ label, high: high[key], low: low[key] })));
        const invalid = renderResults("detail-actual", def.defense, [
            { label: "√前白ダメ", calc: (d) => DamageCalc.beforeRoot(att, def, d) },
            ...ACTUAL_ROWS.map(([key, label]) => ({ label, calc: (d) => DamageCalc.actualDamage(att, def, d)[key] })),
        ]);
        for (const [id, lucky] of [["detail-lucky", true], ["detail-unlucky", false]]) {
            renderResults(id, def.defense, EXPECTED_ROWS.map(([key, label]) => (
                { label, calc: (d) => DamageCalc.expectedDamage(att, def, d, lucky)[key] }
            )));
        }
        return invalid;
    }

    function updateCompare() {
        let invalid = false;
        for (const [id, group] of [["compare-a", "defA"], ["compare-b", "defB"]]) {
            const def = state[group];
            setDefenseLabel(`${id}-defense`, def.defense);
            renderBars(`${id}-bars`, BUILDS.map((b) => ({
                label: b.label, high: DamageCalc.expectedDamage(state[b.id], def, def.defense, true)[b.result],
            })));
            const bad = renderResults(id, def.defense, BUILDS.map((b) => (
                { label: b.label, calc: (d) => DamageCalc.expectedDamage(state[b.id], def, d, true)[b.result] }
            )), true);
            invalid = invalid || bad;
        }
        return invalid;
    }

    function formatRange([min, max], format = formatDamage) {
        const a = format(min);
        const b = format(max);
        return a === b ? a : `${a} 〜 ${b}`;
    }

    function updateMagic() {
        const att = state.magicAtt;
        const def = state.magicDef;
        const { skill, factors, results } = DamageCalc.magicDamage(att, def);

        // 30%に固定している間は使わない入力欄を止める
        for (const id of ["magicAtt-elementWeak", "magicDef-elementResist"]) {
            document.getElementById(id).disabled = def.elementFloor;
        }

        renderBars("magic-bars", MAGIC_ROWS.map(([key, label]) => (
            { label, low: results[key].expected[0], high: results[key].expected[1] }
        )), false);

        // 装備・習得していないものは発動の列を出さない
        const columns = [["expected", "期待値"], ["none", "発動なし"]];
        if (att.rampage) columns.push(["rampage", "暴走が発動"]);
        if (def.shieldRing) columns.push(["shield", "シールド指が発動"]);
        if (att.rampage && def.shieldRing) columns.push(["both", "両方が発動"]);
        document.getElementById("magic-results").replaceChildren(el("table", { className: "results" }, [
            el("thead", {}, [el("tr", {}, [
                el("th", { scope: "col", textContent: "攻撃の種類" }),
                ...columns.map(([key, label]) => el("th", { scope: "col", className: key === "expected" ? "chosen" : "", textContent: label })),
            ])]),
            el("tbody", {}, MAGIC_ROWS.map(([row, label]) => el("tr", {}, [
                el("th", { scope: "row", textContent: label }),
                ...columns.map(([key]) => el("td", { className: key === "expected" ? "chosen" : "", textContent: formatRange(results[row][key]) })),
            ]))),
        ]));

        document.getElementById("magic-inside").replaceChildren(el("table", { className: "results" }, [
            el("thead", {}, [el("tr", {}, ["攻撃の種類", "√の中の値", "上限4,000万"].map((t) => el("th", { scope: "col", textContent: t })))]),
            el("tbody", {}, MAGIC_ROWS.map(([row, label]) => {
                const [minCap, maxCap] = results[row].capped;
                return el("tr", {}, [
                    el("th", { scope: "row", textContent: label }),
                    el("td", { textContent: formatRange(results[row].inside, formatMan) }),
                    el("td", {
                        className: maxCap ? "best" : "",
                        textContent: minCap ? "最小から到達" : maxCap ? "最大のみ到達" : "未到達",
                    }),
                ]);
            })),
        ]));

        document.getElementById("magic-factors").replaceChildren(
            ...[["表記の合計", formatRange(skill)], ...MAGIC_FACTORS.map(([key, label]) => (
                [label, `× ${factors[key].toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`]
            ))].map(([label, value]) => el("div", {}, [
                el("dt", { textContent: label }), el("dd", { textContent: value }),
            ])),
        );
        return false;
    }

    const UPDATERS = { detail: updateDetail, compare: updateCompare, magic: updateMagic };

    function update() {
        const invalid = UPDATERS[state.tab]();
        document.getElementById("warning").hidden = !invalid;
        save();
    }

    function showTab(tab) {
        state.tab = tab;
        for (const name of TABS) {
            document.getElementById(`panel-${name}`).hidden = name !== tab;
            document.getElementById(`tab-${name}`).setAttribute("aria-pressed", String(name === tab));
        }
        update();
    }

    function renderAll() {
        const $ = (id) => document.getElementById(id);
        renderInputs($("detail-att"), ATTACK_FIELDS, [{ group: "detailAtt", label: "攻撃側" }]);
        renderInputs($("detail-def"), DEFENSE_FIELDS, [{ group: "detailDef", label: "防御側" }]);
        renderInputs($("compare-att"), ATTACK_FIELDS, BUILDS.map((b) => ({ group: b.id, label: b.label, unused: b.unused })));
        renderInputs($("compare-def"), DEFENSE_FIELDS, [{ group: "defA", label: "防御側A" }, { group: "defB", label: "防御側B" }]);
        renderInputs($("magic-att"), MAGIC_ATTACK_FIELDS, [{ group: "magicAtt", label: "攻撃側" }]);
        renderInputs($("magic-def"), MAGIC_DEFENSE_FIELDS, [{ group: "magicDef", label: "防御側" }]);
        showTab(state.tab);
    }

    for (const name of TABS) document.getElementById(`tab-${name}`).addEventListener("click", () => showTab(name));
    document.getElementById("reset").addEventListener("click", () => {
        if (!confirm("すべてのタブの入力を初期値に戻しますか？")) return;
        state = Object.assign(defaults(), { tab: state.tab });
        renderAll();
    });

    renderAll();
})();

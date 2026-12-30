(function () {
    "use strict";

    const STORAGE_KEY = "pvpDamageCalc.v1";
    const LIBRARY_KEY = "pvpDamageCalc.library.v1";
    const PICK_KEY = "pvpDamageCalc.presetCompare.v1";
    const TABS = ["detail", "compare", "magic", "presets"];
    const DEFENSE_STEPS = Array.from({ length: 10 }, (_, i) => (i + 1) * 500000);

    // ボタンで加算できる数値（%）。1か所にまとめ、ボタンと説明の両方に使う。
    // slot: 同じslotのものは1つだけ選べる / job: 職業が違うもの同士は同時に選べない / count: 選べる個数の上限
    // crest: 種類を混ぜて、合わせて CREST_MAX 枚まで選べる
    const CREST_MAX = 5;
    // ウポ補助：レベルごとのPVP攻撃力・PVP防御力（%）
    const UPO_LEVELS = Object.fromEntries(
        [15, 15, 16, 17, 18, 21, 23, 25, 27, 29, 33, 35, 38, 41, 45, 50].map((rate, i) => [15 + i, rate]));
    // only: 同じonlyのものは、項目をまたいでキャラごとに1つだけ選べる
    // finger: 指。同じ指を2つ装備できるのは、項目をまたいでキャラごとに1種類まで
    // section: ボタンと説明を分ける小見出し
    const inSection = (section, presets) => presets.map((p) => ({ ...p, section }));
    // levels: レベルを選ぶもの。picks には個数の代わりにレベルを入れる
    const PRESETS = {
        pvpAttack: [
            ...inSection("アイテム", [
                { id: "c45", label: "45クレスト", value: 45, count: CREST_MAX, crest: true },
                { id: "c35", label: "35クレスト", value: 35, count: CREST_MAX, crest: true },
                { id: "creatureAtk", label: "PVP攻撃クリーチャー", value: 40 },
                { id: "creatureDef", label: "PVP防御クリーチャー", value: 15 },
                { id: "pvpBadge", label: "バッジ", value: 8 },
                { id: "mb", label: "MB", value: 5 },
            ]),
            ...inSection("装備", [
                { id: "upo", label: "ウポ補助", levels: UPO_LEVELS },
                { id: "weapon36", label: "灼熱変換武器", value: 36, slot: "weapon" },
                { id: "weapon46", label: "灼熱変換武器", value: 46, slot: "weapon" },
                { id: "irregular35", label: "灼熱変換非規格武器", value: 35, slot: "weapon" },
                { id: "irregular40", label: "灼熱変換非規格武器", value: 40, slot: "weapon" },
                { id: "irregular45", label: "灼熱変換非規格武器", value: 45, slot: "weapon" },
                { id: "scorchArmor7", label: "灼熱変換鎧", value: 7, slot: "armor" },
                { id: "scorchArmor9", label: "灼熱変換鎧", value: 9, slot: "armor" },
                { id: "cure", label: "ワールドキュア", value: 5, count: 2, finger: true },
                { id: "ring", label: "滅亡指", value: 6, count: 2, finger: true },
                { id: "denrin", label: "電燐", value: 5, only: "denrin", note: "蠍王の指輪とは同時に装備できません" },
            ]),
        ],
        // クリーチャーの攻撃と防御は、PVP攻撃力とは値が逆になる
        pvpDefense: [
            ...inSection("アイテム", [
                { id: "c45", label: "45クレスト", value: 45, count: CREST_MAX, crest: true },
                { id: "c35", label: "35クレスト", value: 35, count: CREST_MAX, crest: true },
                { id: "creatureAtk", label: "PVP攻撃クリーチャー", value: 15 },
                { id: "creatureDef", label: "PVP防御クリーチャー", value: 40 },
                { id: "pvpBadge", label: "バッジ", value: 8 },
                { id: "mb", label: "MB", value: 5 },
            ]),
            ...inSection("装備", [
                { id: "upo", label: "ウポ補助", levels: UPO_LEVELS },
                { id: "scorchArmor7", label: "灼熱変換鎧", value: 7, slot: "armor" },
                { id: "scorchArmor9", label: "灼熱変換鎧", value: 9, slot: "armor" },
                { id: "armor35", label: "非規格鎧", value: 35, slot: "armor" },
                { id: "armor42", label: "非規格鎧", value: 42, slot: "armor" },
                { id: "armor", label: "非規格鎧", value: 50, slot: "armor" },
                { id: "cure", label: "ワールドキュア", value: 5, count: 2, finger: true },
                { id: "ring", label: "滅亡指", value: 3, count: 2, finger: true },
                { id: "enma", label: "炎魔", value: 5 },
            ]),
            ...inSection("その他", [
                { id: "warp", label: "時空の歪み", levels: { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10 }, note: "Lv1につき2%（Lv5まで）" },
            ]),
        ],
        humanResist: [
            ...inSection("アイテム", [
                { id: "creature", label: "人間型ダメージ抵抗クリーチャー", value: 100 },
            ]),
            ...inSection("装備", [
                { id: "scorchHelm", label: "灼熱変換頭", value: 20 },
            ]),
        ],
        defenseDown: [
            { id: "frontline", label: "フロントライン", value: 20 },
            { id: "ring", label: "緩和の指輪", value: 5, count: 2, finger: true },
            { id: "scorpion", label: "蠍王の指輪", value: 3, only: "denrin", note: "電燐とは同時に装備できません" },
        ],
        gloryFinal: [
            ...inSection("スキル", [
                { id: "hiden", label: "秘伝体現", job: "闘士", value: 50 },
                { id: "geist", label: "ワイルドガイスト", job: "闘士", value: 10 },
                { id: "chip", label: "チップフォーユー", job: "マスケ", value: 30 },
            ]),
            ...inSection("装備", [
                { id: "glory", label: "神の栄誉", value: 10, count: 2, finger: true },
                { id: "omen", label: "兆候", value: 13 },
                { id: "fate", label: "宿命", value: 13 },
            ]),
        ],
        critSkill: [
            { id: "bloody", label: "ブラッディアームス", job: "戦士", value: 50 },
            { id: "hunter", label: "ハンターズアイ", job: "アーチャー", value: 20 },
            { id: "snipe", label: "スナイプ", job: "アーチャー", value: 30 },
            { id: "heat", label: "ヒート・アンド・ムーブ", job: "マスケ", value: 20 },
            { id: "focusing", label: "フォーカシングアラウンド", job: "マスケ", value: 30 },
        ],
        doubleCritSkill: [
            { id: "lucky", label: "ラッキーストライク", job: "キャプテン", value: 15 },
        ],
    };
    const presetName = (p) => p.label + (p.job ? `（${p.job}）` : "");
    const presetText = (p) => {
        if (p.levels) return `${p.label}：${p.note || `レベルに応じて${Math.min(...Object.values(p.levels))}～${Math.max(...Object.values(p.levels))}%`}`;
        if (p.crest) return `${p.label}：1枚につき${p.value}%（35と45を合わせて${CREST_MAX}枚まで）`;
        return `${presetName(p)}：${p.count ? `1つにつき${p.value}%（${p.count}つまで）` : `${p.value}%`}${p.note ? `（${p.note}）` : ""}`;
    };
    const presetHint = (key) => PRESETS[key].map((p, i, all) => {
        const heading = p.section && p.section !== (all[i - 1] || {}).section ? `【${p.section}】\n` : "";
        return heading + presetText(p);
    }).join("\n") + (PRESETS[key].some((p) => p.finger) ? "\n※同じ指を2つ装備できるのは、全体で1種類までです。" : "");

    // type: number = そのままの数値 / percent = %で入力し小数で保持 / check = チェックボックス
    //       level = レベルを−/＋で選び、perLevel(%)を掛けた小数で保持
    //       select = options の [値, 表示名] から選ぶ
    // hint: 項目名にカーソルを合わせたときに出す説明
    // 循環5段：使用したスキルのCP30につき最終ダメージ+1%（最大50%）
    const CYCLE_MAX = 50;
    const CYCLE_OPTIONS = Array.from({ length: CYCLE_MAX + 1 }, (_, n) => [n, `${n}%`]);
    const ATTACK_FIELDS = [
        { key: "maxDamage", label: "最大表記ダメージ", type: "number", step: 10000 },
        { key: "pvpAttack", label: "PVP攻撃力", type: "percent", hint: presetHint("pvpAttack") },
        { key: "humanDamage", label: "人間型ダメージ", type: "percent" },
        { key: "defenseDown", label: "最終防御低下", type: "percent", max: 100,
            hint: presetHint("defenseDown") },
        { key: "gloryFinal", label: "最終ダメージ", type: "percent",
            hint: presetHint("gloryFinal") },
        { key: "cycleFinal", label: "循環の最終ダメージ", type: "select", options: CYCLE_OPTIONS,
            hint: "循環5段の型（致命減循環5段・致命減強打循環5段）を選んだときだけ掛かります。\n使用したスキルのCP30につき最終ダメージ+1%です（最大50%、CP1500以上で50%）。\n「物理ダメージ」タブでは、期待値の循環5段の行にだけ反映します（実ダメージの表には含みません）。" },
        { key: "petSkill", label: "ミニペット合成スキル", type: "select",
            options: [["chowa", "陰陽調和"], ["yugo", "陰陽融合"], ["junou", "柔能制剛"], ["goju", "剛柔之道"], ["none", "合成スキルなし"]],
            hint: "陰陽調和：ミニペットスキルLv+2\n陰陽融合：ミニペットスキルLv+1\n柔能制剛：最終ダメージ+30%\n剛柔之道：最終ダメージ+50%\nミニペットスキルLvは、ヘヴィウェザーの効果に反映されます。" },
        { key: "heavyWeatherCount", label: "ヘヴィウェザー", type: "select", options: [[0, "なし"], [1, "1体"], [2, "2体"]],
            hint: "ヘヴィウェザーを持つミニペットの数を選びます。1体ごとに次の効果が付きます。\nクリティカル（運負け）：クリティカルダメージ+70%（スキルLv+1ごとに+10%）\nダブクリ（運勝ち）：ダブルクリティカルダメージ+14%（スキルLv+1ごとに+2%）\n2026/12/30時点で強打には効果がないことを確認" },
        { key: "rampage", label: "魔力の暴走", type: "check",
            hint: "実ダメージの表は発動したときの値、期待値は発動率を踏まえた値です。" },
        { key: "bloodthirst", label: "血の渇き", type: "check",
            hint: "物理強打に150%を加算します。" },
        { key: "cruel", label: "クルーエル", type: "check",
            hint: "霊術師のクルーエルソウルを使うときにオンにします。" },
        { key: "critSkill", label: "クリダメスキル", type: "percent",
            hint: presetHint("critSkill") + "\nスナイプはスキルLv100での上限値です（Lv50なら15%）。スナイプで攻撃するときだけオンにします。\nヒート・アンド・ムーブとフォーカシングアラウンドは加算されます（両方で50%）。" },
        { key: "doubleCritSkill", label: "ダブクリダメスキル", type: "percent",
            hint: presetHint("doubleCritSkill") + "\nインサイト（メイド）：スキルレベル依存\nダブクリ（運勝ち）だけに加算されます。\nラッキーストライクはスキルLv90以上（発動率100%）の値です。発動率が低いときは、発動したときの値になります。" },
    ];
    const YANG_LEVEL = { maxLevel: 9, perLevel: 10 };
    const DEFENSE_FIELDS = [
        { key: "defense", label: "防御力", type: "number" },
        { key: "pvpDefense", label: "PVP防御力", type: "percent", hint: presetHint("pvpDefense") },
        { key: "humanResist", label: "人間型ダメージ抵抗", type: "percent", hint: presetHint("humanResist") },
        { key: "yangDefense", label: "陽ペット対人間型防御", type: "level", ...YANG_LEVEL,
            hint: `1体分の値です。Lv1につき${YANG_LEVEL.perLevel}%です（Lv${YANG_LEVEL.maxLevel}まで）。` },
        { key: "yangTwin", label: "陽ツイン", type: "check",
            hint: "陽ペットを2体つけるときにオンにします。陽ペット対人間型防御が2倍になります（2体とも同じレベルとして計算します）。" },
        { key: "damageReduction", label: "被ダメージ減少", type: "percent", max: 100 },
        { key: "turningPoint", label: "転換点", type: "check" },
        { key: "shieldRing", label: "シールド指", type: "check",
            hint: "期待値にだけ、発動率を踏まえて反映します。実ダメージの表には含みません。" },
        { key: "battleWeight", label: "戦場の重さ", type: "check" },
    ];

    const MAGIC_ATTACK_FIELDS = [
        { key: "skillMin1", label: "表記 最小（属性1）", type: "number" },
        { key: "skillMax1", label: "表記 最大（属性1）", type: "number" },
        { key: "skillMin2", label: "表記 最小（属性2）", type: "number",
            hint: "二属性のスキルは、属性1と属性2の表記を合計します。単属性なら0のままにしてください。" },
        { key: "skillMax2", label: "表記 最大（属性2）", type: "number",
            hint: "二属性のスキルは、属性1と属性2の表記を合計します。単属性なら0のままにしてください。" },
        { key: "elementWeak", label: "属性弱化", type: "percent",
            hint: "防御側の「属性補正を30%に固定」をオフにすると入力できます。" },
        { key: "humanMagic", label: "人間型魔法ダメージ", type: "percent" },
        { key: "pvpAttack", label: "PVP攻撃力", type: "percent", hint: presetHint("pvpAttack") },
        { key: "finalMagic", label: "最終魔法ダメージ", type: "percent" },
        { key: "valor", label: "勇猛", type: "check",
            hint: "条件を満たしたときだけオンにします。ダメージが1.3倍になります。" },
        { key: "rampage", label: "魔力の暴走 Lv6", type: "check",
            hint: "10%の確率で発動し、ダメージが2.5倍になります。期待値では1.15倍です。" },
    ];
    const MAGIC_DEFENSE_FIELDS = [
        { key: "elementFloor", label: "属性補正を30%に固定", type: "check",
            hint: "対人では属性補正が最低保証の30%になることが多いため、はじめは固定しています。属性弱化と属性抵抗から計算するときはオフにしてください。" },
        { key: "elementResist", label: "属性抵抗", type: "percent",
            hint: "「属性補正を30%に固定」をオフにすると入力できます。" },
        { key: "raceResist", label: "種族抵抗", type: "percent",
            hint: "足の製錬や、頭の人間型魔法ダメージ軽減などを含めます。" },
        { key: "pvpDefense", label: "PVP防御力", type: "percent", hint: presetHint("pvpDefense") },
        { key: "damageReduction", label: "被ダメージ減少", type: "percent", max: 100 },
        { key: "turningPoint", label: "転換点", type: "check" },
        { key: "shieldRing", label: "シールド指 Lv30", type: "check",
            hint: "16%の確率で発動し、ダメージが半分になります。期待値では0.92倍です。" },
    ];
    const MAGIC_ROWS = [["normal", "通常"], ["crit", "魔法致命打"], ["smash", "魔法強打"]];
    const MAGIC_FACTORS = [
        ["element", "属性補正"], ["race", "種族補正"], ["pvp", "PVP攻防補正"], ["reduction", "被ダメージ減少"],
        ["turningPoint", "転換点"], ["final", "最終魔法ダメージ"], ["valor", "勇猛"],
    ];

    // 比較タブで選べる型。id は expectedDamage の結果の名前と同じ。unused は計算に影響しない入力欄。
    const BUILDS = [
        { id: "other", label: "致命減その他", unused: ["bloodthirst", "cycleFinal"] },
        { id: "pure5", label: "致命減純粋5段", unused: ["bloodthirst", "cycleFinal"] },
        { id: "pure1", label: "致命減純粋1段", unused: ["bloodthirst", "cycleFinal"] },
        { id: "cycle5", label: "致命減循環5段", unused: ["bloodthirst"], cycle: true },
        { id: "smash", label: "致命減物理強打", unused: ["cruel", "critSkill", "doubleCritSkill", "heavyWeatherCount", "cycleFinal"] },
        { id: "smashCycle5", label: "致命減強打循環5段", unused: ["cruel", "critSkill", "doubleCritSkill", "heavyWeatherCount"], cycle: true },
        { id: "ogre", label: "オーガ", unused: ["bloodthirst", "cycleFinal"] },
    ];
    const BUILD_FIELD = {
        key: "build", label: "型", type: "select",
        options: BUILDS.map((b) => [b.id, b.label]), onChange: renderCompareAttackers,
    };
    const SELECT_OPTIONS = Object.fromEntries(
        [BUILD_FIELD, ...ATTACK_FIELDS].filter((f) => f.type === "select").map((f) => [f.key, f.options]));

    // 比較タブの列。slot1, slot2, … の slotCount 個。同じ型を並べても見分けられるよう番号を付ける。
    const SLOT_DEFAULT = 4;
    const SLOT_MAX = 10;
    const MARKS = "①②③④⑤⑥⑦⑧⑨⑩";
    const slotGroups = (source = state) => Array.from({ length: source.slotCount || SLOT_DEFAULT }, (_, i) => `slot${i + 1}`);
    // 型が固定だった頃の保存名
    const LEGACY_GROUPS = { slot1: "other", slot2: "pure5", slot3: "smash", slot4: "ogre" };

    // source: 入力一式（プリセット比較では、保存したプリセットの入力を渡す）
    function compareColumns(source = state) {
        return slotGroups(source).map((group, i) => {
            const mark = MARKS[i];
            const build = BUILDS.find((b) => b.id === source[group].build);
            const name = source[group].name.trim();
            // 循環5段は、選んだ最終ダメージを最終ダメージに足しておく（期待値・実ダメージの両方に掛かる）
            const values = source[group];
            const att = build.cycle ? { ...values, gloryFinal: values.gloryFinal + values.cycleFinal / 100, cycleFinal: 0 } : values;
            return { group, mark, build: build.id, label: `${mark} ${name || build.label}`, unused: build.unused, att };
        });
    }

    const ACTUAL_ROWS = [
        ["white", "白ダメージ"], ["crit", "クリティカル"], ["pureCrit", "純粋クリ"],
        ["doubleCrit", "ダブクリ"], ["pureDoubleCrit", "純粋ダブクリ"], ["smash", "物理強打"],
    ];
    const EXPECTED_ROWS = [
        ["other", "致命減その他"], ["pure5", "致命減純粋5段"], ["pure1", "致命減純粋1段"], ["cycle5", "致命減循環5段"],
        ["smash", "物理強打"], ["smashCycle5", "強打循環5段"], ["ogre", "オーガ"],
    ];

    const BADGES = { pvpBadge: 1, mb: 1 };

    // picks: 項目ごとの、オンになっているボタンと個数。項目の値 = 直接入力の分 + ボタンの合計
    function attacker(values) {
        return Object.assign({
            maxDamage: 400000, pvpAttack: 0, humanDamage: 3, defenseDown: 0.25,
            name: "", gloryFinal: 0, cycleFinal: CYCLE_MAX, petSkill: "none", heavyWeatherCount: 0, rampage: false, bloodthirst: false, cruel: false, critSkill: 0, doubleCritSkill: 0,
            picks: { defenseDown: { frontline: 1, ring: 1 } },
        }, values);
    }
    function defender(values) {
        return Object.assign({
            name: "", defense: 1000000, pvpDefense: 0, humanResist: 1.2, yangDefense: 0.8, yangTwin: false,
            damageReduction: 0, turningPoint: true, shieldRing: true, battleWeight: true,
            picks: { humanResist: { creature: 1, scorchHelm: 1 } },
        }, values);
    }
    function defaults() {
        const ringOnly = { defenseDown: { ring: 1 } };
        return {
            tab: "detail",
            slotCount: SLOT_DEFAULT,
            detailAtt: attacker({ defenseDown: 0.05, petSkill: "goju", bloodthirst: true, picks: { ...ringOnly } }),
            detailDef: defender(),
            slot1: attacker({ build: "other" }),
            slot2: attacker({ build: "pure5", maxDamage: 250000 }),
            slot3: attacker({ build: "smash", defenseDown: 0.05, bloodthirst: true, picks: { ...ringOnly } }),
            slot4: attacker({
                build: "ogre", defenseDown: 0.3,
                picks: { defenseDown: { frontline: 1, ring: 2 } },
            }),
            defA: defender({ yangDefense: 0, battleWeight: false }),
            defB: defender(),
            // 表記は出典記事の計算例（クレセント）の値
            magicAtt: {
                skillMin1: 3562992, skillMax1: 5859726, skillMin2: 0, skillMax2: 0,
                elementWeak: 0, humanMagic: 0.8, pvpAttack: 0, finalMagic: 0.26, valor: true, rampage: true,
                picks: {},
            },
            magicDef: {
                elementFloor: true, elementResist: 0, raceResist: 0, pvpDefense: 0,
                damageReduction: 0, turningPoint: true, shieldRing: true, picks: {},
            },
        };
    }

    // 数値は0、スイッチとボタンはオフにする。型の選択と、魔法の「属性補正を30%に固定」は計算方法の設定なので残す
    function clearState() {
        for (const [group, values] of Object.entries(state)) {
            if (group === "tab" || group === "slotCount") continue;
            for (const [key, value] of Object.entries(values)) {
                if (key === "picks") values.picks = {};
                else if (key === "petSkill") values.petSkill = "none";
                else if (typeof value === "number") values[key] = 0;
                else if (typeof value === "boolean" && key !== "elementFloor") values[key] = false;
            }
        }
    }

    function toLevel({ maxLevel, perLevel }, rate) {
        return Math.min(maxLevel, Math.max(0, Math.round(rate * 100 / perLevel)));
    }
    function levelRate({ perLevel }, level) {
        return level * perLevel / 100;
    }

    const roundRate = (v) => Math.round(v * 1e6) / 1e6;
    function pickedRate(key, picks) {
        const rate = (p, n) => (p.levels ? p.levels[n] || 0 : n * p.value);
        return PRESETS[key].reduce((sum, p) => sum + rate(p, picks[p.id] || 0), 0) / 100;
    }

    // 選んでいるもののうち、onlyが同じものの一覧
    function pickedOnly(picks, only) {
        return Object.keys(picks).flatMap((key) => PRESETS[key]
            .filter((p) => p.only === only && picks[key][p.id]).map((preset) => ({ key, preset })));
    }

    // 2つ装備している指の一覧
    function doubledFingers(picks) {
        return Object.keys(picks).flatMap((key) => PRESETS[key]
            .filter((p) => p.finger && picks[key][p.id] === 2).map((preset) => ({ key, preset })));
    }

    // 以前のボタンを今のボタンに読み替える
    const LEGACY_PICKS = {
        badge: { c45: 5, creatureAtk: 1, creatureDef: 1, pvpBadge: 1, mb: 1 },
        creature: { creatureAtk: 1, creatureDef: 1 },
        weapon: { weapon46: 1 },
        crest: { c45: 5 }, crest35: { c35: 5 }, crest45x2: { c45: 2 }, crest35x2: { c35: 2 },
    };

    // 保存されたボタンの状態を確かめる。値と合わないものは使わず、すべて直接入力として扱う
    function loadPicks(saved, values, base) {
        const picks = {};
        for (const key of Object.keys(PRESETS)) {
            if (!(key in values)) continue;
            // 人間型ダメージ抵抗のボタンがなかった頃の保存値は、初期値の120%のままならボタンの分として読む
            const known = saved.picks && (key !== "humanResist" || key in saved.picks);
            const found = known ? saved.picks[key] : values[key] === base[key] && base.picks[key];
            if (!found || typeof found !== "object") continue;
            const source = { ...found };
            for (const [old, ids] of Object.entries(LEGACY_PICKS)) {
                if (found[old]) Object.assign(source, ids);
            }
            const valid = {};
            for (const p of PRESETS[key]) {
                const n = source[p.id];
                if (p.levels) { if (p.levels[n]) valid[p.id] = n; }
                else if (Number.isInteger(n) && n > 0) valid[p.id] = Math.min(n, p.count || 1);
            }
            // 以前の初期値は、バッジ8%+MB5%の13%を直接入力か「バッジ 13」として持っている
            if (valid.c45 === CREST_MAX && valid.creatureAtk && valid.creatureDef && !valid.mb) {
                const rest = values[key] - pickedRate(key, { ...valid, ...BADGES });
                if (Math.abs(rest) < 1e-6) Object.assign(valid, BADGES);
            }
            if (pickedRate(key, valid) <= values[key] + 1e-6) picks[key] = valid;
        }
        // 指の制限がなかった頃の保存値：2つ目の種類からは1つに減らし、差は直接入力として残す
        for (const { key, preset } of doubledFingers(picks).slice(1)) picks[key][preset.id] = 1;
        for (const { key, preset } of pickedOnly(picks, "denrin").slice(1)) delete picks[key][preset.id];
        return picks;
    }

    function readStorage(key) {
        try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
    }

    // 保存値のうち、型が正しいものだけを初期値に上書きする
    function restore(saved) {
        const base = defaults();
        if (!saved || typeof saved !== "object") return base;
        if (TABS.includes(saved.tab)) base.tab = saved.tab;
        // 列の数を変えられなかった頃の保存値は4列
        const count = saved.slotCount;
        base.slotCount = Number.isInteger(count) && count >= 1 && count <= SLOT_MAX ? count : SLOT_DEFAULT;
        for (let n = 1; n <= SLOT_MAX; n++) {
            const group = `slot${n}`;
            if (n > base.slotCount) delete base[group];
            else if (!base[group]) base[group] = attacker({ build: "other" });
        }
        for (const group of Object.keys(base)) {
            const source = saved[group] || saved[LEGACY_GROUPS[group]];
            if (group === "tab" || group === "slotCount" || !source || typeof source !== "object") continue;
            const values = { ...base[group] };
            for (const key of Object.keys(values)) {
                if (key === "picks") continue;
                const v = source[key];
                const options = SELECT_OPTIONS[key];
                if (options ? options.some(([value]) => value === v)
                    : typeof v === typeof values[key] && (typeof v !== "number" || Number.isFinite(v))) {
                    values[key] = v;
                }
            }
            // 以前は%を直接入力していたので、いちばん近いレベルに直す
            // 以前はオン・オフのスイッチと適用数（1～2）が別だった
            if (source.heavyWeather === false) values.heavyWeatherCount = 0;
            if ("yangDefense" in values) values.yangDefense = levelRate(YANG_LEVEL, toLevel(YANG_LEVEL, values.yangDefense));
            values.picks = loadPicks(source, values, base[group]);
            base[group] = values;
        }
        return base;
    }
    function save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても計算は続ける */ }
    }

    let state = restore(readStorage(STORAGE_KEY));

    function el(tag, props, children) {
        const node = Object.assign(document.createElement(tag), props || {});
        for (const child of children || []) node.append(child);
        return node;
    }

    // ボタンの行を開いている項目。比較タブは列が多いので、はじめは閉じておく
    const ALL_FIELDS = [...ATTACK_FIELDS, ...DEFENSE_FIELDS, ...MAGIC_ATTACK_FIELDS, ...MAGIC_DEFENSE_FIELDS];
    const openPresets = new Set(ALL_FIELDS
        .filter((f) => PRESETS[f.key])
        .flatMap((f) => ["detail-att", "detail-def", "magic-att", "magic-def"].map((id) => `${id}-${f.key}`)));

    // 入力表：行 = 項目、列 = キャラ（型）
    // reorder: 列の並べ替えを受け付けるときに渡す (from, to) => void
    // remove: 列の削除を受け付けるときに渡す (index) => void
    function renderInputs(container, fields, columns, reorder, remove) {
        const table = el("table", { className: "inputs" });
        if (columns.length > 1 || remove) {
            const grip = (c, i) => reorder && columns.length > 1 ? [createColumnGrip(table, c, i, columns.length, reorder)] : [];
            const drop = (c, i) => {
                if (!remove || columns.length < 2) return [];
                const button = el("button", { type: "button", className: "column-remove", textContent: "×", title: "この列を削除" });
                button.setAttribute("aria-label", `${c.label}の列を削除`);
                button.addEventListener("click", () => {
                    if (confirm(`「${c.label}」の列を削除しますか？（この列の入力は消えます）`)) remove(i);
                });
                return [button];
            };
            const foot = (c, i) => el("div", { className: "column-foot" }, [...grip(c, i), createColumnName(c), ...drop(c, i)]);
            table.append(el("thead", {}, [el("tr", {}, [
                el("th", { scope: "col", textContent: "項目" }),
                ...columns.map((c, i) => el("th", { scope: "col", className: reorder ? "movable" : "" }, c.build
                    ? [el("span", { className: "mark", textContent: c.mark }), createInput(BUILD_FIELD, c), foot(c, i)]
                    : [el("span", { className: "column-label", textContent: c.label }), foot(c, i)])),
            ])]));
            if (reorder) enableColumnDrag(table, reorder);
        }
        const body = el("tbody");
        for (const field of fields) {
            const head = el("th", { scope: "row" }, [createLabel(field)]);
            body.append(el("tr", {}, [head, ...columns.map((c) => el("td", {}, [createInput(field, c)]))]));
            if (PRESETS[field.key]) {
                const row = createPresetRow(field, columns);
                head.append(createPresetToggle(field, `${container.id}-${field.key}`, row));
                body.append(row);
            }
        }
        table.append(body);
        container.replaceChildren(table);
    }

    // 列の移動つまみ。ドラッグのほか、フォーカスして←→キーでも動かせる。
    function createColumnGrip(table, column, index, count, reorder) {
        const grip = el("button", { type: "button", className: "column-grip", textContent: "⠿", title: "ドラッグで列を移動" });
        grip.setAttribute("aria-label", `${column.label}の列を移動（左右の矢印キー）`);
        grip.addEventListener("keydown", (e) => {
            const to = index + (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0);
            if (to === index || to < 0 || to >= count) return;
            e.preventDefault();
            const host = table.parentNode;
            reorder(index, to);
            const moved = host.querySelectorAll(".column-grip")[to];
            if (moved) moved.focus();
        });
        return grip;
    }

    // 見出しをつかんで左右にドラッグすると、列ごと入れ替える。
    // マウスは見出しのどこでも（入力欄を除く）、タッチはつまみからだけ始める（表の横スクロールを妨げないため）。
    function enableColumnDrag(table, reorder) {
        const head = table.tHead;
        const heads = () => [...head.rows[0].cells].slice(1);
        let drag = null;
        const paint = () => {
            for (const row of table.rows) {
                [...row.cells].slice(1).forEach((cell, i) => {
                    cell.classList.toggle("drag-from", !!drag && i === drag.from);
                    cell.classList.toggle("drag-to", !!drag && i === drag.to && drag.to !== drag.from);
                });
            }
        };
        const end = (commit) => {
            if (!drag) return;
            const { from, to } = drag;
            drag = null;
            table.classList.remove("dragging");
            paint();
            if (commit && from !== to) reorder(from, to);
        };
        head.addEventListener("pointerdown", (e) => {
            const th = e.target.closest("th.movable");
            if (!th || e.button !== 0 || e.target.closest("select, input, .column-remove")) return;
            if (e.pointerType !== "mouse" && !e.target.closest(".column-grip")) return;
            e.preventDefault();
            const from = heads().indexOf(th);
            drag = { from, to: from, id: e.pointerId };
            try { head.setPointerCapture(e.pointerId); } catch (err) { /* 捕捉できなくても見出しの上では動かせる */ }
            table.classList.add("dragging");
            paint();
        });
        head.addEventListener("pointermove", (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const all = heads();
            let to = all.findIndex((th) => e.clientX < th.getBoundingClientRect().right);
            if (to < 0) to = all.length - 1;
            if (to !== drag.to) { drag.to = to; paint(); }
        });
        head.addEventListener("pointerup", () => end(true));
        head.addEventListener("pointercancel", () => end(false));
        head.addEventListener("lostpointercapture", () => end(false));
    }

    // 列の中身（入力値）を並べ替える。番号①②…・A/Bは位置に付いたまま。
    function moveGroups(groups, from, to) {
        const values = groups.map((g) => state[g]);
        values.splice(to, 0, values.splice(from, 1)[0]);
        groups.forEach((g, i) => { state[g] = values[i]; });
    }

    function createPresetToggle(field, id, row) {
        const button = el("button", { type: "button", className: "open-presets" });
        const sync = () => {
            const open = openPresets.has(id);
            row.hidden = !open;
            button.textContent = open ? "−" : "＋";
            button.setAttribute("aria-expanded", String(open));
            button.setAttribute("aria-label", `${field.label}のボタンを${open ? "閉じる" : "開く"}`);
        };
        button.addEventListener("click", () => {
            if (!openPresets.delete(id)) openPresets.add(id);
            sync();
        });
        sync();
        return button;
    }

    function createPresetRow(field, columns) {
        const row = el("tr", { className: "presets" });
        if (columns.length > 1) row.append(el("td"));
        for (const column of columns) {
            const used = !(column.unused || []).includes(field.key);
            row.append(el("td", { colSpan: columns.length > 1 ? 1 : 2 }, used ? [createPresets(field, column)] : []));
        }
        return row;
    }

    function createPresets(field, column) {
        const { group } = column;
        const count = (id) => (state[group].picks[field.key] || {})[id] || 0;
        const box = el("div", { id: `${group}-${field.key}-presets`, className: "preset-box" });
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", `${column.label} ${field.label}のボタン`);
        let target = box; // ボタンを入れる場所。小見出しがあれば、その中
        let section;
        for (const p of PRESETS[field.key]) {
            if (p.section !== section) {
                section = p.section;
                target = el("div", { className: "preset-section" }, [el("span", { className: "preset-heading", textContent: section })]);
                target.setAttribute("role", "group");
                target.setAttribute("aria-label", section);
                box.append(target);
            }
            const text = `${p.label} ${p.value}`;
            if (p.count || p.levels) {
                const unit = p.levels ? "レベル" : p.crest ? "枚" : "つ";
                // 選べる値。レベルは「なし」の次が最低レベルになる
                const choices = [0, ...(p.levels ? Object.keys(p.levels).map(Number) : [])];
                const next = (n, diff) => (p.levels
                    ? choices[Math.min(choices.length - 1, Math.max(0, choices.indexOf(n) + diff))]
                    : Math.min(p.count, Math.max(0, n + diff)));
                const step = (sign, diff) => {
                    const button = el("button", { type: "button", className: "chip", textContent: sign });
                    button.setAttribute("aria-label", `${p.label}を1${unit}${diff > 0 ? "増やす" : "減らす"}`);
                    button.addEventListener("click", () => setPick(field, group, p, next(count(p.id), diff)));
                    return button;
                };
                const label = el("span", { className: "chip-count" });
                label.dataset.pick = p.id;
                target.append(el("span", { className: "counter" }, [step("−", -1), label, step("＋", 1)]));
            } else {
                const button = el("button", { type: "button", className: "chip", textContent: text });
                button.title = presetName(p);
                button.dataset.pick = p.id;
                button.addEventListener("click", () => setPick(field, group, p, count(p.id) ? 0 : 1));
                target.append(button);
            }
        }
        const clear = el("button", { type: "button", className: "chip clear", textContent: "0にする" });
        clear.addEventListener("click", () => setRate(field, group, 0, {}));
        box.append(clear, el("span", { className: "manual" }));
        syncPresets(field, group, box);
        return box;
    }

    function conflicts(a, b) {
        return Boolean((a.slot && a.slot === b.slot) || (a.job && b.job && a.job !== b.job));
    }

    // ボタンを押したとき：直接入力の分は残し、ボタンの合計だけを入れ替える
    function setPick(field, group, preset, count) {
        if (preset.only && count > 0) {
            for (const other of pickedOnly(state[group].picks, preset.only)) {
                if (other.preset === preset) continue;
                setPick(ALL_FIELDS.find((f) => f.key === other.key), group, other.preset, 0);
            }
        }
        if (preset.finger && count === 2) {
            // ほかに2つ装備している指があれば1つに減らす（別の項目にあることもある）
            for (const other of doubledFingers(state[group].picks)) {
                if (other.preset === preset) continue;
                setPick(ALL_FIELDS.find((f) => f.key === other.key), group, other.preset, 1);
            }
        }
        const old = state[group].picks[field.key] || {};
        const manual = state[group][field.key] - pickedRate(field.key, old);
        const picks = { ...old };
        delete picks[preset.id];
        if (count > 0) {
            for (const p of PRESETS[field.key]) if (p !== preset && conflicts(p, preset)) delete picks[p.id];
            picks[preset.id] = count;
            // クレストが上限を超えるときは、もう一方の枚数を減らして入れ替える
            const other = preset.crest && PRESETS[field.key].find((p) => p.crest && p !== preset);
            if (other) picks[other.id] = Math.min(picks[other.id] || 0, CREST_MAX - count);
        }
        setRate(field, group, Math.max(0, manual) + pickedRate(field.key, picks), picks);
    }

    function setRate(field, group, rate, picks) {
        const values = state[group];
        values[field.key] = roundRate(field.max ? Math.min(rate, field.max / 100) : rate);
        values.picks[field.key] = picks;
        document.getElementById(`${group}-${field.key}`).value = formatInput(field, values[field.key]);
        syncPresets(field, group);
        update();
    }

    function syncPresets(field, group, box = document.getElementById(`${group}-${field.key}-presets`)) {
        if (!box) return;
        const picks = state[group].picks[field.key] || {};
        for (const node of box.querySelectorAll("[data-pick]")) {
            const n = picks[node.dataset.pick] || 0;
            const p = PRESETS[field.key].find((preset) => preset.id === node.dataset.pick);
            if (p.count || p.levels) {
                node.textContent = p.levels
                    ? `${p.label} ${n ? `Lv${n} ${p.levels[n]}` : "なし"}`
                    : `${p.label} ${p.value} ×${n}`;
                node.classList.toggle("on", n > 0);
            } else {
                node.setAttribute("aria-pressed", String(n > 0));
            }
        }
        const manual = roundRate(state[group][field.key] - pickedRate(field.key, picks));
        box.querySelector(".manual").textContent = manual > 0 ? `直接入力 ${formatInput(field, manual)}%` : "";
    }

    function formatInput(field, value) {
        // 2.93 * 100 の浮動小数の端数を表示しない
        return (value * (field.type === "percent" ? 100 : 1)).toLocaleString("ja-JP", { maximumFractionDigits: 6 });
    }

    // 項目の説明。表の横スクロールで切れないよう、画面に固定した1つの要素を使い回す
    const tooltip = el("div", { id: "tooltip", className: "tooltip", hidden: true });
    tooltip.setAttribute("role", "tooltip");
    document.body.append(tooltip);

    function showTooltip(target, text) {
        tooltip.textContent = text;
        tooltip.hidden = false;
        const t = target.getBoundingClientRect();
        const box = tooltip.getBoundingClientRect();
        const margin = 8;
        const left = Math.min(t.left, document.documentElement.clientWidth - box.width - margin);
        const above = t.top - box.height - margin;
        tooltip.style.left = `${Math.max(margin, left)}px`;
        tooltip.style.top = `${above >= margin ? above : t.bottom + margin}px`;
    }
    function hideTooltip() {
        tooltip.hidden = true;
    }
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideTooltip(); });
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".hint")) hideTooltip(); });
    document.addEventListener("scroll", hideTooltip, { capture: true, passive: true });

    // 説明がある項目名は、カーソル・キーボード・タップのどれでも説明を出せるボタンにする
    function createLabel(field) {
        if (!field.hint) return field.label;
        const button = el("button", { type: "button", className: "hint", textContent: field.label });
        button.setAttribute("aria-describedby", "tooltip");
        for (const type of ["mouseenter", "focus", "click"]) {
            button.addEventListener(type, () => showTooltip(button, field.hint));
        }
        for (const type of ["mouseleave", "blur"]) button.addEventListener(type, hideTooltip);
        return button;
    }

    function createInput(field, column) {
        if ((column.unused || []).includes(field.key)) {
            return el("span", { className: "unused", textContent: "—", title: "この型の計算には影響しません" });
        }
        const values = state[column.group];
        if (field.type === "level") return createLevel(field, column);
        const input = el(field.type === "select" ? "select" : "input", { id: `${column.group}-${field.key}` });
        input.setAttribute("aria-label", `${column.label} ${field.label}`);

        if (field.type === "check") {
            input.type = "checkbox";
            input.checked = values[field.key];
            input.addEventListener("change", () => { values[field.key] = input.checked; update(); });
            return input;
        }

        if (field.type === "select") {
            input.append(...field.options.map(([, label]) => el("option", { textContent: label })));
            input.selectedIndex = field.options.findIndex(([value]) => value === values[field.key]);
            input.addEventListener("change", () => {
                values[field.key] = field.options[input.selectedIndex][0];
                if (field.onChange) {
                    field.onChange();
                    document.getElementById(input.id).focus();
                }
                update();
            });
            return input;
        }

        // 桁区切りを表示するため type=number ではなくテキスト入力にする
        const scale = field.type === "percent" ? 100 : 1;
        input.type = "text";
        input.inputMode = "decimal";
        input.autocomplete = "off";
        const show = () => { input.value = formatInput(field, values[field.key]); };
        show();
        input.addEventListener("focus", () => input.select());
        input.addEventListener("input", () => {
            // 全角数字とカンマも受け付ける
            let v = Number(input.value.normalize("NFKC").replace(/[,\s]/g, ""));
            if (!Number.isFinite(v) || v < 0) v = 0;
            if (field.max) v = Math.min(v, field.max);
            values[field.key] = v / scale;
            // 直接入力した値を優先し、ボタンはすべてオフにする
            if (PRESETS[field.key]) {
                values.picks[field.key] = {};
                syncPresets(field, column.group);
            }
            update();
        });
        input.addEventListener("change", show);
        const unit = el("span", { className: "unit", textContent: field.type === "percent" ? "%" : "" });
        if (!field.step) return el("span", { className: "number" }, [input, unit]);
        // −/＋で step ずつ増減する
        const step = (sign, diff) => {
            const button = el("button", { type: "button", className: "chip step", textContent: sign });
            button.setAttribute("aria-label", `${column.label} ${field.label}を${field.step.toLocaleString("ja-JP")}${diff > 0 ? "増やす" : "減らす"}`);
            button.addEventListener("click", () => {
                values[field.key] = Math.max(0, values[field.key] + diff * field.step);
                show();
                update();
            });
            return button;
        };
        return el("span", { className: "number stepper" }, [step("−", -1), input, step("＋", 1)]);
    }

    // 型比較の列の名前。空なら型の名前を使う。入力中に表を作り直すと入力欄が消えるので、結果だけ描き直す
    function createColumnName(column) {
        const input = el("input", { type: "text", className: "column-name", maxLength: 20, placeholder: "名前（任意）", autocomplete: "off" });
        input.value = state[column.group].name;
        input.setAttribute("aria-label", column.mark ? `${column.mark}の名前（空なら型の名前）` : `${column.label}の名前`);
        input.addEventListener("input", () => {
            state[column.group].name = input.value;
            update();
        });
        return input;
    }

    function createLevel(field, column) {
        const values = state[column.group];
        const label = el("span", { id: `${column.group}-${field.key}`, className: "chip-count level-value" });
        label.setAttribute("role", "status");
        const sync = () => {
            const level = toLevel(field, values[field.key]);
            label.textContent = `Lv${level} ${level * field.perLevel}%`;
            label.classList.toggle("on", level > 0);
        };
        const step = (sign, diff) => {
            const button = el("button", { type: "button", className: "chip", textContent: sign });
            button.setAttribute("aria-label", `${column.label} ${field.label}を1レベル${diff > 0 ? "上げる" : "下げる"}`);
            button.addEventListener("click", () => {
                const level = toLevel(field, values[field.key]) + diff;
                values[field.key] = levelRate(field, Math.min(field.maxLevel, Math.max(0, level)));
                sync();
                update();
            });
            return button;
        };
        sync();
        return el("span", { className: "counter" }, [step("−", -1), label, step("＋", 1)]);
    }

    function formatMan(n) {
        return `${(n / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}万`;
    }
    function formatDamage(n) {
        return Number.isFinite(n) ? Math.round(n).toLocaleString("ja-JP") : "—";
    }

    function rowLabel({ label, luck }) {
        return luck ? [label, el("span", { className: "luck", textContent: luck })] : [label];
    }

    // 指定した防御力での値を並べる棒グラフ。
    // rows: { label, high, low }。2つの値を1本に重ねて示す。
    // ヘヴィウェザー次第で運負け(low)が運勝ち(high)を上回るため、小さいほうを手前に描く。
    // split: 値を「クリティカル（運負け）」「ダブクリ（運勝ち）」の2列に分けて出す（見出し行と並べる）
    function renderBars(id, rows, markBest = true, split = false) {
        const top = (r) => Math.max(r.low, r.high);
        const max = Math.max(0, ...rows.map(top).filter(Number.isFinite));
        const width = (n) => (max > 0 && n > 0 ? `${n / max * 100}%` : "0");
        document.getElementById(id).replaceChildren(...rows.map((row) => {
            const best = markBest && top(row) > 0 && top(row) === max;
            const parts = [["low", row.low], ["high", row.high]].sort((x, y) => x[1] - y[1]);

            const bar = el("div", { className: "bar" });
            bar.setAttribute("aria-hidden", "true");
            let drawn = 0;
            for (const [name, value] of parts) {
                if (value - drawn > 1e-6) {
                    const segment = el("i", { className: name });
                    segment.style.width = width(value - drawn);
                    bar.append(segment);
                    drawn = value;
                }
            }

            const texts = parts.map(([, value]) => formatDamage(value));
            const values = el("span", { className: split ? "bar-values split" : "bar-values" });
            if (split) values.append(el("span", { textContent: formatDamage(row.low) }), el("strong", { textContent: formatDamage(row.high) }));
            else {
                if (texts[0] !== texts[1]) values.append(texts[0], " 〜 ");
                values.append(el("strong", { textContent: texts[1] }));
            }

            const tags = [];
            if (best) tags.push("最大");
            if (row.low - row.high > 1e-6) tags.push("クリティカルが上");
            return el("li", {}, [
                el("span", { className: "bar-name" }, [row.label, ...tags.map((tag) => el("em", { textContent: tag }))]),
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
                el("th", { scope: "row" }, rowLabel(row)),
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

    function defenderTitle(group) {
        const title = group === "defA" ? "防御側A" : "防御側B";
        const name = state[group].name.trim();
        return name ? `${title}（${name}）` : title;
    }

    // 並べ替え（プリセット比較）。key: high / low = 期待値（ダブクリ / クリティカル）、ほかは実ダメージの種類
    // dir: desc = 高い順 / asc = 低い順。key が空ならプリセット順
    const SORT_LABELS = {
        high: "ダブクリ（運勝ち）の期待値", low: "クリティカル（運負け）の期待値",
        before: "√前白ダメ", ...Object.fromEntries(ACTUAL_ROWS),
    };
    function sortValue(c, def, key) {
        let v;
        if (key === "high" || key === "low") v = DamageCalc.expectedDamage(c.att, def, def.defense, key === "high")[c.build];
        else if (key === "before") v = DamageCalc.beforeRoot(c.att, def, def.defense);
        else v = DamageCalc.actualDamage(c.att, def, def.defense)[key];
        return Number.isFinite(v) ? v : null;
    }
    // 計算できない（—）ものは向きに関係なく最後に回す。同じ値はもとの順のまま
    function sortColumns(columns, def, sort) {
        if (!sort || !sort.key) return columns;
        const values = new Map(columns.map((c) => [c, sortValue(c, def, sort.key)]));
        return [...columns].sort((x, y) => {
            const a = values.get(x);
            const b = values.get(y);
            if (a === null || b === null) return (a === null) - (b === null);
            return sort.dir === "asc" ? a - b : b - a;
        });
    }

    // ▲▼の付いた並べ替えボタン。押すたびに 高い順 → 低い順 → 解除
    function createSortButton(key, label, sort, onSort) {
        const active = sort && sort.key === key;
        const icon = el("span", { className: "sort-icon" }, [
            el("i", { className: active && sort.dir === "asc" ? "on" : "", textContent: "▲" }),
            el("i", { className: active && sort.dir === "desc" ? "on" : "", textContent: "▼" }),
        ]);
        const text = el("span", { className: "sort-label" }, [].concat(label));
        const button = el("button", { type: "button", className: `sort-button${active ? " active" : ""}` }, [text, icon]);
        button.dataset.sort = key;
        button.setAttribute("aria-label", `${SORT_LABELS[key]}で並べ替え（${!active ? "高い順にする" : sort.dir === "desc" ? "低い順にする" : "並べ替えをやめる"}）`);
        button.addEventListener("click", () => {
            const host = button.closest("[id]").id;
            onSort(!active ? { key, dir: "desc" } : sort.dir === "desc" ? { key, dir: "asc" } : { key: "", dir: "desc" });
            // 描き直したあとも同じボタンにフォーカスを戻す
            const again = document.querySelector(`#${host} [data-sort="${key}"]`);
            if (again) again.focus();
        });
        return button;
    }

    // 防御側A・Bそれぞれへの期待値（棒グラフと表）。columns: compareColumns() の形
    // onSort があるときは、棒グラフの上に▲▼付きの見出し行を出す
    function renderVersus(prefix, allColumns, empty, sort, onSort) {
        let invalid = false;
        for (const [id, group] of [[`${prefix}-a`, "defA"], [`${prefix}-b`, "defB"]]) {
            const def = state[group];
            const damage = (c, d, lucky) => DamageCalc.expectedDamage(c.att, def, d, lucky)[c.build];
            const columns = sortColumns(allColumns, def, sort);
            setDefenseLabel(`${id}-defense`, def.defense);
            document.getElementById(`${id}-defense`).parentNode.querySelector("h2").textContent = `${defenderTitle(group)}への期待値`;
            renderBars(`${id}-bars`, columns.map((c) => (
                { label: c.label, high: damage(c, def.defense, true), low: damage(c, def.defense, false) }
            )), true, !!onSort);
            const head = document.getElementById(`${id}-bars-head`);
            if (head) {
                head.hidden = !columns.length;
                head.replaceChildren(
                    el("span", { textContent: "攻撃側" }), el("span"),
                    createSortButton("low", ["クリティカル", el("small", { textContent: "（運負け）" })], sort, onSort),
                    createSortButton("high", ["ダブクリ", el("small", { textContent: "（運勝ち）" })], sort, onSort),
                );
            }
            if (!columns.length) {
                document.getElementById(id).replaceChildren(el("p", { className: "note", textContent: empty }));
                continue;
            }
            // 物理強打は運の影響を受けないので1行だけにする
            const rows = columns.flatMap((c) => (c.build === "smash" || c.build === "smashCycle5" ? [[true]] : [[true, "ダブクリ（運勝ち）"], [false, "クリティカル（運負け）"]])
                .map(([lucky, luck]) => ({ label: c.label, luck, calc: (d) => damage(c, d, lucky) })));
            const bad = renderResults(id, def.defense, rows, true);
            invalid = invalid || bad;
        }
        return invalid;
    }

    // 攻撃の種類を列にするとき（byRow）の、2行に分けた見出し
    const SHORT_HEADS = {
        before: ["√前", "白ダメ"], white: ["白", "ダメージ"], crit: ["クリ", "ティカル"], pureCrit: ["純粋", "クリ"],
        doubleCrit: ["ダブ", "クリ"], pureDoubleCrit: ["純粋", "ダブクリ"], smash: ["物理", "強打"],
    };

    // 実ダメージ（指定した防御力）。種類ごとに最大の値を強調する
    // 既定は 行 = 攻撃の種類、列 = 攻撃側。byRow のときは 行 = 攻撃側、列 = 攻撃の種類（列の見出しで並べ替えられる）
    function renderActualVersus(prefix, allColumns, { byRow = false, sort = null, onSort = null, empty = "" } = {}) {
        let invalid = false;
        const kinds = [["before", "√前白ダメ"], ...ACTUAL_ROWS];
        for (const [id, group] of [[`${prefix}-a-actual`, "defA"], [`${prefix}-b-actual`, "defB"]]) {
            const def = state[group];
            setDefenseLabel(`${id}-defense`, def.defense);
            document.getElementById(`${id}-defense`).parentNode.querySelector("h2").textContent = `${defenderTitle(group)}への実ダメージ`;
            const columns = sortColumns(allColumns, def, sort);
            if (!columns.length) {
                document.getElementById(id).replaceChildren(el("p", { className: "note", textContent: empty }));
                continue;
            }
            const results = columns.map((c) => ({ before: DamageCalc.beforeRoot(c.att, def, def.defense), ...DamageCalc.actualDamage(c.att, def, def.defense) }));
            const best = Object.fromEntries(kinds.map(([key]) => [key, Math.max(...results.map((r) => r[key]).filter(Number.isFinite))]));
            const cell = (r, key) => {
                const v = results[r][key];
                if (!Number.isFinite(v)) invalid = true;
                return el("td", { className: key !== "before" && v > 0 && v === best[key] ? "best" : "", textContent: formatDamage(v) });
            };
            const table = byRow
                ? el("table", { className: "results" }, [
                    el("thead", {}, [el("tr", {}, [
                        el("th", { scope: "col", textContent: "攻撃側" }),
                        ...kinds.map(([key, label]) => {
                            // 半分の幅に収まるよう、見出しは2行に分ける
                            const lines = (SHORT_HEADS[key] || [label]).map((t) => el("span", { textContent: t }));
                            return el("th", { scope: "col" }, [onSort ? createSortButton(key, lines, sort, onSort) : el("span", { className: "sort-label" }, lines)]);
                        }),
                    ])]),
                    el("tbody", {}, columns.map((c, r) => el("tr", {}, [
                        c.lines
                            ? el("th", { scope: "row", className: "two-line" }, [el("span", { textContent: c.lines[0] }), el("small", { textContent: ` ${c.lines[1]}` })])
                            : el("th", { scope: "row", textContent: c.label }),
                        ...kinds.map(([key]) => cell(r, key)),
                    ]))),
                ])
                : el("table", { className: "results" }, [
                    el("thead", {}, [el("tr", {}, [
                        el("th", { scope: "col", textContent: "攻撃の種類" }),
                        ...columns.map((c) => el("th", { scope: "col", textContent: c.label })),
                    ])]),
                    el("tbody", {}, kinds.map(([key, label]) => el("tr", {}, [
                        el("th", { scope: "row", textContent: label }),
                        ...columns.map((c, r) => cell(r, key)),
                    ]))),
                ]);
            document.getElementById(id).replaceChildren(table);
        }
        return invalid;
    }

    function updateCompare() {
        const columns = compareColumns();
        const bad = renderVersus("compare", columns);
        return renderActualVersus("compare", columns) || bad;
    }

    // プリセット比較：選んだプリセットの型比較の全列を、今の防御側A・Bに当てて並べる。
    // 選択は名前の配列で別に保存する（"" は今の入力）
    const SORT_KEY = "pvpDamageCalc.presetSort.v1";
    let presetSort = (() => {
        const saved = readStorage(SORT_KEY);
        if (typeof saved === "string" && SORT_LABELS[saved]) return { key: saved, dir: "desc" }; // 以前は高い順だけだった
        if (saved && SORT_LABELS[saved.key] && ["asc", "desc"].includes(saved.dir)) return { key: saved.key, dir: saved.dir };
        return { key: "", dir: "desc" };
    })();
    function setPresetSort(sort) {
        presetSort = sort;
        try { localStorage.setItem(SORT_KEY, JSON.stringify(presetSort)); } catch (e) { /* 保存できなくても並べ替えは続ける */ }
        update();
    }
    const sortText = () => (presetSort.key
        ? `並び順：${SORT_LABELS[presetSort.key]}が${presetSort.dir === "desc" ? "高い" : "低い"}順`
        : "並び順：プリセット順");

    let picked = (() => {
        const saved = readStorage(PICK_KEY);
        return Array.isArray(saved) ? saved.filter((n) => typeof n === "string") : [""];
    })();
    function pickEntries() {
        return [{ name: "", label: "今の入力", source: () => state },
            ...readLibrary().map((p) => ({ name: p.name, label: p.name, source: () => restore(p.state) }))];
    }
    function setPicked(name, on) {
        picked = on ? [...picked.filter((n) => n !== name), name] : picked.filter((n) => n !== name);
        try { localStorage.setItem(PICK_KEY, JSON.stringify(picked)); } catch (e) { /* 保存できなくても比較は続ける */ }
        update();
    }

    function renderPresetPicks() {
        const entries = pickEntries();
        const list = el("ul", { className: "pick-list" }, entries.map(({ name, label }) => {
            const box = el("input", { type: "checkbox", checked: picked.includes(name) });
            box.addEventListener("change", () => setPicked(name, box.checked));
            return el("li", {}, [el("label", {}, [box, el("span", { textContent: label })])]);
        }));
        const parts = [el("p", { className: "note sort-state" }, [el("span", { className: "sort-now", textContent: sortText() }), "（期待値と実ダメージの見出しの▲▼で並べ替えられます）"]), list];
        if (entries.length === 1) {
            parts.push(el("p", { className: "note", textContent: "保存したプリセットはまだありません。「プリセット」で今の入力に名前を付けて保存すると、ここに並びます。" }));
        }
        document.getElementById("preset-picks").replaceChildren(...parts);
    }

    function updatePresets() {
        renderPresetPicks();
        const edit = el("button", { type: "button", className: "plain", textContent: "防御側を編集する" });
        edit.addEventListener("click", () => showTab("compare"));
        document.getElementById("preset-def").replaceChildren(
            ...["defA", "defB"].map((g) => el("p", { className: "def-line", textContent: `${defenderTitle(g)}：防御力 ${formatMan(state[g].defense)}` })),
            el("p", { className: "note", textContent: "「物理の型比較」タブの防御側A・Bを使います。" }),
            edit,
        );
        const columns = pickEntries().filter((e) => picked.includes(e.name)).flatMap((entry) => {
            const source = entry.source();
            return compareColumns(source).map((c) => ({ ...c, label: `${entry.label} ${c.label}`, lines: [entry.label, c.label] }));
        });
        const empty = "「比べるプリセット」で、比べたいものを選んでください。";
        const bad = renderVersus("preset", columns, empty, presetSort, setPresetSort);
        return renderActualVersus("preset", columns, { byRow: true, sort: presetSort, onSort: setPresetSort, empty }) || bad;
    }

    function renderCompareAttackers() {
        const container = document.getElementById("compare-att");
        const refresh = () => { renderCompareAttackers(); update(); };
        renderInputs(container, ATTACK_FIELDS, compareColumns(), (from, to) => {
            moveGroups(slotGroups(), from, to);
            refresh();
        }, removeSlot.bind(null, refresh));
        const add = el("button", { type: "button", className: "chip add-column", textContent: "＋ 列を追加",
            disabled: state.slotCount >= SLOT_MAX, title: "いちばん右の列を複製して追加します" });
        add.addEventListener("click", () => {
            if (state.slotCount >= SLOT_MAX) return;
            const last = state[`slot${state.slotCount}`];
            state.slotCount += 1;
            state[`slot${state.slotCount}`] = { ...JSON.parse(JSON.stringify(last)), name: "" };
            refresh();
            container.scrollLeft = container.scrollWidth;
        });
        container.prepend(el("div", { className: "column-actions" }, [add,
            el("span", { className: "note", textContent: `${state.slotCount}列（最大${SLOT_MAX}列）・× で列を削除` })]));
    }

    // 列を削除して、右側の列を1つずつ左に詰める
    function removeSlot(done, index) {
        const groups = slotGroups();
        if (groups.length < 2) return;
        const values = groups.map((g) => state[g]);
        values.splice(index, 1);
        delete state[groups[groups.length - 1]];
        values.forEach((v, i) => { state[groups[i]] = v; });
        state.slotCount = values.length;
        done();
    }

    function renderCompareDefenders() {
        const columns = [{ group: "defA", label: "防御側A" }, { group: "defB", label: "防御側B" }];
        renderInputs(document.getElementById("compare-def"), DEFENSE_FIELDS, columns, (from, to) => {
            moveGroups(columns.map((c) => c.group), from, to);
            renderCompareDefenders();
            update();
        });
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

    const UPDATERS = { detail: updateDetail, compare: updateCompare, magic: updateMagic, presets: updatePresets };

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
        renderCompareAttackers();
        renderCompareDefenders();
        renderInputs($("magic-att"), MAGIC_ATTACK_FIELDS, [{ group: "magicAtt", label: "攻撃側" }]);
        renderInputs($("magic-def"), MAGIC_DEFENSE_FIELDS, [{ group: "magicDef", label: "防御側" }]);
        showTab(state.tab);
    }

    for (const name of TABS) document.getElementById(`tab-${name}`).addEventListener("click", () => showTab(name));
    document.getElementById("reset").addEventListener("click", () => {
        if (!confirm("すべてのタブの入力を初期化しますか？（数値は0になり、ボタンとスイッチもすべてオフになります。保存済みのプリセットは消えません）")) return;
        clearState();
        renderAll();
    });

    // プリセット：全タブの入力に名前を付けて保存する。[{ name, state }] を保存した順に持つ
    const library = document.getElementById("library");
    const libraryName = document.getElementById("library-name");
    const showMessage = (message) => { document.getElementById("library-message").textContent = message; };

    function readLibrary() {
        const saved = readStorage(LIBRARY_KEY);
        return Array.isArray(saved) ? saved.filter((p) => p && typeof p.name === "string" && p.state) : [];
    }
    function writeLibrary(presets, message) {
        try {
            localStorage.setItem(LIBRARY_KEY, JSON.stringify(presets));
            showMessage(message);
        } catch (e) {
            showMessage("保存できませんでした。ブラウザの設定で保存が止められているか、容量が足りません。");
            return false;
        }
        renderLibrary();
        return true;
    }

    // 開いているタブの違いは、入力の違いとして数えない
    const sameInputs = (a, b) => JSON.stringify({ ...a, tab: "" }) === JSON.stringify({ ...b, tab: "" });

    function saveToLibrary(name) {
        const presets = readLibrary();
        const entry = { name, state };
        const index = presets.findIndex((p) => p.name === name);
        if (index < 0) presets.push(entry);
        else if (confirm(`「${name}」は既にあります。今の入力で上書きしますか？`)) presets[index] = entry;
        else return;
        if (writeLibrary(presets, `「${name}」を保存しました。`)) libraryName.value = "";
    }
    function loadFromLibrary(preset) {
        const saved = readLibrary().some((p) => sameInputs(restore(p.state), state));
        if (!saved && !confirm(`今の入力はプリセットに保存されていません。「${preset.name}」を読み込むと消えます。読み込みますか？`)) return;
        state = restore(preset.state);
        renderAll();
        library.close();
    }
    function deleteFromLibrary({ name }) {
        if (!confirm(`「${name}」を削除しますか？`)) return;
        writeLibrary(readLibrary().filter((p) => p.name !== name), `「${name}」を削除しました。`);
    }

    function renderLibrary() {
        const action = (label, preset, run) => {
            const button = el("button", { type: "button", textContent: label });
            button.setAttribute("aria-label", `「${preset.name}」を${label}`);
            button.addEventListener("click", () => run(preset));
            return button;
        };
        const items = readLibrary().map((preset) => el("li", {}, [
            el("span", { className: "name", textContent: preset.name }),
            action("読み込む", preset, loadFromLibrary),
            action("削除", preset, deleteFromLibrary),
        ]));
        document.getElementById("library-list").replaceChildren(
            ...(items.length ? items : [el("li", { className: "empty", textContent: "保存したプリセットはまだありません。" })]));
        if (state.tab === "presets") update();
    }

    document.getElementById("open-library").addEventListener("click", () => {
        showMessage("");
        renderLibrary();
        library.showModal();
    });
    document.getElementById("library-close").addEventListener("click", () => library.close());
    document.getElementById("library-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = libraryName.value.trim();
        if (name) saveToLibrary(name);
        else showMessage("名前を入力してください。");
    });

    renderAll();
})();

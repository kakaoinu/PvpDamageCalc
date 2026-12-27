// ダメージ計算式。画面には依存しない純粋な関数だけを置く。
// 割合はすべて小数で受け取る（293% → 2.93）。
(function (root) {
    "use strict";

    const RAMPAGE_BONUS = 1.5;        // 魔力の暴走：発動時の最終ダメージ加算
    const RAMPAGE_RATE = 0.1;         // 魔力の暴走：発動率
    const BLOODTHIRST_BONUS = 1.5;    // 血の渇き：物理強打への加算
    const CRUEL_BONUS = 0.4;          // クルーエルソウル：クリダメ加算
    const TURNING_POINT = 0.8;        // 転換点：被ダメージ倍率
    const SHIELD_RING = 0.5;          // シールド指：発動時の倍率
    const SHIELD_RING_EXPECTED = 0.92; // シールド指：発動率を踏まえた倍率
    const BATTLE_WEIGHT = 0.7;        // 戦場の重さ：クリティカル・強打への倍率
    const BATTLE_WEIGHT_OGRE = 0.91675; // 戦場の重さ：オーガの期待値への倍率
    const OGRE_NORMAL_RATE = 0.7225;  // オーガ：クリティカルしない割合
    const OGRE_CRIT_RATE = 0.2775;    // オーガ：クリティカルする割合
    const PURE_BONUS = 1.5;           // 純粋：発動時の加算
    const PURE5_EXPECTED = 1.05;      // 純粋5段：期待値での加算
    const PURE1_EXPECTED = 0.6;       // 純粋1段：期待値での加算

    // ミニペット合成スキル。final: 最終ダメージ加算 / level: ミニペットスキルLvの上昇
    const PET_SKILLS = {
        none: { final: 0, level: 0 },
        chowa: { final: 0, level: 2 },     // 陰陽調和
        yugo: { final: 0, level: 1 },      // 陰陽融合
        junou: { final: 0.3, level: 0 },   // 柔能制剛
        goju: { final: 0.5, level: 0 },    // 剛柔之道
    };
    // ヘヴィウェザー（1体ごとの加算）。perLevel: ミニペットスキルLv+1ごとの上昇
    const HEAVY_WEATHER = {
        crit: { base: 0.7, perLevel: 0.1 },         // クリティカル（運負け）
        doubleCrit: { base: 0.14, perLevel: 0.02 }, // ダブルクリティカル（運勝ち）
        smash: { base: 0.35, perLevel: 0.05 },      // 物理強打
    };

    // ここから魔法
    const MAGIC_CAP = 40000000;       // √の中の上限
    const ELEMENT_MIN = 0.3;          // 属性補正の最低保証
    const MAGIC_CRIT = { normal: 1, crit: 2.2, smash: 4 }; // 通常・魔法致命打・魔法強打（√の中で掛かる）
    const VALOR = 1.3;                // 勇猛
    const MAGIC_RAMPAGE = 2.5;        // 魔力の暴走：発動時の倍率
    const MAGIC_RAMPAGE_EXPECTED = 1.15; // 魔力の暴走：発動率を踏まえた倍率

    // 平方根を取る前の白ダメージ。
    // 攻撃要素にはPVP防御力を入れない（PVP防御力は防御要素の側だけに掛かる）。
    // 攻撃側の値が0以下になると式が成り立たないため NaN を返す。
    function beforeRoot(att, def, defense) {
        const attack = att.maxDamage * (1 + att.pvpAttack) * (1 + att.humanDamage);
        if (!(attack > 0)) return NaN;
        const guard = defense * (1 + def.pvpDefense) * (1 + def.yangDefense * (def.yangTwin ? 2 : 1))
            * (1 + def.pvpDefense + def.humanResist) * (1 - att.defenseDown);
        return attack / (1 + guard / attack) * (1 - def.damageReduction);
    }

    function heavyWeatherBonus(att, kind) {
        const { base, perLevel } = HEAVY_WEATHER[kind];
        return (att.heavyWeatherCount || 0) * (base + perLevel * PET_SKILLS[att.petSkill].level);
    }

    // kind: "crit" = クリティカル（運負け） / "doubleCrit" = ダブルクリティカル（運勝ち）
    function critBonus(att, kind) {
        const doubleOnly = kind === "doubleCrit" ? att.doubleCritSkill || 0 : 0;
        return 1 + (att.cruel ? CRUEL_BONUS : 0) + att.critSkill + doubleOnly + heavyWeatherBonus(att, kind);
    }

    // 物理強打の倍率部分。final: 1 + 最終ダメージの加算
    function smashFactor(att, final) {
        return 3 * (final + (att.bloodthirst ? BLOODTHIRST_BONUS : 0)) * (1 + heavyWeatherBonus(att, "smash"));
    }

    // 1ヒットの実ダメージ（魔力の暴走は発動時の値。シールド指は期待値にだけ入れ、ここでは掛けない）
    function actualDamage(att, def, defense) {
        const r = Math.sqrt(beforeRoot(att, def, defense));
        const final = 1 + att.gloryFinal + PET_SKILLS[att.petSkill].final + (att.rampage ? RAMPAGE_BONUS : 0);
        const crit = critBonus(att, "crit");
        const doubleCrit = critBonus(att, "doubleCrit");
        const white = def.turningPoint ? TURNING_POINT : 1;
        const heavy = white * (def.battleWeight ? BATTLE_WEIGHT : 1);
        return {
            white: r * final * white,
            crit: r * 2 * final * crit * heavy,
            pureCrit: r * 2 * (final + PURE_BONUS) * crit * heavy,
            doubleCrit: r * 4 * final * doubleCrit * heavy,
            pureDoubleCrit: r * 4 * (final + PURE_BONUS) * doubleCrit * heavy,
            smash: r * smashFactor(att, final) * heavy,
        };
    }

    // 期待値。lucky: true = 運勝ち（ダブクリ4倍） / false = 運負け（クリ2倍）
    // cycle5・smashCycle5（循環5段）は、att.cycleFinal（%）を最終ダメージに加える
    function expectedDamage(att, def, defense, lucky) {
        const r = Math.sqrt(beforeRoot(att, def, defense));
        const final = 1 + att.gloryFinal + PET_SKILLS[att.petSkill].final + (att.rampage ? RAMPAGE_BONUS * RAMPAGE_RATE : 0);
        const crit = critBonus(att, lucky ? "doubleCrit" : "crit");
        const mult = lucky ? 4 : 2;
        const cycle = (att.cycleFinal || 0) / 100;
        const common = (def.turningPoint ? TURNING_POINT : 1) * (def.shieldRing ? SHIELD_RING_EXPECTED : 1);
        const heavy = common * (def.battleWeight ? BATTLE_WEIGHT : 1);
        return {
            other: r * mult * final * crit * heavy,
            pure5: r * mult * (final + PURE5_EXPECTED) * crit * heavy,
            pure1: r * mult * (final + PURE1_EXPECTED) * crit * heavy,
            cycle5: r * mult * (final + cycle) * crit * heavy,
            smash: r * smashFactor(att, final) * heavy,
            smashCycle5: r * smashFactor(att, final + cycle) * heavy,
            ogre: r * final * (OGRE_NORMAL_RATE + OGRE_CRIT_RATE * mult * crit)
                * common * (def.battleWeight ? BATTLE_WEIGHT_OGRE : 1),
        };
    }

    // 対人魔法ダメージ。値はすべて [最小, 最大]。
    // 出典: https://rs-matomebu.com/spec/pvp-mahou-damage/
    function magicDamage(att, def) {
        const min = att.skillMin1 + att.skillMin2;
        const skill = [min, Math.max(att.skillMax1 + att.skillMax2, min)];
        const factors = {
            element: def.elementFloor ? ELEMENT_MIN
                : Math.max(ELEMENT_MIN, 1 + att.elementWeak - def.elementResist),
            race: Math.max(0, 1 + att.humanMagic - def.raceResist),
            pvp: Math.max(0, 1 + att.pvpAttack - def.pvpDefense),
            reduction: Math.max(0, 1 - def.damageReduction),
            turningPoint: def.turningPoint ? TURNING_POINT : 1,
            final: 1 + att.finalMagic,
            valor: att.valor ? VALOR : 1,
        };
        const inner = factors.element * factors.race * factors.pvp * factors.reduction;
        const outer = factors.turningPoint * factors.final * factors.valor;
        const rampage = att.rampage ? MAGIC_RAMPAGE : 1;
        const shield = def.shieldRing ? SHIELD_RING : 1;
        const expected = (att.rampage ? MAGIC_RAMPAGE_EXPECTED : 1) * (def.shieldRing ? SHIELD_RING_EXPECTED : 1);

        const results = {};
        for (const [key, mult] of Object.entries(MAGIC_CRIT)) {
            const inside = skill.map((s) => s * inner * mult);
            const base = inside.map((v) => Math.sqrt(Math.min(v, MAGIC_CAP)) * outer);
            const times = (m) => base.map((v) => v * m);
            results[key] = {
                inside,
                capped: inside.map((v) => v >= MAGIC_CAP),
                none: base,
                rampage: times(rampage),
                shield: times(shield),
                both: times(rampage * shield),
                expected: times(expected),
            };
        }
        return { skill, factors, results };
    }

    const api = { beforeRoot, actualDamage, expectedDamage, magicDamage };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.DamageCalc = api;
})(typeof window !== "undefined" ? window : globalThis);

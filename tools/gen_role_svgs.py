"""Sinh ảnh SVG cho các role chưa có ảnh riêng.

Mỗi ảnh vuông 400x400: nền màu theo phe + vòng trang trí + biểu tượng chính
+ (tuỳ chọn) huy hiệu nhỏ để phân biệt các role dùng chung biểu tượng.
Chạy: python gen_role_svgs.py <thư-mục-đầu-ra>
"""
import sys
from pathlib import Path

FACTION = {
    "villager": ("#38bdf8", "#0c4a6e"),
    "werewolf": ("#ef4444", "#7f1d1d"),
    "solo": ("#a855f7", "#4c1d95"),
    "lovers": ("#ec4899", "#831843"),
    "third_party": ("#f59e0b", "#78350f"),
    "special_random": ("#10b981", "#064e3b"),
}

# Glyph vẽ trong hộp 0..200 (tâm 100,100). {T} = màu tô nhạt theo phe.
G = {
    "wolf": '<path d="M40 40 L70 78 L130 78 L160 40 L158 110 L130 150 L100 175 L70 150 L42 110 Z" fill="{T}"/>'
            '<path d="M72 108 L88 116 M128 108 L112 116"/><path d="M92 150 L100 158 L108 150"/>',
    "eye": '<path d="M20 100 Q100 30 180 100 Q100 170 20 100 Z" fill="{T}"/><circle cx="100" cy="100" r="26"/>'
           '<circle cx="100" cy="100" r="9" fill="#f8fafc"/>',
    "shield": '<path d="M100 25 L165 48 Q165 135 100 178 Q35 135 35 48 Z" fill="{T}"/><path d="M100 60 L100 140 M70 95 L130 95"/>',
    "flask": '<path d="M80 25 L120 25 M88 25 L88 80 L45 160 Q40 175 58 175 L142 175 Q160 175 155 160 L112 80 L112 25"/>'
             '<path d="M62 135 L138 135 L152 162 Q155 170 142 170 L58 170 Q45 170 48 162 Z" fill="{T}" stroke="none"/>',
    "crosshair": '<circle cx="100" cy="100" r="62" fill="{T}"/><circle cx="100" cy="100" r="22"/>'
                 '<path d="M100 20 L100 62 M100 138 L100 180 M20 100 L62 100 M138 100 L180 100"/>',
    "heart_arrow": '<path d="M100 165 L45 110 Q20 80 45 55 Q75 30 100 65 Q125 30 155 55 Q180 80 155 110 Z" fill="{T}"/>'
                   '<path d="M30 170 L170 30 M150 30 L170 30 L170 50 M30 150 L30 170 L50 170"/>',
    "staff": '<path d="M110 50 Q110 25 135 25 Q160 25 160 50 Q160 70 140 72"/><path d="M110 50 L80 180"/>'
             '<circle cx="62" cy="80" r="26" fill="{T}"/><path d="M42 110 Q62 150 82 110"/>',
    "hood": '<path d="M100 20 Q160 40 170 175 L30 175 Q40 40 100 20 Z" fill="{T}"/>'
            '<circle cx="100" cy="105" r="34"/><circle cx="88" cy="102" r="4" fill="#f8fafc"/><circle cx="112" cy="102" r="4" fill="#f8fafc"/>',
    "crown": '<path d="M30 150 L40 60 L75 100 L100 45 L125 100 L160 60 L170 150 Z" fill="{T}"/><path d="M30 170 L170 170"/>'
             '<circle cx="100" cy="125" r="10" fill="#f8fafc"/>',
    "bag": '<path d="M75 55 L125 55 L112 75 Q170 100 160 150 Q155 178 100 178 Q45 178 40 150 Q30 100 88 75 Z" fill="{T}"/>'
           '<path d="M70 40 L100 55 L130 40"/><path d="M100 100 L100 155 M85 112 Q100 100 115 112 Q100 128 85 140 Q100 155 115 142"/>',
    "lock": '<rect x="45" y="90" width="110" height="85" rx="12" fill="{T}"/><path d="M68 90 L68 60 Q68 25 100 25 Q132 25 132 60 L132 90"/>'
            '<circle cx="100" cy="125" r="11" fill="#f8fafc"/><path d="M100 135 L100 155"/>',
    "plus": '<rect x="25" y="25" width="150" height="150" rx="30" fill="{T}"/><path d="M100 55 L100 145 M55 100 L145 100" stroke-width="20"/>',
    "lantern": '<path d="M80 30 L120 30 M100 15 L100 30"/><path d="M70 45 L130 45 L140 150 L60 150 Z" fill="{T}"/>'
               '<path d="M55 165 L145 165"/><path d="M100 80 Q118 105 100 130 Q82 105 100 80 Z" fill="#fde68a" stroke="none"/>',
    "cleaver": '<path d="M40 40 L150 40 L150 120 L60 120 Q40 120 40 100 Z" fill="{T}"/><path d="M150 80 L185 80"/>'
               '<circle cx="62" cy="62" r="7" fill="#f8fafc"/><path d="M90 140 L90 175"/>',
    "candle": '<rect x="70" y="80" width="60" height="95" rx="8" fill="{T}"/><path d="M100 80 L100 62"/>'
              '<path d="M100 20 Q125 50 100 62 Q75 50 100 20 Z" fill="#fde68a"/>',
    "orb": '<circle cx="100" cy="88" r="62" fill="{T}"/><path d="M55 160 L145 160 L135 180 L65 180 Z"/>'
           '<path d="M72 70 Q85 50 105 48"/><circle cx="118" cy="98" r="8" fill="#f8fafc"/>',
    "magnifier": '<circle cx="85" cy="85" r="55" fill="{T}"/><path d="M125 125 L178 178" stroke-width="18"/>'
                 '<path d="M60 75 Q70 55 90 52"/>',
    "bullet": '<path d="M75 175 L75 85 Q75 30 100 20 Q125 30 125 85 L125 175 Z" fill="{T}"/><path d="M75 140 L125 140 M75 150 L125 150"/>',
    "medal": '<path d="M65 20 L90 85 M135 20 L110 85"/><circle cx="100" cy="125" r="50" fill="{T}"/>'
             '<path d="M100 95 L109 115 L131 117 L114 131 L119 153 L100 141 L81 153 L86 131 L69 117 L91 115 Z" fill="#f8fafc" stroke="none"/>',
    "star": '<path d="M100 18 L124 72 L182 78 L138 117 L151 175 L100 145 L49 175 L62 117 L18 78 L76 72 Z" fill="{T}"/>'
            '<circle cx="100" cy="105" r="18"/>',
    "flower": '<circle cx="100" cy="55" r="28" fill="{T}"/><circle cx="145" cy="90" r="28" fill="{T}"/><circle cx="128" cy="140" r="28" fill="{T}"/>'
              '<circle cx="72" cy="140" r="28" fill="{T}"/><circle cx="55" cy="90" r="28" fill="{T}"/><circle cx="100" cy="100" r="20" fill="#fde68a"/>',
    "megaphone": '<path d="M30 80 L30 120 L70 120 L160 165 L160 35 L70 80 Z" fill="{T}"/><path d="M70 120 L85 175 L105 175 L95 130"/>'
                 '<path d="M178 80 L188 75 M178 120 L188 125"/>',
    "sword": '<path d="M100 15 L118 40 L112 130 L88 130 L82 40 Z" fill="{T}"/><path d="M60 130 L140 130 M100 130 L100 170"/>'
             '<circle cx="100" cy="180" r="9" fill="#f8fafc"/>',
    "house": '<path d="M25 95 L100 30 L175 95"/><path d="M45 80 L45 175 L155 175 L155 80" fill="{T}"/>'
             '<path d="M120 120 Q100 95 90 120 Q100 150 120 120 Z" fill="#fda4af" stroke="none"/><path d="M80 175 L80 135 L110 135 L110 175"/>',
    "dumbbell": '<path d="M45 100 L155 100" stroke-width="16"/><rect x="25" y="55" width="30" height="90" rx="8" fill="{T}"/>'
                '<rect x="145" y="55" width="30" height="90" rx="8" fill="{T}"/><path d="M12 80 L12 120 M188 80 L188 120"/>',
    "peace": '<circle cx="100" cy="100" r="72" fill="{T}"/><path d="M100 28 L100 172 M100 100 L50 150 M100 100 L150 150"/>',
    "hammer": '<rect x="35" y="30" width="110" height="50" rx="10" fill="{T}"/><path d="M90 80 L90 180" stroke-width="16"/>'
              '<path d="M145 40 L175 30 L175 80 L145 70"/>',
    "gift": '<rect x="30" y="75" width="140" height="35" rx="6" fill="{T}"/><rect x="42" y="110" width="116" height="65" rx="6" fill="{T}"/>'
            '<path d="M100 75 L100 175"/><path d="M100 75 Q70 30 55 55 Q50 75 100 75 Q150 75 145 55 Q130 30 100 75"/>',
    "scroll": '<path d="M55 30 L150 30 Q170 30 170 50 Q170 70 150 70 L150 170 L50 170 Q30 170 30 150 Q30 130 50 130 L55 130 Z" fill="{T}"/>'
              '<path d="M75 70 L130 70 M75 95 L130 95 M75 120 L115 120"/>',
    "two_hearts": '<path d="M75 150 L30 105 Q10 80 32 58 Q55 40 75 70 Q95 40 118 58 Q140 80 120 105 Z" fill="{T}"/>'
                  '<path d="M130 175 L95 140 Q80 120 97 103 Q115 90 130 112 Q145 90 163 103 Q180 120 165 140 Z" fill="#fda4af"/>',
    "flag": '<path d="M50 20 L50 185" stroke-width="14"/><path d="M50 30 Q90 10 120 35 Q150 55 175 35 L175 110 Q150 130 120 110 Q90 85 50 105 Z" fill="{T}"/>',
    "dice": '<rect x="35" y="35" width="130" height="130" rx="24" fill="{T}"/>'
            '<circle cx="70" cy="70" r="11" fill="#f8fafc"/><circle cx="130" cy="130" r="11" fill="#f8fafc"/><circle cx="100" cy="100" r="11" fill="#f8fafc"/>'
            '<circle cx="130" cy="70" r="11" fill="#f8fafc"/><circle cx="70" cy="130" r="11" fill="#f8fafc"/>',
    "note": '<path d="M70 150 L70 40 L160 22 L160 130" stroke-width="12"/><ellipse cx="52" cy="152" rx="26" ry="20" fill="{T}"/>'
            '<ellipse cx="142" cy="132" rx="26" ry="20" fill="{T}"/><path d="M70 70 L160 52"/>',
    "jester": '<path d="M40 130 Q30 50 75 40 Q90 80 100 120 Q110 80 125 40 Q170 50 160 130 Z" fill="{T}"/>'
              '<circle cx="75" cy="38" r="11" fill="#f8fafc"/><circle cx="125" cy="38" r="11" fill="#f8fafc"/><path d="M40 140 L160 140 L150 170 L50 170 Z"/>',
    "target": '<circle cx="100" cy="100" r="75" fill="{T}"/><circle cx="100" cy="100" r="48"/><circle cx="100" cy="100" r="18" fill="#f8fafc"/>',
    "dagger": '<path d="M100 15 L118 115 L82 115 Z" fill="{T}"/><path d="M60 118 L140 118 M100 118 L100 168"/>'
              '<path d="M100 168 L100 185" stroke-width="16"/><path d="M135 60 Q150 80 140 95" stroke="#fca5a5"/>',
    "flame": '<path d="M100 18 Q150 70 150 120 Q150 178 100 180 Q50 178 50 120 Q50 90 75 70 Q78 100 95 105 Q80 60 100 18 Z" fill="{T}"/>'
             '<path d="M100 120 Q122 140 112 162 Q100 172 88 162 Q80 140 100 120 Z" fill="#fde68a" stroke="none"/>',
    "bomb": '<circle cx="90" cy="115" r="62" fill="{T}"/><path d="M125 65 L140 50"/><path d="M140 50 Q160 30 175 40"/>'
            '<path d="M172 25 L178 15 M185 38 L195 35 M168 48 L175 58" stroke="#fde68a"/><path d="M60 95 Q68 78 85 75"/>',
    "bone": '<path d="M55 145 L145 55" stroke-width="24"/><circle cx="42" cy="140" r="17" fill="{T}"/><circle cx="60" cy="158" r="17" fill="{T}"/>'
            '<circle cx="140" cy="42" r="17" fill="{T}"/><circle cx="158" cy="60" r="17" fill="{T}"/>',
    "terminal": '<rect x="20" y="35" width="160" height="130" rx="14" fill="{T}"/><path d="M20 60 L180 60"/>'
                '<path d="M45 90 L75 112 L45 134"/><path d="M90 140 L140 140"/>',
    "skull": '<path d="M100 22 Q170 22 170 92 Q170 125 145 135 L145 170 L55 170 L55 135 Q30 125 30 92 Q30 22 100 22 Z" fill="{T}"/>'
             '<circle cx="72" cy="95" r="17" fill="#0b0f1a"/><circle cx="128" cy="95" r="17" fill="#0b0f1a"/>'
             '<path d="M100 115 L92 132 L108 132 Z"/><path d="M80 150 L80 170 M100 150 L100 170 M120 150 L120 170"/>',
    "pyramid_eye": '<path d="M100 18 L182 170 L18 170 Z" fill="{T}"/><path d="M60 118 Q100 80 140 118 Q100 156 60 118 Z"/>'
                   '<circle cx="100" cy="118" r="11" fill="#f8fafc"/>',
    "mask": '<path d="M20 80 Q100 55 180 80 Q178 140 130 140 Q110 140 100 118 Q90 140 70 140 Q22 140 20 80 Z" fill="{T}"/>'
            '<ellipse cx="65" cy="98" rx="20" ry="12" fill="#0b0f1a"/><ellipse cx="135" cy="98" rx="20" ry="12" fill="#0b0f1a"/>',
    "drama": '<path d="M30 40 L120 40 L120 110 Q120 160 75 160 Q30 160 30 110 Z" fill="{T}"/>'
             '<path d="M50 85 L65 80 M85 80 L100 85 M55 125 Q75 140 95 125"/>'
             '<path d="M120 70 L178 70 L178 130 Q178 172 140 172 Q125 172 115 162" />'
             '<path d="M135 105 L148 100 M155 100 L168 105 M140 150 Q153 138 166 150"/>',
    "moon": '<path d="M130 25 Q55 40 55 105 Q55 170 130 180 Q70 150 75 100 Q80 50 130 25 Z" fill="{T}"/>',
    "paw": '<ellipse cx="100" cy="130" rx="42" ry="35" fill="{T}"/><circle cx="50" cy="85" r="18" fill="{T}"/><circle cx="80" cy="50" r="18" fill="{T}"/>'
           '<circle cx="120" cy="50" r="18" fill="{T}"/><circle cx="150" cy="85" r="18" fill="{T}"/>',
    "spiral": '<path d="M100 100 Q115 100 115 85 Q115 65 95 65 Q70 65 70 92 Q70 125 105 125 Q145 125 145 85 Q145 40 98 40 Q45 40 45 95 Q45 155 105 160"/>',
    "leaf": '<path d="M40 165 Q30 40 170 30 Q165 160 40 165 Z" fill="{T}"/><path d="M40 165 Q90 110 140 60"/>',
    "drop": '<path d="M100 20 Q160 100 160 125 Q160 180 100 180 Q40 180 40 125 Q40 100 100 20 Z" fill="{T}"/><path d="M70 130 Q72 150 92 158"/>',
    "zip": '<path d="M30 100 L170 100" stroke-width="14"/><path d="M45 85 L45 115 M70 85 L70 115 M95 85 L95 115 M120 85 L120 115 M145 85 L145 115"/>'
           '<rect x="150" y="80" width="30" height="40" rx="6" fill="{T}"/>',
    "sparkle": '<path d="M100 15 Q110 90 185 100 Q110 110 100 185 Q90 110 15 100 Q90 90 100 15 Z" fill="{T}"/>',
    "ballot": '<rect x="35" y="90" width="130" height="85" rx="10" fill="{T}"/><path d="M60 90 L60 25 L140 25 L140 90"/>'
              '<path d="M78 55 L95 72 L125 40"/><path d="M75 115 L125 115"/>',
    "villager": '<circle cx="100" cy="62" r="34" fill="{T}"/><path d="M35 180 Q35 110 100 110 Q165 110 165 180 Z" fill="{T}"/>',
}

# roleId: (biểu tượng chính, huy hiệu hoặc None)
ROLES = {
    # Dân
    "hunter": ("crosshair", None), "cupid": ("heart_arrow", None), "elder": ("staff", None),
    "little_girl": ("hood", None), "village_chief": ("crown", None), "robber": ("bag", None),
    "jailer": ("lock", None), "doctor": ("plus", None), "night_watchman": ("lantern", None),
    "butcher": ("cleaver", None), "priest": ("candle", None), "medium": ("orb", "skull"),
    "detective": ("magnifier", None), "gunner": ("bullet", None), "mayor": ("medal", None),
    "sheriff": ("star", None), "flower_child": ("flower", None), "loudmouth": ("megaphone", None),
    "avenger": ("sword", None), "prostitute": ("house", None), "tough_guy": ("dumbbell", None),
    "pacifist": ("peace", None), "beast_hunter": ("crosshair", "paw"), "apprentice_seer": ("eye", "leaf"),
    "fortune_teller": ("orb", "star"), "blacksmith": ("hammer", None), "santa": ("gift", None),
    "oracle": ("scroll", None),
    # Sói
    "alpha_werewolf": ("wolf", "crown"), "wolf_cub": ("wolf", "paw"), "cursed_wolf": ("wolf", "moon"),
    "hidden_wolf": ("wolf", "mask"), "curse_caster_wolf": ("wolf", "spiral"), "special_silent_wolf": ("wolf", "zip"),
    "nightmare_wolf": ("wolf", "drama"), "berserk_wolf": ("wolf", "flame"), "shadow_wolf": ("wolf", "ballot"),
    "guardian_wolf": ("wolf", "shield"), "wolf_seer": ("wolf", "eye"), "wolf_shaman": ("wolf", "sparkle"),
    "kitten_wolf": ("wolf", "drop"), "young_wolf": ("wolf", "leaf"), "pacifist_wolf": ("wolf", "peace"),
    # Solo
    "pied_piper": ("note", None), "fool": ("jester", None), "headhunter": ("target", None),
    "serial_killer": ("dagger", None), "arsonist": ("flame", None), "bomber": ("bomb", None),
    "cannibal": ("bone", None), "hacker": ("terminal", None), "zombie": ("skull", None),
    "cult_leader": ("pyramid_eye", None), "bandit": ("mask", None), "illusionist": ("drama", "sparkle"),
    "shapeshifter_wolf": ("wolf", "mask"),
    # Phe thứ ba / cặp đôi / random
    "lovers_duo": ("two_hearts", None), "third_party_rebel": ("flag", None),
    "rrv": ("dice", "villager"), "rsv": ("dice", "shield"), "rww": ("dice", "wolf"),
    "rvt": ("dice", "ballot"), "rk": ("dice", "dagger"),
}

FACTION_OF = {}  # điền từ argv[2] (json roleId -> faction)


def glyph(name: str, tint: str) -> str:
    return G[name].replace("{T}", tint)


def build(role_id: str, faction: str) -> str:
    accent, deep = FACTION[faction]
    main, badge = ROLES[role_id]
    ticks = "".join(
        f'<line x1="200" y1="22" x2="200" y2="{34 if i % 3 else 44}" transform="rotate({i * 15} 200 200)"/>'
        for i in range(24)
    )
    badge_svg = ""
    if badge:
        badge_svg = (
            f'<circle cx="318" cy="318" r="56" fill="{deep}" stroke="{accent}" stroke-width="6"/>'
            f'<g transform="translate(278 278) scale(0.4)" stroke="#f8fafc" stroke-width="14" fill="none" '
            f'stroke-linecap="round" stroke-linejoin="round">{glyph(badge, accent + "99")}</g>'
        )
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="{role_id}">
<defs>
<radialGradient id="bg" cx="50%" cy="42%" r="70%">
<stop offset="0%" stop-color="{deep}"/><stop offset="100%" stop-color="#05060a"/>
</radialGradient>
<radialGradient id="glow" cx="50%" cy="50%" r="50%">
<stop offset="0%" stop-color="{accent}" stop-opacity="0.45"/><stop offset="100%" stop-color="{accent}" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="400" height="400" fill="url(#bg)"/>
<circle cx="200" cy="200" r="170" fill="url(#glow)"/>
<g stroke="{accent}" stroke-opacity="0.55" stroke-width="3">{ticks}</g>
<circle cx="200" cy="200" r="150" fill="none" stroke="{accent}" stroke-opacity="0.7" stroke-width="4"/>
<circle cx="200" cy="200" r="138" fill="none" stroke="{accent}" stroke-opacity="0.25" stroke-width="2"/>
<g transform="translate(100 100)" stroke="#f8fafc" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round">{glyph(main, accent + "66")}</g>
{badge_svg}
</svg>
'''


if __name__ == "__main__":
    import json
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    factions = json.loads(Path(sys.argv[2]).read_text())
    for rid, fac in factions.items():
        if rid not in ROLES:
            print("SKIP (no glyph mapping):", rid)
            continue
        (out / f"{rid}.svg").write_text(build(rid, fac), encoding="utf-8")
    print("done", len(list(out.glob("*.svg"))))

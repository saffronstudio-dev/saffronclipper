"""Next-Gen Kinetic Subtitle & Emoji Engine for Saffron Clipper.

Provides viral-grade kinetic animations:
1. Dynamic Word Pop / Bounce animation with custom scaling transitions.
2. Contextual Emoji Injection: Automatically injects relevant animated emojis
   based on spoken keywords (gaming, finance, shock, questions, excitement).
3. Advanced Color Highlight & Glow styles (Hormozi Punch, MrBeast Pop, Cyber Neon, Glow).
"""
import re
from pathlib import Path

# Keyword to contextual emoji mapping
EMOJI_DICTIONARY = {
    # Emotions & Reactions
    r"\b(omg|god|gosh|holy|wtf|what|kya|arre|shock|unbelievable)\b": "😱",
    r"\b(dead|die|dies|mar gaya|rip|kill|killed)\b": "💀",
    r"\b(fire|hot|mast|burn|blaze|flame)\b": "🔥",
    r"\b(laugh|funny|lol|lmao|haha|joke|mazak)\b": "😂",
    r"\b(crazy|insane|pagal|wild|mad)\b": "🤯",
    r"\b(crying|sad|tears|dukh|dard)\b": "😭",
    r"\b(angry|rage|gussa|hate)\b": "😡",

    # Gaming & Action
    r"\b(win|winner|victory|goat|champion|jeet|first)\b": "🏆",
    r"\b(run|bhago|bhaag|chase|escape|fast)\b": "🏃‍♂️",
    r"\b(shoot|gun|headshot|sniper|aim|goli)\b": "🎯",
    r"\b(boom|blast|explosion|dhamaka|bomb)\b": "💥",
    r"\b(police|cop|cops|pulis|swat|arrest)\b": "🚨",

    # Finance / Hype
    r"\b(money|cash|paisa|rich|crore|lakh|million|dollar|wealth)\b": "💸",
    r"\b(secret|hidden|truth|raaz)\b": "🤫",
    r"\b(star|special|magic|shandar)\b": "✨",
    r"\b(time|ghadi|samay|late|wait|ruko)\b": "⏳",
    r"\b(love|dil|pyaar|heart)\b": "❤️",
}

# Compiled regex list
_COMPILED_EMOJIS = [(re.compile(pattern, re.IGNORECASE), emoji) for pattern, emoji in EMOJI_DICTIONARY.items()]

KINETIC_STYLES = {
    'saffron_fusion': {
        'name': 'Saffron Royal Fusion',
        'font': 'Barlow Condensed',
        'font_size': 78,
        'base_color': '&H00FFFFFF&',    # Crisp White
        'active_color': '&H000077FF&',  # Vivid Saffron
        'alt_color': '&H0000D0FF&',     # Golden Yellow
        'outline_color': '&H00FF601E&', # Royal Blue Outline
        'outline': 7,
        'shadow': 3,
        'pop_scale': 128,
    },
    'hormozi': {
        'name': 'Hormozi Punch',
        'font': 'Montserrat',
        'font_size': 74,
        'base_color': '&H00FFFFFF&',    # Pure White
        'active_color': '&H0000FF00&',  # Vivid Lime Green
        'alt_color': '&H0000D7FF&',     # Punchy Yellow
        'outline_color': '&H00000000&', # Deep Black Outline
        'outline': 6,
        'shadow': 2,
        'pop_scale': 125,               # 125% pop scale
    },
    'mrbeast': {
        'name': 'MrBeast Pop',
        'font': 'Komika Axis',
        'font_size': 76,
        'base_color': '&H00FFFFFF&',
        'active_color': '&H0000D7FF&',  # Neon Yellow
        'alt_color': '&H000080FF&',     # Electric Orange
        'outline_color': '&H00000000&',
        'outline': 7,
        'shadow': 3,
        'pop_scale': 130,
    },
    'cyber_neon': {
        'name': 'Cyber Neon',
        'font': 'Arial Black',
        'font_size': 70,
        'base_color': '&H00E0E0E0&',
        'active_color': '&H00FFFF00&',  # Cyan
        'alt_color': '&H00FF00FF&',     # Magenta
        'outline_color': '&H00201020&',
        'outline': 5,
        'shadow': 0,
        'pop_scale': 120,
    },
    'glow_minimal': {
        'name': 'Glow Minimal',
        'font': 'Arial',
        'font_size': 68,
        'base_color': '&H00FFFFFF&',
        'active_color': '&H0050FA7B&',
        'alt_color': '&H008BE9FD&',
        'outline_color': '&H00101010&',
        'outline': 4,
        'shadow': 4,
        'pop_scale': 115,
    }
}


def find_emoji_for_word(word):
    """Finds matching emoji for word if any."""
    clean_w = word.strip(',.!?;"\'-')
    for rx, emoji in _COMPILED_EMOJIS:
        if rx.search(clean_w):
            return emoji
    return None


def format_ass_time(seconds):
    """Converts seconds into ASS timestamp H:MM:SS.cs"""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = seconds % 60
    return f"{h}:{m:02d}:{s:05.2f}"


class KineticCaptionGenerator:
    def __init__(self, style_name='hormozi', enable_emojis=True, words_per_group=3):
        self.style = KINETIC_STYLES.get(style_name, KINETIC_STYLES['hormozi'])
        self.enable_emojis = enable_emojis
        self.words_per_group = words_per_group

    def group_words(self, words):
        """Groups individual word timestamps into short, punchy 2-4 word captions."""
        groups = []
        cur_group = []
        for w in words:
            cur_group.append(w)
            w_start = float(w.get('start', 0.0))
            # Break group on pause (>0.4s) or max words
            if len(cur_group) >= self.words_per_group:
                groups.append(cur_group)
                cur_group = []
            elif len(groups) > 0 and len(cur_group) > 1:
                prev_end = float(cur_group[-2].get('end', cur_group[-2].get('start', 0.0)))
                if w_start - prev_end > 0.45:
                    groups.append(cur_group[:-1])
                    cur_group = [w]
        if cur_group:
            groups.append(cur_group)
        return groups

    def generate_ass(self, words, output_path, width=1080, height=1920, position_y=1450):
        """Builds an ASS script featuring word-level pop, bounce & color highlighting."""
        s = self.style
        scale = min(width / 1080, height / 1920)
        font_size = int(s['font_size'] * scale)
        outline = max(2, int(s['outline'] * scale))
        shadow = max(0, int(s['shadow'] * scale))

        header = [
            "[Script Info]",
            "ScriptType: v4.00+",
            f"PlayResX: {width}",
            f"PlayResY: {height}",
            "WrapStyle: 2",
            "ScaledBorderAndShadow: yes",
            "",
            "[V4+ Styles]",
            "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
            f"Style: Kinetic,{s['font']},{font_size},{s['base_color']},{s['active_color']},{s['outline_color']},{s['outline_color']},-1,0,0,0,100,100,0,0,1,{outline},{shadow},5,40,40,0,1",
            "",
            "[Events]",
            "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text"
        ]

        events = []
        groups = self.group_words(words)

        for group in groups:
            if not group:
                continue
            group_start = float(group[0].get('start', 0.0))
            group_end = float(group[-1].get('end', group[-1].get('start', 0.0)))

            # For each word in the group, create a sub-event where that word is popped & highlighted
            for i, target_word in enumerate(group):
                w_start = float(target_word.get('start', 0.0))
                w_end = float(group[i + 1].get('start', group_end)) if (i + 1 < len(group)) else group_end

                start_ts = format_ass_time(w_start)
                end_ts = format_ass_time(w_end)

                word_fragments = []
                for j, w in enumerate(group):
                    raw_text = str(w.get('text') or w.get('word') or '').strip()
                    is_active = (i == j)
                    display_text = raw_text.upper()

                    # Check for emoji if enabled
                    emoji = find_emoji_for_word(raw_text) if self.enable_emojis else None

                    if is_active:
                        # Pop & Bounce: scale from 100% -> pop_scale -> 100%
                        pop = s['pop_scale']
                        active_color = s['active_color']
                        # Alternating highlight color for high-impact words
                        if emoji or any(c in raw_text for c in ['!', '?', '1', '2', '3', '4', '5', '6', '7', '8', '9']):
                            active_color = s['alt_color']

                        bounce_tag = (
                            r"{\c" + active_color +
                            r"\fscx100\fscy100" +
                            r"\t(0,90,\fscx" + str(pop) + r"\fscy" + str(pop) + r")" +
                            r"\t(90,190,\fscx100\fscy100)}"
                        )
                        token = f"{bounce_tag}{display_text}"
                        if emoji:
                            token += f" {emoji}"
                    else:
                        token = r"{\c" + s['base_color'] + r"\fscx100\fscy100}" + display_text

                    word_fragments.append(token)

                line_text = r"{\an5\pos(" + f"{width // 2},{position_y}" + r")}" + " ".join(word_fragments)
                events.append(f"Dialogue: 1,{start_ts},{end_ts},Kinetic,,0,0,0,,{line_text}")

        full_ass = "\n".join(header + events)
        p = Path(output_path)
        p.write_text(full_ass, encoding='utf-8')
        return str(p)

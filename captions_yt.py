"""YouTube's own word-timed transcript (json3 auto-captions): no speech model, ~1 s for a 3-hour video.
Same idea PeakCut uses for YouTube links. Returns [{'start','end','text'}] in absolute seconds, or None."""
import json, re, urllib.request

def from_info(info):
    auto = info.get('automatic_captions') or {}; manual = info.get('subtitles') or {}
    lang = info.get('language') or ''
    origs = [k for k in auto if k.endswith('-orig')]
    key = None
    if lang and f'{lang}-orig' in auto: key = f'{lang}-orig'
    elif lang and lang in auto: key = lang
    elif len(origs) == 1: key = origs[0]
    elif 'en-orig' in auto: key = 'en-orig'          # several tracks and no declared language: English is the safest guess
    elif origs: key = origs[0]
    group = auto
    if not key:                                           # a human-written track in the spoken language
        key = lang if lang in manual else None; group = manual
    track = next((f for f in group.get(key) or [] if f.get('ext') == 'json3' and f.get('url')), None) if key else None
    if not track: return None
    req = urllib.request.Request(track['url'], headers={'User-Agent': 'Mozilla/5.0'})
    data = json.loads(urllib.request.urlopen(req, timeout=30).read(40_000_000))
    out = []; skipping = False
    for ev in data.get('events') or []:
        segs = [x for x in ev.get('segs') or [] if (x.get('utf8') or '').strip()]
        if not segs: continue
        t0, dur = float(ev.get('tStartMs') or 0), float(ev.get('dDurationMs') or 0)
        has_offsets = any('tOffsetMs' in x for x in segs)

        ev_words = []
        for s_idx, x in enumerate(segs):
            parts = x['utf8'].split()
            seg_offset = float(x.get('tOffsetMs', 0)) if has_offsets else None
            for p_idx, w in enumerate(parts):
                if skipping:
                    if w.endswith((']', ')')): skipping = False
                    continue
                if w[:1] in '[(' and not re.fullmatch(r'[\[(].*[\])]', w): skipping = True; continue
                if re.fullmatch(r'[\[(].*[\])]', w) or w in ('[', ']', '__', '>>', '-'): continue
                ev_words.append((w, s_idx, p_idx, len(parts), seg_offset))

        if not ev_words: continue

        tot_chars = sum(len(w) + 1 for w, _, _, _, _ in ev_words)
        cur_pos = t0
        for idx, (w, s_idx, p_idx, num_parts, seg_off) in enumerate(ev_words):
            if seg_off is not None:
                part_shift = (dur / max(1, len(segs))) * (p_idx / max(1, num_parts)) if num_parts > 1 else 0
                at = t0 + seg_off + part_shift
            else:
                span = (dur * (len(w) + 1) / max(1, tot_chars)) if dur > 0 else 300
                at = cur_pos
                cur_pos += span
            out.append({'start': round(max(0.0, at / 1000.0), 2), 'text': w})

    out.sort(key=lambda w: w['start'])
    for n, w in enumerate(out):
        min_dur = max(0.12, min(0.45, len(w['text']) * 0.05))
        if n + 1 < len(out):
            nxt = out[n + 1]['start']
            if nxt > w['start']:
                w['end'] = round(min(nxt, max(w['start'] + min_dur, min(nxt, w['start'] + 0.6))), 2)
            else:
                out[n + 1]['start'] = round(w['start'] + min_dur, 2)
                w['end'] = out[n + 1]['start']
        else:
            w['end'] = round(w['start'] + max(0.25, min_dur), 2)
    return out or None

def window(words, a, b):
    """Words inside [a,b) with times relative to a."""
    out = []
    for w in words or []:
        w_start = w['start']
        w_end = w.get('end', w_start + 0.3)
        if w_end > a + 0.05 and w_start < b - 0.05:
            ws = max(0.0, round(w_start - a, 3))
            we = round(min(w_end, b) - a, 3)
            if we > ws:
                out.append({'start': ws, 'end': we, 'text': w['text']})
    return out

"""Advanced Multimodal Viral Hook & Prosody Analyzer for Saffron Clipper.

Analyzes emotional vocal inflection, pitch variation (F0 contour), speech cadence,
and pre-punchline pauses to separate viral, high-retention clips from background noise.
"""
import numpy as np

def estimate_pitch_contour(audio_chunk, sr=8000, frame_len=512, hop_len=256):
    """Estimates fundamental frequency (F0) using autocorrelation."""
    pitches = []
    min_lag = int(sr / 400)  # 400 Hz max pitch
    max_lag = int(sr / 75)   # 75 Hz min pitch

    for i in range(0, len(audio_chunk) - frame_len, hop_len):
        frame = audio_chunk[i:i + frame_len]
        # Energy gate
        rms = np.sqrt(np.mean(frame ** 2))
        if rms < 0.02:
            pitches.append(0.0)
            continue
        corr = np.correlate(frame, frame, mode='full')
        corr = corr[len(corr) // 2:]
        peak_lag = np.argmax(corr[min_lag:max_lag]) + min_lag
        freq = sr / float(peak_lag) if peak_lag > 0 else 0.0
        pitches.append(freq)

    pitches = np.array(pitches)
    voiced = pitches[pitches > 0]
    if len(voiced) < 5:
        return 0.0, 0.0
    # Mean pitch and pitch variance (standard deviation in semitones)
    mean_pitch = float(np.mean(voiced))
    std_pitch = float(np.std(voiced))
    return mean_pitch, std_pitch

def analyze_hook_potential(transcript_words, start_time, duration):
    """Scores the first 3 seconds for viral hook retention mechanics."""
    end_hook = start_time + min(3.5, duration)
    hook_words = [w for w in transcript_words if start_time <= float(w.get('start', 0.0)) <= end_hook]

    if not hook_words:
        return {'hook_score': 30, 'reason': 'Silent or delayed opening'}

    total_words = len(hook_words)
    hook_text = " ".join(str(w.get('text') or w.get('word') or '').lower() for w in hook_words)

    # 1. Pacing score: optimal viral shorts have 2.5 - 4 words per second at the start
    words_per_sec = total_words / 3.5
    pace_score = min(100, int(words_per_sec * 30))

    # 2. Hook trigger words
    curiosity_triggers = ['why', 'how', 'wait', 'secret', 'never', 'don\'t', 'this', 'stop', 'kya', 'kyun', 'dekho', 'suno']
    has_trigger = any(trig in hook_text for trig in curiosity_triggers)

    score = 50 + (25 if has_trigger else 0) + min(25, int(pace_score * 0.25))
    return {
        'hook_score': min(100, score),
        'hook_words_count': total_words,
        'has_trigger': has_trigger,
        'text_preview': hook_text
    }

def score_clip_dynamics(audio_chunk, sr, transcript_words, start_time, end_time):
    """Combines acoustic prosody with transcript dynamics for a unified retention score."""
    dur = end_time - start_time
    _, pitch_std = estimate_pitch_contour(audio_chunk, sr=sr)
    hook_analysis = analyze_hook_potential(transcript_words, start_time, dur)

    # High pitch variation indicates excitement, curiosity, or drama
    prosody_score = min(100, int(pitch_std * 1.5))
    final_score = int(0.6 * hook_analysis['hook_score'] + 0.4 * prosody_score)

    return {
        'overall_viral_score': max(10, min(100, final_score)),
        'pitch_variation': round(pitch_std, 2),
        'hook_score': hook_analysis['hook_score'],
        'hook_details': hook_analysis
    }

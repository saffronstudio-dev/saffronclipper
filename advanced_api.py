"""Advanced Features API attachment for Saffron Clipper.

Provides REST endpoints for:
- Continuous Active Speaker Face Tracking & Auto-reframe (/api/v2/smart-track)
- Next-Gen Kinetic Subtitles & Emoji Generation (/api/v2/kinetic-subtitles)
- DaVinci Resolve & Adobe Premiere Pro Timeline Export (/api/v2/export-timeline)
- Viral Hook & Prosody Dynamics Analysis (/api/v2/analyze-hook)
"""
from pathlib import Path
from fastapi import HTTPException
from fastapi.responses import FileResponse
import kinetic_engine
import smart_tracker
import timeline_export
import advanced_analyzer

def _safe_name(name: str) -> str:
    s = str(name or '').strip()
    if not s or '..' in s or '/' in s or '\\' in s:
        raise HTTPException(400, "Path traversal sequences or empty names not allowed.")
    cleaned = Path(s).name.strip()
    if not cleaned or not cleaned.replace('-', '').replace('_', '').replace('.', '').isalnum():
        raise HTTPException(400, "Invalid identifier format.")
    return cleaned

def attach(app, data_dir):
    data = Path(data_dir)

    @app.get('/api/v2/advanced-capabilities')
    def get_capabilities():
        return {
            'status': 'active',
            'features': {
                'kinetic_subtitles': {
                    'styles': list(kinetic_engine.KINETIC_STYLES.keys()),
                    'smart_emojis': True,
                    'word_pop_bounce': True
                },
                'smart_tracker': {
                    'continuous_face_tracking': True,
                    'ema_smoothing': True,
                    'safe_zone_centering': True
                },
                'timeline_exporter': {
                    'davinci_resolve_fcpxml': True,
                    'premiere_edl': True
                },
                'multimodal_analyzer': {
                    'prosody_analysis': True,
                    'hook_retention_score': True
                }
            }
        }

    @app.post('/api/v2/kinetic-subtitles')
    def create_kinetic_subtitles(body: dict):
        words = body.get('words', [])
        if not words:
            raise HTTPException(400, "Words list cannot be empty.")
        style = body.get('style', 'hormozi')
        enable_emojis = body.get('enable_emojis', True)
        name = _safe_name(body.get('name', 'kinetic_clip'))

        generator = kinetic_engine.KineticCaptionGenerator(style_name=style, enable_emojis=enable_emojis)
        out_ass = data / f"{name}.ass"
        generator.generate_ass(words, out_ass)
        return {
            'ok': True,
            'style': style,
            'file': out_ass.name,
            'path': str(out_ass)
        }

    @app.post('/api/v2/smart-track')
    def run_smart_track(body: dict):
        media_id = _safe_name(body.get('id', ''))
        p = data / f"{media_id}.mp4"
        if not p.exists():
            raise HTTPException(404, "Media file not found.")

        smoothing = float(body.get('smoothing', 0.15))
        sample_fps = int(body.get('sample_fps', 4))

        tracker = smart_tracker.SmartTracker(smoothing_factor=smoothing)
        crop_data = tracker.track_video_crops(p, sample_fps=sample_fps)
        ffmpeg_crop = tracker.generate_ffmpeg_crop_filter(crop_data)

        return {
            'ok': True,
            'media_id': media_id,
            'crop_filter': ffmpeg_crop,
            'summary': {
                'fps': crop_data['fps'],
                'source_size': crop_data['source_size'],
                'frames_tracked': len(crop_data['timeline'])
            }
        }

    @app.post('/api/v2/export-timeline')
    def export_timeline(body: dict):
        clips = body.get('clips', [])
        media_id = _safe_name(body.get('id', 'source'))
        format_type = body.get('format', 'fcpxml').lower()

        if not clips:
            raise HTTPException(400, "Clips list cannot be empty.")

        source_p = data / f"{media_id}.mp4"
        out_file = data / f"{media_id}_timeline.{'fcpxml' if format_type == 'fcpxml' else 'edl'}"

        if format_type == 'edl':
            timeline_export.TimelineExporter.export_edl(clips, source_p, out_file)
        else:
            timeline_export.TimelineExporter.export_fcpxml(clips, source_p, out_file)

        return {
            'ok': True,
            'format': format_type,
            'file': out_file.name,
            'download_url': f"/api/v2/timeline/{out_file.name}"
        }

    @app.get('/api/v2/timeline/{filename}')
    def download_timeline(filename: str):
        safe_name = _safe_name(filename)
        p = data / safe_name
        p = data / safe_name
        if not p.exists() or not (safe_name.endswith('.fcpxml') or safe_name.endswith('.edl')):
            raise HTTPException(404, "Timeline file not found.")
        media_type = 'application/xml' if safe_name.endswith('.fcpxml') else 'text/plain'
        return FileResponse(p, media_type=media_type, filename=safe_name)

    @app.post('/api/v2/analyze-hook')
    def analyze_hook(body: dict):
        words = body.get('words', [])
        start = float(body.get('start', 0.0))
        duration = float(body.get('duration', 30.0))

        hook_data = advanced_analyzer.analyze_hook_potential(words, start, duration)
        score = hook_data.get('hook_score', 0)
        tier = 'Viral Saffron' if score >= 80 else ('Strong Hook' if score >= 65 else 'Moderate Opening')
        rec = 'Strong curiosity trigger detected!' if hook_data.get('has_trigger') else 'Consider adding an opening hook question or exclamation.'
        return {
            'ok': True,
            'score': score,
            'tier': tier,
            'recommendation': rec,
            'analysis': hook_data
        }

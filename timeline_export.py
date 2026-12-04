"""DaVinci Resolve & Adobe Premiere Pro Timeline Exporter for SaffronClipper.

Generates industry-standard FCPXML (Final Cut Pro / DaVinci Resolve) and EDL (Edit Decision List)
files so video editors and creators can import their generated AI clips directly into DaVinci Resolve
or Adobe Premiere Pro with synchronized video, audio, and subtitle tracks.
"""
from pathlib import Path
import xml.etree.ElementTree as ET

def seconds_to_timecode(seconds, fps=30):
    total_frames = int(round(seconds * fps))
    h = total_frames // (3600 * fps)
    m = (total_frames % (3600 * fps)) // (60 * fps)
    s = (total_frames % (60 * fps)) // fps
    f = total_frames % fps
    return f"{h:02d}:{m:02d}:{s:02d}:{f:02d}"

def seconds_to_fcpxml_time(seconds, timescale=30000):
    val = int(round(seconds * timescale))
    return f"{val}/{timescale}s"

class TimelineExporter:
    @staticmethod
    def export_edl(clips, source_path, output_path, fps=30):
        """Generates CMX3600 Edit Decision List (.edl) for DaVinci Resolve / Premiere."""
        lines = [
            "TITLE: SAFFRONCLIPPER_PROJECT",
            "FCM: NON-DROP FRAME",
            ""
        ]
        record_in_sec = 0.0

        for i, clip in enumerate(clips, 1):
            src_in = clip['start']
            src_out = clip['end']
            dur = src_out - src_in

            rec_in = record_in_sec
            rec_out = record_in_sec + dur
            record_in_sec = rec_out

            tc_src_in = seconds_to_timecode(src_in, fps)
            tc_src_out = seconds_to_timecode(src_out, fps)
            tc_rec_in = seconds_to_timecode(rec_in, fps)
            tc_rec_out = seconds_to_timecode(rec_out, fps)

            # CMX3600 format
            # 001  AX       V     C        01:00:00:00 01:00:10:00 01:00:00:00 01:00:10:00
            lines.append(f"{i:03d}  AX       AA/V  C        {tc_src_in} {tc_src_out} {tc_rec_in} {tc_rec_out}")
            lines.append(f"* FROM CLIP NAME: {Path(source_path).name}")
            if 'title' in clip:
                lines.append(f"* CLIP TITLE: {clip['title']}")
            lines.append("")

        out = Path(output_path)
        out.write_text("\n".join(lines), encoding='utf-8')
        return str(out)

    @staticmethod
    def export_fcpxml(clips, source_path, output_path, fps=30, width=1080, height=1920):
        """Generates FCPXML 1.9 timeline for DaVinci Resolve & FCP."""
        source_p = Path(source_path).resolve()
        timescale = int(fps * 1000)

        fcpxml = ET.Element("fcpxml", version="1.9")
        resources = ET.SubElement(fcpxml, "resources")

        # Format resource (vertical 1080x1920)
        ET.SubElement(resources, "format", id="r1", name=f"FFVideoFormat{height}p{fps}",
                      frameDuration=f"1000/{timescale}s", width=str(width), height=str(height))

        # Media asset resource
        asset_dur = seconds_to_fcpxml_time(max((c['end'] for c in clips), default=60.0), timescale)
        asset = ET.SubElement(resources, "asset", id="r2", name=source_p.name,
                              src=source_p.as_uri(), start="0s", duration=asset_dur,
                              hasVideo="1", hasAudio="1", format="r1")

        library = ET.SubElement(fcpxml, "library")
        event = ET.SubElement(library, "event", name="Saffron Clipper Exports")
        project = ET.SubElement(event, "project", name="Vertical Clips Sequence")

        total_dur = sum((c['end'] - c['start']) for c in clips)
        sequence = ET.SubElement(project, "sequence", format="r1",
                                 duration=seconds_to_fcpxml_time(total_dur, timescale),
                                 tcStart="0s", tcFormat="NDF")

        spine = ET.SubElement(sequence, "spine")
        cur_offset = 0.0

        for clip in clips:
            c_in = clip['start']
            c_out = clip['end']
            dur = c_out - c_in

            c_offset = seconds_to_fcpxml_time(cur_offset, timescale)
            c_start = seconds_to_fcpxml_time(c_in, timescale)
            c_duration = seconds_to_fcpxml_time(dur, timescale)

            clip_elem = ET.SubElement(spine, "clip", name=clip.get('title', 'Clip'),
                                      offset=c_offset, duration=c_duration, start=c_start, format="r1")
            ET.SubElement(clip_elem, "video", ref="r2", duration=c_duration, start=c_start)

            # Markers for hooks or punchlines
            if clip.get('hook'):
                ET.SubElement(clip_elem, "marker", start=c_start, duration="1000/30000s",
                              value=f"Hook: {clip['hook']}")

            cur_offset += dur

        tree = ET.ElementTree(fcpxml)
        ET.indent(tree, space="  ", level=0)
        out = Path(output_path)
        tree.write(str(out), encoding="utf-8", xml_declaration=True)
        return str(out)

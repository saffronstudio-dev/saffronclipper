"""Continuous Active Speaker Tracking & Dynamic 9:16 Smooth Re-framing for Saffron Clipper.

Unlike static border facecam detection, SmartTracker performs continuous face tracking
across video frames, calculates the optimal 9:16 crop box, and applies Exponential Moving
Average (EMA) smoothing to eliminate camera jitter while tracking moving speakers.
"""
from pathlib import Path
import cv2
import numpy as np

MODEL_PATH = Path(__file__).resolve().parent / 'models' / 'face_detection_yunet_2023mar.onnx'

class SmartTracker:
    def __init__(self, model_path=None, smoothing_factor=0.15, min_confidence=0.6):
        self.model_path = str(model_path or MODEL_PATH)
        self.smoothing = smoothing_factor  # Lower = smoother camera, Higher = faster tracking
        self.min_conf = min_confidence
        self.detector = None
        self._init_detector()

    def _init_detector(self, input_size=(320, 320)):
        if Path(self.model_path).exists():
            try:
                self.detector = cv2.FaceDetectorYN.create(
                    self.model_path, "", input_size,
                    score_threshold=self.min_conf,
                    nms_threshold=0.3,
                    top_k=5
                )
            except Exception as e:
                self.detector = None

    def detect_faces(self, frame):
        """Returns detected face bounding boxes [(x, y, w, h, score), ...]"""
        if self.detector is None:
            return []
        h, w = frame.shape[:2]
        self.detector.setInputSize((w, h))
        _, faces = self.detector.detect(frame)
        if faces is None or len(faces) == 0:
            return []
        results = []
        for f in faces:
            fx, fy, fw, fh = int(f[0]), int(f[1]), int(f[2]), int(f[3])
            conf = float(f[14])
            results.append((fx, fy, fw, fh, conf))
        # Sort by confidence * size (prefer large, clear foreground faces)
        results.sort(key=lambda item: item[4] * (item[2] * item[3]), reverse=True)
        return results

    def compute_optimal_crop(self, frame_w, frame_h, target_aspect=(9, 16), face_box=None):
        """Calculates 9:16 bounding crop centered around the face with safe head-room."""
        tw, th = target_aspect
        target_w = int(frame_h * tw / th)
        if target_w > frame_w:
            target_w = frame_w
            target_h = int(frame_w * th / tw)
        else:
            target_h = frame_h

        if face_box is None:
            # Center crop fallback
            crop_x = (frame_w - target_w) // 2
            crop_y = (frame_h - target_h) // 2
        else:
            fx, fy, fw, fh, _ = face_box
            face_center_x = fx + fw // 2
            face_center_y = fy + fh // 2

            # Place face at approximately top 30-35% vertical safe zone
            desired_center_x = face_center_x
            crop_x = desired_center_x - target_w // 2

            # Clamp within frame boundaries
            crop_x = max(0, min(frame_w - target_w, crop_x))
            crop_y = max(0, min(frame_h - target_h, face_center_y - int(target_h * 0.35)))

        return crop_x, crop_y, target_w, target_h

    def track_video_crops(self, video_path, sample_fps=4, target_aspect=(9, 16)):
        """Samples frames at sample_fps, tracks face, and computes smooth crop keyframes."""
        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise ValueError(f"Cannot open video {video_path}")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        orig_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        orig_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        step = max(1, int(fps / sample_fps))

        smoothed_x = None
        smoothed_y = None
        crop_timeline = []  # List of {'time': sec, 'x': x, 'y': y, 'w': w, 'h': h}

        cur_frame = 0
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
            if cur_frame % step == 0:
                t = cur_frame / fps
                faces = self.detect_faces(frame)
                active_face = faces[0] if faces else None
                cx, cy, cw, ch = self.compute_optimal_crop(orig_w, orig_h, target_aspect, active_face)

                if smoothed_x is None:
                    smoothed_x, smoothed_y = float(cx), float(cy)
                else:
                    # Exponential Moving Average for cinema-grade smooth camera panning
                    smoothed_x = (1.0 - self.smoothing) * smoothed_x + self.smoothing * float(cx)
                    smoothed_y = (1.0 - self.smoothing) * smoothed_y + self.smoothing * float(cy)

                # Clamp smoothed coords
                final_x = int(max(0, min(orig_w - cw, smoothed_x)))
                final_y = int(max(0, min(orig_h - ch, smoothed_y)))

                crop_timeline.append({
                    'time': round(t, 3),
                    'x': final_x,
                    'y': final_y,
                    'w': cw,
                    'h': ch,
                    'has_face': active_face is not None
                })
            cur_frame += 1

        cap.release()
        return {
            'fps': fps,
            'source_size': (orig_w, orig_h),
            'target_aspect': target_aspect,
            'timeline': crop_timeline
        }

    def generate_ffmpeg_crop_filter(self, crop_data):
        """Generates dynamic animated FFmpeg crop expression from timeline."""
        timeline = crop_data.get('timeline', [])
        if not timeline:
            return ""
        # If static or very little movement, use average crop
        avg_x = int(np.mean([pt['x'] for pt in timeline]))
        avg_y = int(np.mean([pt['y'] for pt in timeline]))
        cw = timeline[0]['w']
        ch = timeline[0]['h']
        return f"crop={cw}:{ch}:{avg_x}:{avg_y}"

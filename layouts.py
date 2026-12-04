"""SaffronClipper's native layout geometry, shared by browser preview and FFmpeg."""
import math

CATALOG = [
    ('stack', 'Face + gameplay', 'Camera above the action'),
    ('bottom', 'Gameplay + face', 'Camera below the action'),
    ('blur', 'Blurred fill', 'Keep the complete source'),
    ('fill', 'Fill screen', 'Full-frame centre crop'),
    ('game', 'Gameplay only', 'Use your selected game area'),
    ('pip_tl', 'Camera top-left', 'Floating selected facecam'),
    ('pip_tr', 'Camera top-right', 'Floating selected facecam'),
    ('pip_bl', 'Camera bottom-left', 'Floating selected facecam'),
    ('pip_br', 'Camera bottom-right', 'Floating selected facecam'),
    ('circle', 'Circle camera', 'Round facecam above gameplay'),
    ('side', 'Side by side', 'Camera and gameplay columns'),
]

ASPECTS={'vertical':(1080,1920),'square':(1080,1080),'portrait':(1080,1350),'landscape':(1920,1080),'threefour':(1080,1440)}

def output_settings(body):
    aspect=str(body.get('aspect','vertical'))
    if aspect not in ASPECTS:raise ValueError('Choose a supported aspect ratio.')
    resolution=int(body.get('resolution',1080));fps=int(body.get('fps') or 0)
    if resolution not in (720,1080,2160) or fps not in (0,24,30,60):raise ValueError('Choose 720, 1080 or 2160 and a supported frame rate.')
    width,height=ASPECTS[aspect];scale=resolution/1080
    return int(width*scale)//2*2,int(height*scale)//2*2,fps

def text_positions(name, top=.32, caption_y=1450, width=1080, height=1920, cam_box=None):
    spec=geometry(name,top,width,height,cam_box)
    cam=next((layer for layer in spec['layers'] if layer['source']=='cam'),None)
    hook_y=260*height/1920;position=caption_y*height/1920
    if cam and cam['y']<100*height/1920:hook_y=cam['y']+cam['h']+30*height/1920
    if name=='side':hook_y=260*height/1920
    if caption_y==1450 and cam and cam['y']>900*height/1920:position=min(position,cam['y']-120*height/1920)
    return {'hook_y':round(hook_y),'caption_y':round(position)}

def _custom_cam_box(cam_box, name, width, height):
    if not isinstance(cam_box, dict):
        return None
    try:
        vals = [float(cam_box[k]) for k in ('x', 'y', 'w', 'h')]
    except (KeyError, TypeError, ValueError):
        return None
    if not all(map(math.isfinite, vals)):
        return None
    x, y, w, h = vals
    if not (0.08 <= w <= 0.98 and 0.08 <= h <= 0.98):
        return None
    cw = max(48, min(width - 4, int(w * width) // 2 * 2))
    ch = cw if name == 'circle' else max(48, min(height - 4, int(h * height) // 2 * 2))
    if name == 'circle' and ch > height - 4:
        ch = cw = max(48, (height - 4) // 2 * 2)
    cx = max(0, min(width - cw, int(x * width) // 2 * 2))
    cy = max(0, min(height - ch, int(y * height) // 2 * 2))
    return {'source': 'cam', 'x': cx, 'y': cy, 'w': cw, 'h': ch, 'circle': name == 'circle'}

def geometry(name, top=.32, width=1080, height=1920, cam_box=None):
    if name not in {x[0] for x in CATALOG}:raise ValueError('Choose a valid layout.')
    top=float(top)
    if not math.isfinite(top) or not .2<=top<=.5:raise ValueError('Face size must be between 20% and 50%.')
    h=int(top*height)//2*2
    full={'source':'full','x':0,'y':0,'w':width,'h':height};game={**full,'source':'game'}
    if name=='blur':return {'mode':'blur','layers':[],'width':width,'height':height}
    if name in ('fill','game'):layers=[full if name=='fill' else game]
    elif name in ('stack','bottom'):
        cam={'source':'cam','x':0,'y':0 if name=='stack' else height-h,'w':width,'h':h}
        layers=[{**game,'y':h if name=='stack' else 0,'h':height-h},cam]
    elif name=='side':
        w=int(top*width)//2*2;layers=[{**game,'x':w,'w':width-w},{'source':'cam','x':0,'y':0,'w':w,'h':height}]
    else:
        custom = _custom_cam_box(cam_box, name, width, height)
        if custom:
            layers = [game, custom]
        else:
            # A wide output must not make a square facecam taller than the frame.
            w=min(int(top*width)//2*2,int(height*.45)//2*2)
            size=w if name=='circle' else int(w*.9)//2*2
            margin=int(width*36/1080)//2*2
            layers=[game,{'source':'cam','x':width-w-margin if name in ('pip_tr','pip_br') else margin,
                'y':height-size-round(180*height/1920) if name in ('pip_bl','pip_br') else round(72*height/1920),
                'w':w,'h':size,'circle':name=='circle'}]
    return {'mode':'layers','layers':layers,'width':width,'height':height}

CAM_FRAMES = ('none', 'saffron', 'royal', 'cyber', 'pulse_saffron', 'neon_flow', 'cyber_scan')

def _frame_rgb(cam_frame, angle_expr='0'):
    if cam_frame == 'saffron':
        return '255', '111', '0'
    if cam_frame == 'royal':
        return '255', '208', '0'
    if cam_frame == 'cyber':
        return '30', '144', '255'
    if cam_frame == 'pulse_saffron':
        return '255', 'round(111+97*(0.5+0.5*sin(T*4)))', 'round(20*(0.5+0.5*sin(T*4)))'
    if cam_frame == 'neon_flow':
        return (
            'round(142+113*sin(T*3))',
            'round(150+70*sin(T*3+2.1))',
            'round(128+127*sin(T*3+4.2))',
        )
    if cam_frame == 'cyber_scan':
        return (
            f'round(30+225*pow(0.5+0.5*cos({angle_expr}-T*3.5),4))',
            f'round(120+125*pow(0.5+0.5*cos({angle_expr}-T*3.5),4))',
            '255',
        )
    return None

def render_graph(name, rects, top=.32, width=1080, height=1920, cam_fx='', cam_box=None, cam_frame='none'):
    spec = geometry(name, top, width, height, cam_box)
    if spec['mode'] == 'blur':
        bw,bh=max(2,width//8*2),max(2,height//8*2)
        return f'[0:v]split=2[b][f];[b]scale={bw}:{bh}:force_original_aspect_ratio=increase,crop={bw}:{bh},boxblur=8:2,scale={width}:{height}[bg];[f]scale={width}:{height}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[base]'
    layers = spec['layers']; parts=[]
    cam_frame = cam_frame if cam_frame in CAM_FRAMES else 'none'
    border_px = max(6, round(8 * width / 1080))
    if len(layers)>1: parts.append('[0:v]split='+str(len(layers))+''.join(f'[s{i}]' for i in range(len(layers))))
    for i, layer in enumerate(layers):
        source = f'[s{i}]' if len(layers)>1 else '[0:v]'
        crop = ''
        if layer['source'] != 'full':
            x,y,w,h = rects[0 if layer['source']=='cam' else 1]
            crop = f'crop={w}:{h}:{x}:{y},'
        w,h = layer['w'],layer['h']
        mask = ''
        rgb = _frame_rgb(cam_frame, 'atan2(Y-H/2,X-W/2)') if layer['source'] == 'cam' else None
        if layer.get('circle'):
            d2 = 'pow(X-W/2,2)+pow(Y-H/2,2)'
            r_out = 'pow(min(W,H)/2,2)'
            if rgb:
                r_in = f'pow(max(1,min(W,H)/2-{border_px}),2)'
                ring = f'between({d2},{r_in},{r_out})'
                mask = f",format=rgba,geq=r='if({ring},{rgb[0]},r(X,Y))':g='if({ring},{rgb[1]},g(X,Y))':b='if({ring},{rgb[2]},b(X,Y))':a='if(lte({d2},{r_out}),255,0)'"
            else:
                mask = f",format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte({d2},{r_out}),255,0)'"
        elif rgb:
            if cam_frame in ('saffron', 'royal', 'cyber'):
                hex_c = {'saffron': '0xff6f00', 'royal': '0xffd000', 'cyber': '0x1e90ff'}[cam_frame]
                mask = f',drawbox=x=0:y=0:w=iw:h=ih:color={hex_c}@0.95:t={border_px}'
            else:
                edge = f'(lt(X,{border_px})+gte(X,W-{border_px})+lt(Y,{border_px})+gte(Y,H-{border_px}))'
                mask = f",format=rgba,geq=r='if({edge},{rgb[0]},r(X,Y))':g='if({edge},{rgb[1]},g(X,Y))':b='if({edge},{rgb[2]},b(X,Y))':a='255'"
        look = cam_fx if layer['source'] == 'cam' else ''
        parts.append(source+crop+f'scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},setsar=1'+look+mask+f'[p{i}]')
    first = layers[0]
    parts.append(f"[p0]pad={width}:{height}:{first['x']}:{first['y']}:black[b0]")
    for i, layer in enumerate(layers[1:],1):
        parts.append(f"[b{i-1}][p{i}]overlay={layer['x']}:{layer['y']}:shortest=1[b{i}]")
    parts.append(f'[b{len(layers)-1}]null[base]')
    return ';'.join(parts)

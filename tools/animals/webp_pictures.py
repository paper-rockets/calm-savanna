# Turns the PNG / JPEG pictures inside a .glb into WebP (and shrinks any picture wider than MAX), nothing else changes.
# Uses the glTF extension EXT_texture_webp, which three.js reads. Run: python webp_pictures.py <in.glb> <out.glb> [max] [quality]
import sys, json, struct, io
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
MAX = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
QUALITY = int(sys.argv[4]) if len(sys.argv) > 4 else 88
data = open(src, 'rb').read()
assert data[:4] == b'glTF'
jlen = struct.unpack_from('<I', data, 12)[0]
j = json.loads(data[20:20 + jlen])
blen = struct.unpack_from('<I', data, 20 + jlen)[0]
binary = data[28 + jlen:28 + jlen + blen]

views = j['bufferViews']
pieces = {}                      # bufferView index -> new bytes
for img in j.get('images', []):
    if img.get('mimeType') not in ('image/png', 'image/jpeg'): continue
    v = views[img['bufferView']]
    raw = binary[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    pic = Image.open(io.BytesIO(raw))
    has_alpha = pic.mode in ('RGBA', 'LA') or (pic.mode == 'P' and 'transparency' in pic.info)
    pic = pic.convert('RGBA' if has_alpha else 'RGB')
    if max(pic.size) > MAX:
        k = MAX / max(pic.size); pic = pic.resize((round(pic.width * k), round(pic.height * k)), Image.LANCZOS)
    out = io.BytesIO(); pic.save(out, 'WEBP', quality=QUALITY, method=6)
    print('picture', img.get('name', ''), img['mimeType'], len(raw) // 1024, 'KB ->', 'webp', pic.size, len(out.getvalue()) // 1024, 'KB')
    pieces[img['bufferView']] = out.getvalue()
    img['mimeType'] = 'image/webp'
webp_images = {i for i, im in enumerate(j.get('images', [])) if im.get('mimeType') == 'image/webp'}
for t in j.get('textures', []):
    if t.get('source') in webp_images:
        t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
if webp_images:
    used = j.setdefault('extensionsUsed', [])
    if 'EXT_texture_webp' not in used: used.append('EXT_texture_webp')

# rebuild the binary chunk: every buffer view in order, each padded to 4 bytes
new = bytearray()
for i, v in enumerate(views):
    chunk = pieces.get(i) or binary[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    while len(new) % 4: new.append(0)
    v['byteOffset'] = len(new); v['byteLength'] = len(chunk); new += chunk
while len(new) % 4: new.append(0)
j['buffers'] = [{'byteLength': len(new)}]
text = json.dumps(j, separators=(',', ':')).encode()
text += b' ' * ((4 - len(text) % 4) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(new)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(new), 0x004E4942) + bytes(new)
open(dst, 'wb').write(out)
print('WROTE', dst, len(data) // 1024, 'KB ->', len(out) // 1024, 'KB')

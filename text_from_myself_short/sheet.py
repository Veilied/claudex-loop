import glob, sys
from PIL import Image
fs = sorted(glob.glob(sys.argv[1] + '/t*.jpg'), key=lambda f: float(f.split('/t')[-1][:-4]))
per = int(sys.argv[3]) if len(sys.argv) > 3 else 10
for s in range(0, len(fs), per):
    ims = [Image.open(f).resize((360, 640)) for f in fs[s:s + per]]
    cols = 5; rows = (len(ims) + cols - 1) // cols
    sh = Image.new('RGB', (360 * cols, 640 * rows))
    for k, im in enumerate(ims): sh.paste(im, ((k % cols) * 360, (k // cols) * 640))
    sh.save(f'{sys.argv[2]}{s // per}.jpg', quality=82)

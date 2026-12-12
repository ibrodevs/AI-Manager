"""Build an ordinary, intentionally public acceptance website; consumes no secrets."""
import os
from pathlib import Path
import subprocess
import sys
root=Path(__file__).resolve().parents[2]
dest=root/'stage4-widget-site'
dest.mkdir(exist_ok=True)
if any(p.name not in {'index.html','robots.txt'} for p in dest.iterdir()):
    raise SystemExit('Publish directory contains unrecognized files; refusing to publish.')
template=root/'apps/web/e2e/fixtures/render-stage4-widget.py'
subprocess.run([sys.executable,str(template),'--frontend',os.environ['WIDGET_FRONTEND_ORIGIN'],'--widget',os.environ['WIDGET_PUBLIC_ID'],'--out',str(dest/'index.html')],check=True)
(dest/'robots.txt').write_text('User-agent: *\nDisallow: /\n',encoding='utf-8')

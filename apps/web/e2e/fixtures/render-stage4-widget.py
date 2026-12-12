"""Copy the fixed external site with a validated public frontend origin and UUID."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID

parser = argparse.ArgumentParser()
parser.add_argument("--frontend", required=True)
parser.add_argument("--widget", required=True)
parser.add_argument("--out", required=True, type=Path)
args = parser.parse_args()
url = urlsplit(args.frontend)
if (not url.hostname or not re.fullmatch(r"[a-zA-Z0-9.-]+", url.hostname)
        or url.path or url.query or url.fragment or url.username or url.password
        or url.scheme != "https" and not (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1"))):
    raise SystemExit("Use an exact HTTPS frontend origin, or local loopback HTTP.")
origin = url.scheme + "://" + url.hostname + (":" + str(url.port) if url.port else "")
data = Path(__file__).with_name("stage4-widget-site.html").read_text(encoding="utf-8")
output = data.replace("__FRONTEND_ORIGIN__", origin).replace("__PUBLIC_WIDGET_ID__", str(UUID(args.widget)))
args.out.parent.mkdir(parents=True, exist_ok=True)
args.out.write_text(output, encoding="utf-8")

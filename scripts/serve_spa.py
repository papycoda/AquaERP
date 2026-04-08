from __future__ import annotations

import argparse
import functools
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


class SPARequestHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_path = urlparse(self.path).path
        candidate = Path(self.translate_path(parsed_path))

        if candidate.exists() and candidate.is_file():
            return super().do_GET()

        self.path = '/index.html'
        return super().do_GET()

    def do_HEAD(self):
        parsed_path = urlparse(self.path).path
        candidate = Path(self.translate_path(parsed_path))

        if candidate.exists() and candidate.is_file():
            return super().do_HEAD()

        self.send_response(HTTPStatus.OK)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()


def main() -> None:
    parser = argparse.ArgumentParser(description='Serve a built SPA with index.html fallback.')
    parser.add_argument('directory', type=Path, help='Directory containing the built SPA files.')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=3000)
    args = parser.parse_args()

    directory = args.directory.resolve()
    if not directory.exists():
        raise SystemExit(f'Static directory does not exist: {directory}')

    handler = functools.partial(SPARequestHandler, directory=str(directory))
    server = ThreadingHTTPServer((args.host, args.port), handler)
    print(f'Serving {directory} at http://{args.host}:{args.port}', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()

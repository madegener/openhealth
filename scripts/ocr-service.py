"""Single page, single job. No network clients, database, document store or request logs."""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import re
import resource
import ssl
import subprocess
from tempfile import TemporaryFile


def limits():
    resource.setrlimit(resource.RLIMIT_CPU, (12, 12))
    resource.setrlimit(resource.RLIMIT_FSIZE, (16*1024*1024, 16*1024*1024))
    resource.setrlimit(resource.RLIMIT_AS, (400*1024*1024, 400*1024*1024))


def convert(command, data, size):
    with TemporaryFile() as output:
        subprocess.run(command, input=data, stdout=output, stderr=subprocess.DEVNULL,
                       check=True, timeout=16, preexec_fn=limits)
        if output.tell() > size:
            raise ValueError()
        output.seek(0)
        return output.read()


def recognize(data, page):
    if data.startswith(b'%PDF-'):
        data = convert(['pdftoppm', '-f', page, '-l', page, '-singlefile',
                        '-scale-to', '2000', '-png', '-'], data, 16*1024*1024)
        if not data.startswith(b'\x89PNG'):
            raise ValueError()
    elif page != '1' or not data.startswith((b'\x89PNG', b'\xff\xd8\xff')):
        raise ValueError()
    return convert(['tesseract', 'stdin', 'stdout', '-l', 'deu+eng'],
                   data, 120000).decode('utf-8').strip()[:30000]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        page = self.headers.get('X-Page', '')
        length = self.headers.get('Content-Length', '')
        if (self.path != '/v1/page' or self.headers.get('Content-Type') != 'application/octet-stream'
                or 'Transfer-Encoding' in self.headers or not re.fullmatch('[1-9][0-9]{0,2}', page)
                or not re.fullmatch('[1-9][0-9]{0,7}', length) or int(length) > 10*1024*1024):
            self.send_error(400)
            return
        try:
            data = self.rfile.read(int(length))
            if len(data) != int(length):
                raise ValueError()
            text = recognize(data, page)
            body = json.dumps(dict(page=int(page), text=text), ensure_ascii=False).encode()
        except (ValueError, OSError, subprocess.SubprocessError):
            self.send_error(422)
            return
        self.send_response(200)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class Server(HTTPServer):
    def get_request(self):
        sock, address = super().get_request()
        sock.settimeout(8)
        return context.wrap_socket(sock, server_side=True), address

    def handle_error(self, *_):
        pass


if __name__ == '__main__':
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_3
    context.load_cert_chain('/run/secrets/ocr_service_certificate', '/run/secrets/ocr_service_key')
    context.load_verify_locations('/run/secrets/ocr_ca')
    context.verify_mode = ssl.CERT_REQUIRED
    Server(('0.0.0.0', 8082), Handler).serve_forever()

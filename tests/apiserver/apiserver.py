#!/usr/bin/python3
"""Test server for the LAA results API (ppt). Only the API the viewer uses, no PHP, no database.

Usage: apiserver.py [--port PORT] [--port-file FILE] [--data DIR] [--work DIR] [--fail PATH=CODE]...
                    [--background] [--timeout SECONDS]
       apiserver.py --stop --work DIR

  --port       0 (default) picks a free port; the port is printed and written to --port-file.
  --data       folder with api_keys.json, competitions.json and crews-ID.json (default: data/ next to this file).
  --work       folder for uploaded files (WORK/ID/) and requests.jsonl, one line per request (default: a new temp dir).
  --fail       answer PATH with an error: a number of 100 or more is an HTTP status, less is a JSON status
               (the same as the PHP formatErrorJSON). Example: --fail /competitionFilesAjax.php=500
  --background return when the server listens; its process id is in WORK/apiserver.pid (for a CTest fixture).
  --timeout    the server ends itself after this many seconds (default 600), so a failed test leaves no server.
  --stop       end the server of WORK.

The answers follow the PHP files of the same name in ppt/.
"""
import argparse
import email.parser
import email.policy
import http.server
import json
import os
import shutil
import signal
import sys
import tempfile
import threading
import urllib.parse

PERMISSION_DENIED = 2
NO_COMPETITION = 4
READ_ONLY = 5


class Server(http.server.ThreadingHTTPServer):
    data_dir = ""
    work_dir = ""
    failures = {}


class Handler(http.server.BaseHTTPRequestHandler):
    server: Server

    def do_GET(self):
        self.handle_request({})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        content_type = self.headers.get("Content-Type", "")
        fields = {}
        files = []
        if content_type.startswith("multipart/form-data"):
            message = email.parser.BytesParser(policy=email.policy.HTTP).parsebytes(
                b"Content-Type: " + content_type.encode() + b"\r\n\r\n" + body)
            for part in message.iter_parts():
                name = part.get_param("name", header="content-disposition")
                file_name = part.get_filename()
                if file_name is None:
                    fields[name] = part.get_content().strip()
                else:
                    files.append((file_name, part.get_payload(decode=True)))
        else:
            for key, values in urllib.parse.parse_qs(body.decode()).items():
                fields[key] = values[0]
        self.handle_request(fields, files)

    def handle_request(self, fields, files=()):
        url = urllib.parse.urlsplit(self.path)
        params = {key: values[0] for key, values in urllib.parse.parse_qs(url.query).items()}
        params.update(fields)
        self.log_request_line(url.path, params, [name for name, _ in files])

        failure = self.server.failures.get(url.path)
        if failure is not None:
            if failure >= 100:
                self.send_json(failure, {"error": "failure requested by --fail"})
            else:
                self.send_status(failure, "failure requested by --fail")
            return

        handlers = {
            "/apiKeyCheck.php": self.api_key_check,
            "/competitionListApi.php": self.competition_list,
            "/exportCrewsApi.php": self.export_crews,
            "/competitionFilesInit.php": self.files_init,
            "/competitionFilesAjax.php": self.files_upload,
            "/competitionFilesFinish.php": self.files_finish,
        }
        handler = handlers.get(url.path)
        if handler is None:
            self.send_json(404, {"error": "not found"})
            return
        handler(params, files)

    # one JSON object per line: path, parameters (api_key included), names of the uploaded files
    def log_request_line(self, path, params, file_names):
        with open(os.path.join(self.server.work_dir, "requests.jsonl"), "a", encoding="utf-8") as log:
            log.write(json.dumps({"method": self.command, "path": path, "params": params, "files": file_names}) + "\n")

    def log_message(self, format, *args):
        pass

    def send_json(self, http_status, value):
        body = json.dumps(value, indent=4).encode()
        self.send_response(http_status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # the answer of formatErrorJSON() in ppt/init.php
    def send_status(self, status, message, data=None):
        self.send_json(200, {"status": status, "message": message, "data": data})

    def read_data(self, file_name, default):
        path = os.path.join(self.server.data_dir, file_name)
        if not os.path.exists(path):
            return default
        with open(path, encoding="utf-8") as data_file:
            return json.load(data_file)

    def api_key_user(self, params):
        keys = self.read_data("api_keys.json", {})
        return keys.get(params.get("api_key", ""))

    def find_competition(self, params):
        for competition in self.read_data("competitions.json", []):
            if str(competition["id"]) == params.get("id"):
                return competition
        return None

    # referee of the competition, or an admin
    def is_referee(self, user, competition):
        if user["permissions"] == "admin":
            return True
        referees = [referee["user"] for referee in competition.get("referees", [])]
        manager = competition.get("manager") or {}
        return user["user"] in referees or user["user"] == manager.get("user")

    def api_key_check(self, params, files):
        user = self.api_key_user(params)
        if user is None:
            self.send_status(PERMISSION_DENIED, "Permission denied")
            return
        self.send_status(0, user)

    def competition_list(self, params, files):
        user = self.api_key_user(params)
        if user is None:
            self.send_status(PERMISSION_DENIED, "Permission denied")
            return
        competitions = [c for c in self.read_data("competitions.json", []) if self.is_referee(user, c)]
        self.send_json(200, competitions)

    # checks of the upload endpoints: the competition, the key, read-only; returns the competition or None
    def checked_competition(self, params):
        if "id" not in params:
            self.send_status(1, "No competition selected")
            return None
        competition = self.find_competition(params)
        if competition is None:
            self.send_status(NO_COMPETITION, "No competition selected")
            return None
        user = self.api_key_user(params)
        if user is None or not self.is_referee(user, competition):
            self.send_status(PERMISSION_DENIED, "Permission denied")
            return None
        return competition

    def export_crews(self, params, files):
        competition = self.checked_competition(params)
        if competition is None:
            return
        self.send_json(200, self.read_data("crews-%s.json" % competition["id"], []))

    def files_init(self, params, files):
        competition = self.checked_competition(params)
        if competition is None:
            return
        if competition.get("readonly"):
            self.send_status(READ_ONLY, "Results in this round was already published (is in readonly mode)")
            return
        folder = os.path.join(self.server.work_dir, str(competition["id"]))
        shutil.rmtree(folder, ignore_errors=True)
        os.makedirs(folder)
        self.send_status(0, "Ok")

    def files_upload(self, params, files):
        competition = self.checked_competition(params)
        if competition is None:
            return
        if not files:
            self.send_status(3, "No file sent.")
            return
        if competition.get("readonly"):
            self.send_status(READ_ONLY, "Results in this round was already published (is in readonly mode)")
            return
        folder = os.path.join(self.server.work_dir, str(competition["id"]))
        os.makedirs(folder, exist_ok=True)
        stored = []
        for file_name, content in files:
            path = os.path.join(folder, os.path.basename(file_name))
            with open(path, "wb") as upload:
                upload.write(content)
            stored.append(path)
        self.send_json(200, {"files": stored, "status": 0})

    def files_finish(self, params, files):
        competition = self.checked_competition(params)
        if competition is None:
            return
        if competition.get("readonly"):
            self.send_status(READ_ONLY, "Results in this round was already published (is in readonly mode)")
            return
        self.send_status(0, "Ok")


def main():
    parser = argparse.ArgumentParser(description="Test server for the LAA results API")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--port-file")
    parser.add_argument("--data", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
    parser.add_argument("--work")
    parser.add_argument("--fail", action="append", default=[])
    parser.add_argument("--background", action="store_true")
    parser.add_argument("--timeout", type=float, default=600)
    parser.add_argument("--stop", action="store_true")
    args = parser.parse_args()

    work_dir = args.work or tempfile.mkdtemp(prefix="apiserver-")
    os.makedirs(work_dir, exist_ok=True)
    pid_file = os.path.join(work_dir, "apiserver.pid")

    if args.stop:
        if os.path.exists(pid_file):
            with open(pid_file, encoding="utf-8") as pid:
                try:
                    os.kill(int(pid.read()), signal.SIGTERM)
                except ProcessLookupError:
                    pass
            os.remove(pid_file)
        return

    server = Server(("127.0.0.1", args.port), Handler)
    server.data_dir = args.data
    server.work_dir = work_dir
    for failure in args.fail:
        path, code = failure.split("=")
        server.failures[path] = int(code)

    port = server.server_address[1]
    print("http://127.0.0.1:%d work: %s" % (port, server.work_dir), flush=True)

    if args.background and os.fork() != 0:
        # the parent returns when the child has written the port file
        while not os.path.exists(pid_file):
            threading.Event().wait(0.05)
        sys.exit(0)

    if args.port_file:
        with open(args.port_file, "w", encoding="utf-8") as port_file:
            port_file.write("%d\n" % port)
    with open(pid_file + ".new", "w", encoding="utf-8") as pid:
        pid.write("%d\n" % os.getpid())
    os.rename(pid_file + ".new", pid_file)

    if args.background:
        os.setsid()
        devnull = os.open(os.devnull, os.O_RDWR)
        for stream in (0, 1, 2):
            os.dup2(devnull, stream)

    threading.Timer(args.timeout, server.shutdown).start()
    server.serve_forever()


if __name__ == "__main__":
    main()

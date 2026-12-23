#!/usr/bin/python3
"""Checks the answers of apiserver.py. Usage: tst_apiserver.py WORK_DIR"""
import json
import os
import subprocess
import sys
import unittest
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
WORK_DIR = sys.argv.pop(1)


def multipart(fields, file_name, content):
    boundary = "testboundary"
    body = b""
    for name, value in fields.items():
        body += ("--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n" % (boundary, name, value)).encode()
    body += ("--%s\r\nContent-Disposition: form-data; name=\"files\"; filename=\"%s\"\r\n"
             "Content-Type: application/octet-stream\r\n\r\n" % (boundary, file_name)).encode()
    body += content + ("\r\n--%s--\r\n" % boundary).encode()
    return body, "multipart/form-data; boundary=" + boundary


class ApiServerTest(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.port_file = os.path.join(WORK_DIR, "port")
        subprocess.run([sys.executable, os.path.join(HERE, "apiserver.py"), "--background", "--timeout", "60",
                        "--work", WORK_DIR, "--port-file", cls.port_file,
                        "--fail", "/competitionFilesFinish.php=500"], check=True)
        with open(cls.port_file, encoding="utf-8") as port:
            cls.base = "http://127.0.0.1:%d" % int(port.read())

    @classmethod
    def tearDownClass(cls):
        subprocess.run([sys.executable, os.path.join(HERE, "apiserver.py"), "--stop", "--work", WORK_DIR], check=True)

    def get(self, path, **params):
        with urllib.request.urlopen(self.base + path + "?" + urllib.parse.urlencode(params)) as reply:
            return json.load(reply)

    def test_api_key_check(self):
        self.assertEqual(self.get("/apiKeyCheck.php", api_key="referee-key")["message"]["surname"], "Referee")
        self.assertEqual(self.get("/apiKeyCheck.php", api_key="wrong")["status"], 2)

    def test_competition_list(self):
        self.assertEqual([c["id"] for c in self.get("/competitionListApi.php", api_key="referee-key")], [101, 102])
        self.assertEqual(self.get("/competitionListApi.php", api_key="other-key"), [])
        self.assertEqual(self.get("/competitionListApi.php", api_key="wrong")["status"], 2)

    def test_export_crews(self):
        crews = self.get("/exportCrewsApi.php", api_key="referee-key", id="101")
        self.assertEqual(crews[0]["pilot_csv_name"], "Crew 1")
        self.assertEqual(self.get("/exportCrewsApi.php", api_key="other-key", id="101")["status"], 2)
        self.assertEqual(self.get("/exportCrewsApi.php", api_key="referee-key", id="999")["status"], 4)

    def test_upload(self):
        self.assertEqual(self.get("/competitionFilesInit.php", api_key="referee-key", id="101")["status"], 0)
        self.assertEqual(self.get("/competitionFilesInit.php", api_key="referee-key", id="102")["status"], 5)
        body, content_type = multipart({"id": "101", "api_key": "referee-key"}, "results.csv", b"\"a\";\"b\"\n")
        request = urllib.request.Request(self.base + "/competitionFilesAjax.php", data=body,
                                         headers={"Content-Type": content_type})
        with urllib.request.urlopen(request) as reply:
            self.assertEqual(json.load(reply)["status"], 0)
        with open(os.path.join(WORK_DIR, "101", "results.csv"), "rb") as stored:
            self.assertEqual(stored.read(), b"\"a\";\"b\"\n")
        with self.assertRaises(urllib.error.HTTPError) as error:
            self.get("/competitionFilesFinish.php", api_key="referee-key", id="101")
        self.assertEqual(error.exception.code, 500)

        with open(os.path.join(WORK_DIR, "requests.jsonl"), encoding="utf-8") as log:
            requests = [json.loads(line) for line in log]
        upload = [r for r in requests if r["path"] == "/competitionFilesAjax.php"][-1]
        self.assertEqual(upload["files"], ["results.csv"])
        self.assertEqual(upload["params"]["id"], "101")


if __name__ == "__main__":
    unittest.main()

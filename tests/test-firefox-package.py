import json, pathlib, subprocess, sys, tempfile, unittest, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
class FirefoxPackage(unittest.TestCase):
    def test_package(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "test.xpi"
            subprocess.run([sys.executable, str(ROOT / "tools/package-extension.py"), "--browser", "firefox", "--output", str(p)], check=True)
            with zipfile.ZipFile(p) as z:
                m = json.loads(z.read("manifest.json"))
                chrome = json.loads((ROOT / "manifest.json").read_text())
                self.assertEqual(m["version"], chrome["version"])
                self.assertEqual(m["permissions"], chrome["permissions"])
                self.assertEqual(m["content_scripts"], chrome["content_scripts"])
                self.assertNotIn("minimum_chrome_version", m)
                self.assertEqual(m["options_ui"]["page"], "options/options.html")
                self.assertEqual(m["browser_specific_settings"]["gecko"]["strict_min_version"], "128.0")
                self.assertIsNone(z.testzip())
                for entry in m["content_scripts"]:
                    for script in entry["js"]:
                        self.assertIn(script, z.namelist())
if __name__ == "__main__":
    unittest.main()

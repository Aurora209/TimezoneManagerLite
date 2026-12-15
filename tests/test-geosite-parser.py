import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "tools" / "update-geosite-cn.py"
SPEC = importlib.util.spec_from_file_location("update_geosite_cn", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

def varint(value):
    out = bytearray()
    while value > 0x7F:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    out.append(value)
    return bytes(out)

def field_bytes(number, data):
    return varint((number << 3) | 2) + varint(len(data)) + data

def field_varint(number, value):
    return varint(number << 3) + varint(value)

def domain(kind, value):
    return field_varint(1, kind) + field_bytes(2, value.encode("utf-8"))

def site(code, records):
    return field_bytes(1, code.encode("ascii")) + b"".join(field_bytes(2, item) for item in records)

class GeoSiteParserTests(unittest.TestCase):
    def test_extracts_only_cn_domain_records_and_sorts_deduplicates(self):
        payload = (
            field_bytes(1, site("us", [domain(2, "example.us")])) +
            field_bytes(1, site("cn", [
                domain(2, "z-example.cn"),
                domain(2, "example.cn"),
                domain(2, "example.cn")
            ]))
        )
        self.assertEqual(
            MODULE.extract_cn_domains(payload, enforce_count_bounds=False),
            ["example.cn", "z-example.cn"]
        )

    def test_fails_closed_if_cn_domain_type_changes(self):
        payload = field_bytes(1, site("cn", [domain(3, "exact.example.cn")]))
        with self.assertRaisesRegex(ValueError, "record types changed"):
            MODULE.extract_cn_domains(payload, enforce_count_bounds=False)

    def test_fails_if_cn_category_missing(self):
        payload = field_bytes(1, site("us", [domain(2, "example.us")]))
        with self.assertRaisesRegex(ValueError, "does not contain the CN category"):
            MODULE.extract_cn_domains(payload, enforce_count_bounds=False)

    def test_fails_if_duplicate_cn_category(self):
        one = field_bytes(1, site("cn", [domain(2, "a.example")]))
        two = field_bytes(1, site("cn", [domain(2, "b.example")]))
        with self.assertRaisesRegex(ValueError, "duplicate CN"):
            MODULE.extract_cn_domains(one + two, enforce_count_bounds=False)

if __name__ == "__main__":
    unittest.main()

import json, os, math
BASE = os.path.dirname(os.path.dirname(__file__))

def test_landmarks():
    data = json.load(open(os.path.join(BASE, "apps/client/public/data/landmarks.json")))
    expected = {
        "swayambhunath": (27.7149, 85.2904),
        "buddha_park": (27.7161, 85.2839),
        "white_gumba": (27.7257, 85.2612),
        "padma_colony": (27.71696, 85.26544),
    }
    for lm in data["landmarks"]:
        name = lm["name"]
        if name in expected:
            lat, lon = expected[name]
            assert abs(lm["lat"] - lat) < 1e-6
            assert abs(lm["lon"] - lon) < 1e-6
    print("landmarks ok")

def test_terrain():
    import struct
    meta = json.load(open(os.path.join(BASE, "apps/client/public/data/dem.json")))
    assert meta["gridWidth"] == 512
    assert meta["gridHeight"] == 330
    raw = open(os.path.join(BASE, "apps/client/public/data/heightmap.bin"), "rb").read()
    vals = struct.unpack("<" + "f" * (meta["gridWidth"] * meta["gridHeight"]), raw)
    assert min(vals) >= 1200 and max(vals) <= 2000
    print("terrain ok", min(vals), max(vals))

if __name__ == "__main__":
    test_landmarks()
    test_terrain()
    print("ALL TESTS PASSED")

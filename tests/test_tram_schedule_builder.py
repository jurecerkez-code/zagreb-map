"""A tram timetable refresh uses explicit GTFS input and does not discard the mapped rails."""
import json
import struct
from datetime import date
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from pipeline import s18_tram_rails as rails_step
from pipeline import s16_zagreb_trams as builder


def gtfs_fixture(root: Path):
    root.mkdir()
    files = {
        "routes.txt": "route_id,route_short_name,route_long_name,route_type\ntram,1,Test line,0\nbus,99,Not a tram,3\n",
        "trips.txt": "trip_id,route_id,service_id,shape_id,trip_headsign\nfresh-trip,tram,sat,shape,Test destination\nbus-trip,bus,sat,shape,Not a tram\n",
        "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nsat,0,0,0,0,0,1,0,20260101,20261231\n",
        "calendar_dates.txt": "service_id,date,exception_type\n",
        "shapes.txt": "shape_id,shape_pt_sequence,shape_pt_lon,shape_pt_lat\nshape,1,15.974,45.81\nshape,2,15.975,45.81\n",
        "stops.txt": "stop_id,stop_name,stop_lon,stop_lat\none,First,15.974,45.81\ntwo,Second,15.975,45.81\n",
        "stop_times.txt": "trip_id,stop_sequence,arrival_time,departure_time,stop_id\nfresh-trip,1,07:00:00,07:00:20,one\nfresh-trip,2,07:05:00,07:05:20,two\n",
    }
    for name, text in files.items():
        (root / name).write_text(text, encoding="utf-8")
    return root


def test_refreshes_timetable_without_rebuilding_rails(tmp_path, monkeypatch):
    web = tmp_path / "web"
    previous = tmp_path / "previous"
    previous.mkdir()
    rails = {"ways": 1, "points": 2, "index": [{"offset": 0, "count": 2}]}
    (previous / "trams.json").write_text(json.dumps({"rails": rails}), encoding="utf-8")
    rail_bytes = struct.pack("<4f", 0.0, 0.0, 1.0, 1.0)
    (previous / "trams_rails.bin.gz").write_bytes(rail_bytes)
    monkeypatch.setattr(builder, "WEB", web)

    source = gtfs_fixture(tmp_path / "gtfs")
    builder.main([
        "--version", "trams-fresh", "--date", "2026-11-07",
        "--gtfs", str(source), "--rails-from", str(previous / "trams.json"),
    ])

    result = web / "data" / "trams-fresh"
    metadata = json.loads((result / "trams.json").read_text(encoding="utf-8"))
    assert metadata["trip_ids"] == ["fresh-trip"]
    assert metadata["rails"] == rails
    assert (result / "trams_rails.bin.gz").read_bytes() == rail_bytes
    assert metadata["calendar"] == {"2026-11-07": 0} and metadata["trip_days"] == [1]


def test_every_planned_date_gets_its_kind_of_day_and_a_shared_trip_one_row(tmp_path, monkeypatch):
    web, source = tmp_path / "web", gtfs_fixture(tmp_path / "gtfs")
    monkeypatch.setattr(builder, "WEB", web)
    never = "0,0,0,0,0,0,0,20261221,20301231\n"
    (source / "calendar.txt").write_text(
        "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n0_1," + never + "0_2," + never)
    (source / "calendar_dates.txt").write_text(
        "service_id,date,exception_type\n0_1,20261221,1\n0_2,20261222,1\n0_1,20261223,1\n")
    (source / "trips.txt").write_text("trip_id,route_id,service_id,shape_id,trip_headsign\n" + "".join(
        f"{sv}_{own},tram,{sv},shape,There\n" for sv, own in (("0_1", "7_1"), ("0_2", "7_1"), ("0_2", "7_2"))))
    (source / "stop_times.txt").write_text("trip_id,stop_sequence,arrival_time,departure_time,stop_id\n" + "".join(
        f"{t},1,{h}:00:00,{h}:00:00,one\n{t},2,{h}:05:00,{h}:05:00,two\n" for t, h in (("0_1_7_1", "07"), ("0_2_7_1", "07"), ("0_2_7_2", "24"))))
    rails = tmp_path / "trams.json"
    rails.write_text(json.dumps({"rails": {"ways": 1, "points": 2, "index": [{"offset": 0, "count": 2}]}}))
    (tmp_path / "trams_rails.bin.gz").write_bytes(b"")
    builder.main(["--version", "x", "--gtfs", str(source), "--rails-from", str(rails)])
    meta = json.loads((web / "data" / "x" / "trams.json").read_text(encoding="utf-8"))
    assert meta["calendar"] == {"2026-12-21": 0, "2026-12-22": 1, "2026-12-23": 0}
    assert meta["trip_ids"] == ["7_1", "7_2"] and meta["trip_days"] == [0b11, 0b10]
    assert list(builder.service_days(date(2026, 12, 22), source)) == [date(2026, 12, 22), date(2026, 12, 23)]


def test_trips_of_one_pattern_share_its_stop_calls():
    trips = np.array([[0, 100, 700, 0, 0], [0, 900, 1500, 0, 0], [0, 900, 1600, 0, 0]])
    stops = np.array([[0, 100, 100, 0, 5], [0, 700, 700, 900, 6], [1, 900, 900, 0, 5], [1, 1500, 1500, 900, 6],
                      [2, 900, 900, 0, 5], [2, 1600, 1600, 900, 6]])
    packed, calls = rails_step.pack_calls(trips, stops, np.array([0, 2, 4, 6]), [1, 2, 3])
    assert packed[:, 5].tolist() == [0, 0, 1] and packed[:, 6].tolist() == [1, 2, 3]
    assert calls.tolist() == [[0, 0, 0, 0, 5], [0, 600, 600, 900, 6], [1, 0, 0, 0, 5], [1, 700, 700, 900, 6]]


def test_a_route_past_the_mapped_rails_brings_its_track_once():
    mapped = np.c_[np.arange(0, 1000, 0.5), np.zeros(2000)]
    out, back = np.array([[0.0, 0], [1000, 0], [1400, 300]]), np.array([[1403.0, 296], [1000, 0.2], [0, 0.2]])
    ways = rails_step.new_track([out, back, out.copy()], cKDTree(mapped))
    assert len(ways) == 2
    assert all(450 < np.hypot(*np.diff(w, axis=0).T).sum() < 560 for w in ways)

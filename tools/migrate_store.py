"""Chuyển dữ liệu của mod cũ session-band sang mod session-meter (một lần).

Mod lưu $.store trong ~/.claude/plugins/store/<tên mod>_<nguồn>-<mã>.json. Script chép các khoá
day:* (lịch sử /spend) và lim:* (số hạn mức) từ tệp của session-band sang tệp của session-meter.
Tệp đích phải có sẵn: nạp session-meter một lần (mở một phiên) để engine tạo ra nó.

  py -3.12 tools/migrate_store.py            xem trước, không ghi
  py -3.12 tools/migrate_store.py --write    ghi (sao lưu tệp đích thành .bak-<giờ> trước)
  --store <thư mục>                           thư mục store khác (để thử)

Ngày có ở cả hai tệp thì cộng tiền theo từng dự án. lim:* chỉ chép khi đích chưa có khoá đó.
Sau khi ghi, đích có khoá migrated:session-band; chạy lại thì script từ chối để không cộng hai lần.
Mã thoát: 0 xong, 1 lỗi (thiếu tệp, JSON hỏng), 2 sai cách gọi.
"""
from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path

STORE = Path.home() / ".claude" / "plugins" / "store"
MARK = "migrated:session-band"


def one(store: Path, prefix: str) -> Path | None:
    found = sorted(store.glob(prefix + "_*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    return found[0] if found else None


def merge(src: dict, dst: dict) -> tuple[dict, list[str]]:
    out = dict(dst)
    notes: list[str] = []
    for key, value in src.items():
        if key.startswith("day:"):
            have = out.get(key)
            if have is None:
                out[key] = value
                notes.append(f"{key}: chép {value.get('usd', 0):.4f} USD")
            else:
                projects = dict(have.get("projects", {}))
                for name, usd in value.get("projects", {}).items():
                    projects[name] = round(projects.get(name, 0) + usd, 4)
                out[key] = {"usd": round(have.get("usd", 0) + value.get("usd", 0), 4), "projects": projects}
                notes.append(f"{key}: cộng {value.get('usd', 0):.4f} USD vào số đã có")
        elif key.startswith("lim:") and key not in out:
            out[key] = value
            notes.append(f"{key}: chép")
    return out, notes


def main(argv: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    store = STORE
    args = list(argv)
    if "--store" in args:
        i = args.index("--store")
        if i + 1 >= len(args):
            print("usage: migrate_store.py [--write] [--store DIR]", file=sys.stderr)
            return 2
        store = Path(args[i + 1])
        del args[i : i + 2]
    if any(a != "--write" for a in args):
        print("usage: migrate_store.py [--write] [--store DIR]", file=sys.stderr)
        return 2
    argv = args
    src_path, dst_path = one(store, "session-band"), one(store, "session-meter")
    if src_path is None:
        print("lỗi: không thấy tệp store của session-band trong " + str(store))
        return 1
    if dst_path is None:
        print("lỗi: chưa có tệp store của session-meter; mở một phiên có nạp mod rồi chạy lại")
        return 1
    try:
        src = json.loads(src_path.read_text(encoding="utf-8"))
        dst = json.loads(dst_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        print(f"lỗi: đọc JSON hỏng: {err}")
        return 1
    if MARK in dst:
        print(f"đã chuyển lúc {dst[MARK]}: không chạy lại để khỏi cộng hai lần")
        return 0
    merged, notes = merge(src, dst)
    print(f"nguồn: {src_path.name} ({len(src)} khoá)")
    print(f"đích: {dst_path.name} ({len(dst)} khoá → {len(merged)})")
    for n in notes:
        print("  " + n)
    if not notes:
        print("không có gì để chuyển")
        return 0
    if "--write" not in argv:
        print("xem trước: thêm --write để ghi")
        return 0
    backup = dst_path.with_name(dst_path.name + time.strftime(".bak-%Y%m%d%H%M%S"))
    shutil.copy2(dst_path, backup)
    merged[MARK] = time.strftime("%Y-%m-%dT%H:%M:%S")
    dst_path.write_text(json.dumps(merged, ensure_ascii=False), encoding="utf-8")
    print(f"đã ghi; sao lưu ở {backup.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

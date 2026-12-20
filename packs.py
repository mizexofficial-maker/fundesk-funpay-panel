"""Resource pack inspector, sorter and 1000-line auto-delivery generator."""
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

PACK_MANIFEST = Path.home() / "Desktop" / "Ресурспаки_на_продажу" / "manifest_packs.json"
UNRAR_CANDIDATES = [
    r"C:\Program Files\WinRAR\UnRAR.exe",
    r"C:\Program Files (x86)\WinRAR\UnRAR.exe",
]

FORMAT_TO_VERSION = {
    1: ("1.6.1-1.8.9", "1.8.9"),
    2: ("1.9-1.10.2", "1.10.2"),
    3: ("1.11-1.12.2", "1.12.2"),
    4: ("1.13-1.14.4", "1.14.4"),
    5: ("1.15-1.16.1", "1.15.2"),
    6: ("1.16.2-1.16.5", "1.16.5"),
    7: ("1.17-1.17.1", "1.17.1"),
    8: ("1.18-1.18.2", "1.18.2"),
    9: ("1.19-1.19.2", "1.19.2"),
    12: ("1.19.3", "1.19.3"),
    13: ("1.19.4", "1.19.4"),
    15: ("1.20-1.20.1", "1.20.1"),
    18: ("1.20.2", "1.20.2"),
    22: ("1.20.3-1.20.4", "1.20.4"),
    32: ("1.20.5-1.20.6", "1.20.6"),
    34: ("1.21-1.21.1", "1.21.1"),
    42: ("1.21.2-1.21.3", "1.21.3"),
    46: ("1.21.4", "1.21.4"),
    55: ("1.21.5", "1.21.5"),
    63: ("1.21.6", "1.21.6"),
    64: ("1.21.7-1.21.8", "1.21.8"),
    69: ("1.21.9-1.21.10", "1.21.9-1.21.10"),
}


def find_unrar():
    for path in UNRAR_CANDIDATES:
        if Path(path).exists():
            return path
    return shutil.which("unrar")


def strip_mc_codes(text):
    return re.sub(r"§[0-9a-fk-or]", "", str(text or "")).strip()


def clean_pack_name(filename):
    stem = Path(filename).stem
    stem = strip_mc_codes(stem)
    stem = re.sub(r"\(\d+\)$", "", stem)
    stem = re.sub(r"[!_]+", " ", stem)
    stem = re.sub(r"\s+", " ", stem).strip(" -.")
    return stem or Path(filename).stem


def parse_mcmeta(raw_bytes):
    text = raw_bytes.decode("utf-8", errors="ignore").lstrip("\ufeff")
    try:
        data = json.loads(text)
    except Exception:
        data = json.loads(re.sub(r",\s*([}\]])", r"\1", text))
    pack = data.get("pack", {}) if isinstance(data, dict) else {}
    pf = pack.get("pack_format")
    if isinstance(pf, str) and pf.isdigit():
        pf = int(pf)
    if not isinstance(pf, int):
        sr = pack.get("supported_formats")
        if isinstance(sr, list) and sr:
            pf = int(sr[-1])
        elif isinstance(sr, dict):
            pf = int(sr.get("max_inclusive") or sr.get("min_inclusive") or 0) or None
    desc = pack.get("description", "")
    if isinstance(desc, dict):
        desc = desc.get("text", "")
    elif isinstance(desc, list):
        desc = "".join(x.get("text", "") if isinstance(x, dict) else str(x) for x in desc)
    return pf, strip_mc_codes(desc)[:180]


def inspect_zip_bytes(data, filename):
    pf = None
    meta_desc = ""
    with zipfile.ZipFile(io.BytesIO(data), "r") as zf:
        mcmeta_names = [n for n in zf.namelist() if n.lower().endswith("pack.mcmeta")]
        mcmeta_names.sort(key=lambda n: n.count("/"))
        for name in mcmeta_names:
            try:
                pf, meta_desc = parse_mcmeta(zf.read(name))
                if pf:
                    break
            except Exception:
                continue
    mc_ver, folder = FORMAT_TO_VERSION.get(pf, ("Неизвестно", "other"))
    return build_pack_record(filename, len(data), pf, mc_ver, folder, meta_desc)


def inspect_rar_bytes(data, filename):
    unrar = find_unrar()
    pf = None
    meta_desc = ""
    if unrar:
        with tempfile.TemporaryDirectory() as tmp:
            rar_path = Path(tmp) / Path(filename).name
            rar_path.write_bytes(data)
            list_res = subprocess.run([unrar, "lb", str(rar_path)], capture_output=True)
            out = list_res.stdout.decode("cp866", errors="replace")
            targets = [ln.strip() for ln in out.splitlines() if ln.strip().lower().endswith("pack.mcmeta")]
            targets.sort(key=lambda n: n.replace("\\", "/").count("/"))
            if targets:
                ext_dir = Path(tmp) / "out"
                ext_dir.mkdir(exist_ok=True)
                subprocess.run([unrar, "e", "-y", "-inul", str(rar_path), targets[0], str(ext_dir)], capture_output=True)
                meta_file = ext_dir / "pack.mcmeta"
                if meta_file.exists():
                    try:
                        pf, meta_desc = parse_mcmeta(meta_file.read_bytes())
                    except Exception:
                        pass
    mc_ver, folder = FORMAT_TO_VERSION.get(pf, ("Неизвестно", "other"))
    return build_pack_record(filename, len(data), pf, mc_ver, folder, meta_desc)


def build_pack_record(filename, size_bytes, pack_format, mc_version, folder, meta_description="", drive_url="", resolution="—"):
    ext = Path(filename).suffix.lstrip(".").lower() or "zip"
    clean = clean_pack_name(filename)
    size_mb = round(size_bytes / (1024 * 1024), 2)
    ver_label = folder if folder != "other" else mc_version
    title = f"Ресурспак {clean} | Minecraft {ver_label} | Автовыдача 24/7"
    if len(title) > 100:
        title = f"РП {clean} | MC {ver_label} | Автовыдача"[:100]
    desc_lines = [
        f"Ресурспак «{clean}» для Minecraft {mc_version}.",
        f"Формат архива: .{ext.upper()} ({size_mb} МБ).",
    ]
    if resolution and resolution != "—":
        desc_lines.append(f"Разрешение текстур: {resolution}.")
    desc_lines += [
        "",
        "Что вы получаете:",
        "• Прямую ссылку на скачивание с Google Drive.",
        "• Моментальную автоматическую выдачу 24/7 сразу после оплаты.",
        "",
        "Как установить:",
        "1. Скачайте архив по ссылке из автовыдачи.",
        "2. Откройте папку .minecraft/resourcepacks.",
        "3. Перенесите архив (или распакуйте .rar) и включите в настройках игры.",
    ]
    return {
        "filename": filename,
        "clean_name": clean,
        "ext": ext,
        "size_bytes": size_bytes,
        "size_mb": size_mb,
        "pack_format": pack_format,
        "mc_version": mc_version,
        "folder": folder,
        "resolution": resolution,
        "meta_description": meta_description,
        "drive_url": drive_url or "",
        "title": title,
        "description": "\n".join(desc_lines),
        "price": 15,
        "category": "lots:2539",
        "copies": 1000,
        "active": True,
    }


def make_autodelivery_text(url, copies=1000):
    clean_url = str(url or "").strip()
    if not clean_url:
        return ""
    count = max(1, min(2000, int(copies or 1000)))
    return "\n".join([clean_url] * count)


def load_manifest_packs(path=PACK_MANIFEST):
    p = Path(path)
    if not p.exists():
        return []
    raw = json.loads(p.read_text(encoding="utf-8"))
    out = []
    for item in raw:
        rec = build_pack_record(
            item.get("filename", "pack.zip"),
            int(item.get("size_bytes") or 0),
            item.get("pack_format"),
            item.get("mc_version") or "Неизвестно",
            item.get("folder") or "other",
            item.get("meta_description") or "",
            item.get("drive_url") or "",
            item.get("resolution") or "—",
        )
        rec["drive_file_id"] = item.get("drive_file_id") or ""
        rec["local_path"] = item.get("local_path") or ""
        out.append(rec)
    return out
